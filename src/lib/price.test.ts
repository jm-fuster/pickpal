import { describe, expect, it } from "vitest";
import { fitsBudget, formatShare, givenCents, shareCents, occasionBudget, formatApproxPrice, formatPrice, spendSummary, parsePriceInput, priceInputValue, splitTrailingPrice } from "./price";

describe("splitTrailingPrice", () => {
  it("separa el importe con moneda del final", () => {
    expect(splitTrailingPrice("Vela de higo 25 €")).toEqual({ title: "Vela de higo", priceCents: 2500 });
    expect(splitTrailingPrice("Vela de higo 25€")).toEqual({ title: "Vela de higo", priceCents: 2500 });
    expect(splitTrailingPrice("Vela de higo €25")).toEqual({ title: "Vela de higo", priceCents: 2500 });
    expect(splitTrailingPrice("Vela de higo 25 euros")).toEqual({ title: "Vela de higo", priceCents: 2500 });
    expect(splitTrailingPrice("Vela de higo 24,90 €")).toEqual({ title: "Vela de higo", priceCents: 2490 });
    expect(splitTrailingPrice("Bicicleta 1.299 €")).toEqual({ title: "Bicicleta", priceCents: 129900 });
  });

  it("quita el separador y las palabras de aproximación de delante", () => {
    expect(splitTrailingPrice("Vela de higo - 25 €")).toEqual({ title: "Vela de higo", priceCents: 2500 });
    expect(splitTrailingPrice("Vela de higo, unos 25 €")).toEqual({ title: "Vela de higo", priceCents: 2500 });
    expect(splitTrailingPrice("Vela de higo (25 €)")).toEqual({ title: "Vela de higo", priceCents: 2500 });
    expect(splitTrailingPrice("Vela de higo aprox. 25€")).toEqual({ title: "Vela de higo", priceCents: 2500 });
  });

  it("no parte un rango ni un importe con el número de delante", () => {
    for (const text of [
      "Vela 1 299 €",
      "Auriculares 50-80 €",
      "Auriculares 50 - 80 €",
      "Libro entre 20 y 30 €",
      "Libro de 20 a 30 €",
      "Pack 2x25 €",
      "Pack 2 x 25 €",
    ]) {
      expect(splitTrailingPrice(text)).toEqual({ title: text });
    }
    // Un número que no toca al importe no estorba.
    expect(splitTrailingPrice("iPhone 15 funda 20 €")).toEqual({ title: "iPhone 15 funda", priceCents: 2000 });
  });

  it("no toca números sin moneda ni lo que dejaría el título vacío", () => {
    expect(splitTrailingPrice("Zapatillas talla 43")).toEqual({ title: "Zapatillas talla 43" });
    expect(splitTrailingPrice("iPhone 15")).toEqual({ title: "iPhone 15" });
    expect(splitTrailingPrice("25 €")).toEqual({ title: "25 €" });
    expect(splitTrailingPrice("Cheque regalo de 50 € para la librería")).toEqual({
      title: "Cheque regalo de 50 € para la librería",
    });
  });

  it("no inventa un precio que no se entiende o se sale del tope", () => {
    expect(splitTrailingPrice("Algo 1,2,3 €")).toEqual({ title: "Algo 1,2,3 €" });
    expect(splitTrailingPrice("Coche 20.000 €")).toEqual({ title: "Coche 20.000 €" });
  });
});

describe("parsePriceInput", () => {
  it("lee euros enteros y con decimales en los dos formatos", () => {
    expect(parsePriceInput("40")).toBe(4000);
    expect(parsePriceInput("39,99")).toBe(3999);
    expect(parsePriceInput("39.99")).toBe(3999);
    expect(parsePriceInput("39,9")).toBe(3990);
    expect(parsePriceInput(" 40 € ")).toBe(4000);
    expect(parsePriceInput("€40")).toBe(4000);
    expect(parsePriceInput("40 euros")).toBe(4000);
  });

  it("entiende los separadores de miles", () => {
    expect(parsePriceInput("1.299,50")).toBe(129950);
    expect(parsePriceInput("1,299.50")).toBe(129950);
    expect(parsePriceInput("1.299")).toBe(129900);
    expect(parsePriceInput("1299")).toBe(129900);
  });

  it("vacío es sin precio", () => {
    expect(parsePriceInput("")).toBeNull();
    expect(parsePriceInput("   ")).toBeNull();
    expect(parsePriceInput(undefined)).toBeNull();
  });

  it("rechaza lo que no es un importe o se sale de los topes", () => {
    for (const bad of ["abc", "-5", "0", "0,00", "12,345,67", "1.29.9", "10.000,01", "1e3", "40$"]) {
      expect(parsePriceInput(bad), bad).toBe("invalid");
    }
    expect(parsePriceInput("10.000")).toBe(1_000_000);
  });
});

