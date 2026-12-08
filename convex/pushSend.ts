"use node";

import { v } from "convex/values";
import webpush from "web-push";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { buildPushMessage } from "./pushMessage";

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
      }),
    ),
  },
  handler: async (ctx, { clerkUserId, events }): Promise<boolean> => {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT;
    if (!publicKey || !privateKey || !subject || events.length === 0) return false;
    webpush.setVapidDetails(subject, publicKey, privateKey);

    const subs = await ctx.runQuery(internal.push.subscriptionsFor, { clerkUserId });
    const payload = JSON.stringify(buildPushMessage(events));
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
  },
});
