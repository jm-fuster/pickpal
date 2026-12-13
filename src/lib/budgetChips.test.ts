import { describe, expect, it } from "vitest";
import { budgetChipFor } from "./budgetChips";

describe("budgetChipFor", () => {
  it("sin presupuesto es «Sin límite»", () => {
    expect(budgetChipFor(undefined, undefined)).toBeNull();
  });

  it("un tope de chip es ese chip", () => {
    expect(budgetChipFor(undefined, 5000)).toBe(5000);
  });

  it("un tope que no es de chip no saca chips", () => {
    expect(budgetChipFor(undefined, 3000)).toBeUndefined();
  });

  it("con mínimo no saca chips", () => {
    expect(budgetChipFor(1000, 5000)).toBeUndefined();
    expect(budgetChipFor(1000, undefined)).toBeUndefined();
  });
});
