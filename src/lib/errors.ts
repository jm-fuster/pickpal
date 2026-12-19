import { ConvexError } from "convex/values";

/**
 * Extrae el mensaje apto para el usuario de un error de Convex.
 *
 * Solo los `ConvexError` lanzados a propósito en `convex/**` llevan un mensaje
 * en español pensado para mostrarse en un toast (`err.data`). Cualquier otro
 * error (errores internos, redactados por Convex en prod, fallos de red) se
 * sustituye por el fallback: nunca se renderiza `err.message` crudo.
 */
export function userErrorMessage(
  err: unknown,
  fallback = "No se pudo guardar. Inténtalo de nuevo.",
) {
  return err instanceof ConvexError && typeof err.data === "string"
    ? err.data
    : fallback;
}

/** Mensajes de fallo del proveedor de IA. Todos afirman que no se ha gastado
 *  cuota porque la route hace `refund` antes de responder (ver §4 de
 *  `docs/security.md`): al llegar al catch no se ha persistido ninguna idea. */
const PROVIDER_MESSAGES = {
  overloaded:
    "La IA está saturada ahora mismo — no se ha consumido cuota. Inténtalo en unos minutos.",
  quotaDaily:
    "La cuota diaria de la IA se ha agotado — no se ha consumido cuota. Vuelve a intentarlo mañana.",
  quotaRate:
    "Demasiadas peticiones seguidas — no se ha consumido cuota. Espera un minuto y vuelve a intentarlo.",
  quotaUnknown:
    "La IA ha alcanzado su límite de uso — no se ha consumido cuota. Inténtalo más tarde.",
  generic:
    "No hemos podido generar ideas en este momento — no se ha consumido cuota. Inténtalo de nuevo.",
} as const;

export type ProviderFailure = {
  status: number;
  error: string;
  /** Para logs: distingue los 429 entre sí sin volver a mirar el cuerpo. */
  kind: keyof typeof PROVIDER_MESSAGES | "ownKeyRejected" | "ownKeyForbidden" | "ownKeyNoCredit";
};

/** Lo que hace falta del proveedor para hablar de la clave propia. */
type OwnKeyProvider = { label: string; keyConsole: string };

/**
 * Con clave propia, el «no se ha consumido cuota» no vale tal cual: la unidad
 * del día se devuelve igual, pero una respuesta que no valida sí la ha cobrado
 * el proveedor. Estos mensajes hablan del límite diario, no del dinero.
 */
const OWN_KEY_MESSAGES = {
  overloaded:
    "La IA está saturada ahora mismo — no ha contado para tu límite diario. Inténtalo en unos minutos.",
  quotaRate:
    "Demasiadas peticiones seguidas — no ha contado para tu límite diario. Espera un minuto y vuelve a intentarlo.",
  quotaDaily:
    "Tu clave ha llegado al límite diario de su proveedor — no ha contado para tu límite diario. Vuelve a intentarlo mañana.",
  generic:
    "No hemos podido generar ideas en este momento — no ha contado para tu límite diario. Inténtalo de nuevo.",
} as const;

