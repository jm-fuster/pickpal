// Cuándo sale en la agenda «¿Qué le regalaste?» (8-dic-2026; ver
// convex/giftAsks.ts). Funciones puras, sin nada del servidor de Convex: las
// usan la query y el cliente, para que la regla sea una sola.

/** Días después de la fecha en que empieza a salir: antes no se sabe si gustó. */
export const GIFT_ASK_FROM_DAYS = 3;
/** Último día en que sale. Después se va sola. */
export const GIFT_ASK_UNTIL_DAYS = 21;

const MS_PER_DAY = 86_400_000;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** «Cumpleaños» y «cumpleanos » son la misma ocasión. */
export function sameOccasion(a: string, b: string): boolean {
  return fold(a) === fold(b);
}

type DateLike = { month: number; day: number; year?: number; recurring?: boolean };

const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// 29-feb en año no bisiesto → 28-feb, como en src/lib/dates.ts.
function occurrenceIn(year: number, month: number, day: number): Date {
  if (month === 2 && day === 29 && !isLeapYear(year)) return new Date(year, 1, 28);
  return new Date(year, month - 1, day);
}

/**
 * La última vez que tocó la fecha, hoy incluido, y cuántos días hace. `null`
 * si nunca ha tocado (una fecha única aún por llegar, o sin año).
 */
export function lastOccurrence(
  d: DateLike,
  now: Date = new Date(),
): { year: number; date: Date; daysSince: number } | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let date: Date;
  if (d.recurring === false) {
    if (d.year === undefined) return null;
    date = occurrenceIn(d.year, d.month, d.day);
  } else {
    date = occurrenceIn(today.getFullYear(), d.month, d.day);
    if (date.getTime() > today.getTime()) date = occurrenceIn(today.getFullYear() - 1, d.month, d.day);
  }
  const daysSince = Math.round((today.getTime() - date.getTime()) / MS_PER_DAY);
  if (daysSince < 0) return null;
  return { year: date.getFullYear(), date, daysSince };
}

export type GiftAskCandidate = DateLike & {
  /** `_creationTime` del evento: no se pregunta por una fecha apuntada después de pasar. */
  createdAt: number;
  loggedYears: number[];
  dismissedYears: number[];
};

/**
 * El año por el que hay que preguntar, o `null` si hoy no toca: entre 3 y 21
 * días después de la fecha, apuntada antes de que pasara, sin regalo en el
 * historial para esa ocasión y ese año, y sin «Ahora no».
 */
export function giftAskYear(c: GiftAskCandidate, now: Date = new Date()): number | null {
  const last = lastOccurrence(c, now);
  if (!last) return null;
  if (last.daysSince < GIFT_ASK_FROM_DAYS || last.daysSince > GIFT_ASK_UNTIL_DAYS) return null;
  if (c.createdAt >= last.date.getTime()) return null;
  if (c.loggedYears.includes(last.year) || c.dismissedYears.includes(last.year)) return null;
  return last.year;
}
