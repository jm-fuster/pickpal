import { v } from "convex/values";
import { query, QueryCtx } from "./_generated/server";
import { requireUser } from "./auth";

/**
 * Con quién compartes ya algo, para sugerirlo al compartir una ficha o una
 * lista. Solo devuelve cuentas cuyo email ya ves en otra pantalla:
 * - quien está contigo en una ficha (dueño o invitado; el diálogo de
 *   compartir ya enseña a todos);
 * - quien lee tus listas (las tuyas y las que llevas);
 * - quien te comparte su lista (sale en la tarjeta de lista recibida).
 *
 * Nunca los demás lectores de una lista ajena: ninguno sabe quién más la lee.
 * Las filas `hidden` de tus propios lectores (te han bloqueado) cuentan igual
 * que las demás, porque si faltaran aquí delatarían el bloqueo. Las de una
 * lista que te comparte alguien a quien bloqueaste, no: ese bloqueo es tuyo.
 *
 * Devuelve `clerkUserId`s; los nombres y emails viven en Clerk y los resuelve
 * `/api/share-contacts`.
 */

/** Las más recientes primero; con eso basta para un puñado de sugerencias. */
export const MAX_SHARE_CONTACTS = 30;
/** Tope de cada lectura: nadie llega a tanto, y la consulta queda acotada. */
const MAX_ROWS = 200;

type Seen = Map<string, number>;

function note(seen: Seen, clerkUserId: string, at: number) {
  const prev = seen.get(clerkUserId);
  if (prev === undefined || at > prev) seen.set(clerkUserId, at);
}

async function fromPeople(ctx: QueryCtx, me: string, seen: Seen) {
  // Fichas tuyas: sus invitados.
  const mine = await ctx.db
    .query("people")
    .withIndex("by_user", (q) => q.eq("clerkUserId", me))
    .take(MAX_ROWS);
  for (const person of mine) {
    const shares = await ctx.db
      .query("personShares")
      .withIndex("by_person", (q) => q.eq("personId", person._id))
      .take(MAX_ROWS);
    for (const s of shares) note(seen, s.clerkUserId, s._creationTime);
  }

  // Fichas que te comparten: su dueño y el resto de invitados.
  const received = await ctx.db
    .query("personShares")
    .withIndex("by_user", (q) => q.eq("clerkUserId", me))
    .take(MAX_ROWS);
  for (const mineShare of received) {
    const person = await ctx.db.get(mineShare.personId);
    if (!person) continue;
    note(seen, person.clerkUserId, mineShare._creationTime);
    const shares = await ctx.db
      .query("personShares")
      .withIndex("by_person", (q) => q.eq("personId", person._id))
      .take(MAX_ROWS);
    for (const s of shares) note(seen, s.clerkUserId, s._creationTime);
  }
}

async function fromLists(ctx: QueryCtx, me: string, seen: Seen) {
  const readers = await ctx.db
    .query("listShares")
    .withIndex("by_owner_list_reader", (q) => q.eq("ownerClerkUserId", me))
    .take(MAX_ROWS);
  for (const s of readers) note(seen, s.readerClerkUserId, s._creationTime);

  const owners = await ctx.db
    .query("listShares")
    .withIndex("by_reader", (q) => q.eq("readerClerkUserId", me))
    .take(MAX_ROWS);
  for (const s of owners) {
    if (s.hidden) continue;
    note(seen, s.ownerClerkUserId, s._creationTime);
  }
}

export async function shareContactsOf(ctx: QueryCtx, me: string): Promise<string[]> {
  const seen: Seen = new Map();
  await fromPeople(ctx, me, seen);
  await fromLists(ctx, me, seen);
  seen.delete(me);
  return [...seen.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SHARE_CONTACTS)
    .map(([id]) => id);
}

export const mine = query({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    return shareContactsOf(ctx, me);
  },
});
