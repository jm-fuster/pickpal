import { v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireUser } from "./auth";
import { assertPersonAccess } from "./personShares";

/**
 * «Ocultar de Seres queridos» (1-ene-2027): la persona deja de salir en «Seres
 * queridos» y pasa a «N fichas ocultas», al final. No borra nada y se deshace.
 * Ver docs/design-system.md · «Ocultar de Seres queridos».
 *
 * Es de cada uno, no de la ficha: en una compartida, que un hermano la oculte
 * no se la quita a los demás. Por eso va en su tabla y no en `people`.
 *
 * `muted` lo elige quien oculta: con él, ningún aviso sobre esa persona (fechas
 * y novedades de su lista por correo y móvil, regalos a medias, «¿Qué le
 * regalaste?» y «Ya ha nacido»). Sin él, los avisos siguen como siempre.
 * Ocultar no quita el acceso: la ficha se abre igual por su dirección.
 */

async function hiddenRow(
  ctx: QueryCtx | MutationCtx,
  clerkUserId: string,
  personId: Id<"people">,
) {
  return await ctx.db
    .query("hiddenPeople")
    .withIndex("by_user_and_person", (q) =>
      q.eq("clerkUserId", clerkUserId).eq("personId", personId),
    )
    .unique();
}

/** Las fichas de las que `clerkUserId` no quiere ningún aviso. */
export async function mutedPeople(
  ctx: QueryCtx | MutationCtx,
  clerkUserId: string,
): Promise<Set<Id<"people">>> {
  const rows = await ctx.db
    .query("hiddenPeople")
    .withIndex("by_user_and_person", (q) => q.eq("clerkUserId", clerkUserId))
    .collect();
  return new Set(rows.filter((r) => r.muted).map((r) => r.personId));
}

/** ¿Ha silenciado `clerkUserId` los avisos de esta ficha? */
export async function isMuted(
  ctx: QueryCtx | MutationCtx,
  clerkUserId: string,
  personId: Id<"people">,
): Promise<boolean> {
  return (await hiddenRow(ctx, clerkUserId, personId))?.muted === true;
}

/** Las que has ocultado tú. Solo los ids: la ficha ya la da `people.getAll`. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const clerkUserId = await requireUser(ctx);
    const rows = await ctx.db
      .query("hiddenPeople")
      .withIndex("by_user_and_person", (q) => q.eq("clerkUserId", clerkUserId))
      .collect();
    return rows.map((r) => ({ personId: r.personId, muted: r.muted }));
  },
});

/**
 * Oculta una ficha que ves, tuya o compartida. Si ya lo estaba, cambia si sus
 * avisos están silenciados. Como mucho una fila por ficha con acceso, así que
 * no hace falta rate limit.
 */
export const hide = mutation({
  args: { personId: v.id("people"), muted: v.boolean() },
  handler: async (ctx, { personId, muted }) => {
    const clerkUserId = await requireUser(ctx);
    await assertPersonAccess(ctx, personId, clerkUserId);
    const existing = await hiddenRow(ctx, clerkUserId, personId);
    if (existing) await ctx.db.patch(existing._id, { muted });
    else await ctx.db.insert("hiddenPeople", { clerkUserId, personId, muted });
    return null;
  },
});

/**
 * Vuelve a la lista, con sus avisos. Solo toca la fila de quien llama, así que
 * no mira el acceso: repetirlo, o hacerlo con una ficha ajena, no hace nada.
 */
export const show = mutation({
  args: { personId: v.id("people") },
  handler: async (ctx, { personId }) => {
    const clerkUserId = await requireUser(ctx);
    await deleteHiddenPerson(ctx, clerkUserId, personId);
    return null;
  },
});

/** Para `show` y `personShares.leave`: si te la vuelven a compartir, sale. */
export async function deleteHiddenPerson(
  ctx: MutationCtx,
  clerkUserId: string,
  personId: Id<"people">,
) {
  const row = await hiddenRow(ctx, clerkUserId, personId);
  if (row) await ctx.db.delete(row._id);
}

/**
 * La ficha silenciada desaparece, pero la lista que guardaba sigue compartida:
 * lo apuntado mientras estaba callada se da por avisado, para que no llegue
 * todo de golpe al día siguiente.
 */
async function forgetMutedBacklog(ctx: MutationCtx, clerkUserId: string, personId: Id<"people">) {
  const shares = await ctx.db
    .query("listShares")
    .withIndex("by_person", (q) => q.eq("personId", personId))
    .collect();
  for (const s of shares) {
    if (s.readerClerkUserId === clerkUserId) await ctx.db.patch(s._id, { notifiedUpTo: Date.now() });
  }
}

/** Para `personShares.leave`. */
export async function deleteHiddenForLeave(ctx: MutationCtx, clerkUserId: string, personId: Id<"people">) {
  if (await isMuted(ctx, clerkUserId, personId)) await forgetMutedBacklog(ctx, clerkUserId, personId);
  await deleteHiddenPerson(ctx, clerkUserId, personId);
}

/** Para `deletePersonCascade`: las filas de todos los que la habían ocultado. */
export async function deleteHiddenForPerson(ctx: MutationCtx, personId: Id<"people">) {
  const rows = await ctx.db
    .query("hiddenPeople")
    .withIndex("by_person", (q) => q.eq("personId", personId))
    .collect();
  for (const r of rows) {
    if (r.muted) await forgetMutedBacklog(ctx, r.clerkUserId, personId);
    await ctx.db.delete(r._id);
  }
}

/** Para `account.deleteMyAccount`. */
export async function deleteHiddenForUser(ctx: MutationCtx, clerkUserId: string) {
  const rows = await ctx.db
    .query("hiddenPeople")
    .withIndex("by_user_and_person", (q) => q.eq("clerkUserId", clerkUserId))
    .collect();
  for (const r of rows) await ctx.db.delete(r._id);
}
