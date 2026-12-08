import { describe, expect, it } from "vitest";
import { giftAskYear, lastOccurrence, sameOccasion } from "./giftAskRules";

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
const birthday = {
  month: 12,
  day: 5,
  recurring: true,
  createdAt: at(2025, 1, 1).getTime(),
  loggedYears: [] as number[],
  dismissedYears: [] as number[],
};

describe("lastOccurrence", () => {
  it("la de este año si ya pasó, si no la del anterior", () => {
    expect(lastOccurrence(birthday, at(2026, 12, 8))).toMatchObject({ year: 2026, daysSince: 3 });
    expect(lastOccurrence(birthday, at(2027, 1, 2))).toMatchObject({ year: 2026, daysSince: 28 });
  });

  it("una fecha única solo cuando ya ha pasado", () => {
    const once = { month: 3, day: 1, year: 2026, recurring: false };
    expect(lastOccurrence(once, at(2026, 2, 1))).toBeNull();
    expect(lastOccurrence(once, at(2026, 3, 4))).toMatchObject({ year: 2026, daysSince: 3 });
    expect(lastOccurrence({ month: 3, day: 1, recurring: false }, at(2026, 3, 4))).toBeNull();
  });
});

describe("giftAskYear", () => {
  it("pregunta del día 3 al 21 después", () => {
    expect(giftAskYear(birthday, at(2026, 12, 7))).toBeNull();
    expect(giftAskYear(birthday, at(2026, 12, 8))).toBe(2026);
    expect(giftAskYear(birthday, at(2026, 12, 26))).toBe(2026);
    expect(giftAskYear(birthday, at(2026, 12, 27))).toBeNull();
  });

  it("cruza el año: un 28 de diciembre se pregunta en enero", () => {
    expect(giftAskYear({ ...birthday, day: 28 }, at(2027, 1, 3))).toBe(2026);
  });

  it("no pregunta si ya está apuntado, si dijiste «Ahora no» o si la fecha se apuntó después", () => {
    const now = at(2026, 12, 8);
    expect(giftAskYear({ ...birthday, loggedYears: [2026] }, now)).toBeNull();
    expect(giftAskYear({ ...birthday, dismissedYears: [2026] }, now)).toBeNull();
    expect(giftAskYear({ ...birthday, loggedYears: [2025] }, now)).toBe(2026);
    expect(giftAskYear({ ...birthday, createdAt: at(2026, 12, 6).getTime() }, now)).toBeNull();
  });
});

describe("sameOccasion", () => {
  it("sin mayúsculas, tildes ni espacios de más", () => {
    expect(sameOccasion("Cumpleaños", " cumpleanos")).toBe(true);
    expect(sameOccasion("Cumpleaños", "Navidad")).toBe(false);
  });
});
