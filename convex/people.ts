import { v } from "convex/values";
import { mutation, query, MutationCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { requireUser } from "./auth";
import { validatePersonInput } from "./validators";
import { checkAndIncrement } from "./rateLimit";
import { deleteSavedIdea } from "./ideaPhotos";
import { deleteGiftAskDismissalsForDate } from "./giftAsks";
import { deleteHiddenForPerson } from "./hiddenPeople";
import {
  asSeenBy,
  assertIsOwner,
  assertPersonAccess,
  deleteSharesForPerson,
  personHasAccess,
  shareOf,
} from "./personShares";

export const CREATE_PERSON_DAILY_LIMIT = 50;

/** Los textos opcionales de la ficha que se pueden vaciar al editar. */
const CLEARABLE_PERSON_FIELDS = ["notes", "shoeSize", "clothingSize", "allergies", "dislikes"] as const;

/**
 * Borra todos los recursos anidados de una persona (fechas, historial,
 * recomendaciones, ideas guardadas, a quién se le había compartido y quién la
 * había ocultado) y después la propia persona. Compartido entre `people.remove` y
 * `account.deleteMyAccount` para que ningún camino de borrado deje filas
 * huérfanas.
 */
export async function deletePersonCascade(
  ctx: MutationCtx,
  personId: Id<"people">,
) {
  const dates = await ctx.db
    .query("importantDates")
    .withIndex("by_person", (q) => q.eq("personId", personId))
    .collect();
  for (const d of dates) {
    await deleteGiftAskDismissalsForDate(ctx, d._id);
    await ctx.db.delete(d._id);
  }

  const history = await ctx.db
    .query("giftHistory")
    .withIndex("by_person", (q) => q.eq("personId", personId))
    .collect();
  for (const h of history) await ctx.db.delete(h._id);

  const recs = await ctx.db
    .query("recommendations")
    .withIndex("by_person", (q) => q.eq("personId", personId))
    .collect();
  for (const r of recs) await ctx.db.delete(r._id);

  const saved = await ctx.db
    .query("savedIdeas")
    .withIndex("by_person", (q) => q.eq("personId", personId))
    .collect();
  for (const s of saved) await deleteSavedIdea(ctx, s);

  await deleteSharesForPerson(ctx, personId);
  await deleteHiddenForPerson(ctx, personId);

  await ctx.db.delete(personId);
}

export const getAll = query({
  args: {},
  handler: async (ctx) => {
    const clerkUserId = await requireUser(ctx);
    const owned = await ctx.db
      .query("people")
      .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
      .collect();

    // + las que otros han compartido contigo: sin esto, un invitado no tiene
    // forma de encontrar la ficha salvo que le pasen el id a mano.
    const shares = await ctx.db
      .query("personShares")
      .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
      .collect();
    // Cada una con la relación del invitado, no la del dueño (`asSeenBy`).
    const shared = (
      await Promise.all(
        shares.map(async (s) => {
          const person = await ctx.db.get(s.personId);
          return person ? asSeenBy(person, s) : null;
        }),
      )
    ).filter((p): p is NonNullable<typeof p> => p !== null);

    return [...owned, ...shared];
  },
});

export const getById = query({
  args: { id: v.id("people") },
  handler: async (ctx, { id }) => {
    const clerkUserId = await requireUser(ctx);
    const person = await ctx.db.get(id);
    if (!person || !(await personHasAccess(ctx, person, clerkUserId))) {
      return null;
    }
    // También la lee la ruta de ideas: el prompt lleva la relación de quien pide.
    if (person.clerkUserId === clerkUserId) return person;
    return asSeenBy(person, await shareOf(ctx, id, clerkUserId));
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    relationship: v.string(),
    interests: v.array(v.string()),
    favoriteBrands: v.optional(v.array(v.string())),
    notes: v.optional(v.string()),
    shoeSize: v.optional(v.string()),
    clothingSize: v.optional(v.string()),
    allergies: v.optional(v.string()),
    dislikes: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const clerkUserId = await requireUser(ctx);
    validatePersonInput(args);
    await checkAndIncrement(
      ctx,
      clerkUserId,
      "create_person",
      CREATE_PERSON_DAILY_LIMIT,
    );
    return await ctx.db.insert("people", { ...args, clerkUserId });
  },
});

export const update = mutation({
  args: {
    id: v.id("people"),
    name: v.optional(v.string()),
    relationship: v.optional(v.string()),
    interests: v.optional(v.array(v.string())),
    favoriteBrands: v.optional(v.array(v.string())),
    notes: v.optional(v.string()),
    shoeSize: v.optional(v.string()),
    clothingSize: v.optional(v.string()),
    allergies: v.optional(v.string()),
    dislikes: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
  },
  handler: async (ctx, { id, ...patch }) => {
    const clerkUserId = await requireUser(ctx);
    // Editar la ficha es de todos con acceso, no solo de quien la creó: es
    // precisamente lo que hace útil compartirla (tres hermanos mantienen una
    // sola ficha de sus padres).
    const person = await assertPersonAccess(ctx, id, clerkUserId);
    // La relación es de cada uno (12-dic-2026): la de un invitado va a su
    // fila de `personShares` y no cambia la que ven los demás.
    if (person.clerkUserId !== clerkUserId && patch.relationship !== undefined) {
      validatePersonInput({ relationship: patch.relationship });
      const share = await shareOf(ctx, id, clerkUserId);
      if (share) await ctx.db.patch(share._id, { relationship: patch.relationship });
      delete patch.relationship;
    }
    // Solo el parche, no el documento fusionado. Las comprobaciones de
    // `validatePersonInput` son campo a campo e independientes entre sí, así
    // que revalidar lo ya guardado no protege de nada: lo único que consigue
    // es que una regla nueva y más estricta convierta una ficha antigua en
    // ineditable, aunque la edición no toque ese campo (pasó a punto de
    // ocurrir con `AVATAR_FORBIDDEN`). Si alguna vez una regla necesita mirar
    // dos campos a la vez, esa sí tendrá que leer `existing`.
    // Un texto en blanco es «bórralo». El cliente no puede mandar `undefined`:
    // el de Convex quita esas claves antes de enviar, y vaciar un campo no
    // llegaba nunca (la ficha decía «Guardado» y el dato seguía, también en el
    // prompt de la IA). Una clave con `undefined` en `db.patch` borra el campo.
    for (const key of CLEARABLE_PERSON_FIELDS) {
      if (patch[key]?.trim() === "") patch[key] = undefined;
    }
    validatePersonInput(patch);
    await ctx.db.patch(id, patch);
  },
});

export const remove = mutation({
  args: { id: v.id("people") },
  handler: async (ctx, { id }) => {
    const clerkUserId = await requireUser(ctx);
    // Deliberadamente NO usa assertPersonAccess: borrar la ficha para todos
    // sigue siendo solo de quien la creó (decisión 1 de docs/dudas.md). Un
    // invitado que quiera dejar de verla usa `personShares.leave`.
    assertIsOwner(await ctx.db.get(id), clerkUserId);
    await deletePersonCascade(ctx, id);
  },
});
