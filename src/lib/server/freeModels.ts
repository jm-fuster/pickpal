import type { GoogleLanguageModelOptions } from "@ai-sdk/google";

/**
 * Los modelos de la versión gratuita, en el orden en que se prueban.
 *
 * Medido el 23-dic-2026 en la capa gratuita, con el prompt y el schema reales
 * y sin reintentos. `gemini-3.6-flash`, el único hasta entonces, tardaba
 * 12–79 s, y no por razonar: con `low` y cero tokens de razonamiento pasaban
 * 22–43 s hasta el primer byte y solo 5–6 s escribiendo. Era cola de Google.
 *   4-helium (low)        9/12, 4,5–6,6 s   <- primero (los fallos: dos por
 *                         límite del día y uno colgado 20 s)
 *   4-helium (medium)     2/2, 12–13 s, sin ideas claramente mejores
 *   3.5-flash-lite (low)  4/5, 4–9 s        <- segundo: ideas algo más planas,
 *                         y una tanda salió sin tildes
 *   3.6-flash             13/16, 12–79 s    <- último: lento, pero contesta
 *   3.7 y 3.8-flash       «high demand» o más de 55 s
 *   4-carbon, 4-neon      no están en la capa gratuita
 *
 * Por qué varios y no uno: Google corta la capa gratuita a 20 peticiones AL
 * DÍA por modelo y para todo el proyecto (visto en Helium y en 3.6 Flash: el
 * 429 dice «requests per day limit exceeded, limit: 20»), y cada modelo tiene
 * su propia cuenta. Los fallos por saturación llegan en 1–3 s, así que pasar
 * al siguiente sale más rápido que reintentar. Medir también gasta esas 20:
 * con una clave de otro proyecto, o no el día que haga falta.
 *
 * Los alias flotantes (`gemini-flash-latest`) no se usan: un cambio de modelo
 * por debajo puede romper la salida estructurada sin avisar.
 */
export const FREE_MODELS: readonly FreeModel[] = [
  // El doble de lo que tardan: si no han contestado, están en cola.
  { id: "gemini-4-helium", timeoutMs: 12_000, maxRetries: 0 },
  { id: "gemini-3.5-flash-lite", timeoutMs: 12_000, maxRetries: 0 },
  // El último no se corta y sí reintenta: no queda otro al que pasar.
  { id: "gemini-3.6-flash", maxRetries: 2 },
];

export type FreeModel = { id: string; timeoutMs?: number; maxRetries: number };

/** `low` en todos: razonar más alarga la espera y no mejora la tanda. */
export const FREE_MODEL_OPTIONS = {
  google: { thinkingConfig: { thinkingLevel: "low" } } satisfies GoogleLanguageModelOptions,
};

/**
 * Llama a `run` con cada modelo hasta que uno conteste. Pasa al siguiente ante
 * cualquier fallo (saturación, límite, tiempo agotado o una respuesta que no
 * cumple el schema) y, si fallan todos, lanza el error del último.
 */
export async function withFreeModels<T>(
  run: (model: FreeModel, abortSignal: AbortSignal | undefined) => Promise<T>,
  models: readonly FreeModel[] = FREE_MODELS,
): Promise<T> {
  let lastError: unknown = new Error("Sin modelos que probar.");
  for (const model of models) {
    const startedAt = Date.now();
    const elapsed = () => `${((Date.now() - startedAt) / 1000).toFixed(1)} s`;
    try {
      const result = await run(
        model,
        model.timeoutMs === undefined ? undefined : AbortSignal.timeout(model.timeoutMs),
      );
      // Sin datos de la ficha: solo qué modelo y cuánto, para ver si se degrada.
      console.info(`[recommendations] ${model.id}: ${elapsed()}`);
      return result;
    } catch (err) {
      lastError = err;
      console.warn(
        `[recommendations] ${model.id} falló en ${elapsed()}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }
  throw lastError;
}
