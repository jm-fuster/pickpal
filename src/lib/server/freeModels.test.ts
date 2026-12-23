import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FREE_MODELS, withFreeModels } from "./freeModels";

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("withFreeModels", () => {
  it("se queda con el primero si contesta", async () => {
    const run = vi.fn(async (m: { id: string }) => m.id);
    expect(await withFreeModels(run)).toBe(FREE_MODELS[0].id);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("pasa a la reserva si el primero falla", async () => {
    const run = vi.fn(async (m: { id: string }) => {
      if (m.id === FREE_MODELS[0].id) throw new Error("high demand");
      return m.id;
    });
    expect(await withFreeModels(run)).toBe(FREE_MODELS[1].id);
  });

  it("corta al que no contesta a tiempo y sigue", async () => {
    const run = (m: { id: string }, signal: AbortSignal | undefined) =>
      signal
        ? new Promise<string>((_, reject) =>
            signal.addEventListener("abort", () => reject(signal.reason)),
          )
        : Promise.resolve(m.id);
    const models = [
      { id: "lento", timeoutMs: 10, maxRetries: 0 },
      { id: "reserva", maxRetries: 0 },
    ];
    expect(await withFreeModels(run, models)).toBe("reserva");
  });

  it("si fallan todos, lanza el error del último para clasificarlo", async () => {
    const run = async (m: { id: string }) => {
      throw new Error(m.id);
    };
    await expect(withFreeModels(run)).rejects.toThrow(FREE_MODELS.at(-1)!.id);
  });
});
