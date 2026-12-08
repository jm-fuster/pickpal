// El texto de un aviso en el móvil (convex/push.ts). Función pura, sin nada
// del servidor: la usan la action que envía y los tests.

type PushEvent = { personId: string; personName: string; label: string; daysUntil: number };

export type PushMessage = { title: string; body: string; url: string };

const when = (days: number) =>
  days === 0 ? "Hoy" : days === 1 ? "Mañana" : `En ${days} días`;

const firstName = (name: string) => name.trim().split(/\s+/)[0];

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}

/**
 * Un aviso por día como mucho. Con una fecha: «Cumpleaños de Marta» y «En 7
 * días · Toca para ver ideas», que abre sus ideas para esa ocasión. Con
 * varias: «3 fechas en los próximos días» y sus nombres, que abre la agenda.
 * La etiqueta es libre: si ya dice de quién es («Nacimiento de Leo»), el
 * nombre va entre paréntesis.
 */
export function buildPushMessage(events: PushEvent[]): PushMessage {
  if (events.length === 1) {
    const e = events[0];
    const name = firstName(e.personName);
    const title = /\sde\s/i.test(e.label) ? `${e.label} (${name})` : `${e.label} de ${name}`;
    return {
      title,
      body: `${when(e.daysUntil)} · Toca para ver ideas`,
      url: `/seres-queridos/${encodeURIComponent(e.personId)}/gifts?occasion=${encodeURIComponent(e.label)}`,
    };
  }
  const names = [...new Set(events.map((e) => firstName(e.personName)))];
  return {
    title: `${events.length} fechas en los próximos días`,
    body: `${joinNames(names)}.`,
    url: "/agenda",
  };
}
