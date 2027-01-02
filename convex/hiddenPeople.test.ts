/// <reference types="vite/client" />
// @vitest-environment edge-runtime

// «Ocultar de Seres queridos» (convex/hiddenPeople.ts): es de cada uno, no quita el
// acceso, y los avisos solo se callan si se pidió silenciarlos.

import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { GIFT_PUSH_DELAY_MS, type GiftEvent } from "./giftPush";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
type T = ReturnType<typeof convexTest>;

const quien = (id: string) => ({
  subject: `user_${id}`,
  issuer: "https://test.clerk.dev",
  email: `${id}@example.com`,
  givenName: id,
});
const ALICE = quien("alice");
const BOB = quien("bob");
const EVE = quien("eve");

beforeEach(() => {
  // El cumpleaños del 17-oct cae a 7 días. Con los temporizadores parados, lo
  // programado (los avisos de regalos a medias) no se ejecuta.
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-10T08:00:00Z"));
});
afterEach(() => vi.useRealTimers());

/** Alice crea la ficha de Marta y la comparte con Bob; los dos quieren avisos a 7 días. */
async function setup(t: T) {
  const alice = t.withIdentity(ALICE);
  const bob = t.withIdentity(BOB);
  const marta = await alice.mutation(api.people.create, { name: "Marta", relationship: "family", interests: [] });
  const cumple = await alice.mutation(api.importantDates.create, {
    personId: marta,
    label: "Cumpleaños",
    month: 10,
    day: 17,
    recurring: true,
  });
  await alice.mutation(api.personShares.invite, { personId: marta, clerkUserId: BOB.subject });
  for (const u of [alice, bob]) {
    await u.mutation(api.settings.setMine, { emailNotificationsEnabled: true, emailNotifyDaysBefore: [7] });
  }
  return { alice, bob, marta, cumple };
}

const filas = (t: T) => t.run((ctx) => ctx.db.query("hiddenPeople").collect());

/** Quién recibiría hoy un aviso de fecha. */
const avisados = async (t: T) =>
  (await t.action(internal.notifications.findEventsNeedingEmail, {}))
    .filter((u) => u.events.length > 0)
    .map((u) => u.clerkUserId)
    .sort();

describe("ocultar y volver a mostrar", () => {
  test("es de cada uno y no quita el acceso", async () => {
    const t = convexTest(schema, modules);
    const { alice, bob, marta } = await setup(t);
    await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: false });

    expect(await bob.query(api.hiddenPeople.mine, {})).toEqual([{ personId: marta, muted: false }]);
    expect(await alice.query(api.hiddenPeople.mine, {})).toEqual([]);
    // La ficha sigue abriéndose, y la lista completa la sigue dando.
    expect((await bob.query(api.people.getById, { id: marta }))?.name).toBe("Marta");
    expect(await bob.query(api.people.getAll, {})).toHaveLength(1);
  });

  test("ocultarla otra vez cambia los avisos sin repetir la fila", async () => {
    const t = convexTest(schema, modules);
    const { alice, marta } = await setup(t);
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: false });
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    expect(await alice.query(api.hiddenPeople.mine, {})).toEqual([{ personId: marta, muted: true }]);
    expect(await filas(t)).toHaveLength(1);
  });

  test("volver a mostrarla solo toca la fila propia, y repetirlo no falla", async () => {
    const t = convexTest(schema, modules);
    const { alice, bob, marta } = await setup(t);
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    await alice.mutation(api.hiddenPeople.show, { personId: marta });
    await alice.mutation(api.hiddenPeople.show, { personId: marta });
    expect(await alice.query(api.hiddenPeople.mine, {})).toEqual([]);
    expect(await bob.query(api.hiddenPeople.mine, {})).toHaveLength(1);
  });

  test("sin acceso a la ficha o sin sesión, no se puede", async () => {
    const t = convexTest(schema, modules);
    const { marta } = await setup(t);
    await expect(
      t.withIdentity(EVE).mutation(api.hiddenPeople.hide, { personId: marta, muted: true }),
    ).rejects.toThrow("Persona no encontrada.");
    await expect(t.mutation(api.hiddenPeople.hide, { personId: marta, muted: true })).rejects.toThrow();
    await expect(t.mutation(api.hiddenPeople.show, { personId: marta })).rejects.toThrow();
    await expect(t.query(api.hiddenPeople.mine, {})).rejects.toThrow();
    expect(await filas(t)).toEqual([]);
  });
});

