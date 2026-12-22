"use node";

import { v } from "convex/values";
// Desde la v4 no hay export por defecto. `tsc` no lo ve, porque los tipos
// siguen siendo los de la v3: lo que falla es el empaquetado de Convex.
import * as webpush from "web-push";
import { internalAction, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { buildPushMessage, type PushMessage } from "./pushMessage";
import { giftEvent } from "./validators";

/**
 * Manda el aviso del día a todos los móviles y navegadores de una persona
 * (convex/push.ts). Node porque `web-push` cifra con las librerías de Node. Lo
 * llama solo el cron diario (`emails.runDailyEmailNotifications`).
 *
 * Devuelve si llegó a alguno: si no, el cron no da el aviso por hecho... salvo
 * que también saliera el correo.
 */
export const sendDatePush = internalAction({
  args: {
    clerkUserId: v.string(),
    events: v.array(
      v.object({
        personId: v.string(),
        personName: v.string(),
        label: v.string(),
        daysUntil: v.number(),
        dateId: v.string(),
        giftsToBuy: v.optional(v.number()),
      }),
    ),
    lists: v.optional(
      v.array(v.object({ ownerName: v.string(), count: v.number(), personId: v.optional(v.string()) })),
    ),
  },
  handler: async (ctx, { clerkUserId, events, lists = [] }): Promise<boolean> => {
    if (events.length === 0 && lists.length === 0) return false;
    return deliver(ctx, clerkUserId, buildPushMessage(events, lists));
  },
});

/** Lo que pasa con un regalo a medias. Lo programa `giftPush.announceGift`. */
export const sendGiftPush = internalAction({
  args: { event: giftEvent },
  handler: async (ctx, { event }): Promise<void> => {
    for (const { clerkUserId, message } of await ctx.runQuery(internal.giftPush.messagesFor, { event })) {
      await deliver(ctx, clerkUserId, message);
    }
  },
});

async function deliver(ctx: ActionCtx, clerkUserId: string, message: PushMessage): Promise<boolean> {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT;
    if (!publicKey || !privateKey || !subject) return false;
    webpush.setVapidDetails(subject, publicKey, privateKey);

    const subs = await ctx.runQuery(internal.push.subscriptionsFor, { clerkUserId });
    const payload = JSON.stringify(message);
    let delivered = false;
    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
          // Si el móvil está apagado más de un día, el aviso ya no sirve.
          { TTL: 60 * 60 * 24, urgency: "normal" },
        );
        delivered = true;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await ctx.runMutation(internal.push.removeGone, { id: sub._id });
        } else {
          console.error(`[push] Falló un aviso de ${clerkUserId}:`, status ?? err);
        }
      }
    }
    return delivered;
}
