import { describe, expect, test } from "vitest";
import { decidedOccasions, mergeGifts, type ClaimGift, type IdeaGift } from "./myGifts";
import { formatPriceRange, sumPriceRanges } from "./price";

const claim = (over: Partial<ClaimGift>): ClaimGift => ({
  claimId: "c1",
  title: "Regadera de latón",
  removed: false,
  reason: null,
  priceCents: 3500,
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
  source: null,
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

describe("decidedOccasions", () => {
  test("solo cuentan las que tienen ficha y ocasión y siguen en su lista", () => {
    const rows = mergeGifts(
      [claim({}), claim({ claimId: "c2", personId: "p-lucia", importantDateId: "d-x", removed: true })],
      [idea({ importantDateId: null })],
    );
    expect([...decidedOccasions(rows)]).toEqual(["p-marta|d-cumple"]);
  });
});
