/// <reference types="vite/client" />
// @vitest-environment edge-runtime

// «¿Qué le regalaste?» en la agenda (convex/giftAsks.ts) y el precio del
// historial de regalos.

import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const ALICE = { subject: "user_alice", issuer: "https://test.clerk.dev" };
const BOB = { subject: "user_bob", issuer: "https://test.clerk.dev" };
const EVE = { subject: "user_eve", issuer: "https://test.clerk.dev" };

type T = ReturnType<typeof convexTest>;

async function setup(t: T) {
  return t.run(async (ctx) => {
    const personId = await ctx.db.insert("people", {
      clerkUserId: ALICE.subject,
      name: "Marta Ruiz",
      relationship: "family",
      interests: [],
    });
    const birthday = await ctx.db.insert("importantDates", {
      personId,
      label: "Cumpleaños",
      month: 12,
      day: 5,
      recurring: true,
    });
    const birth = await ctx.db.insert("importantDates", {
      personId,
      label: "Nacimiento de Leo",
      month: 11,
      day: 20,
      year: 2026,
      recurring: false,
    });
    await ctx.db.insert("personShares", { personId, clerkUserId: BOB.subject, role: "invitee" });
    await ctx.db.insert("savedIdeas", {
      clerkUserId: ALICE.subject,
      personId,
      occasionLabel: "Cumpleaños",
      importantDateId: birthday,
      title: "Clase de cerámica",
      description: "",
      priceMinEuros: 40,
      priceMaxEuros: 60,
      category: "experiencias",
      amazonQuery: "",
    });
    return { personId, birthday, birth };
  });
}

describe("giftAsks.pending", () => {
  test("da los eventos con los años ya apuntados, sin nacimientos", async () => {
    const t = convexTest(schema, modules);
    const { personId, birthday } = await setup(t);
    await t.withIdentity(ALICE).mutation(api.giftHistory.create, {
      personId,
      giftName: "Auriculares",
      occasionLabel: "cumpleanos ",
      year: 2025,
      reaction: "loved",
    });

    const pending = await t.withIdentity(ALICE).query(api.giftAsks.pending, {});
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({
      importantDateId: birthday,
      label: "Cumpleaños",
      personName: "Marta Ruiz",
      loggedYears: [2025],
      dismissedYears: [],
      savedIdeas: [{ title: "Clase de cerámica" }],
    });
  });

  test("sale también a quien tiene la ficha compartida, y «Ahora no» es de cada uno", async () => {
    const t = convexTest(schema, modules);
    const { birthday } = await setup(t);
    await t.withIdentity(BOB).mutation(api.giftAsks.dismiss, {
      importantDateId: birthday,
      year: new Date().getUTCFullYear(),
    });

    const bob = await t.withIdentity(BOB).query(api.giftAsks.pending, {});
    const alice = await t.withIdentity(ALICE).query(api.giftAsks.pending, {});
    expect(bob[0].dismissedYears).toEqual([new Date().getUTCFullYear()]);
    expect(alice[0].dismissedYears).toEqual([]);
    expect(await t.withIdentity(EVE).query(api.giftAsks.pending, {})).toEqual([]);
  });
});

describe("giftAsks.dismiss", () => {
  test("no repite filas, solo acepta este año o el anterior y pide acceso", async () => {
    const t = convexTest(schema, modules);
    const { birthday } = await setup(t);
    const year = new Date().getUTCFullYear();

    await t.withIdentity(ALICE).mutation(api.giftAsks.dismiss, { importantDateId: birthday, year });
    await t.withIdentity(ALICE).mutation(api.giftAsks.dismiss, { importantDateId: birthday, year });
    await t.withIdentity(ALICE).mutation(api.giftAsks.dismiss, { importantDateId: birthday, year: year - 1 });
    const rows = await t.run((ctx) => ctx.db.query("giftAskDismissals").collect());
    expect(rows).toHaveLength(2);

    await expect(
      t.withIdentity(ALICE).mutation(api.giftAsks.dismiss, { importantDateId: birthday, year: year - 2 }),
    ).rejects.toThrow("Año inválido");
    await expect(
      t.withIdentity(EVE).mutation(api.giftAsks.dismiss, { importantDateId: birthday, year }),
    ).rejects.toThrow("Ocasión no encontrada");
  });

  test("las filas se van con el evento, con la ficha y con la cuenta", async () => {
    const t = convexTest(schema, modules);
    const { personId, birthday } = await setup(t);
    const year = new Date().getUTCFullYear();
    const count = () => t.run(async (ctx) => (await ctx.db.query("giftAskDismissals").collect()).length);

    await t.withIdentity(ALICE).mutation(api.giftAsks.dismiss, { importantDateId: birthday, year });
    await t.withIdentity(ALICE).mutation(api.importantDates.remove, { id: birthday });
    expect(await count()).toBe(0);

    const christmas: Id<"importantDates"> = await t.run((ctx) =>
      ctx.db.insert("importantDates", { personId, label: "Navidad", month: 12, day: 25, recurring: true }),
    );
    await t.withIdentity(BOB).mutation(api.giftAsks.dismiss, { importantDateId: christmas, year });
    await t.withIdentity(ALICE).mutation(api.giftAsks.dismiss, { importantDateId: christmas, year });
    await t.withIdentity(BOB).mutation(api.account.deleteMyAccount, {});
    expect(await count()).toBe(1);
    await t.withIdentity(ALICE).mutation(api.people.remove, { id: personId });
    expect(await count()).toBe(0);
  });
});

describe("giftHistory: precio", () => {
  test("se guarda en céntimos, se rechaza lo que no cuadra y se borra al editar sin él", async () => {
    const t = convexTest(schema, modules);
    const { personId } = await setup(t);
    const fields = { giftName: "Auriculares", occasionLabel: "Cumpleaños", reaction: "loved" as const };
    const base = { personId, ...fields };

    await t.withIdentity(ALICE).mutation(api.giftHistory.create, { ...base, priceCents: 27900 });
    const [entry] = await t.withIdentity(ALICE).query(api.giftHistory.getByPerson, { personId });
    expect(entry.priceCents).toBe(27900);

    for (const priceCents of [-1, 12.5, 1_000_001]) {
      await expect(
        t.withIdentity(ALICE).mutation(api.giftHistory.create, { ...base, priceCents }),
      ).rejects.toThrow("Precio inválido");
    }

    await t.withIdentity(ALICE).mutation(api.giftHistory.update, { id: entry._id, ...fields });
    const after = await t.run((ctx) => ctx.db.get(entry._id));
    expect(after?.priceCents).toBeUndefined();
  });
});
