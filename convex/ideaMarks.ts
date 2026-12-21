import { MutationCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";

/**
 * Cuántas marcas de «Lo regalo yo» en ideas se leen de una vez. Nadie piensa
 * 200 regalos a la vez; el tope está para que una consulta no crezca sin fin.
 */
export const MAX_IDEA_MARKS_READ = 200;

/** Lo que deja una idea sin marca: quién la regala, si ya la compró y entre cuántos. */
export const NO_MARK = {
  giverClerkUserId: undefined,
  giverName: undefined,
  boughtAt: undefined,
  parts: undefined,
};

/**
 * Quita las marcas de «Lo regalo yo» que `clerkUserId` puso en ideas de la
 * ficha `personId`, o en todas si no se da. Lo usan irse de una ficha
 * compartida (`personShares.leave`) y borrar la cuenta: sin esto, los demás
 * seguirían viendo «Lo regala Ana» de alguien que ya no está.
 */
export async function clearIdeaMarks(
  ctx: MutationCtx,
  clerkUserId: string,
  personId?: Id<"people">,
) {
  const marked = await ctx.db
    .query("savedIdeas")
    .withIndex("by_giver", (q) => q.eq("giverClerkUserId", clerkUserId))
    // Muy por encima de lo que nadie marca: aquí hay que quitarlas todas.
    .take(1000);
  for (const idea of marked) {
    if (personId !== undefined && idea.personId !== personId) continue;
    await ctx.db.patch(idea._id, NO_MARK);
  }
}

/**
 * Quién va a regalar una idea, visto por `clerkUserId`, sin enseñar ids.
 * `bought` y `parts` solo salen en la tuya: si otra persona ya ha comprado la
 * suya o la divide, no se dice.
 */
export function givenByFor(idea: Doc<"savedIdeas">, clerkUserId: string) {
  if (idea.giverClerkUserId === undefined) return { givenBy: null, giverName: null, bought: false, parts: null };
  if (idea.giverClerkUserId === clerkUserId) {
    return {
      givenBy: "me" as const,
      giverName: null,
      bought: idea.boughtAt !== undefined,
      parts: idea.parts ?? null,
    };
  }
  return { givenBy: "other" as const, giverName: idea.giverName ?? null, bought: false, parts: null };
}
