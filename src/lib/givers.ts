/**
 * Quién regala una idea de la ficha, en palabras (21-dic-2026). El servidor da
 * nombres de pila sin ids (`giftView` en convex/ideaMarks.ts); `null` es
 * alguien cuya cuenta no tiene nombre.
 */
export type Givers = { givenBy: "me" | "other" | null; otherGivers: ReadonlyArray<string | null> };

const LIST = new Intl.ListFormat("es", { type: "conjunction" });

/** «Ana», «Ana y Luis», «Ana y otra persona», con `last` al final («Ana y tú»). */
export function joinNames(names: ReadonlyArray<string | null>, last?: string): string {
  const named = names.filter((n): n is string => n !== null);
  const unnamed = names.length - named.length;
  return LIST.format([
    ...named,
    ...(unnamed === 1 ? ["otra persona"] : unnamed > 1 ? [`otras ${unnamed} personas`] : []),
    ...(last ? [last] : []),
  ]);
}

/** La línea de la hoja: «Lo regalas tú», «Lo regaláis Ana y tú», «Lo regala Ana» o «Lo regalan Ana y Luis». */
export function giversLine({ givenBy, otherGivers }: Givers): string | null {
  if (givenBy === null) return null;
  if (givenBy === "me") {
    return otherGivers.length === 0 ? "Lo regalas tú" : `Lo regaláis ${joinNames(otherGivers, "tú")}`;
  }
  return `${otherGivers.length > 1 ? "Lo regalan" : "Lo regala"} ${joinNames(otherGivers)}`;
}

/** La marca sobre la foto, más corta: «Con Ana», «Con Ana y 1 más», «Lo regalan Ana y 2 más». */
export function giversPill(givers: Givers): string | null {
  const { givenBy, otherGivers } = givers;
  const first = otherGivers.find((n) => n !== null) ?? "otra persona";
  if (givenBy === "me" && otherGivers.length > 0) {
    return otherGivers.length === 1 ? `Con ${first}` : `Con ${first} y ${otherGivers.length - 1} más`;
  }
  if (givenBy === "other" && otherGivers.length > 2) return `Lo regalan ${first} y ${otherGivers.length - 1} más`;
  return giversLine(givers);
}

/** «Lo has comprado tú», «Lo ha comprado Ana» o, si lo regalas sin nadie más, «Comprado». */
export function buyerLine(
  { otherGivers, boughtBy, buyerName }: Givers & { boughtBy: "me" | "other" | null; buyerName: string | null },
): string {
  if (otherGivers.length === 0 || boughtBy === null) return "Comprado";
  return boughtBy === "me" ? "Lo has comprado tú" : `Lo ha comprado ${buyerName ?? "otra persona"}`;
}

/**
 * Cómo queda la idea para ti al quitar tu marca, para enseñarlo antes de que
 * conteste el servidor: la misma cuenta que `removeGiver` y `giftView`.
 */
export function joinPartsAfterLeaving(parts: number | null, others: number): number {
  const left = Math.max(others, (parts ?? others + 1) - 1);
  return Math.max(left, others + 1);
}
