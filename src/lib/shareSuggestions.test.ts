import { describe, expect, it } from "vitest";
import { invitationText, pickSuggestions, sameNameAsEmail } from "./shareSuggestions";

describe("pickSuggestions", () => {
  it("quita a quien ya tiene acceso, sin mirar mayúsculas", () => {
    const out = pickSuggestions(
      [
        { email: "laura@x.com", name: "Laura Gómez" },
        { email: "pablo@x.com", name: "Pablo" },
      ],
      ["LAURA@x.com", null],
    );
    expect(out.map((s) => s.email)).toEqual(["pablo@x.com"]);
  });

  it("usa el nombre de pila, o lo de antes de la arroba si no hay nombre", () => {
    const out = pickSuggestions(
      [
        { email: "laura@x.com", name: "Laura Gómez" },
        { email: "ana.r@x.com", name: null },
      ],
      [],
    );
    expect(out.map((s) => [s.label, s.initial])).toEqual([
      ["Laura", "L"],
      ["ana.r", "A"],
    ]);
  });

  it("si dos se llaman igual, nombre completo; si aun así chocan, el email", () => {
    const out = pickSuggestions(
      [
        { email: "a@x.com", name: "Laura Gómez" },
        { email: "b@x.com", name: "Laura Ruiz" },
        { email: "c@x.com", name: "Pablo" },
        { email: "d@x.com", name: "Pablo" },
      ],
      [],
    );
    expect(out.map((s) => s.label)).toEqual(["Laura Gómez", "Laura Ruiz", "c@x.com", "d@x.com"]);
  });

  it("enseña como mucho las que caben", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ email: `p${i}@x.com`, name: `P${i}` }));
    expect(pickSuggestions(many, [])).toHaveLength(4);
  });
});

describe("invitationText", () => {
  it("dice qué se comparte, con qué email entrar y dónde", () => {
    expect(invitationText({ kind: "person", personName: "Marta" }, "laura@x.com", "https://pickpal.app/")).toBe(
      "Quiero compartirte la ficha de Marta en PickPal, para que no le repitamos regalos. Hazte una cuenta con este email (laura@x.com) y te la comparto: https://pickpal.app/",
    );
    expect(invitationText({ kind: "list" }, "a@x.com", "u")).toContain("mi lista de regalos");
    expect(invitationText({ kind: "people", count: 4 }, "a@x.com", "u")).toContain(
      "las fichas de 4 personas en PickPal, para que no les repitamos regalos. Hazte una cuenta con este email (a@x.com) y te las comparto",
    );
    expect(invitationText({ kind: "managed", forName: "Lucía" }, "a@x.com", "u")).toContain("la lista de regalos de Lucía");
  });
});

describe("sameNameAsEmail", () => {
  it("encuentra el nombre antes de la @, sin tildes ni mayúsculas", () => {
    expect(sameNameAsEmail("Pablo", "pablo.garcia@gmail.com")).toBe(true);
    expect(sameNameAsEmail("Abuela Pilar", "pilar_r@hotmail.com")).toBe(true);
    expect(sameNameAsEmail("Íñigo", "inigo92@gmail.com")).toBe(true);
  });

  it("no se fía de trozos ni del dominio", () => {
    expect(sameNameAsEmail("Pablo", "pablito@gmail.com")).toBe(false);
    expect(sameNameAsEmail("Gmail", "ana@gmail.com")).toBe(false);
    expect(sameNameAsEmail("Ana", "ana@gmail.com")).toBe(true);
    expect(sameNameAsEmail("Mª Luz", "luz@x.com")).toBe(true);
    expect(sameNameAsEmail("Bea", "")).toBe(false);
  });
});
