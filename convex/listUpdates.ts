import { v } from "convex/values";
import { internalMutation, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { personHasAccess } from "./personShares";

/**
 * «Cuando alguien apunta algo en su lista» (8-dic-2026, ClickUp
 * 1amubx2crkp). Como mucho una vez al día, con el cron de los recordatorios:
 * cuántas cosas nuevas ha apuntado cada persona que te comparte su lista. Solo
 * la cifra, nunca los títulos: el correo pasa por Resend, como las otras
 * cifras de las listas (decisión 18 de docs/encargo-lista.md).
 *
 * «Nuevo» es lo apuntado después de `listShares.notifiedUpTo` (o de que se
 * concediera el acceso) que sigue en la lista cuando sale el correo: lo
 * apuntado y borrado el mismo día no avisa.
 */

export type ListUpdate = {
  shareId: Id<"listShares">;
  ownerName: string;
  /** Lista que el dueño lleva para otra persona: el correo no dice para quién. */
  managed: boolean;
  /** Ficha del lector a la que asoció la lista, si aún tiene acceso a ella. */
  personId?: Id<"people">;
  count: number;
  /** `_creationTime` del elemento más reciente contado. */
  upTo: number;
};

// Lecturas acotadas: corre dentro de la misma consulta que los recordatorios
// de fechas (`findEventsForUser`), y unas cuantas cuentas que le compartieran
// listas llenas a alguien podían hacerla pasar del tope de lecturas y dejarle
// sin ningún aviso, también los de sus fechas.
const MAX_SHARES_READ = 100;
const MAX_ITEMS_PER_LIST = 100;

/** El nombre que elige cada uno en Clerk va al asunto del correo: en una línea. */
export function oneLineName(name: string | undefined): string {
  return name?.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim() || "Alguien";
}

/**
 * `muted`: las fichas que el lector tiene silenciadas (convex/hiddenPeople.ts).
 * De una lista guardada en una de ellas no se avisa, y lo nuevo se queda sin
 * contar: si vuelve a mostrarla, sale en el siguiente aviso.
 */
export async function listUpdatesFor(
  ctx: QueryCtx,
  clerkUserId: string,
  muted: ReadonlySet<Id<"people">>,
): Promise<ListUpdate[]> {
  const shares = await ctx.db
    .query("listShares")
    .withIndex("by_reader", (q) => q.eq("readerClerkUserId", clerkUserId))
    .take(MAX_SHARES_READ);
  const out: ListUpdate[] = [];
  for (const share of shares) {
    if (share.hidden === true || share.ownerClerkUserId === clerkUserId) continue;
    if (share.personId && muted.has(share.personId)) continue;
    const since = share.notifiedUpTo ?? share._creationTime;
    const fresh = await ctx.db
      .query("listItems")
      .withIndex("by_owner_and_list", (q) =>
        q
          .eq("ownerClerkUserId", share.ownerClerkUserId)
          .eq("managedListId", share.managedListId)
          .gt("_creationTime", since),
      )
      .take(MAX_ITEMS_PER_LIST);
    if (fresh.length === 0) continue;
    let personId: Id<"people"> | undefined;
    if (share.personId) {
      const person = await ctx.db.get(share.personId);
      if (await personHasAccess(ctx, person, clerkUserId)) personId = share.personId;
    }
    out.push({
      shareId: share._id,
      ownerName: oneLineName(share.ownerName),
      managed: share.managedListId !== undefined,
      ...(personId ? { personId } : {}),
      count: fresh.length,
      upTo: Math.max(...fresh.map((i) => i._creationTime)),
    });
  }
  return out;
}

/** Tras enviar el correo: lo contado deja de ser nuevo. */
export const markListUpdatesSent = internalMutation({
  args: {
    clerkUserId: v.string(),
    items: v.array(v.object({ shareId: v.id("listShares"), upTo: v.number() })),
  },
  handler: async (ctx, { clerkUserId, items }) => {
    for (const { shareId, upTo } of items) {
      const share = await ctx.db.get(shareId);
      if (!share || share.readerClerkUserId !== clerkUserId) continue;
      if ((share.notifiedUpTo ?? 0) >= upTo) continue;
      await ctx.db.patch(shareId, { notifiedUpTo: upTo });
    }
  },
});