describe("los avisos", () => {
  test("recordatorios de fechas: solo se callan silenciando, y solo los tuyos", async () => {
    const t = convexTest(schema, modules);
    const { bob, marta } = await setup(t);
    await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: false });
    expect(await avisados(t)).toEqual([ALICE.subject, BOB.subject]);

    await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    expect(await avisados(t)).toEqual([ALICE.subject]);

    await bob.mutation(api.hiddenPeople.show, { personId: marta });
    expect(await avisados(t)).toEqual([ALICE.subject, BOB.subject]);
  });

  test("«¿Qué le regalaste?»: igual", async () => {
    const t = convexTest(schema, modules);
    const { alice, bob, marta } = await setup(t);
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: false });
    expect(await alice.query(api.giftAsks.pending, {})).toHaveLength(1);
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    expect(await alice.query(api.giftAsks.pending, {})).toEqual([]);
    expect(await bob.query(api.giftAsks.pending, {})).toHaveLength(1);
  });

  test("«Ya ha nacido»: igual", async () => {
    const t = convexTest(schema, modules);
    const { alice, marta } = await setup(t);
    await alice.mutation(api.importantDates.create, {
      personId: marta,
      label: "Nacimiento de Leo",
      month: 10,
      day: 1,
      year: 2026,
      recurring: false,
    });
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: false });
    expect(await alice.query(api.birthOffers.pending, {})).toHaveLength(1);
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    expect(await alice.query(api.birthOffers.pending, {})).toEqual([]);
  });

  test("novedades de la lista que guardó en esa ficha: al volver a mostrarla, salen", async () => {
    const t = convexTest(schema, modules);
    const { bob, marta } = await setup(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("listShares", {
        ownerClerkUserId: EVE.subject,
        readerClerkUserId: BOB.subject,
        ownerName: "Marta",
        personId: marta,
      });
      await ctx.db.insert("listItems", { ownerClerkUserId: EVE.subject, title: "Una bufanda" });
    });
    const novedades = async () =>
      (await t.action(internal.notifications.findEventsNeedingEmail, {})).find((u) => u.clerkUserId === BOB.subject)
        ?.listUpdates ?? [];

    await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: false });
    expect(await novedades()).toHaveLength(1);
    await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    expect(await novedades()).toEqual([]);
    await bob.mutation(api.hiddenPeople.show, { personId: marta });
    expect(await novedades()).toMatchObject([{ count: 1 }]);
  });

  test("regalos a medias: igual", async () => {
    const t = convexTest(schema, modules);
    const { alice, bob, marta, cumple } = await setup(t);
    const id = (await alice.mutation(api.savedIdeas.save, {
      personId: marta,
      importantDateId: cumple,
      occasionLabel: "Cumpleaños",
      title: "Cafetera",
      description: "x",
      priceMinEuros: 90,
      priceMaxEuros: 90,
      category: ["hogar"],
      amazonQuery: "cafetera",
      giftType: "fisica",
    })) as Id<"savedIdeas">;
    await alice.mutation(api.savedIdeas.claim, { id });
    vi.setSystemTime(Date.now() + GIFT_PUSH_DELAY_MS);
    await bob.mutation(api.savedIdeas.claim, { id });

    const paraQuien = async () => {
      const events = await t.run(async (ctx) =>
        (await ctx.db.system.query("_scheduled_functions").collect())
          .filter((f) => f.name.includes("sendGiftPush"))
          .map((f) => (f.args[0] as { event: GiftEvent }).event),
      );
      const out: string[] = [];
      for (const event of events) {
        for (const m of await t.query(internal.giftPush.messagesFor, { event })) out.push(m.clerkUserId);
      }
      return out;
    };
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: false });
    expect(await paraQuien()).toEqual([ALICE.subject]);
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    expect(await paraQuien()).toEqual([]);
  });
});

