import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

/**
 * Baja de los recordatorios con un clic (8-dic-2026). Los recordatorios llevan
 * las cabeceras `List-Unsubscribe` y `List-Unsubscribe-Post` (RFC 8058), que
 * Gmail y otros usan para enseñar su propio botón de «Anular suscripción» y
 * que cuentan para no tratar el correo como publicidad.
 *
 * El enlace no lleva sesión: lo firma el servidor con HMAC-SHA256 sobre el
 * `clerkUserId` y una clave que solo vive en el entorno de Convex
 * (`EMAIL_UNSUBSCRIBE_SECRET`). Sin la clave no se puede fabricar el enlace de
 * otra persona. Lo único que hace es apagar los recordatorios, lo mismo que el
 * interruptor de Ajustes, y se vuelven a encender desde ahí. Ver
 * docs/security.md §6 y convex/http.ts.
 */

const TOKEN_CONTEXT = "pickpal-unsubscribe-v1:";

function base64url(bytes: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function unsubscribeToken(clerkUserId: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(TOKEN_CONTEXT + clerkUserId));
  return base64url(sig);
}

/** Comparación en tiempo constante: no deja adivinar la firma byte a byte. */
function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyUnsubscribeToken(
  clerkUserId: string,
  token: string,
  secret: string,
): Promise<boolean> {
  if (!clerkUserId || !token || clerkUserId.length > 200 || token.length > 100) return false;
  return sameString(await unsubscribeToken(clerkUserId, secret), token);
}

function secret(): string | null {
  const s = process.env.EMAIL_UNSUBSCRIBE_SECRET;
  return s && s.length >= 32 ? s : null;
}

/**
 * El enlace de baja de una cuenta, o `null` si falta la clave: entonces el
 * correo sale sin cabeceras de baja (fail-closed), nunca con un enlace que
 * cualquiera pudiera fabricar.
 */
export async function unsubscribeUrl(clerkUserId: string): Promise<string | null> {
  const key = secret();
  const site = process.env.CONVEX_SITE_URL;
  if (!key || !site) return null;
  const t = await unsubscribeToken(clerkUserId, key);
  return `${site}/baja?u=${encodeURIComponent(clerkUserId)}&t=${t}`;
}

export async function isValidUnsubscribeRequest(clerkUserId: string, token: string): Promise<boolean> {
  const key = secret();
  return key !== null && verifyUnsubscribeToken(clerkUserId, token, key);
}

/** Apaga los recordatorios. Idempotente; sin fila de ajustes no hay nada que apagar. */
export const disableEmailReminders = internalMutation({
  args: { clerkUserId: v.string() },
  handler: async (ctx, { clerkUserId }) => {
    const settings = await ctx.db
      .query("userSettings")
      .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
      .unique();
    if (settings && settings.emailNotificationsEnabled !== false) {
      await ctx.db.patch(settings._id, { emailNotificationsEnabled: false });
    }
    return null;
  },
});
