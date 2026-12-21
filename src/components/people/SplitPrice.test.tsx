import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SplitPrice } from "./SplitPrice";

const text = (parts: number | null, price: { minCents: number; maxCents: number } | null = { minCents: 9000, maxCents: 9000 }) =>
  renderToStaticMarkup(
    <SplitPrice price={price} approx={false} parts={parts} onParts={() => {}}>
      <b>90 €</b>
    </SplitPrice>,
  )
    .replace(/<!-- -->/g, "")
    .replace(/<[^>]+>/g, "|")
    .replace(/\|+/g, "|");

describe("SplitPrice", () => {
  it("sin dividir, el precio y «Dividir»", () => {
    expect(text(null)).toBe("|90 €|Dividir|");
  });

  it("entre 3 enseña el precio entero y la parte de cada uno", () => {
    expect(text(3)).toBe("|90 €|Entre 3|Entre 3, |30 € cada uno|");
  });

  it("sin precio no hay nada que repartir", () => {
    expect(text(null, null)).toBe("|90 €|");
    expect(text(3, null)).toBe("|90 €|");
  });
});