test("la tarjeta de ficha recién compartida: solo se calla silenciando", async () => {
  const t = convexTest(schema, modules);
  const { bob, marta } = await setup(t);
  const recibidas = async () => (await bob.query(api.personShares.incoming, {})).length;
  await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: false });
  expect(await recibidas()).toBe(1);
  await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
  expect(await recibidas()).toBe(0);
  await bob.mutation(api.hiddenPeople.show, { personId: marta });
  expect(await recibidas()).toBe(1);
});

describe("si la ficha silenciada desaparece, lo callado de su lista no llega de golpe", () => {
  for (const camino of ["desligarse", "borrarla la dueña"]) {
    test(camino, async () => {
      const t = convexTest(schema, modules);
      const { alice, bob, marta } = await setup(t);
      const duena = t.withIdentity(quien("marta"));
      const { shareId } = await duena.mutation(api.lists.invite, { readerClerkUserId: BOB.subject });
      await bob.mutation(api.lists.associate, { shareId, personId: marta });
      await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
      const pasa = () => vi.setSystemTime(Date.now() + 86_400_000);
      const novedades = async () =>
        (await t.action(internal.notifications.findEventsNeedingEmail, {})).find((u) => u.clerkUserId === BOB.subject)
          ?.listUpdates ?? [];
      pasa();
      await duena.mutation(api.lists.addItem, { title: "Una cafetera" });
      pasa();
      if (camino === "desligarse") await bob.mutation(api.personShares.leave, { personId: marta });
      else await alice.mutation(api.people.remove, { id: marta });
      expect(await novedades()).toEqual([]);
      // Lo que apunte desde ahora sí se avisa.
      pasa();
      await duena.mutation(api.lists.addItem, { title: "Un libro" });
      expect(await novedades()).toHaveLength(1);
    });
  }
});

describe("no deja filas sueltas", () => {
  test("al desligarse: si se la vuelven a compartir, sale en la lista", async () => {
    const t = convexTest(schema, modules);
    const { alice, bob, marta } = await setup(t);
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    await bob.mutation(api.personShares.leave, { personId: marta });
    expect((await filas(t)).map((f) => f.clerkUserId)).toEqual([ALICE.subject]);
  });

  test("al borrar la ficha, las de todos", async () => {
    const t = convexTest(schema, modules);
    const { alice, bob, marta } = await setup(t);
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: false });
    await alice.mutation(api.people.remove, { id: marta });
    expect(await filas(t)).toEqual([]);
  });

  test("al borrar la cuenta, las suyas; quien hereda la ficha conserva la suya", async () => {
    const t = convexTest(schema, modules);
    const { alice, bob, marta } = await setup(t);
    await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
    await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: false });
    await alice.mutation(api.account.deleteMyAccount, {});
    expect(await filas(t)).toMatchObject([{ clerkUserId: BOB.subject, muted: false }]);
  });
});

test("la exportación dice cuáles ocultaste, tuyas y compartidas, y nada de los demás", async () => {
  const t = convexTest(schema, modules);
  const { alice, bob, marta } = await setup(t);
  await bob.mutation(api.hiddenPeople.hide, { personId: marta, muted: true });
  expect((await bob.query(api.exportData.mine, {})).fichasQueTeComparten).toMatchObject([
    { nombre: "Marta", oculta: true, avisosSilenciados: true },
  ]);
  expect((await alice.query(api.exportData.mine, {})).seresQueridos).toMatchObject([
    { name: "Marta", oculta: false, avisosSilenciados: false },
  ]);
  await alice.mutation(api.hiddenPeople.hide, { personId: marta, muted: false });
  expect((await alice.query(api.exportData.mine, {})).seresQueridos).toMatchObject([
    { oculta: true, avisosSilenciados: false },
  ]);
});
