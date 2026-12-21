import { sharePrice } from "./price";

/**
 * «Lo que vas a regalar» junta dos cosas que viven en tablas distintas: lo que
 * marcaste de las listas que te comparten (`lists.myGifts`) y las ideas de tus
 * fichas que marcaste con «Lo regalo yo» (`savedIdeas.myGifts`). Aquí se
 * ponen en una sola forma, con su precio como horquilla en céntimos.
 */

export type ClaimGift = {
  claimId: string;
  title: string;
  removed: boolean;
  bought: boolean;
  reason: "got" | null;
  priceCents: number | null;
  parts: number | null;
  personId: string | null;
  personName: string | null;
  forName: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  importantDateId: string | null;
  occasionLabel: string | null;
};

export type IdeaGift = {
  ideaId: string;
  title: string;
  personId: string;
  personName: string;
  importantDateId: string | null;
  occasionLabel: string | null;
  priceMinCents: number | null;
  priceMaxCents: number | null;
  parts: number | null;
  source: string | null;
  giftType: string | null;
  bought: boolean;
};

export type GiftRow<C extends ClaimGift = ClaimGift, I extends IdeaGift = IdeaGift> = {
  key: string;
  title: string;
  who: string;
  personId: string | null;
  importantDateId: string | null;
  occasionLabel: string | null;
  /** Lo que pones tú: si se paga entre varios, tu parte. */
  price: { minCents: number; maxCents: number } | null;
  parts: number | null;
  /** Precio que puso alguien a ojo («unos 40 €»), no una horquilla de la IA. */
  approx: boolean;
  removed: boolean;
  reason: "got" | null;
  bought: boolean;
  /** Falta comprarlo. Nunca en el tiempo juntos, que no se compra. */
  toBuy: boolean;
} & ({ kind: "claim"; claim: C } | { kind: "idea"; idea: I });

/** Lo comprado al final; por lo demás, por persona y luego por título. */
export function mergeGifts<C extends ClaimGift, I extends IdeaGift>(
  claims: readonly C[],
  ideas: readonly I[],
): GiftRow<C, I>[] {
  const rows: GiftRow<C, I>[] = [
    ...claims.map((c) => ({
      kind: "claim" as const,
      claim: c,
      key: c.claimId,
      title: c.title,
      who: c.personName ?? c.forName ?? c.ownerName ?? c.ownerEmail ?? "Alguien",
      personId: c.personId,
      importantDateId: c.importantDateId,
      occasionLabel: c.occasionLabel,
      price: c.priceCents !== null ? sharePrice({ minCents: c.priceCents, maxCents: c.priceCents }, c.parts) : null,
      parts: c.parts,
      approx: true,
      removed: c.removed,
      reason: c.reason,
      bought: c.bought,
      toBuy: !c.bought,
    })),
    ...ideas.map((i) => ({
      kind: "idea" as const,
      idea: i,
      key: i.ideaId,
      title: i.title,
      who: i.personName,
      personId: i.personId,
      importantDateId: i.importantDateId,
      occasionLabel: i.occasionLabel,
      price:
        i.priceMinCents !== null && i.priceMaxCents !== null
          ? sharePrice({ minCents: i.priceMinCents, maxCents: i.priceMaxCents }, i.parts)
          : null,
      parts: i.parts,
      approx: i.source === "own",
      removed: false,
      reason: null,
      bought: i.bought,
      toBuy: !i.bought && i.giftType !== "tiempo-juntos",
    })),
  ];
  return rows.sort(
    (a, b) =>
      Number(a.bought) - Number(b.bought) ||
      a.who.localeCompare(b.who, "es") ||
      a.title.localeCompare(b.title, "es"),
  );
}

/** Cómo vas con el regalo de una ocasión: elegido, o elegido y sin nada por comprar. */
export type OccasionGift = "decided" | "bought";

/**
 * Las ocasiones para las que ya tienes algo pensado, por `personId|dateId`: lo
 * que dice la fila de «Seres queridos». «Comprado» pide algo comprado y nada
 * pendiente: con dos regalos y uno sin comprar sigue «Decidido». Lo que ya no
 * está en su lista no cuenta.
 */
export function occasionGifts(
  rows: ReadonlyArray<Pick<GiftRow, "personId" | "importantDateId" | "removed" | "bought" | "toBuy">>,
) {
  const groups = new Map<string, { bought: boolean; toBuy: boolean }>();
  for (const r of rows) {
    if (r.removed || !r.personId || !r.importantDateId) continue;
    const key = `${r.personId}|${r.importantDateId}`;
    const g = groups.get(key);
    groups.set(key, { bought: r.bought || (g?.bought ?? false), toBuy: r.toBuy || (g?.toBuy ?? false) });
  }
  return new Map<string, OccasionGift>(
    [...groups].map(([key, g]) => [key, g.bought && !g.toBuy ? "bought" : "decided"]),
  );
}
