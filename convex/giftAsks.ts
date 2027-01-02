import { v, ConvexError } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireUser } from "./auth";
import { assertPersonAccess, peopleWithAccess } from "./personShares";
import { mutedPeople } from "./hiddenPeople";
import { ideasGivenBy, MAX_IDEA_MARKS_READ } from "./ideaMarks";
import { isBirthEvent } from "./birth";
import { sameOccasion } from "./giftAskRules";

/**
 * «¿Qué le regalaste?» en la agenda (8-dic-2026). Pocos días después de una
 * fecha se pregunta qué se regaló, y la respuesta va al historial de regalos.
 * Ver docs/design-system.md · «¿Qué le regalaste?».
 *
 * La query no mira la hora: devuelve los candidatos con lo necesario para
 * decidir, y el cliente decide con `showsGiftAsk` (src/lib/giftAsk.ts), como
 * hace `birthOffers.pending`. Una query que dependiera de la hora se quedaría
 * vieja en la caché.
 *
 * En una ficha compartida la pregunta sale a todos los que la tienen. En
 * cuanto uno apunta el regalo, el historial (conjunto) ya lo tiene y deja de
 * salir para los demás. «Ahora no» es de cada uno.
 */

const SAVED_IDEAS_PER_ASK = 3;
/** Cuántas se leen por ocasión para elegir esas tres. */
const SAVED_IDEAS_READ = 50;

const certainty = (i: Doc<"savedIdeas">, given: ReadonlySet<Id<"savedIdeas">>) =>
  !given.has(i._id) ? 0 : i.boughtAt !== undefined ? 2 : 1;

export const pending = query({
  args: {},
  handler: async (ctx) => {
    const clerkUserId = await requireUser(ctx);
    const muted = await mutedPeople(ctx, clerkUserId);
    const people = (await peopleWithAccess(ctx, clerkUserId)).filter((p) => !muted.has(p._id));
    const given = new Set((await ideasGivenBy(ctx, clerkUserId, MAX_IDEA_MARKS_READ)).map((i) => i._id));
    const out = [];
    for (const person of people) {
      const dates = (
        await ctx.db
          .query("importantDates")
          .withIndex("by_person", (q) => q.eq("personId", person._id))
          .collect()
      ).filter((d) => !isBirthEvent(d));
      if (dates.length === 0) continue;

      const history = await ctx.db
        .query("giftHistory")
        .withIndex("by_person", (q) => q.eq("personId", person._id))
        .collect();

      for (const d of dates) {
        if (d.recurring === false && d.year === undefined) continue;
        const loggedYears = history
          .filter((h) => h.year !== undefined && sameOccasion(h.occasionLabel, d.label))
          .map((h) => h.year as number);
        const dismissedYears = (
          await ctx.db
            .query("giftAskDismissals")
            .withIndex("by_important_date_and_user", (q) =>
              q.eq("importantDateId", d._id).eq("clerkUserId", clerkUserId),
            )
            .collect()
        ).map((r) => r.year);
        const savedIdeas = (
          await ctx.db
            .query("savedIdeas")
            .withIndex("by_important_date", (q) => q.eq("importantDateId", d._id))
            .take(SAVED_IDEAS_READ)
        )
          // Lo que compraste, luego lo que dijiste que regalabas y luego el resto.
          .sort((a, b) => certainty(b, given) - certainty(a, given))
          .slice(0, SAVED_IDEAS_PER_ASK)
          .map((i) => ({ id: i._id, title: i.title }));
        out.push({
          importantDateId: d._id,
          label: d.label,
          month: d.month,
          day: d.day,
          year: d.year,
          recurring: d.recurring,
          createdAt: d._creationTime,
          personId: person._id,
          personName: person.name,
          avatarUrl: person.avatarUrl,
          loggedYears,
          dismissedYears,
          savedIdeas,
        });
      }
    }
    return out;
  },
});

/**
 * «Ahora no». Solo vale para la ocurrencia de este año o la del anterior (una
 * fecha de finales de diciembre se pregunta ya en enero): así nadie llena la
 * tabla con años sueltos, y no hace falta rate limit.
 */
export const dismiss = mutation({
  args: { importantDateId: v.id("importantDates"), year: v.number() },
  handler: async (ctx, { importantDateId, year }) => {
    const clerkUserId = await requireUser(ctx);
    const date = await ctx.db.get(importantDateId);
    if (!date) throw new ConvexError("Ocasión no encontrada.");
    await assertPersonAccess(ctx, date.personId, clerkUserId, "Ocasión no encontrada.");
    const thisYear = new Date().getUTCFullYear();
    if (!Number.isInteger(year) || year < thisYear - 1 || year > thisYear) {
      throw new ConvexError("Año inválido.");
    }
    const existing = await ctx.db
      .query("giftAskDismissals")
      .withIndex("by_important_date_and_user", (q) =>
        q.eq("importantDateId", importantDateId).eq("clerkUserId", clerkUserId),
      )
      .collect();
    if (existing.some((r) => r.year === year)) return;
    await ctx.db.insert("giftAskDismissals", { clerkUserId, importantDateId, year });
  },
});

/** Para `importantDates.remove` y `deletePersonCascade`. */
export async function deleteGiftAskDismissalsForDate(
  ctx: MutationCtx,
  importantDateId: Id<"importantDates">,
) {
  const rows = await ctx.db
    .query("giftAskDismissals")
    .withIndex("by_important_date_and_user", (q) => q.eq("importantDateId", importantDateId))
    .collect();
  for (const r of rows) await ctx.db.delete(r._id);
}

/** Para `account.deleteMyAccount`. */
export async function deleteGiftAskDismissalsForUser(ctx: MutationCtx, clerkUserId: string) {
  const rows = await ctx.db
    .query("giftAskDismissals")
    .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
    .collect();
  for (const r of rows) await ctx.db.delete(r._id);
}
