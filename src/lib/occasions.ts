import { computeDaysUntil } from "./dates";

/**
 * La pestaña «Regalos» de la ficha va por ocasiones (12-dic-2026,
 * docs/design-system.md · «Ficha: una ocasión cada vez»). Arriba, un chip por
 * ocasión; debajo, todo lo de la elegida. Aquí, qué chips salen, en qué orden
 * y cuál se elige al entrar.
 */

export type OccasionEvent<Id extends string = string> = {
  _id: Id;
  label: string;
  month: number;
  day: number;
  year?: number;
  recurring?: boolean;
};

/** `"none"` es «Sin ocasión»: lo que no apunta a ningún evento de la ficha. */
export type OccasionKey<Id extends string = string> = Id | "none";

export type OccasionChip<E extends OccasionEvent> =
  | { key: E["_id"]; kind: "event"; event: E; days: number; count: number }
  | { key: E["_id"]; kind: "past"; event: E; count: number }
  | { key: "none"; kind: "none"; count: number };

/** Lo único que cuenta de una idea o de una marca: a qué ocasión apunta. */
export type Pointer<Id extends string = string> = { occasionId?: Id | null };

/** Fecha real de un evento único, para ordenar los que ya pasaron. */
const onceTime = (event: OccasionEvent) => new Date(event.year ?? 0, event.month - 1, event.day).getTime();

/**
 * Los chips, en este orden:
 * 1. Las ocasiones que vienen, tengan algo o no (así se puede apuntar una idea
 *    para Navidad desde el principio), de la más cercana a la más lejana;
 *    empates por nombre.
 * 2. Los eventos únicos que ya pasaron, solo si aún tienen algo, del más
 *    reciente al más antiguo. Desaparecen al mover o quitar lo que tenían.
 * 3. «Sin ocasión», solo si tiene algo. Una idea que apunta a un evento que ya
 *    no está en la ficha cuenta aquí.
 */
export function occasionChips<E extends OccasionEvent>(
  events: readonly E[],
  pointers: ReadonlyArray<Pointer<E["_id"]>>,
  from: Date = new Date(),
): OccasionChip<E>[] {
  const known = new Set<string>(events.map((e) => e._id));
  const counts = new Map<string, number>();
  let none = 0;
  for (const p of pointers) {
    const id = p.occasionId ?? undefined;
    if (id !== undefined && known.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
    else none += 1;
  }

  const upcoming: Extract<OccasionChip<E>, { kind: "event" }>[] = [];
  const past: Extract<OccasionChip<E>, { kind: "past" }>[] = [];
  for (const event of events) {
    const count = counts.get(event._id) ?? 0;
    const days = computeDaysUntil(event, from);
    if (days !== null) upcoming.push({ key: event._id, kind: "event", event, days, count });
    else if (count > 0) past.push({ key: event._id, kind: "past", event, count });
  }
  upcoming.sort((a, b) => a.days - b.days || a.event.label.localeCompare(b.event.label, "es"));
  past.sort((a, b) => onceTime(b.event) - onceTime(a.event));

  const chips: OccasionChip<E>[] = [...upcoming, ...past];
  if (none > 0) chips.push({ key: "none", kind: "none", count: none });
  return chips;
}

/**
 * El chip elegido: el que se pidió si sigue existiendo (al borrar su ocasión
 * desaparece) y, si no, la ocasión que viene antes; sin ninguna por delante, el
 * primer chip. `null` sin chips.
 */
export function selectedChip<E extends OccasionEvent>(
  chips: readonly OccasionChip<E>[],
  wanted: OccasionKey<E["_id"]> | null,
): OccasionChip<E> | null {
  return chips.find((c) => c.key === wanted) ?? chips[0] ?? null;
}

type HistoryLike = { giftName: string; occasionLabel: string; year?: number; _creationTime: number };

const norm = (s: string) => s.trim().toLocaleLowerCase("es");

/**
 * Lo último que le regalaste en esa ocasión, para tenerlo delante al decidir:
 * «Navidad 2025: pañuelo de seda». El historial guarda la ocasión como texto,
 * así que se busca por nombre, sin mayúsculas. Gana el año más reciente; sin
 * año, la entrada más nueva, y las que no tienen año van detrás de las que sí.
 */
export function lastGiftFor<H extends HistoryLike>(label: string, history: readonly H[]): H | null {
  const key = norm(label);
  let best: H | null = null;
  for (const h of history) {
    if (norm(h.occasionLabel) !== key) continue;
    if (
      !best ||
      (h.year ?? -Infinity) > (best.year ?? -Infinity) ||
      ((h.year ?? -Infinity) === (best.year ?? -Infinity) && h._creationTime > best._creationTime)
    ) {
      best = h;
    }
  }
  return best;
}
