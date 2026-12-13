/**
 * Los chips de presupuesto del generador (13-dic-2026): un tope rápido para
 * la ocasión elegida sin salir a la ficha. El alta corta crea el cumpleaños
 * sin presupuesto, y sin él el modelo recibe «sin límite definido».
 *
 * `max` en céntimos, como `importantDates.budgetMax`; `null` es «Sin límite»,
 * que deja la ocasión sin presupuesto.
 */
export const BUDGET_CHIPS = [
  { label: "Hasta 20 €", max: 2000 },
  { label: "Hasta 50 €", max: 5000 },
  { label: "Hasta 100 €", max: 10000 },
  { label: "Sin límite", max: null },
] as const;

export type BudgetChipMax = (typeof BUDGET_CHIPS)[number]["max"];

/**
 * El chip que corresponde al presupuesto de una ocasión, o `undefined` si ese
 * presupuesto no cabe en un chip (tiene mínimo, o un tope que no es 20, 50 ni
 * 100 €). En ese caso no salen chips: se puso en la ficha, con el deslizador,
 * y ahí es donde se cambia.
 */
export function budgetChipFor(min?: number | null, max?: number | null): BudgetChipMax | undefined {
  if (min != null) return undefined;
  if (max == null) return null;
  return BUDGET_CHIPS.find((c) => c.max === max)?.max;
}
