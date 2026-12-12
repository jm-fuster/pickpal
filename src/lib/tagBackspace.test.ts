import { describe, expect, it } from "vitest";
import { createBackspaceGuard, FRESH_PRESS_GAP_MS } from "./tagBackspace";

const tap = (guard: ReturnType<typeof createBackspaceGuard>, timeStamp: number) => {
  const fresh = guard.press({ repeat: false, timeStamp });
  guard.release();
  return fresh;
};

describe("createBackspaceGuard", () => {
  it("la primera pulsación cuenta", () => {
    expect(createBackspaceGuard().press({ repeat: false, timeStamp: 1000 })).toBe(true);
  });

  it("mantener pulsado no quita más etiquetas, aunque el navegador no marque `repeat`", () => {
    const guard = createBackspaceGuard();
    // Sin keyup entre medias: el dedo no se ha levantado.
    const presses = [0, 500, 600, 700, 1500].map((t) => guard.press({ repeat: false, timeStamp: t }));
    expect(presses).toEqual([true, false, false, false, false]);
  });

  it("la repetición que marca el navegador no cuenta", () => {
    const guard = createBackspaceGuard();
    guard.press({ repeat: false, timeStamp: 0 });
    guard.release();
    expect(guard.press({ repeat: true, timeStamp: 5000 })).toBe(false);
  });

  it("si el teclado suelta entre repeticiones, la pausa corta las frena igual", () => {
    const guard = createBackspaceGuard();
    expect([0, 100, 200, 300].map((t) => tap(guard, t))).toEqual([true, false, false, false]);
  });

  it("la pulsación que vacía el campo no deja que la siguiente, pegada, quite una etiqueta", () => {
    const guard = createBackspaceGuard();
    tap(guard, 0); // borra la última letra
    expect(tap(guard, 150)).toBe(false);
  });

  it("soltar y volver a pulsar con calma sí cuenta", () => {
    const guard = createBackspaceGuard();
    tap(guard, 0);
    expect(tap(guard, FRESH_PRESS_GAP_MS)).toBe(true);
  });
});
