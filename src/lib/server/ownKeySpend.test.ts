import { describe, expect, test } from "vitest";
import { APICallError, NoObjectGeneratedError, type LanguageModelUsage } from "ai";
import { costMicros, findModel } from "../../../convex/aiModels";
import { failedSpendMicros, usageCostMicros } from "./ownKeySpend";

// Qué se apunta en los topes de la clave propia cuando una generación falla.
// La regla: solo sale gratis lo que el proveedor rechazó con un código; lo
// que no sabemos si cobró se queda con la reserva entera.

const HAIKU = findModel("anthropic", "claude-haiku-5-5")!;
const reservation = {
  provider: "anthropic" as const,
  model: HAIKU.id,
  ciphertext: "v1.x.y",
  month: "2026-12",
  reservedMicros: 9_000,
  reservedAt: 0,
};

const usage = (input: number, output: number): LanguageModelUsage =>
  ({ inputTokens: input, outputTokens: output }) as LanguageModelUsage;

const apiError = (statusCode: number | undefined) =>
  new APICallError({
    message: "error",
    url: "https://api.anthropic.com/v1/messages",
    requestBodyValues: {},
    statusCode,
  });

describe("usageCostMicros", () => {
  test("cobra entrada y salida a la tarifa del modelo", () => {
    expect(usageCostMicros("anthropic", HAIKU.id, usage(4_000, 3_000), 9_000)).toBe(costMicros(HAIKU, 4_000, 3_000));
  });

  test("sin datos de uso se queda la reserva", () => {
    expect(usageCostMicros("anthropic", HAIKU.id, undefined, 9_000)).toBe(9_000);
  });

  test("si el desglose suma más que outputTokens, manda el desglose", () => {
    const u = {
      inputTokens: 1_000,
      outputTokens: 100,
      outputTokenDetails: { textTokens: 500, reasoningTokens: 2_000 },
    } as LanguageModelUsage;
    expect(usageCostMicros("anthropic", HAIKU.id, u, 9_000)).toBe(costMicros(HAIKU, 1_000, 2_500));
  });
});

describe("failedSpendMicros", () => {
  test("un JSON que no valida se cobra por lo que gastó", () => {
    const err = new NoObjectGeneratedError({
      response: { id: "r", timestamp: new Date(0), modelId: HAIKU.id },
      usage: usage(4_000, 3_000),
      finishReason: "stop",
    });
    expect(failedSpendMicros(err, reservation)).toBe(costMicros(HAIKU, 4_000, 3_000));
  });

  test.each([400, 401, 402, 403, 429, 500, 503, 529])("un rechazo %i de la API no se cobra", (status) => {
    expect(failedSpendMicros(apiError(status), reservation)).toBe(0);
  });

  test("un error de la API sin código se queda la reserva", () => {
    expect(failedSpendMicros(apiError(undefined), reservation)).toBe(9_000);
  });

  test("un corte o un timeout se quedan la reserva: el proveedor pudo cobrar", () => {
    expect(failedSpendMicros(new TypeError("fetch failed"), reservation)).toBe(9_000);
    expect(failedSpendMicros(new DOMException("timeout", "TimeoutError"), reservation)).toBe(9_000);
    expect(failedSpendMicros("algo raro", reservation)).toBe(9_000);
  });
});
