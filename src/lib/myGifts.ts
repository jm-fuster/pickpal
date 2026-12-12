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
  reason: "got" | null;
  priceCents: number | null;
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
  source: string | null;
};

export type GiftRow<C extends ClaimGift = ClaimGift, I extends IdeaGift = IdeaGift> = {
  key: string;
  title: string;
  who: string;
  personId: string | null;
  importantDateId: string | null;
  occasionLabel: string | null;
  price: { minCents: number; maxCents: number } | null;
  /** Precio que puso alguien a ojo («unos 40 €»), no una horquilla de la IA. */
  approx: boolean;
  removed: boolean;
  reason: "got" | null;
} & ({ kind: "claim"; claim: C } | { kind: "idea"; idea: I });

/** Por persona y luego por título, como estaba la lista de marcas. */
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
      price: c.priceCents !== null ? { minCents: c.priceCents, maxCents: c.priceCents } : null,
      approx: true,
      removed: c.removed,
      reason: c.reason,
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
          ? { minCents: i.priceMinCents, maxCents: i.priceMaxCents }
          : null,
      approx: i.source === "own",
      removed: false,
      reason: null,
    })),
  ];
  return rows.sort((a, b) => a.who.localeCompare(b.who, "es") || a.title.localeCompare(b.title, "es"));
}

/**
 * Las ocasiones para las que ya tienes algo pensado, como `personId|dateId`:
 * en la fila de «Seres queridos», «Decidido» sale si su próxima fecha está
 * aquí. Lo que ya no está en su lista no cuenta.
 */
export function decidedOccasions(rows: ReadonlyArray<Pick<GiftRow, "personId" | "importantDateId" | "removed">>) {
  const keys = new Set<string>();
  for (const r of rows) {
    if (!r.removed && r.personId && r.importantDateId) keys.add(`${r.personId}|${r.importantDateId}`);
  }
  return keys;
}
