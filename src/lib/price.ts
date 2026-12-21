/**
 * El precio aproximado de un elemento de «Mi lista» (decisión 2 de
 * docs/encargo-lista.md, reabierta para el precio el 12-oct-2026). Solo euros,
 * guardado en céntimos como los presupuestos de las fichas. Es una pista para
 * quien regala, no una etiqueta de tienda: se enseña como «unos 40 €» y nunca
 * se ordena ni se filtra por él.
 */


/** Espejo de `validateListItemPrice` en convex/validators.ts: hasta 10.000 €. */
export const MAX_PRICE_CENTS = 1_000_000;

/**
 * Un precio en euros escrito a la española o a la inglesa, en céntimos:
 * «39.99», «39,99», «1.299,00», «1,299.00» y «1299». Con un solo separador,
 * es decimal si le siguen una o dos cifras y de millares si le siguen tres
 * («1.299» son 1299 €). Lo que no encaja, o se sale de 1 céntimo a 10.000 €,
 * es `undefined`.
 */
export function parsePriceCents(raw: string): number | undefined {
  const s = raw.replace(/\s/g, "").replace(/€$|^€/, "");
  if (s.length === 0 || s.length > 16 || !/^\d+(?:[.,]\d+)*$/.test(s)) return undefined;
  const at = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  let whole = s;
  let decimals = "";
  if (at !== -1) {
    const sep = s[at];
    const other = sep === "." ? "," : ".";
    const after = s.slice(at + 1);
    const before = s.slice(0, at);
    const mixed = s.includes(other);
    const once = !before.includes(sep);
    if (mixed || (once && after.length <= 2)) {
      // Decimal: lo de antes solo puede llevar el otro separador, de millares.
      if (!once || after.length > 2) return undefined;
      if (mixed && !new RegExp(String.raw`^\d{1,3}(?:[${other}]\d{3})+$`).test(before)) return undefined;
      whole = before.split(other).join("");
      decimals = after;
    } else {
      // De millares: grupos de tres cifras.
      if (!new RegExp(String.raw`^\d{1,3}(?:[${sep}]\d{3})+$`).test(s)) return undefined;
      whole = s.split(sep).join("");
    }
  }
  const cents = Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > MAX_PRICE_CENTS) return undefined;
  return cents;
}

/**
 * Lo que se escribe en «Precio aproximado», en céntimos (`parsePriceCents`,
 * la misma lectura que usa el botón «Apuntar en PickPal»). Vacío → `null`
 * (sin precio); lo que no se entiende → `"invalid"`.
 */
export function parsePriceInput(raw: string | undefined): number | null | "invalid" {
  const s = (raw ?? "").trim().replace(/s*eur(?:os)?$/i, "");
  if (s.length === 0) return null;
  return parsePriceCents(s) ?? "invalid";
}

// Un importe con su moneda al final de lo escrito: «25 €», «25€», «€25»,
// «25 euros», «unos 25 €», «(25 €)» o «- 25 €». Sin «€» o «euros» no se toca:
// «Zapatillas talla 43» o «iPhone 15» no llevan precio.
const TRAILING_PRICE =
  /[\s,;:–—-]*\(?\s*(?:(?:unos|aprox\.?|aproximadamente|sobre|~)\s*)?(?:€\s*(\d[\d.,]{0,12})|(\d[\d.,]{0,12})\s*(?:€|eur(?:os)?\b\.?))\s*\)?$/i;

/**
 * «Vela de higo 25 €» → «Vela de higo» y 2500 céntimos: lo que se escribe en
 * la línea de «Apuntar algo» puede llevar el precio al final. Si no hay un
 * importe con moneda, o quitarlo dejaría el título vacío, se queda como está.
 */
export function splitTrailingPrice(text: string): { title: string; priceCents?: number } {
  const match = TRAILING_PRICE.exec(text);
  if (!match) return { title: text };
  const cents = parsePriceCents(match[1] ?? match[2]);
  const title = text.slice(0, match.index).trim();
  if (cents === undefined || title.length === 0 || PRICE_CONTINUES.test(title)) return { title: text };
  return { title, priceCents: cents };
}

// Lo de antes del importe sigue siendo importe o rango: «1 299 €», «50-80 €»,
// «entre 20 y 30 €», «2x25 €». Partir ahí dejaba «Vela 1» a 299 € o
// «Auriculares 50» a 80 €; mejor no tocarlo y que el precio se ponga a mano.
const PRICE_CONTINUES = /\d(?:\s*[x×]|\s+(?:y|a|o|hasta))?$/i;

/** «40» o «39,99», para volver a ponerlo en el campo al editar. */
export function priceInputValue(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace(".", ",");
}

/** «40 €», «39,99 €», «1.299 €»: lo que costó de verdad (historial de regalos). */
export function formatPrice(cents: number): string {
  const euros = cents / 100;
  const text = euros.toLocaleString("es-ES", {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
    useGrouping: euros >= 1000,
  });
  return `${text} €`;
}

/**
 * Lo gastado en una persona según su historial: «312 € en 2026 · 540 € en
 * total». Solo cuentan las entradas con precio; sin ninguna, `null`. Si todo
 * es de este año, o nada lo es, sale una sola cifra.
 */
