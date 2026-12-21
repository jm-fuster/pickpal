import { describe, expect, test } from "vitest";
import { mergeGifts, occasionGifts, type ClaimGift, type IdeaGift } from "./myGifts";
import { formatPriceRange, sumPriceRanges } from "./price";

const claim = (over: Partial<ClaimGift>): ClaimGift => ({
  claimId: "c1",
  title: "Regadera de latón",
  removed: false,
  bought: false,
  reason: null,
  priceCents: 3500,
  parts: null,
  personId: "p-marta",
  personName: "Marta",
  forName: null,
  ownerName: "Marta",
  ownerEmail: null,
  importantDateId: "d-cumple",
  occasionLabel: "Cumpleaños",
  ...over,
});

const idea = (over: Partial<IdeaGift>): IdeaGift => ({
  ideaId: "i1",
  title: "Auriculares",
  personId: "p-pablo",
  personName: "Pablo",
  importantDateId: "d-navidad",
  occasionLabel: "Navidad",
  priceMinCents: 6000,
  priceMaxCents: 8000,
  parts: null,
  source: null,
  giftType: null,
  bought: false,
  ...over,
});

describe("mergeGifts", () => {
  test("junta marcas e ideas por persona y título, con su precio", () => {
    const rows = mergeGifts(
      [claim({})],
      [idea({}), idea({ ideaId: "i2", title: "Clase de cerámica", personId: "p-marta", personName: "Marta", priceMinCents: 4500, priceMaxCents: 4500, source: "own" })],
    );
    expect(rows.map((r) => [r.who, r.title, r.approx])).toEqual([
      ["Marta", "Clase de cerámica", true],
      ["Marta", "Regadera de latón", true],
      ["Pablo", "Auriculares", false],
    ]);
    expect(rows[2].price).toEqual({ minCents: 6000, maxCents: 8000 });
  });

  test("lo dividido cuenta solo tu parte, también en el total", () => {
    const rows = mergeGifts([claim({ priceCents: 9000, parts: 3 })], [idea({ parts: 2 })]);
    expect(rows.map((r) => r.price)).toEqual([
      { minCents: 3000, maxCents: 3000 },
      { minCents: 3000, maxCents: 4000 },
    ]);
    const total = sumPriceRanges(rows.map((r) => r.price))!;
    expect(formatPriceRange(total.minCents, total.maxCents)).toBe("60–70 €");
    expect(mergeGifts([claim({ priceCents: null, parts: 3 })], [])[0].price).toBeNull();
  });

  test("lo comprado baja al final", () => {
    const rows = mergeGifts([claim({ bought: true })], [idea({})]);
    expect(rows.map((r) => r.title)).toEqual(["Auriculares", "Regadera de latón"]);
  });

  test("sin precio, sin horquilla; y sin ficha, el nombre de la lista", () => {
    const [row] = mergeGifts([claim({ priceCents: null, personId: null, personName: null })], []);
    expect(row.price).toBeNull();
    expect(row.who).toBe("Marta");
  });
});

describe("total", () => {
  test("suma mínimos con mínimos y máximos con máximos; lo que no tiene precio no cuenta", () => {
    const total = sumPriceRanges([
      { minCents: 3500, maxCents: 3500 },
      null,
      { minCents: 4500, maxCents: 4500 },
      { minCents: 6000, maxCents: 8000 },
    ]);
    expect(total).toEqual({ minCents: 14000, maxCents: 16000 });
    expect(formatPriceRange(total!.minCents, total!.maxCents)).toBe("140–160 €");
    expect(formatPriceRange(8000, 8000)).toBe("80 €");
    expect(formatPriceRange(123450, 123450)).toBe("1.235 €");
    expect(sumPriceRanges([null])).toBeNull();
  });
});

describe("occasionGifts", () => {
  test("solo cuentan las que tienen ficha y ocasión y siguen en su lista", () => {
    const rows = mergeGifts(
      [claim({}), claim({ claimId: "c2", personId: "p-lucia", importantDateId: "d-x", removed: true })],
      [idea({ importantDateId: null })],
    );
    expect([...occasionGifts(rows)]).toEqual([["p-marta|d-cumple", "decided"]]);
  });

  test("«Comprado» solo si no queda nada por comprar para esa ocasión", () => {
    const deMarta = (over: Partial<IdeaGift>) => idea({ personId: "p-marta", importantDateId: "d-cumple", ...over });
    const estado = (claims: ClaimGift[], ideas: IdeaGift[]) =>
      occasionGifts(mergeGifts(claims, ideas)).get("p-marta|d-cumple");
    expect(estado([claim({ bought: true })], [deMarta({})])).toBe("decided");
    expect(estado([claim({ bought: true })], [deMarta({ bought: true })])).toBe("bought");
    // El tiempo juntos no se compra: ni lo impide ni basta por sí solo.
    expect(estado([claim({ bought: true })], [deMarta({ giftType: "tiempo-juntos" })])).toBe("bought");
    expect(estado([], [deMarta({ giftType: "tiempo-juntos" })])).toBe("decided");
    // Lo que quitó de su lista no cuenta, aunque lo compraras.
    expect(estado([claim({ bought: true, removed: true })], [])).toBeUndefined();
  });
});
