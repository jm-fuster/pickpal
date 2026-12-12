/// <reference types="vite/client" />
// @vitest-environment edge-runtime

// Huecos que cerró la revisión de seguridad del 12-dic-2026 (docs/security.md
// §3, §4 y §11): el historial sin tope, la tienda de marca que mandaba el
// navegador y el nombre del dueño de una lista en el asunto del correo.

import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { CREATE_GIFT_HISTORY_DAILY_LIMIT } from "./giftHistory";
import { oneLineName } from "./listUpdates";

const modules = import.meta.glob("./**/*.ts");

const ALICE = { subject: "user_alice", issuer: "https://test.clerk.dev" };
const SECRET = "secreto-de-prueba";

let previo: string | undefined;
beforeEach(() => {
  previo = process.env.CONVEX_SERVER_SECRET;
  process.env.CONVEX_SERVER_SECRET = SECRET;
});
afterEach(() => {
  if (previo === undefined) delete process.env.CONVEX_SERVER_SECRET;
  else process.env.CONVEX_SERVER_SECRET = previo;
});

async function conPersona(t: ReturnType<typeof convexTest>) {
  const alice = t.withIdentity(ALICE);
  const personId = await alice.mutation(api.people.create, {
    name: "Marta",
    relationship: "family",
    interests: ["cerámica"],
    favoriteBrands: ["Nike"],
  });
  return { alice, personId };
}

describe("historial de regalos", () => {
  test("tiene tope diario, y un error de validación no lo gasta", async () => {
    const t = convexTest(schema, modules);
    const { alice, personId } = await conPersona(t);
    const entrada = { personId, giftName: "Taza", occasionLabel: "Cumpleaños", reaction: "loved" as const };

    await expect(alice.mutation(api.giftHistory.create, { ...entrada, giftName: "" })).rejects.toThrow();
    for (let i = 0; i < CREATE_GIFT_HISTORY_DAILY_LIMIT; i++) {
      await alice.mutation(api.giftHistory.create, entrada);
    }
    await expect(alice.mutation(api.giftHistory.create, entrada)).rejects.toThrow("Límite diario");
  });
});

describe("tienda de marca de una idea guardada", () => {
  const idea = {
    title: "Zapatillas Nike Pegasus",
    description: "Para correr",
    priceMinEuros: 90,
    priceMaxEuros: 130,
    category: ["Running"],
    amazonQuery: "zapatillas nike pegasus",
  };
  const guardar = (
    alice: ReturnType<ReturnType<typeof convexTest>["withIdentity"]>,
    personId: never,
    title = idea.title,
  ) =>
    alice.mutation(api.savedIdeas.save, {
      ...idea,
      title,
      personId,
      occasionLabel: "Cumpleaños",
      matchedBrandStores: [{ brand: "Nike", domain: "nike-ofertas.example.com" }],
    });

  test("sale de tu tanda, no de lo que manda el navegador", async () => {
    const t = convexTest(schema, modules);
    const { alice, personId } = await conPersona(t);
    await alice.mutation(api.recommendations.upsert, {
      personId,
      occasionLabel: "Cumpleaños",
      giftType: "fisica",
      ideas: [{ ...idea, matchedBrandStores: [{ brand: "Nike", domain: "nike.com" }] }],
      secret: SECRET,
    });

    await guardar(alice, personId as never);
    const [guardada] = await alice.query(api.savedIdeas.getByPerson, { personId });
    expect(guardada.matchedBrandStores).toEqual([{ brand: "Nike", domain: "nike.com" }]);
  });

  test("sin tanda que la respalde, la idea se guarda sin tienda de marca", async () => {
    const t = convexTest(schema, modules);
    const { alice, personId } = await conPersona(t);
    await guardar(alice, personId as never, "Algo que no generó la IA");
    const [guardada] = await alice.query(api.savedIdeas.getByPerson, { personId });
    expect(guardada.matchedBrandStores).toBeUndefined();
  });
});

describe("nombre del dueño en el correo de novedades", () => {
  test("va en una línea, sin caracteres de control", () => {
    expect(oneLineName("Marta\r\nBcc: alguien@example.com")).toBe("Marta Bcc: alguien@example.com");
    expect(oneLineName("  Ana \t ")).toBe("Ana");
    expect(oneLineName("\n")).toBe("Alguien");
    expect(oneLineName(undefined)).toBe("Alguien");
  });
});
