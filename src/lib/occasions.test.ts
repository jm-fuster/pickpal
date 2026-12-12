import { describe, expect, it } from "vitest";
import { lastGiftFor, occasionChips, selectedChip } from "./occasions";

const TODAY = new Date(2026, 11, 12); // 12 dic 2026

const navidad = { _id: "navidad", label: "Navidad", month: 12, day: 25 };
const cumple = { _id: "cumple", label: "Cumpleaños", month: 3, day: 14 };
const santo = { _id: "santo", label: "Santo", month: 3, day: 14 };
const boda = { _id: "boda", label: "Boda de Lucía", month: 10, day: 8, year: 2026, recurring: false };
const graduacion = { _id: "grad", label: "Graduación", month: 6, day: 2, year: 2026, recurring: false };
const events = [cumple, boda, navidad, graduacion, santo];

const keys = (chips: ReturnType<typeof occasionChips>) => chips.map((c) => c.key);

describe("occasionChips", () => {
  it("las que vienen por cercanía, con o sin nada; empates por nombre", () => {
    const chips = occasionChips(events, [], TODAY);
    expect(keys(chips)).toEqual(["navidad", "cumple", "santo"]);
    expect(chips[0]).toMatchObject({ kind: "event", days: 13, count: 0 });
  });

  it("los únicos que ya pasaron solo con algo dentro, del más reciente al más antiguo", () => {
    const chips = occasionChips(events, [{ occasionId: "grad" }, { occasionId: "boda" }, { occasionId: "boda" }], TODAY);
    expect(keys(chips)).toEqual(["navidad", "cumple", "santo", "boda", "grad"]);
    expect(chips.find((c) => c.key === "boda")).toMatchObject({ kind: "past", count: 2 });
  });

  it("«Sin ocasión» al final y solo con algo, también lo que apunta a un evento borrado", () => {
    expect(keys(occasionChips(events, [{ occasionId: "navidad" }], TODAY))).not.toContain("none");
    const chips = occasionChips(events, [{}, { occasionId: null }, { occasionId: "borrado" }, { occasionId: "navidad" }], TODAY);
    expect(chips.at(-1)).toEqual({ key: "none", kind: "none", count: 3 });
    expect(chips[0]).toMatchObject({ key: "navidad", count: 1 });
  });

  it("sin eventos ni nada suelto, ningún chip", () => {
    expect(occasionChips([], [], TODAY)).toEqual([]);
  });
});

describe("selectedChip", () => {
  const chips = occasionChips(events, [{}], TODAY);

  it("la pedida si sigue existiendo", () => {
    expect(selectedChip(chips, "cumple")?.key).toBe("cumple");
    expect(selectedChip(chips, "none")?.key).toBe("none");
  });

  it("si no, la que viene antes", () => {
    expect(selectedChip(chips, null)?.key).toBe("navidad");
    expect(selectedChip(chips, "borrada")?.key).toBe("navidad");
  });

  it("sin chips, ninguna", () => {
    expect(selectedChip([], null)).toBeNull();
  });
});

describe("lastGiftFor", () => {
  const h = (giftName: string, occasionLabel: string, year: number | undefined, t: number) => ({
    giftName,
    occasionLabel,
    year,
    _creationTime: t,
  });

  it("el año más reciente de esa ocasión, sin distinguir mayúsculas", () => {
    const history = [h("Libro", "Navidad", 2024, 1), h("Pañuelo", " navidad ", 2025, 2), h("Taza", "Cumpleaños", 2026, 3)];
    expect(lastGiftFor("Navidad", history)?.giftName).toBe("Pañuelo");
  });

  it("sin año va detrás; entre iguales, la entrada más nueva", () => {
    expect(lastGiftFor("Navidad", [h("Sin año", "Navidad", undefined, 9), h("Con año", "Navidad", 2023, 1)])?.giftName).toBe("Con año");
    expect(lastGiftFor("Navidad", [h("Vieja", "Navidad", undefined, 1), h("Nueva", "Navidad", undefined, 2)])?.giftName).toBe("Nueva");
  });

  it("nada de esa ocasión, nada", () => {
    expect(lastGiftFor("Navidad", [h("Taza", "Cumpleaños", 2026, 1)])).toBeNull();
  });
});
