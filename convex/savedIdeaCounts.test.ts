/// <reference types="vite/client" />
// @vitest-environment edge-runtime

// «3 ideas» en la fila de «Seres queridos» (`savedIdeas.countsByDate`): la
// cifra de ideas guardadas por ocasión, solo de las fichas que ves.

import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const ALICE = { subject: "user_alice", issuer: "https://test.clerk.dev" };
const BOB = { subject: "user_bob", issuer: "https://test.clerk.dev" };

type T = ReturnType<typeof convexTest>;

async function persona(t: T, who = ALICE) {
  return t.withIdentity(who).mutation(api.people.create, { name: "Marta", relationship: "family", interests: [] });
}

async function evento(t: T, personId: Id<"people">, label: string, who = ALICE) {
  return t.withIdentity(who).mutation(api.importantDates.create, { personId, label, month: 12, day: 25 });
}

async function ideas(t: T, personId: Id<"people">, importantDateId: Id<"importantDates">, n: number) {
  await t.run(async (ctx) => {
    for (let i = 0; i < n; i++) {
      await ctx.db.insert("savedIdeas", {
        clerkUserId: ALICE.subject,
        personId,
        importantDateId,
        occasionLabel: "",
        title: `Idea ${i}`,
        description: "",
        priceMinEuros: 10,
        priceMaxEuros: 20,
        category: "otros",
        amazonQuery: "",
      });
    }
  });
}

describe("savedIdeas.countsByDate", () => {
  test("cuenta las ideas de cada ocasión y omite las que no tienen", async () => {
    const t = convexTest(schema, modules);
    const marta = await persona(t);
    const navidad = await evento(t, marta, "Navidad");
    const santo = await evento(t, marta, "Santo");
    await ideas(t, marta, navidad, 3);

    const res = await t.withIdentity(ALICE).query(api.savedIdeas.countsByDate, { dateIds: [navidad, santo, navidad] });

    expect(res).toEqual([{ dateId: navidad, count: 3 }]);
  });

  test("no cuenta las ocasiones de una ficha que no ves", async () => {
    const t = convexTest(schema, modules);
    const deBob = await persona(t, BOB);
    const navidad = await evento(t, deBob, "Navidad", BOB);
    await ideas(t, deBob, navidad, 2);

    expect(await t.withIdentity(ALICE).query(api.savedIdeas.countsByDate, { dateIds: [navidad] })).toEqual([]);
    expect(await t.withIdentity(BOB).query(api.savedIdeas.countsByDate, { dateIds: [navidad] })).toEqual([
      { dateId: navidad, count: 2 },
    ]);
  });

  test("rechaza más de 100 fechas", async () => {
    const t = convexTest(schema, modules);
    const marta = await persona(t);
    const navidad = await evento(t, marta, "Navidad");

    await expect(
      t.withIdentity(ALICE).query(api.savedIdeas.countsByDate, { dateIds: Array(101).fill(navidad) }),
    ).rejects.toThrow();
  });

  test("pide sesión", async () => {
    const t = convexTest(schema, modules);
    await expect(t.query(api.savedIdeas.countsByDate, { dateIds: [] })).rejects.toThrow();
  });
});
