import { APICallError, NoObjectGeneratedError, type LanguageModelUsage } from "ai";
import type { OwnKeyReservation } from "../../../convex/aiKeys";
import { costMicros, findModel } from "../../../convex/aiModels";

// Lo que cuenta para los topes de la clave de IA propia después de generar
// (`/api/recommendations`). Va aparte de la route para poder probarlo.

/**
 * Coste real de una generación con clave propia, en millonésimas de dólar.
 * Sin datos de uso (algún error del proveedor no los trae) se cobra la reserva
 * entera: para un tope, mejor de más que de menos. El razonamiento va en
 * `outputTokens`; se compara con el desglose por si un proveedor no lo suma.
 */
export function usageCostMicros(
  provider: string,
  model: string,
  usage: LanguageModelUsage | undefined,
  reservedMicros: number,
): number {
  const info = findModel(provider, model);
  if (!info || !usage || typeof usage.inputTokens !== "number") return reservedMicros;
  const details = usage.outputTokenDetails;
  const output = Math.max(
    usage.outputTokens ?? 0,
    (details?.textTokens ?? 0) + (details?.reasoningTokens ?? 0),
  );
  return costMicros(info, usage.inputTokens, output);
}

/**
 * Lo que cuenta para los topes cuando la generación con clave propia falla.
 * Un JSON que no valida trae el `usage` y se cobra lo que diga. Un rechazo de
 * la API con código (clave mala, sin saldo, 429, 5xx) no llegó a generar y no
 * se cobra. Cualquier otra cosa (un corte, un timeout, un error sin código)
 * pudo llegar después de que el proveedor generara y cobrara, y no lo sabemos:
 * se queda la reserva entera. Para un tope, mejor de más que de menos.
 */
export function failedSpendMicros(err: unknown, ownKey: OwnKeyReservation): number {
  if (NoObjectGeneratedError.isInstance(err)) {
    return usageCostMicros(ownKey.provider, ownKey.model, err.usage, ownKey.reservedMicros);
  }
  if (APICallError.isInstance(err) && typeof err.statusCode === "number" && err.statusCode >= 400) {
    return 0;
  }
  return ownKey.reservedMicros;
}
