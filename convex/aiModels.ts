// Catálogo de proveedores y modelos para la clave de IA propia (19-dic-2026).
// Módulo puro: lo importan Convex (validar y estimar el gasto) y Next (la
// route y Ajustes). Sin imports de servidor.
//
// Los precios son los de la tarifa estándar publicada por cada proveedor, en
// dólares por millón de tokens, consultados en la fecha de `PRICES_CHECKED`.
// Sirven para ESTIMAR el gasto y aplicar los topes de PickPal; no son la
// factura. Si un proveedor cambia el precio, se cambia aquí. Un modelo nuevo
// solo entra después de probarlo con el schema de las ideas (ver
// docs/ia-regalos.md, «Clave propia»).

export const PRICES_CHECKED = "2026-12-22";

export type AiProviderId = "anthropic" | "openai" | "google";

export type AiModel = {
  id: string;
  label: string;
  /** Una línea para Ajustes. */
  hint: string;
  /** USD por millón de tokens de entrada. */
  inputPerMTok: number;
  /** USD por millón de tokens de salida (el razonamiento se cobra como salida). */
  outputPerMTok: number;
};

export type AiProvider = {
  id: AiProviderId;
  label: string;
  /** Dónde se saca la clave de API (no vale la suscripción del chat). */
  keyUrl: string;
  keyConsole: string;
  /** Página oficial de la que salen los precios de sus modelos. */
  pricesUrl: string;
  models: readonly AiModel[];
};

// Precios contrastados el 22-dic-2026 con la página de cada proveedor
// (`pricesUrl`), tarifa estándar, sin caché ni lotes. Que coincidan entre
// proveedores no es un error de copia: Haiku 5.5 y GPT-6 Luna cuestan los dos
// 0,10/0,50; Sonnet 5.5 y GPT-6.2 Sol, 2/10; Gemini 4 Hydrogen, 1,50/7,50, lo
// mismo que 3.6 Flash desde el 1-ene-2027.
export const AI_PROVIDERS: readonly AiProvider[] = [
  {
    id: "google",
    label: "Gemini (Google)",
    keyUrl: "https://aistudio.google.com/app/apikey",
    keyConsole: "Google AI Studio",
    pricesUrl: "https://aistudio.google.com/docs/pricing",
    models: [
      {
        id: "gemini-3.6-flash",
        label: "Gemini 3.6 Flash",
        hint: "El de la versión gratuita. Rápido.",
        // 0,75/3,75 hasta el 31-dic-2026; 1,50/7,50 desde el 1-ene-2027. Se
        // pone ya el nuevo: para un tope, mejor estimar de más unos días.
        inputPerMTok: 1.5,
        outputPerMTok: 7.5,
      },
      {
        id: "gemini-4-hydrogen",
        label: "Gemini 4 Hydrogen",
        // Tarifa estándar, sin cambio anunciado.
        hint: "Ideas algo más pegadas a la ficha. Más lento.",
        inputPerMTok: 1.5,
        outputPerMTok: 7.5,
      },
    ],
  },
  {
    id: "anthropic",
    label: "Claude (Anthropic)",
    keyUrl: "https://platform.claude.com/settings/keys",
    keyConsole: "Claude Console",
    pricesUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
    models: [
      {
        id: "claude-haiku-5-5",
        label: "Claude Haiku 5.5",
        // Prompts de hasta 100k tokens (de 100k para arriba, 0,50/2,50). Una
        // ficha no pasa de unos miles: `reserve` acota la estimación a 200k,
        // pero la real nunca se acerca.
        hint: "Rápido y muy barato.",
        inputPerMTok: 0.1,
        outputPerMTok: 0.5,
      },
      {
        id: "claude-sonnet-5-5",
        label: "Claude Sonnet 5.5",
        // Igual en todo el contexto.
        hint: "Mejores ideas. Unas 20 veces más caro.",
        inputPerMTok: 2,
        outputPerMTok: 10,
      },
    ],
  },
  {
    id: "openai",
    label: "ChatGPT (OpenAI)",
    keyUrl: "https://platform.openai.com/api-keys",
    keyConsole: "OpenAI Platform",
    pricesUrl: "https://developers.openai.com/api/docs/pricing",
    models: [
      {
        id: "gpt-6-luna",
        label: "GPT-6 Luna",
        // Contexto corto (hasta 272k tokens de entrada).
        hint: "Rápido y muy barato.",
        inputPerMTok: 0.1,
        outputPerMTok: 0.5,
      },
      {
        id: "gpt-6.2-sol",
        label: "GPT-6.2 Sol",
        // Contexto corto (hasta 272k tokens de entrada).
        hint: "Mejores ideas. Unas 20 veces más caro.",
        inputPerMTok: 2,
        outputPerMTok: 10,
      },
    ],
  },
];

export const AI_PROVIDER_IDS = AI_PROVIDERS.map((p) => p.id) as [AiProviderId, ...AiProviderId[]];

export function findProvider(provider: string): AiProvider | undefined {
  return AI_PROVIDERS.find((p) => p.id === provider);
}

export function findModel(provider: string, model: string): AiModel | undefined {
  return findProvider(provider)?.models.find((m) => m.id === model);
}

/** El primero de la lista es el recomendado. */
export function defaultModelOf(provider: AiProviderId): AiModel {
  const p = findProvider(provider);
  if (!p || p.models.length === 0) throw new Error(`Proveedor sin modelos: ${provider}`);
  return p.models[0];
}

/**
 * Tope de tokens de salida (razonamiento incluido) de una generación con clave
 * propia. Una tanda de 9 ideas son unos 3-4k tokens de JSON; el resto es margen
 * para el razonamiento. Fija el peor caso que se reserva antes de llamar.
 */
export const OWN_KEY_MAX_OUTPUT_TOKENS = 16_000;

/** Ficha + instrucciones + schema: el prompt cabe de sobra en esto. */
export function estimateInputTokens(prompt: string): number {
  // ~3 caracteres por token en castellano, más el schema y el envoltorio.
  return Math.ceil(prompt.length / 3) + 3_000;
}

/**
 * Coste en millonésimas de dólar. 1 USD por millón de tokens es exactamente
 * 1 millonésima por token, así que el precio por millón es el factor.
 */
export function costMicros(model: AiModel, inputTokens: number, outputTokens: number): number {
  const input = Math.max(0, inputTokens || 0);
  const output = Math.max(0, outputTokens || 0);
  return Math.ceil(input * model.inputPerMTok + output * model.outputPerMTok);
}

export function worstCaseMicros(model: AiModel, inputTokens: number): number {
  return costMicros(model, inputTokens, OWN_KEY_MAX_OUTPUT_TOKENS);
}

export const MICROS_PER_USD = 1_000_000;

/**
 * Topes que acepta Ajustes, en dólares. El mínimo cubre de sobra el peor caso
 * de una tanda con el modelo más caro (~0,20 $): con menos, ninguna tanda
 * cabría nunca y el tope bloquearía con 0 $ gastados.
 */
export const MIN_LIMIT_USD = 1;
export const MAX_LIMIT_USD = 10_000;
