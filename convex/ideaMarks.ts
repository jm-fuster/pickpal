import { MutationCtx, QueryCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { MAX_PARTS } from "./validators";

/**
 * Quién regala cada idea de una ficha: «Lo regalo yo» y «Me apunto»
 * (21-dic-2026). Una idea la pueden regalar varias personas, una fila de
 * `ideaGivers` por cada una, por orden de llegada. Lo del regalo (si está
 * comprado, por quién y entre cuántos se paga) va en la propia idea.
 *
 * Hasta ese día la regalaba una sola persona y su marca vivía en la idea
 * (`giverClerkUserId`, `giverName`). `giversOf` lee de los dos sitios y toda
 * mutation pasa la antigua a su fila con `settleLegacyMark`, igual que
 * `migrations:moveIdeaMarks`. Cuando esa migración haya corrido en producción
 * se retiran los dos campos, el índice `by_giver` y lo que lleva «legacy».
 */

/**
 * Cuántas marcas de «Lo regalo yo» en ideas se leen de una vez. Nadie piensa
 * 200 regalos a la vez; el tope está para que una consulta no crezca sin fin.
 */
export const MAX_IDEA_MARKS_READ = 200;

/** Lo que deja una idea que ya no regala nadie. */
const NO_GIFT = { boughtAt: undefined, boughtByClerkUserId: undefined, parts: undefined };
const NO_LEGACY = { giverClerkUserId: undefined, giverName: undefined };

type Giver = { clerkUserId: string; name?: string };

const giverRows = (ctx: QueryCtx, ideaId: Id<"savedIdeas">) =>
  ctx.db
    .query("ideaGivers")
    .withIndex("by_idea", (q) => q.eq("ideaId", ideaId))
    .collect();

/** Quienes regalan una idea, por orden de llegada. */
export async function giversOf(ctx: QueryCtx, idea: Doc<"savedIdeas">): Promise<Giver[]> {
  const rows = (await giverRows(ctx, idea._id)).map(({ clerkUserId, name }) => ({ clerkUserId, name }));
  const legacy = idea.giverClerkUserId;
  if (legacy === undefined || rows.some((r) => r.clerkUserId === legacy)) return rows;
  return [{ clerkUserId: legacy, name: idea.giverName }, ...rows];
}

/** Quién la compró. En una marca antigua no se apuntaba: solo podía ser quien la regalaba. */
const buyerOf = (idea: Doc<"savedIdeas">) =>
  idea.boughtAt === undefined ? undefined : (idea.boughtByClerkUserId ?? idea.giverClerkUserId);

/** Pasa la marca antigua a su fila. Devuelve si había algo que pasar. */
export async function settleLegacyMark(ctx: MutationCtx, idea: Doc<"savedIdeas">): Promise<boolean> {
  const { giverClerkUserId: clerkUserId, giverName: name } = idea;
  if (clerkUserId === undefined) return false;
  if (!(await giverRows(ctx, idea._id)).some((r) => r.clerkUserId === clerkUserId)) {
    await ctx.db.insert("ideaGivers", { ideaId: idea._id, personId: idea.personId, clerkUserId, name });
  }
  await ctx.db.patch(idea._id, { ...NO_LEGACY, boughtByClerkUserId: buyerOf(idea) });
  return true;
}

/** Entre cuántos queda al apuntarse una persona más a un regalo de `givers`. */
const partsWithOneMore = (parts: number | undefined, givers: number) => Math.max(parts ?? 1, givers + 1);

/**
 * Apunta a alguien. Entra en una parte libre si la había («Entre 3» y solo
 * erais uno) y, si no, hay una parte más. `full` si ya no caben.
 */
export async function addGiver(
  ctx: MutationCtx,
  idea: Doc<"savedIdeas">,
  clerkUserId: string,
  name: string | undefined,
): Promise<"added" | "already" | "full"> {
  const givers = await giversOf(ctx, idea);
  if (givers.some((g) => g.clerkUserId === clerkUserId)) return "already";
  if (givers.length >= MAX_PARTS) return "full";
  await settleLegacyMark(ctx, idea);
  await ctx.db.insert("ideaGivers", { ideaId: idea._id, personId: idea.personId, clerkUserId, name });
  if (givers.length > 0) {
    await ctx.db.patch(idea._id, { parts: partsWithOneMore(idea.parts, givers.length) });
  }
  return "added";
}

/**
 * Quita a alguien; los demás siguen, con una parte menos: mejor que les salga
 * de más que de menos. Si era quien lo compró, deja de constar como comprado.
 */
export async function removeGiver(ctx: MutationCtx, idea: Doc<"savedIdeas">, clerkUserId: string) {
  const givers = await giversOf(ctx, idea);
  if (!givers.some((g) => g.clerkUserId === clerkUserId)) return;
  const buyer = buyerOf(idea);
  await settleLegacyMark(ctx, idea);
  for (const row of await giverRows(ctx, idea._id)) {
    if (row.clerkUserId === clerkUserId) await ctx.db.delete(row._id);
  }
  const left = givers.length - 1;
  if (left === 0) {
    await ctx.db.patch(idea._id, NO_GIFT);
    return;
  }
  const parts = Math.max(left, (idea.parts ?? givers.length) - 1);
  await ctx.db.patch(idea._id, {
    parts: parts >= 2 ? parts : undefined,
    ...(buyer === clerkUserId ? { boughtAt: undefined, boughtByClerkUserId: undefined } : {}),
  });
}

/** Las filas de una idea que se borra (`deleteSavedIdea`). */
export async function deleteIdeaGivers(ctx: MutationCtx, ideaId: Id<"savedIdeas">) {
  for (const row of await giverRows(ctx, ideaId)) await ctx.db.delete(row._id);
}

/** Las ideas que regala `clerkUserId`, en todas las fichas o en una. */
export async function ideasGivenBy(
  ctx: QueryCtx,
  clerkUserId: string,
  limit: number,
  personId?: Id<"people">,
): Promise<Doc<"savedIdeas">[]> {
  const rows = await ctx.db
    .query("ideaGivers")
    .withIndex("by_user_person", (q) =>
      personId === undefined
        ? q.eq("clerkUserId", clerkUserId)
        : q.eq("clerkUserId", clerkUserId).eq("personId", personId),
    )
    .order("desc")
    .take(limit);
  const legacy = await ctx.db
    .query("savedIdeas")
    .withIndex("by_giver", (q) => q.eq("giverClerkUserId", clerkUserId))
    .order("desc")
    .take(limit);
  const ideas = new Map<Id<"savedIdeas">, Doc<"savedIdeas">>();
  for (const row of rows) {
    const idea = await ctx.db.get(row.ideaId);
    if (idea) ideas.set(idea._id, idea);
  }
  for (const idea of legacy) {
    if (personId === undefined || idea.personId === personId) ideas.set(idea._id, idea);
  }
  return [...ideas.values()];
}

/**
 * Quita a `clerkUserId` de lo que regala en la ficha `personId`, o en todas si
 * no se da. Lo usan irse de una ficha compartida (`personShares.leave`) y
 * borrar la cuenta: sin esto, los demás seguirían viendo «Lo regala Ana» de
 * alguien que ya no está.
 */
export async function clearIdeaMarks(
  ctx: MutationCtx,
  clerkUserId: string,
  personId?: Id<"people">,
) {
  // Muy por encima de lo que nadie marca: aquí hay que quitarlas todas.
  for (const idea of await ideasGivenBy(ctx, clerkUserId, 1000, personId)) {
    await removeGiver(ctx, idea, clerkUserId);
  }
}

/**
 * La idea sin lo que no puede salir del servidor: los ids de quien la regala y
 * de quien la compró. Lo usan `getByPerson` y la exportación.
 */
export function withoutGiverFields(idea: Doc<"savedIdeas">) {
  const { giverClerkUserId, giverName, boughtAt, boughtByClerkUserId, parts, ...rest } = idea;
  void giverClerkUserId;
  void giverName;
  void boughtAt;
  void boughtByClerkUserId;
  void parts;
  return rest;
}

/**
 * Cómo va el regalo, visto por `clerkUserId`. Toda la ficha ve quién lo regala
 * (nombres de pila, nunca ids) y, si no participas, entre cuántos quedaría si
 * te apuntas (`joinParts`). Que esté comprado, por quién y entre cuántos se
 * paga lo saben solo quienes lo regalan.
 */
export async function giftView(ctx: QueryCtx, idea: Doc<"savedIdeas">, clerkUserId: string) {
  const givers = await giversOf(ctx, idea);
  const mine = givers.some((g) => g.clerkUserId === clerkUserId);
  const otherGivers = givers.filter((g) => g.clerkUserId !== clerkUserId).map((g) => g.name ?? null);
  if (!mine) {
    return {
      givenBy: givers.length > 0 ? ("other" as const) : null,
      otherGivers,
      bought: false,
      boughtBy: null,
      buyerName: null,
      parts: null,
      joinParts:
        givers.length > 0 && givers.length < MAX_PARTS ? partsWithOneMore(idea.parts, givers.length) : null,
    };
  }
  const buyer = buyerOf(idea);
  return {
    givenBy: "me" as const,
    otherGivers,
    bought: idea.boughtAt !== undefined,
    boughtBy: buyer === undefined ? null : buyer === clerkUserId ? ("me" as const) : ("other" as const),
    buyerName: buyer === clerkUserId ? null : (givers.find((g) => g.clerkUserId === buyer)?.name ?? null),
    parts: idea.parts ?? null,
    joinParts: null,
  };
}