describe("formatApproxPrice / priceInputValue", () => {
  it("enseña el precio como una pista", () => {
    expect(formatApproxPrice(4000)).toBe("unos 40 €");
    expect(formatApproxPrice(3999)).toBe("unos 39,99 €");
    expect(formatApproxPrice(129900)).toBe("unos 1.299 €");
  });

  it("devuelve al campo lo que se escribiría", () => {
    expect(priceInputValue(4000)).toBe("40");
    expect(priceInputValue(3999)).toBe("39,99");
    expect(priceInputValue(null)).toBe("");
    expect(parsePriceInput(priceInputValue(3990))).toBe(3990);
  });
});

describe("occasionBudget", () => {
  it("usa el presupuesto de la ocasión abierta", () => {
    expect(occasionBudget({ label: "Cumpleaños", budgetMin: 2000, budgetMax: 4000 })).toEqual({
      label: "Cumpleaños",
      budget: { budgetMin: 2000, budgetMax: 4000 },
    });
    expect(occasionBudget({ label: "Navidad", budgetMax: 5000 })).toEqual({
      label: "Navidad",
      budget: { budgetMin: undefined, budgetMax: 5000 },
    });
  });

  it("sin presupuesto o sin ocasión, null", () => {
    expect(occasionBudget({ label: "Santo" })).toBeNull();
    expect(occasionBudget(null)).toBeNull();
  });
});

describe("fitsBudget", () => {
  it("sin presupuesto no juzga", () => {
    expect(fitsBudget(4000, {})).toBe(false);
  });

  it("compara con mínimo, máximo o los dos, en céntimos", () => {
    expect(fitsBudget(4000, { budgetMax: 5000 })).toBe(true);
    expect(fitsBudget(6000, { budgetMax: 5000 })).toBe(false);
    expect(fitsBudget(2000, { budgetMin: 3000 })).toBe(false);
    expect(fitsBudget(3000, { budgetMin: 3000, budgetMax: 5000 })).toBe(true);
  });
});

describe("formatPrice", () => {
  it("enseña el importe exacto, con céntimos solo si los hay", () => {
    expect(formatPrice(27900)).toBe("279 €");
    expect(formatPrice(3999)).toBe("39,99 €");
    expect(formatPrice(129900)).toBe("1.299 €");
  });
});

describe("spendSummary", () => {
  it("suma este año y el total, y calla si nada tiene precio", () => {
    expect(spendSummary([{ year: 2026 }], 2026)).toBeNull();
    expect(spendSummary([{ priceCents: 27900, year: 2026 }, { year: 2025 }], 2026)).toBe("279 € en 2026");
    expect(spendSummary([{ priceCents: 4000, year: 2024 }, { priceCents: 2000 }], 2026)).toBe("60 € en total");
    expect(
      spendSummary([{ priceCents: 27900, year: 2026 }, { priceCents: 3300, year: 2026 }, { priceCents: 22800, year: 2025 }], 2026),
    ).toBe("312 € en 2026 · 540 € en total");
  });
});

describe("a medias", () => {
  const uno = (cents: number) => ({ minCents: cents, maxCents: cents });

  it("tu parte, al céntimo", () => {
    expect(shareCents(9000, 3)).toBe(3000);
    expect(shareCents(10000, 3)).toBe(3333);
    expect(shareCents(9000, null)).toBe(9000);
    expect(shareCents(1, 20)).toBe(1);
  });

  it("lo que ponéis entre los de la ficha", () => {
    expect(givenCents(9000, 3, 2)).toBe(6000);
    expect(givenCents(10000, 3, 3)).toBe(10000);
    expect(givenCents(9000, null, 1)).toBe(9000);
  });

  it("escrita: a ojo, exacta y con horquilla", () => {
    expect(formatShare(uno(9000), 3, true)).toBe("unos 30 €");
    expect(formatShare(uno(10000), 3, true)).toBe("unos 33,33 €");
    expect(formatShare(uno(3500), 2, false)).toBe("17,50 €");
    expect(formatShare({ minCents: 4000, maxCents: 6000 }, 2, false)).toBe("20–30 €");
  });
});
