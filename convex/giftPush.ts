import type { Infer } from "convex/values";
import { internalQuery, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { personHasAccess } from "./personShares";
import { isMuted } from "./hiddenPeople";
import { buildGiftPushMessage, type PushMessage } from "./pushMessage";
import { tryIncrement } from "./rateLimit";
import { giftEvent } from "./validators";

/**
 * Avisos en el móvil a quienes regalan algo contigo: alguien se apunta, lo
 * compra, dice que aún no está comprado o se quita (21-dic-2026). Solo a los
 * que siguen en ese regalo, nunca al resto de la ficha, y sin decir qué regalo
 * es. Ver docs/email-notifications.md · «Regalos a medias».
 */

/**
 * Se espera antes de avisar y, al ir a enviarlo, se mira si sigue siendo
 * verdad: un toque por error que se deshace enseguida no molesta a nadie.
 */
export const GIFT_PUSH_DELAY_MS = 2 * 60_000;
/** Avisos que puede provocar una persona al día. Al pasarlo no falla nada: deja de avisar. */
export const GIFT_PUSH_PER_DAY = 30;

export type GiftEvent = Infer<typeof giftEvent>;

/** ¿Hace tan poco que aún no se ha avisado de ello? Entonces deshacerlo tampoco se avisa. */
export const notYetAnnounced = (since: number) => Date.now() - since < GIFT_PUSH_DELAY_MS;

/** Programa el aviso. `actorId` es quien lo provoca, para su tope diario. */
export async function announceGift(ctx: MutationCtx, event: GiftEvent, actorId: string | null) {
  if (actorId !== null && !(await tryIncrement(ctx, actorId, "gift_push", GIFT_PUSH_PER_DAY))) return;
  await ctx.scheduler.runAfter(GIFT_PUSH_DELAY_MS, internal.pushSend.sendGiftPush, { event });
}

/** A quién avisar y con qué texto, mirado al enviar. Vacío si ya no es verdad. */
export const messagesFor = internalQuery({
  args: { event: giftEvent },
  handler: async (ctx, { event }): Promise<{ clerkUserId: string; message: PushMessage }[]> => {
    const idea = await ctx.db.get(event.ideaId);
    const person = idea && (await ctx.db.get(idea.personId));
    if (!idea || !person) return [];
    const givers = await ctx.db
      .query("ideaGivers")
      .withIndex("by_idea", (q) => q.eq("ideaId", idea._id))
      .collect();

    let actorId: string | undefined;
    if (event.kind === "joined") {
      actorId = givers.find((g) => g._id === event.giverId)?.clerkUserId;
      if (actorId === undefined) return [];
    } else if (event.kind === "bought") {
      if (idea.boughtAt !== event.boughtAt) return [];
      actorId = idea.boughtByClerkUserId;
    } else {
      actorId = event.actorId;
      if (event.kind === "unbought" && idea.boughtAt !== undefined) return [];
      if (event.kind === "left" && givers.some((g) => g.clerkUserId === actorId)) return [];
    }

    const message = buildGiftPushMessage({
      kind: event.kind,
      actorName: (event.kind === "left" ? event.name : givers.find((g) => g.clerkUserId === actorId)?.name) ?? null,
      personId: person._id,
      personName: person.name,
      dateId: idea.importantDateId ?? null,
      parts: idea.parts ?? null,
      alone: givers.length === 1,
      toBuyAgain: event.kind === "left" && event.wasBuyer && idea.boughtAt === undefined,
    });

    const out = [];
    for (const { clerkUserId } of givers) {
      if (clerkUserId === actorId || !(await personHasAccess(ctx, person, clerkUserId))) continue;
      if (await isMuted(ctx, clerkUserId, person._id)) continue;
      const settings = await ctx.db
        .query("userSettings")
        .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
        .unique();
      if (settings?.giftUpdates === false) continue;
      out.push({ clerkUserId: clerkUserId as string, message });
    }
    return out;
  },
});

