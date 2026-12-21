// El texto de un aviso en el móvil (convex/push.ts). Función pura, sin nada
// del servidor: la usan la action que envía y los tests.

type PushEvent = {
  personId: string;
  personName: string;
  label: string;
  daysUntil: number;
  dateId: string;
  /** Ver `EventToNotify`: 0, ya los tiene; ausente, no ha elegido ninguno. */
  giftsToBuy?: number;
};

export type PushMessage = { title: string; body: string; url: string };

/** Lo nuevo en una lista que te comparten (convex/listUpdates.ts). */
type PushList = { ownerName: string; count: number; personId?: string };

const things = (n: number) => (n === 1 ? "1 cosa" : `${n} cosas`);

const when = (days: number) =>
  days === 0 ? "Hoy" : days === 1 ? "Mañana" : `En ${days} días`;

/** Cómo va el regalo de una ocasión, para el móvil y el correo. Sin decir cuál es. */
export function giftStatusText(giftsToBuy: number): string {
  if (giftsToBuy === 0) return "Ya tienes el regalo";
  return giftsToBuy === 1 ? "Te falta comprar el regalo" : `Te falta comprar ${giftsToBuy} regalos`;
}

/** La ficha abierta en esa ocasión (`OCCASION_PARAM` en src/lib/options.ts). */
export const occasionPath = (e: { personId: string; dateId: string }) =>
  `/seres-queridos/${encodeURIComponent(e.personId)}?ocasion=${encodeURIComponent(e.dateId)}`;

/** Las ideas de la IA para esa ocasión. */
export const ideasPath = (e: { personId: string; label: string }) =>
  `/seres-queridos/${encodeURIComponent(e.personId)}/gifts?occasion=${encodeURIComponent(e.label)}`;

const firstName = (name: string) => name.trim().split(/\s+/)[0];

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}

export type GiftPush = {
  kind: "joined" | "bought" | "unbought" | "left";
  /** `null`: su cuenta no tiene nombre o ya no existe. */
  actorName: string | null;
  personId: string;
  personName: string;
  dateId: string | null;
  parts: number | null;
  /** Solo queda quien recibe el aviso. */
  alone: boolean;
  /** Se ha ido quien lo había comprado. */
  toBuyAgain: boolean;
};

/**
 * Lo que pasa con un regalo que haces con más gente (convex/giftPush.ts). Dice
 * para quién y quién, nunca qué regalo es.
 */
export function buildGiftPushMessage(g: GiftPush): PushMessage {
  const who = g.actorName ?? "Alguien";
  const split = g.parts === null ? "" : ` · Entre ${g.parts}`;
  const body = {
    joined: `${who} se ha apuntado${split}`,
    bought: `${who} ya lo ha comprado`,
    unbought: `${who} dice que aún no está comprado`,
    left: `${who} ya no participa${g.toBuyAgain ? " · Falta comprarlo" : g.alone && g.parts === null ? " · Lo regalas tú" : split}`,
  }[g.kind];
  return {
    title: `Regalo para ${firstName(g.personName)}`,
    body,
    url: g.dateId
      ? occasionPath({ personId: g.personId, dateId: g.dateId })
      : `/seres-queridos/${encodeURIComponent(g.personId)}`,
  };
}

/**
 * Un aviso por día como mucho. Con una fecha: «Cumpleaños de Marta» y «En 7
 * días · Toca para ver ideas», que abre sus ideas para esa ocasión; si ya hay
 * regalo elegido dice cómo va y abre la ficha. Con varias: «3 fechas en los
 * próximos días», sus nombres y lo que falta por comprar, y abre «Seres queridos».
 * La etiqueta es libre: si ya dice de quién es («Nacimiento de Leo»), el
 * nombre va entre paréntesis.
 */
export function buildPushMessage(events: PushEvent[], lists: PushList[] = []): PushMessage {
  const withLists = (m: PushMessage): PushMessage =>
    lists.length === 0
      ? m
      : { ...m, body: `${m.body} · Novedades en ${lists.length === 1 ? "1 lista" : `${lists.length} listas`}` };
  if (events.length === 0) {
    if (lists.length === 1) {
      const l = lists[0];
      return {
        title: `${firstName(l.ownerName)} ha apuntado ${things(l.count)}`,
        body: "Toca para ver su lista",
        url: l.personId ? `/seres-queridos/${encodeURIComponent(l.personId)}#lista` : "/mi-lista",
      };
    }
    return {
      title: `Novedades en ${lists.length} listas`,
      body: `${joinNames([...new Set(lists.map((l) => firstName(l.ownerName)))])}.`,
      url: "/mi-lista",
    };
  }
  if (events.length === 1) {
    const e = events[0];
    const name = firstName(e.personName);
    const title = /\sde\s/i.test(e.label) ? `${e.label} (${name})` : `${e.label} de ${name}`;
    return withLists({
      title,
      body: `${when(e.daysUntil)} · ${e.giftsToBuy === undefined ? "Toca para ver ideas" : giftStatusText(e.giftsToBuy)}`,
      url: e.giftsToBuy === undefined ? ideasPath(e) : occasionPath(e),
    });
  }
  const toBuy = events.reduce((n, e) => n + (e.giftsToBuy ?? 0), 0);
  const names = [...new Set(events.map((e) => firstName(e.personName)))];
  return withLists({
    title: `${events.length} fechas en los próximos días`,
    body: `${joinNames(names)}.${toBuy > 0 ? ` Te falta comprar ${toBuy === 1 ? "1 regalo" : `${toBuy} regalos`}` : ""}`,
    url: "/seres-queridos",
  });
}