export function spendSummary(
  entries: ReadonlyArray<{ priceCents?: number; year?: number }>,
  thisYear: number = new Date().getFullYear(),
): string | null {
  let total = 0;
  let year = 0;
  let any = false;
  for (const e of entries) {
    if (e.priceCents === undefined) continue;
    any = true;
    total += e.priceCents;
    if (e.year === thisYear) year += e.priceCents;
  }
  if (!any) return null;
  if (year === total) return `${formatPrice(year)} en ${thisYear}`;
  if (year === 0) return `${formatPrice(total)} en total`;
  return `${formatPrice(year)} en ${thisYear} · ${formatPrice(total)} en total`;
}

/** «unos 40 €», «unos 39,99 €», «unos 1.299 €». */
export function formatApproxPrice(cents: number): string {
  const euros = cents / 100;
  const text = euros.toLocaleString("es-ES", {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
    useGrouping: euros >= 1000,
  });
  return `unos ${text} €`;
}

type Budget = { budgetMin?: number; budgetMax?: number };

const hasBudget = (b: Budget) => b.budgetMin !== undefined || b.budgetMax !== undefined;

/**
 * Con qué presupuesto compara la ficha la lista de quien te la compartió: el
 * de la ocasión que tienes abierta («para Cumpleaños»), desde el 12-dic-2026;
 * antes era el de la próxima fecha con presupuesto. `null` si no tiene. Se
 * calcula en el navegador: el presupuesto es de quien regala y nunca viaja a
 * la dueña.
 */
export function occasionBudget(
  occasion: (Budget & { label: string }) | null,
): { label: string; budget: Budget } | null {
  if (!occasion || !hasBudget(occasion)) return null;
  return { label: occasion.label, budget: { budgetMin: occasion.budgetMin, budgetMax: occasion.budgetMax } };
}

/**
 * ¿Cabe en lo que pensabas gastar? Sin presupuesto no se juzga (`false`):
 * la frase de la ficha solo sale cuando hay con qué comparar.
 */
export function fitsBudget(priceCents: number, budget: Budget): boolean {
  if (budget.budgetMin === undefined && budget.budgetMax === undefined) return false;
  if (budget.budgetMin !== undefined && priceCents < budget.budgetMin) return false;
  if (budget.budgetMax !== undefined && priceCents > budget.budgetMax) return false;
  return true;
}

/** «35 €» o «60–80 €», en euros redondeados: un rango de sugerencia o un total. */
export function formatPriceRange(minCents: number, maxCents: number): string {
  const euros = (cents: number) =>
    Math.round(cents / 100).toLocaleString("es-ES", { useGrouping: Math.round(cents / 100) >= 1000 });
  const min = euros(minCents);
  const max = euros(maxCents);
  return min === max ? `${min} €` : `${min}–${max} €`;
}

/** Entre cuántos se puede dividir un regalo. Espejo de convex/validators.ts. */
export const MAX_PARTS = 20;

type PriceRange = { minCents: number; maxCents: number };

/**
 * Tu parte de un regalo que se paga a medias, al céntimo: 100 € entre 3 son
 * 33,33 €. Sin dividir (`null`), el precio entero. Nunca baja de un céntimo,
 * que es lo mínimo que admite el historial.
 */
export function shareCents(cents: number, parts: number | null): number {
  return parts === null ? cents : Math.max(1, Math.round(cents / parts));
}

/**
 * Lo que ponéis entre los `givers` de la ficha, para el historial, que es de
 * todos: 90 € entre 3 con dos en PickPal son 60 €. Si estáis todos, el precio
 * entero, sin perder céntimos.
 */
export function givenCents(cents: number, parts: number | null, givers: number): number {
  return parts === null ? cents : Math.max(1, Math.round((cents * Math.min(givers, parts)) / parts));
}

/** Lo mismo con una horquilla: 40–60 € entre 2 son 20–30 €. */
export function sharePrice(price: PriceRange, parts: number | null): PriceRange {
  return { minCents: shareCents(price.minCents, parts), maxCents: shareCents(price.maxCents, parts) };
}

/**
 * Tu parte escrita: «unos 30 €» si el precio se puso a ojo, «17,50 €» si es
 * uno solo y «20–30 €» si era una horquilla.
 */
export function formatShare(price: PriceRange, parts: number, approx: boolean): string {
  const { minCents, maxCents } = sharePrice(price, parts);
  if (minCents !== maxCents) return formatPriceRange(minCents, maxCents);
  return approx ? formatApproxPrice(maxCents) : formatPrice(maxCents);
}

/**
 * Lo que suman los regalos que vas a hacer: el mínimo con el mínimo de cada
 * uno y el máximo con el máximo, así que con alguna sugerencia de horquilla
 * el total también lo es. Lo que no tiene precio no cuenta; sin ninguno,
 * `null`.
 */
export function sumPriceRanges(
  prices: ReadonlyArray<PriceRange | null>,
): PriceRange | null {
  let minCents = 0;
  let maxCents = 0;
  let any = false;
  for (const p of prices) {
    if (!p) continue;
    any = true;
    minCents += p.minCents;
    maxCents += p.maxCents;
  }
  return any ? { minCents, maxCents } : null;
}