function classifyOwnKeyError(
  statusCode: unknown,
  bodies: string,
  provider: OwnKeyProvider,
): ProviderFailure {
  // Sin saldo: OpenAI responde 429 `insufficient_quota` y Anthropic 400
  // «credit balance is too low». No se busca «billing»: el 429 corriente de
  // Google dice «check your plan and billing details» también en una ráfaga.
  if (
    statusCode === 402 ||
    bodies.includes("insufficient_quota") ||
    bodies.includes("credit balance")
  ) {
    return {
      status: 402,
      error: `Tu cuenta de ${provider.label} no tiene saldo o ha llegado a su límite de gasto. Revísalo en ${provider.keyConsole}.`,
      kind: "ownKeyNoCredit",
    };
  }
  if (statusCode === 401 || bodies.includes("api_key_invalid") || bodies.includes("invalid x-api-key") || bodies.includes("incorrect api key")) {
    return {
      status: 400,
      error: `${provider.keyConsole} ha rechazado tu clave (caducada o revocada). Cámbiala en Ajustes.`,
      kind: "ownKeyRejected",
    };
  }
  // 403 con una clave buena: el modelo no está en su plan, la organización
  // pide verificación, la región... Cambiar la clave no lo arregla.
  if (statusCode === 403) {
    return {
      status: 400,
      error: `Tu cuenta de ${provider.label} no tiene acceso a este modelo. Prueba con otro en Ajustes o revisa los permisos en ${provider.keyConsole}.`,
      kind: "ownKeyForbidden",
    };
  }
  if (statusCode === 503 || statusCode === 529) {
    return { status: 503, error: OWN_KEY_MESSAGES.overloaded, kind: "overloaded" };
  }
  if (statusCode === 429) {
    return bodies.includes("perday") || bodies.includes("per day")
      ? { status: 429, error: OWN_KEY_MESSAGES.quotaDaily, kind: "quotaDaily" }
      : { status: 429, error: OWN_KEY_MESSAGES.quotaRate, kind: "quotaRate" };
  }
  return { status: 500, error: OWN_KEY_MESSAGES.generic, kind: "generic" };
}

const readProp = (value: unknown, key: string): unknown =>
  value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)[key]
    : undefined;

/**
 * Traduce un fallo del proveedor de IA en status HTTP + mensaje para el usuario,
 * sin filtrar detalles internos (§5 de `docs/security.md`).
 *
 * El caso que motiva la clasificación es el `429`: agotar la cuota **diaria** del
 * proyecto de Google no se arregla reintentando, así que un "inténtalo de nuevo"
 * genérico manda al usuario a reintentar hasta el reset (medianoche del
 * Pacífico). El cuerpo de un 429 de Gemini trae un `quotaId` del estilo
 * `GenerateRequestsPerDayPerProjectPerModel-FreeTier` (o su variante
 * `...PerMinute...`), que es lo que se busca aquí. Si no se puede determinar
 * cuál de los dos es, se degrada a un mensaje que **no promete ningún plazo**:
 * preferible a prometer el equivocado.
 */
export function classifyProviderError(err: unknown, ownKeyProvider?: OwnKeyProvider): ProviderFailure {
  // `AI_RetryError` envuelve la causa real en `lastError`.
  const lastError = readProp(err, "lastError");
  const statusCode =
    readProp(err, "statusCode") ?? readProp(lastError, "statusCode");

  if (ownKeyProvider) {
    const allBodies = [readProp(err, "responseBody"), readProp(lastError, "responseBody")]
      .filter((b): b is string => typeof b === "string")
      .join(" ")
      .toLowerCase();
    return classifyOwnKeyError(statusCode, allBodies, ownKeyProvider);
  }

  if (statusCode === 503) {
    return { status: 503, error: PROVIDER_MESSAGES.overloaded, kind: "overloaded" };
  }
  // Cualquier otra cosa (timeout, JSON inválido, "response did not match
  // schema", bloqueo de seguridad de Gemini) no es un problema de cuota.
  if (statusCode !== 429) {
    return { status: 500, error: PROVIDER_MESSAGES.generic, kind: "generic" };
  }

  const bodies = [readProp(err, "responseBody"), readProp(lastError, "responseBody")]
    .filter((b): b is string => typeof b === "string")
    .join(" ")
    .toLowerCase();

  if (bodies.includes("perday") || bodies.includes("per day")) {
    return { status: 429, error: PROVIDER_MESSAGES.quotaDaily, kind: "quotaDaily" };
  }
  if (bodies.includes("perminute") || bodies.includes("per minute")) {
    return { status: 429, error: PROVIDER_MESSAGES.quotaRate, kind: "quotaRate" };
  }
  return { status: 429, error: PROVIDER_MESSAGES.quotaUnknown, kind: "quotaUnknown" };
}
