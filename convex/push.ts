import { v, ConvexError } from "convex/values";
import { internalMutation, internalQuery, mutation, query, type MutationCtx } from "./_generated/server";
import { requireUser } from "./auth";
import { checkAndIncrement } from "./rateLimit";

/**
 * Avisos de fechas en el móvil (Web Push, 8-dic-2026). El navegador o la app
 * instalada se suscribe con la clave pública VAPID y nos da una dirección
 * (`endpoint`) y dos claves; el cron diario manda ahí el aviso cifrado
 * (convex/pushSend.ts). Mismas fechas y antelaciones que el correo. Ver
 * docs/email-notifications.md · «Avisos en el móvil».
 */

/** Navegadores o móviles con avisos por persona. Más es raro; así nadie llena la tabla. */
export const MAX_SUBSCRIPTIONS_PER_USER = 10;
const MAX_ENDPOINT = 1000;
const MAX_KEY = 200;
const BASE64URL = /^[A-Za-z0-9_-]+=*$/;

/** La clave pública VAPID: no es secreta, pero vive en Convex junto a la privada. */
export const vapidPublicKey = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return process.env.VAPID_PUBLIC_KEY ?? null;
  },
});

/** Encender «En este móvil». Si ese navegador ya estaba suscrito (otra cuenta), pasa a esta. */
export const subscribe = mutation({
  args: { endpoint: v.string(), p256dh: v.string(), auth: v.string() },
  handler: async (ctx, { endpoint, p256dh, auth }) => {
    const clerkUserId = await requireUser(ctx);
    let url: URL;
    try {
      url = new URL(endpoint);
    } catch {
      throw new ConvexError("Suscripción no válida.");
    }
    if (url.protocol !== "https:" || endpoint.length > MAX_ENDPOINT) {
      throw new ConvexError("Suscripción no válida.");
    }
    for (const key of [p256dh, auth]) {
      if (key.length === 0 || key.length > MAX_KEY || !BASE64URL.test(key)) {
        throw new ConvexError("Suscripción no válida.");
      }
    }

    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint))
      .collect();
    for (const row of existing) await ctx.db.delete(row._id);

    const mine = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
      .collect();
    if (mine.length >= MAX_SUBSCRIPTIONS_PER_USER) {
      // Se va la más antigua: un móvil viejo que no se apagó a mano.
      await ctx.db.delete(mine[0]._id);
    }
    await ctx.db.insert("pushSubscriptions", { clerkUserId, endpoint, p256dh, auth });
  },
});

/** Apagar «En este móvil». */
export const unsubscribe = mutation({
  args: { endpoint: v.string() },
  handler: async (ctx, { endpoint }) => {
    const clerkUserId = await requireUser(ctx);
    const rows = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint))
      .collect();
    for (const row of rows) {
      if (row.clerkUserId === clerkUserId) await ctx.db.delete(row._id);
    }
  },
});

/** Si este navegador tiene los avisos encendidos para esta cuenta. */
export const isSubscribed = query({
  args: { endpoint: v.string() },
  handler: async (ctx, { endpoint }) => {
    const clerkUserId = await requireUser(ctx);
    const row = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint))
      .first();
    return row?.clerkUserId === clerkUserId;
  },
});

/**
 * El navegador no pudo activar los avisos. Solo deja una línea en el log de
 * Convex (el fallo pasa en el navegador y si no, no se ve); no guarda nada ni
 * apunta quién fue. Veinte al día.
 */
export const reportSubscribeFailure = mutation({
  args: {
    step: v.union(v.literal("register"), v.literal("subscribe"), v.literal("keys"), v.literal("save")),
    error: v.string(),
    browser: v.string(),
  },
  handler: async (ctx, { step, error, browser }) => {
    const clerkUserId = await requireUser(ctx);
    await checkAndIncrement(ctx, clerkUserId, "push_failure_log", 20);
    const clean = (s: string, max: number) => s.replace(/[^\p{L}\p{N} .,:;·()'"/_-]/gu, "").slice(0, max);
    console.warn(`[push] No se pudo activar (${step}) en ${clean(browser, 40)}: ${clean(error, 120)}`);
  },
});

export const subscriptionsFor = internalQuery({
  args: { clerkUserId: v.string() },
  handler: async (ctx, { clerkUserId }) =>
    ctx.db
      .query("pushSubscriptions")
      .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
      .collect(),
});

/** El servicio dijo que esa suscripción ya no existe (404/410). */
export const removeGone = internalMutation({
  args: { id: v.id("pushSubscriptions") },
  handler: async (ctx, { id }) => {
    if (await ctx.db.get(id)) await ctx.db.delete(id);
  },
});

/** Para `account.deleteMyAccount`. */
export async function deletePushSubscriptionsForUser(ctx: MutationCtx, clerkUserId: string) {
  const rows = await ctx.db
    .query("pushSubscriptions")
    .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
    .collect();
  for (const r of rows) await ctx.db.delete(r._id);
}
