/** Alguien con quien ya compartes algo (`/api/share-contacts`). */
export type ShareContact = { email: string; name: string | null };

export type ShareSuggestion = ShareContact & { label: string; initial: string };

/** Pocas, para que quepan en una línea o dos del móvil. */
export const MAX_SUGGESTIONS = 4;

function firstWord(contact: ShareContact): string {
  const first = contact.name?.trim().split(/\s+/)[0];
  return first || contact.email.split("@")[0];
}

/**
 * Las que se enseñan: sin quien ya tiene acceso, en el orden que llegan (las
 * más recientes primero). Cada una con su nombre de pila; si dos se llaman
 * igual, con el nombre completo, y si aun así chocan, con el email.
 */
export function pickSuggestions(
  contacts: ShareContact[],
  exclude: Iterable<string | null | undefined>,
  max: number = MAX_SUGGESTIONS,
): ShareSuggestion[] {
  const skip = new Set([...exclude].filter((e): e is string => !!e).map((e) => e.toLowerCase()));
  const shown = contacts.filter((c) => !skip.has(c.email.toLowerCase())).slice(0, max);
  const count = (labels: string[], l: string) => labels.filter((x) => x === l).length;

  const short = shown.map(firstWord);
  const full = shown.map((c, i) => (count(short, short[i]) > 1 ? c.name?.trim() || c.email : short[i]));
  return shown.map((c, i) => {
    const label = count(full, full[i]) > 1 ? c.email : full[i];
    return { ...c, label, initial: label.charAt(0).toLocaleUpperCase("es") };
  });
}

export type InviteSubject =
  | { kind: "person"; personName: string }
  | { kind: "list" }
  | { kind: "managed"; forName: string };

/**
 * Lo que manda quien comparte, desde su móvil, a alguien que aún no tiene
 * PickPal. PickPal no lo envía ni guarda ese email: solo prepara el texto.
 */
export function invitationText(subject: InviteSubject, email: string, url: string): string {
  const what =
    subject.kind === "person"
      ? `la ficha de ${subject.personName} en PickPal, para que no le repitamos regalos`
      : subject.kind === "managed"
        ? `la lista de regalos de ${subject.forName} en PickPal`
        : "mi lista de regalos en PickPal";
  return `Quiero compartirte ${what}. Hazte una cuenta con este email (${email}) y te la comparto: ${url}`;
}
