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
  | { kind: "people"; count: number }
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
      : subject.kind === "people"
        ? `las fichas de ${subject.count} personas en PickPal, para que no les repitamos regalos`
        : subject.kind === "managed"
          ? `la lista de regalos de ${subject.forName} en PickPal`
          : "mi lista de regalos en PickPal";
  const pronoun = subject.kind === "people" ? "las" : "la";
  return `Quiero compartirte ${what}. Hazte una cuenta con este email (${email}) y te ${pronoun} comparto: ${url}`;
}

const fold = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * ¿Puede ser la ficha de la persona con la que compartes? Al compartir varias
 * fichas de golpe, la de tu hermano no debería ir a tu hermano: vería las
 * ideas que guardas para él. Compara las palabras del nombre (de 3 letras o
 * más) con las de lo que va antes de la @. Solo desmarca y avisa; quien
 * comparte decide.
 */
export function sameNameAsEmail(personName: string, email: string): boolean {
  const local = fold(email.split("@")[0] ?? "");
  const emailWords = new Set(local.split(/[^a-z]+/).filter((w) => w.length >= 3));
  if (emailWords.size === 0) return false;
  return fold(personName)
    .split(/[^a-z]+/)
    .some((w) => w.length >= 3 && emailWords.has(w));
}
