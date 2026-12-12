import { computeDaysUntil } from "./dates";

/**
 * El orden de las ideas dentro de una ocasión y la lista de destinos de «Mover
 * a otra ocasión» (docs/encargo-ocasiones.md, decisiones 7–11). Los chips de
 * ocasión de la ficha están en `occasions.ts` desde el 12-dic-2026. Una
 * ocasión es un evento de la ficha; la idea apunta a él por `importantDateId`
 * y, sin evento, está en «Sin ocasión».
 */

export type EventLike<Id extends string = string> = {
  _id: Id;
  label: string;
  month: number;
  day: number;
  year?: number;
  recurring?: boolean;
};

export type IdeaLike<DateId extends string = string> = {
  _creationTime: number;
  importantDateId?: DateId;
  /** `"own"` en las que apuntaste tú; sin el campo, una sugerencia guardada. */
  source?: "own";
};

/**
 * Orden dentro de una ocasión: primero las tuyas y después las sugerencias,
 * de más a menos segura (lo de su lista va aparte, antes que todo); dentro de
 * cada origen, la más nueva primero.
 */
export function byOriginThenNewest(a: IdeaLike, b: IdeaLike): number {
  const rank = (i: IdeaLike) => (i.source === "own" ? 0 : 1);
  return rank(a) - rank(b) || b._creationTime - a._creationTime;
}

const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «25 dic»; los eventos únicos llevan el año: «26 sep 2026». */
export function formatEventDate(event: Pick<EventLike, "month" | "day" | "year" | "recurring">): string {
  const base = `${event.day} ${MONTHS_SHORT[event.month - 1]}`;
  return event.recurring === false && event.year !== undefined ? `${base} ${event.year}` : base;
}

/** Los eventos que aún van a llegar, del más cercano al más lejano; empates por nombre. */
function upcoming<E extends EventLike>(events: readonly E[], from: Date): E[] {
  return events
    .map((event) => ({ event, days: computeDaysUntil(event, from) }))
    .filter((e): e is { event: E; days: number } => e.days !== null)
    .sort((a, b) => a.days - b.days || a.event.label.localeCompare(b.event.label, "es"))
    .map((e) => e.event);
}

export type MoveDestination<E> = { kind: "event"; event: E } | { kind: "none" };

/**
 * Destinos de «Mover a otra ocasión»: los eventos que aún van a llegar, en el
 * orden de la tarjeta, y «Sin ocasión». Nunca el sitio donde ya está la idea,
 * ni los eventos únicos que ya pasaron (decidido el 10-oct-2026).
 */
export function moveDestinations<E extends EventLike>(
  events: readonly E[],
  current: E["_id"] | undefined,
  from: Date = new Date(),
): MoveDestination<E>[] {
  const list: MoveDestination<E>[] = upcoming(events, from)
    .filter((e) => e._id !== current)
    .map((event) => ({ kind: "event", event }));
  const inKnownEvent = current !== undefined && events.some((e) => e._id === current);
  if (inKnownEvent) list.push({ kind: "none" });
  return list;
}
