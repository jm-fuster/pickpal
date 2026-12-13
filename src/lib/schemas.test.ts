import { describe, expect, it } from "vitest";
import { importantDateSchema, listItemSchema, personFormSchema } from "./schemas";

// schemas.ts carga solo el idioma español de zod (ver ./zod.ts). Si ese
// import se rompe, zod vuelve al inglés sin avisar.
describe("mensajes por defecto", () => {
  it("salen en español en los campos sin mensaje propio", () => {
    const result = listItemSchema.safeParse({ title: "x".repeat(121) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toMatch(/^Demasiado grande/);
  });
});

describe("personFormSchema", () => {
  const ok = (v: object) => personFormSchema.safeParse({ name: "María", relationship: "friend", ...v }).success;

  it("acepta solo el nombre y la relación", () => {
    expect(ok({})).toBe(true);
  });

  it("acepta el cumpleaños con o sin año", () => {
    expect(ok({ birthDay: 14, birthMonth: 3 })).toBe(true);
    expect(ok({ birthDay: 14, birthMonth: 3, birthYear: 1990 })).toBe(true);
  });

  it("rechaza un nombre vacío", () => {
    expect(ok({ name: "  " })).toBe(false);
  });

  it("rechaza un cumpleaños a medias", () => {
    expect(ok({ birthDay: 14 })).toBe(false);
    expect(ok({ birthMonth: 3 })).toBe(false);
    expect(ok({ birthYear: 1990 })).toBe(false);
  });

  it("rechaza un día que el mes no tiene", () => {
    expect(ok({ birthDay: 31, birthMonth: 4 })).toBe(false);
    expect(ok({ birthDay: 29, birthMonth: 2 })).toBe(true);
    expect(ok({ birthDay: 29, birthMonth: 2, birthYear: 2023 })).toBe(false);
  });
});

describe("importantDateSchema", () => {
  const validDate = { label: "Cumpleaños", month: 6, day: 15 };

  it("acepta una fecha válida sin año", () => {
    expect(importantDateSchema.safeParse(validDate).success).toBe(true);
  });

  it("acepta una fecha válida con año", () => {
    expect(
      importantDateSchema.safeParse({ ...validDate, year: 1990 }).success,
    ).toBe(true);
  });

  it("rechaza etiqueta vacía", () => {
    expect(
      importantDateSchema.safeParse({ ...validDate, label: "" }).success,
    ).toBe(false);
  });

  it("rechaza mes fuera de rango", () => {
    expect(
      importantDateSchema.safeParse({ ...validDate, month: 0 }).success,
    ).toBe(false);
    expect(
      importantDateSchema.safeParse({ ...validDate, month: 13 }).success,
    ).toBe(false);
  });

  it("rechaza día fuera de rango", () => {
    expect(
      importantDateSchema.safeParse({ ...validDate, day: 0 }).success,
    ).toBe(false);
    expect(
      importantDateSchema.safeParse({ ...validDate, day: 32 }).success,
    ).toBe(false);
  });

  it("rechaza 31 de febrero", () => {
    expect(
      importantDateSchema.safeParse({ label: "x", month: 2, day: 31 }).success,
    ).toBe(false);
  });

  it("rechaza 31 de abril (mes corto)", () => {
    expect(
      importantDateSchema.safeParse({ label: "x", month: 4, day: 31 }).success,
    ).toBe(false);
  });

  it("acepta 29 de febrero (válido en años bisiestos)", () => {
    expect(
      importantDateSchema.safeParse({ label: "x", month: 2, day: 29 }).success,
    ).toBe(true);
  });

  it("rechaza año fuera de rango", () => {
    expect(
      importantDateSchema.safeParse({ ...validDate, year: 1800 }).success,
    ).toBe(false);
    expect(
      importantDateSchema.safeParse({ ...validDate, year: 2200 }).success,
    ).toBe(false);
  });
});
