import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// «Quitar» del cumpleaños (19-dic-2026). Iba en `absolute top-0 right-0`
// dentro de un fieldset, y como la leyenda se dibuja en el borde del fieldset,
// `top-0` caía debajo de ella: el botón quedaba montado sobre el borde del
// campo de la fecha. Ahora, en el móvil, va dentro del campo, a la derecha y
// centrado en vertical; en el ordenador, en la fila de «Cumpleaños».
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

/** Un bloque con `data-slot`: su etiqueta de apertura y lo de dentro. */
const slot = (html: string, name: string) => {
  const start = html.indexOf(`<div data-slot="${name}"`);
  expect(start, `el bloque ${name}`).toBeGreaterThan(-1);
  // Los dos bloques solo tienen botones y textos dentro: el primer </div>
  // tras la apertura es el suyo.
  const end = html.indexOf("</div>", start);
  const block = html.slice(start, end);
  const openEnd = block.indexOf(">") + 1;
  return { open: block.slice(0, openEnd), inner: block.slice(openEnd) };
};

const classes = (tag: string) => (tag.match(/class="([^"]*)"/)?.[1] ?? "").split(/\s+/);
const quitarIn = (inner: string) => inner.match(/<button[^>]*>Quitar<\/button>/)?.[0];

afterEach(() => {
  watched.value = undefined;
});

describe("PersonForm · «Quitar» del cumpleaños", () => {
  it("en el móvil va dentro del campo de la fecha, a la derecha y centrado", () => {
    const field = slot(render(1), "birthday-field");
    // La caja que comparten el campo y «Quitar»: la referencia del absoluto.
    expect(classes(field.open)).toEqual(expect.arrayContaining(["relative", "md:hidden"]));
    const [picker, quitar] = field.inner.match(/<button[\s\S]*?<\/button>/g) ?? [];
    expect(picker).toContain("1 de enero");
    expect(quitar).toBe(quitarIn(field.inner));
    // A toda la altura del campo y pegado a su derecha, con el texto centrado.
    expect(classes(quitar!)).toEqual(
      expect.arrayContaining(["absolute", "inset-y-0", "right-0", "flex", "items-center"]),
    );
    // `touch-target` lo pasaría a `relative` en táctil y lo sacaría del campo.
    expect(classes(quitar!)).not.toContain("touch-target");
    expect(classes(quitar!).some((c) => /^(top|bottom)-/.test(c))).toBe(false);
    // El texto de la fecha deja sitio a «Quitar» y no se mete debajo.
    expect(classes(picker!)).toContain("pr-20");
    expect(picker).toMatch(/<span class="truncate">1 de enero/);
  });

  it("en el ordenador va en la fila de «Cumpleaños», a la derecha", () => {
    const { open, inner } = slot(render(1), "birthday-header");
    expect(classes(open)).toEqual(expect.arrayContaining(["flex", "justify-between"]));
    expect(inner).toMatch(/^<p id="birthday-label"[^>]*>Cumpleaños <span[^>]*>· opcional<\/span><\/p>/);
    const quitar = quitarIn(inner);
    expect(quitar).toBeDefined();
    expect(classes(quitar!)).toEqual(expect.arrayContaining(["hidden", "md:inline"]));
    expect(classes(quitar!)).not.toContain("absolute");
  });

  it("el cumpleaños es un grupo con nombre, no un fieldset con leyenda", () => {
    const html = render(1);
    // Lo que va de «Relación» (el único fieldset) al final del formulario.
    const birthday = html.slice(html.indexOf("</fieldset>") + "</fieldset>".length);
    expect(birthday).not.toMatch(/<fieldset|<legend/);
    expect(birthday).toContain('role="group" aria-labelledby="birthday-label"');
    const label = html.match(/<p id="birthday-label"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? "";
    expect(label).not.toContain("Quitar");
  });

  it("sin cumpleaños no sale, y el campo no reserva su hueco", () => {
    const html = render(undefined);
    expect(html).not.toContain(">Quitar<");
    const field = slot(html, "birthday-field");
    expect(field.inner).toContain("Elegir el día");
    expect(classes(field.inner.match(/<button[^>]*>/)![0])).not.toContain("pr-20");
  });
});
