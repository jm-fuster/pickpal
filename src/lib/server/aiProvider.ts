import type { LanguageModel } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { AiProviderId } from "../../../convex/aiModels";

/**
 * Modelo y opciones para generar con la clave propia de un usuario. Solo en el
 * servidor: la clave llega aquí recién descifrada y no sale de la petición.
 */
export function ownKeyModel(provider: AiProviderId, model: string, apiKey: string): LanguageModel {
  // La dirección va fija: sin `baseURL`, `@ai-sdk/anthropic` y `@ai-sdk/openai`
  // leen ANTHROPIC_BASE_URL y OPENAI_BASE_URL del entorno, y con una puesta en
  // el servidor (un proxy de pruebas, por ejemplo) la clave del usuario iría a
  // ese otro sitio. Son las mismas que usa `checkApiKey`.
  switch (provider) {
    case "anthropic":
      return createAnthropic({ apiKey, baseURL: OWN_KEY_BASE_URLS.anthropic })(model);
    case "openai":
      return createOpenAI({ apiKey, baseURL: OWN_KEY_BASE_URLS.openai })(model);
    case "google":
      return createGoogleGenerativeAI({ apiKey, baseURL: OWN_KEY_BASE_URLS.google })(model);
  }
}

export const OWN_KEY_BASE_URLS: Record<AiProviderId, string> = {
  anthropic: "https://api.anthropic.com/v1",
  openai: "https://api.openai.com/v1",
  google: "https://generativelanguage.googleapis.com/v1beta",
};

// La forma de `providerOptions` del AI SDK: objetos JSON por proveedor.
type Json = string | number | boolean | null | Json[] | { [key: string]: Json | undefined };
type ProviderOptions = Record<string, { [key: string]: Json | undefined }>;

/**
 * Razonamiento por proveedor. Una tanda de ideas no necesita pensar mucho, y
 * cada token de razonamiento se cobra como salida y alarga la espera:
 * - Claude: esfuerzo `medium` (Sonnet va a `high` por defecto).
 * - OpenAI: esfuerzo `low`, sin resumen del razonamiento (no se muestra), y
 *   sin el modo estricto, que exige que todos los campos sean obligatorios y
 *   el schema de las ideas tiene `suggestedStores` opcional. La respuesta la
 *   valida igual el schema de zod (`portableSchema`).
 * - Gemini 4 Hydrogen: `thinkingLevel: "medium"` (con el de por defecto tarda
 *   el doble y repite la ocasión en las descripciones; ver la route).
 *   Gemini 3.6 Flash va como en la versión gratuita.
 */
export function ownKeyProviderOptions(provider: AiProviderId, model: string): ProviderOptions | undefined {
  switch (provider) {
    case "anthropic":
      return { anthropic: { effort: "medium" } };
    case "openai":
      return { openai: { reasoningEffort: "low", reasoningSummary: null, strictJsonSchema: false } };
    case "google":
      return model === "gemini-4-hydrogen"
        ? { google: { thinkingConfig: { thinkingLevel: "medium" } } }
        : undefined;
  }
}

export type KeyCheck = "ok" | "invalid" | "unavailable";

/**
 * Comprueba una clave contra el proveedor sin gastar tokens: lista los
 * modelos, que no se cobra. 200 vale; 400/401/403 es una clave mala (Google
 * responde 400 `API_KEY_INVALID`); lo demás, que no se ha podido saber.
 * La clave va siempre en una cabecera, nunca en la URL (que acaba en logs).
 */
export async function checkApiKey(provider: AiProviderId, apiKey: string): Promise<KeyCheck> {
  const request: { url: string; headers: Record<string, string> } =
    provider === "anthropic"
      ? {
          url: `${OWN_KEY_BASE_URLS.anthropic}/models?limit=1`,
          headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
        }
      : provider === "openai"
        ? { url: `${OWN_KEY_BASE_URLS.openai}/models`, headers: { Authorization: `Bearer ${apiKey}` } }
        : {
            url: `${OWN_KEY_BASE_URLS.google}/models?pageSize=1`,
            headers: { "x-goog-api-key": apiKey },
          };
  try {
    const res = await fetch(request.url, {
      headers: request.headers,
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (res.ok) return "ok";
    if (res.status === 400 || res.status === 401 || res.status === 403) return "invalid";
    return "unavailable";
  } catch {
    return "unavailable";
  }
}
