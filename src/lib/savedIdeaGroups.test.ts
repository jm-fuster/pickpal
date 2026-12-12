import { describe, expect, it } from "vitest";
import { formatEventDate, moveDestinations } from "./savedIdeaGroups";

const TODAY = new Date(2026, 9, 10); // 10 oct 2026

const navidad = { _id: "navidad", label: "Navidad", month: 12, day: 25 };
const cumple = { _id: "cumple", label: "Cumpleaños", month: 6, day: 24 };
const aniversario = { _id: "aniv", label: "Nuestro aniversario", month: 9, day: 10 };
const graduacion = { _id: "grad", label: "Graduación del máster", month: 9, day: 26, year: 2026, recurring: false };
const boda = { _id: "boda", label: "Boda de Lucía", month: 5, day: 2, year: 2026, recurring: false };
const events = [aniversario, cumple, graduacion, navidad, boda];

const idea = (id: string, t: number, importantDateId?: string) => ({ id, _creationTime: t, importantDateId });

describe("moveDestinations", () => {
  const label = (d: ReturnType<typeof moveDestinations>[number]) =>
    d.kind === "none" ? "Sin ocasión" : d.event.label;

  it("ofrece los eventos que vienen y «Sin ocasión», sin el actual ni los únicos pasados", () => {
    expect(moveDestinations(events, "navidad", TODAY).map(label)).toEqual([
      "Cumpleaños",
      "Nuestro aniversario",
      "Sin ocasión",
    ]);
  });

  it("desde «Sin ocasión» no se ofrece «Sin ocasión»", () => {
    expect(moveDestinations(events, undefined, TODAY).map(label)).toEqual([
      "Navidad",
      "Cumpleaños",
      "Nuestro aniversario",
    ]);
  });

  it("desde un evento único pasado se puede salir a cualquiera y a «Sin ocasión»", () => {
    expect(moveDestinations(events, "grad", TODAY).map(label)).toEqual([
      "Navidad",
      "Cumpleaños",
      "Nuestro aniversario",
      "Sin ocasión",
    ]);
  });
});

describe("formatEventDate", () => {
  it("da día y mes, y el año solo en los únicos", () => {
    expect(formatEventDate(navidad)).toBe("25 dic");
    expect(formatEventDate(graduacion)).toBe("26 sep 2026");
  });
});
