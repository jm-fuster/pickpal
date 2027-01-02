import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { PersonCard, type NextDate } from "./PersonCard";

// Lo de la derecha de la fila (13-dic-2026): «Decidido», «N ideas», el botón de
// ideas o nada. Un solo hueco, y manda en ese orden.

const person = {
  _id: "p1" as Id<"people">,
  _creationTime: 0,
  clerkUserId: "user_1",
  name: "Marta",
  relationship: "friend",
  interests: [],
} as unknown as Doc<"people">;

const next: NextDate = {
  dateId: "d1" as Id<"importantDates">,
  label: "Cumpleaños",
  days: 12,
  month: 3,
  day: 4,
};

// Sin los <!-- --> con que React separa textos contiguos.
const render = (props: Partial<ComponentProps<typeof PersonCard>> = {}) =>
  renderToStaticMarkup(<PersonCard person={person} currentUserId="user_1" next={next} {...props} />).replace(
    /<!-- -->/g,
    "",
  );

// «3 ideas»: en el móvil se ve solo la cifra; la palabra queda para el lector.
const IDEAS = (n: number, word: string) => `${n}<span class="max-sm:sr-only"> ${word}</span>`;

describe("PersonCard · ficha oculta", () => {
  const soon = { ...next, days: 3 };

  it("lo suyo de la derecha sustituye a cómo va el regalo", () => {
    const html = render({ trailing: <button>Mostrar</button>, gift: "decided", ideas: 3, showIdeas: true });
    expect(html).toContain("Mostrar");
    expect(html).not.toContain("Decidido");
    expect(html).not.toContain("Ideas de regalo");
    expect(html).toContain('href="/seres-queridos/p1"');
  });

  it("con la fecha cerca no se marca como urgente", () => {
    expect(render({ next: soon })).toContain("ring-primary/60");
    expect(render({ next: soon, trailing: <button>Mostrar</button> })).not.toContain("ring-primary/60");
  });
});

describe("PersonCard · lo de la derecha", () => {
  it("«Decidido» gana a las ideas guardadas y al botón", () => {
    const html = render({ gift: "decided", ideas: 3, showIdeas: true });
    expect(html).toContain("Decidido");
    expect(html).not.toContain("ocasion=");
    expect(html).not.toContain("Ideas de regalo");
  });

  it("con todo comprado dice «Comprado», no «Decidido»", () => {
    const html = render({ gift: "bought", ideas: 3, showIdeas: true });
    expect(html).toContain("Comprado");
    expect(html).not.toContain("Decidido");
  });

  it("con ideas guardadas abre la ficha en esa ocasión", () => {
    const html = render({ ideas: 3, showIdeas: true });
    expect(html).toContain(IDEAS(3, "ideas"));
    expect(html).toContain('href="/seres-queridos/p1?ocasion=d1"');
    expect(html).toContain('<span class="sr-only"> para Marta</span>');
    expect(html).not.toContain("Ideas de regalo");
  });

  it("una sola idea va en singular", () => {
    expect(render({ ideas: 1 })).toContain(IDEAS(1, "idea"));
  });

  it("sin ideas y con la fecha cerca, el botón de ideas", () => {
    const html = render({ showIdeas: true });
    expect(html).toContain("Ideas de regalo");
    expect(html).toContain('href="/seres-queridos/p1/gifts?occasion=Cumplea%C3%B1os"');
  });

  it("sin ideas y con la fecha lejos, nada", () => {
    const html = render();
    expect(html).not.toContain("Ideas de regalo");
    expect(html).not.toContain("Decidido");
  });

  it("no pinta nada mientras llegan las cifras", () => {
    const html = render({ actionsReady: false, gift: "decided", ideas: 3, showIdeas: true });
    expect(html).not.toContain("Decidido");
    expect(html).not.toContain("ideas");
    expect(html).not.toContain("Ideas de regalo");
  });

  it("sin fechas por delante, «Añadir ocasión» en vez de la fecha", () => {
    const html = render({ next: null, ideas: 3, showIdeas: true });
    expect(html).toContain("Añadir ocasión");
    expect(html).toContain('href="/seres-queridos/p1?ocasion=nueva"');
    expect(html).not.toContain("max-sm:sr-only");
    expect(html).not.toContain("Ideas de regalo");
  });

  it("también en una ficha compartida, que admite ocasiones", () => {
    expect(render({ next: null, currentUserId: "user_2" })).toContain("Añadir ocasión");
  });
});
