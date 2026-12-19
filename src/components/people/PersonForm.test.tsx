import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// «Quitar» del cumpleaños (19-dic-2026). Iba en `absolute top-0 right-0`
// dentro de un fieldset, y como la leyenda se dibuja en el borde del fieldset,
// `top-0` caía debajo de ella: el botón quedaba montado sobre el campo de la
// fecha, cortado por su borde. Ahora va en la misma fila que «Cumpleaños».
// Sin navegador no se mide la posición; se comprueba la estructura que la
// garantiza.

// Con un cumpleaños puesto o sin él, sin tocar el formulario: `useWatch`
// devuelve lo que diga cada test.
const watched = vi.hoisted(() => ({ value: undefined as number | undefined }));
vi.mock("react-hook-form", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-hook-form")>()),
  useWatch: () => watched.value,
}));

const { PersonForm } = await import("./PersonForm");

const render = (birthday: number | undefined) => {
  watched.value = birthday;
  return renderToStaticMarkup(<PersonForm onSubmit={async () => {}} onCancel={() => {}} />).replace(/<!-- -->/g, "");
};

/** La cabecera del cumpleaños: de su apertura a su cierre. */
const header = (html: string) => {
  const match = html.match(/<div data-slot="birthday-header"[^>]*>([\s\S]*?)<\/div>/);
  expect(match, "la cabecera del cumpleaños").not.toBeNull();
  return { open: match![0].slice(0, match![0].indexOf(">") + 1), inner: match![1] };
};

afterEach(() => {
  watched.value = undefined;
});

describe("PersonForm · «Quitar» del cumpleaños", () => {
  it("va en la misma fila que «Cumpleaños», a la derecha", () => {
    const { open, inner } = header(render(1));
    expect(open).toMatch(/\bflex\b/);
    expect(open).toContain("justify-between");
    expect(inner).toMatch(/<p id="birthday-label"[^>]*>Cumpleaños <span[^>]*>· opcional<\/span><\/p>/);
    expect(inner).toMatch(/<button type="button"[^>]*>Quitar<\/button>$/);
  });

  it("no se posiciona en absoluto ni sale de un fieldset", () => {
    const html = render(1);
    const quitar = html.match(/<button[^>]*>Quitar<\/button>/)?.[0] ?? "";
    expect(quitar).not.toBe("");
    expect(quitar).not.toMatch(/\b(absolute|fixed|top-\S+|right-\S+)\b/);
    // El cumpleaños no es un fieldset con leyenda: lo que venga antes del
    // «Quitar» desde «Relación» no abre otro fieldset.
    const fromBirthday = html.slice(html.indexOf("</fieldset>") + "</fieldset>".length, html.indexOf(">Quitar<"));
    expect(fromBirthday).not.toMatch(/<fieldset|<legend/);
  });

  it("el grupo se nombra con la etiqueta, sin el texto de «Quitar»", () => {
    const html = render(1);
    expect(html).toContain('role="group" aria-labelledby="birthday-label"');
    const label = html.match(/<p id="birthday-label"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? "";
    expect(label).not.toContain("Quitar");
  });

  it("sin cumpleaños no sale", () => {
    const html = render(undefined);
    expect(header(html).inner).not.toContain("Quitar");
    expect(html).not.toContain(">Quitar<");
  });
});
