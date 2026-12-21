/// <reference types="vite/client" />
// @vitest-environment edge-runtime

// Avisos a quienes regalan algo contigo (21-dic-2026): solo a los demás que
// siguen en ese regalo, solo si sigue siendo verdad dos minutos después, y sin
// decir qué regalo es.

import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { GIFT_PUSH_DELAY_MS, GIFT_PUSH_PER_DAY, type GiftEvent } from "./giftPush";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const quien = (id: string, givenName?: string) => ({ subject: `user_${id}`, issuer: "https://test.clerk.dev", givenName });
const ALICE = quien("alice", "Alicia");
const BOB = quien("bob", "Bob");
const LUIS = quien("luis", "Luis");
type T = ReturnType<typeof convexTest>;

// Con los temporizadores parados, lo programado no se ejecuta: se mira aquí.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-21T10:00:00Z"));
});
afterEach(() => vi.useRealTimers());
const pasan = (ms: number) => vi.setSystemTime(Date.now() + ms);

async function sembrar(t: T) {
  const alice = t.withIdentity(ALICE);
  const personId = await alice.mutation(api.people.create, { name: "Marta López", relationship: "family", interests: [] });
  const cumple = await alice.mutation(api.importantDates.create, {
    personId, label: "Cumpleaños", month: 1, day: 24, recurring: true,
  });
  for (const u of [BOB, LUIS]) await alice.mutation(api.personShares.invite, { personId, clerkUserId: u.subject });
  const id = (await alice.mutation(api.savedIdeas.save, {
    personId, importantDateId: cumple, occasionLabel: "Cumpleaños", title: "Cafetera", description: "x",
    priceMinEuros: 90, priceMaxEuros: 90, category: ["hogar"], amazonQuery: "cafetera", giftType: "fisica" as const,
  })) as Id<"savedIdeas">;
  await alice.mutation(api.savedIdeas.claim, { id });
  pasan(GIFT_PUSH_DELAY_MS);
  return { personId, cumple, id };
}

/** Lo programado hasta ahora. */
const programados = (t: T) =>
  t.run(async (ctx) =>
    (await ctx.db.system.query("_scheduled_functions").collect())
      .filter((f) => f.name.includes("sendGiftPush"))
      .map((f) => (f.args[0] as { event: GiftEvent }).event),
  );
/** Los avisos que saldrían ahora, como «quién: texto». */
const avisos = async (t: T) => {
  const out: string[] = [];
  for (const event of await programados(t)) {
    for (const m of await t.query(internal.giftPush.messagesFor, { event })) {
      out.push(`${m.clerkUserId.slice(5)}: ${m.message.body}`);
    }
  }
  return out;
};

describe("avisos de un regalo a medias", () => {
  test("apuntarse avisa a quien ya lo regalaba, no al resto de la ficha", async () => {
    const t = convexTest(schema, modules);
    const { personId, cumple, id } = await sembrar(t);
    expect(await programados(t)).toEqual([]);
    await t.withIdentity(BOB).mutation(api.savedIdeas.claim, { id });
    expect(await avisos(t)).toEqual(["alice: Bob se ha apuntado · Entre 2"]);

    const [event] = await programados(t);
    const [{ message }] = await t.query(internal.giftPush.messagesFor, { event });
    expect(message).toMatchObject({ title: "Regalo para Marta", url: `/seres-queridos/${personId}?ocasion=${cumple}` });
    expect(JSON.stringify(message)).not.toContain("Cafetera");
  });

  test("comprarlo avisa a los demás; decir que aún no, también", async () => {
    const t = convexTest(schema, modules);
    const { id } = await sembrar(t);
    for (const u of [BOB, LUIS]) await t.withIdentity(u).mutation(api.savedIdeas.claim, { id });
    pasan(GIFT_PUSH_DELAY_MS);
    await t.withIdentity(ALICE).mutation(api.savedIdeas.setBought, { id, bought: true });
    expect((await avisos(t)).slice(-2)).toEqual(["bob: Alicia ya lo ha comprado", "luis: Alicia ya lo ha comprado"]);

    pasan(GIFT_PUSH_DELAY_MS);
    await t.withIdentity(BOB).mutation(api.savedIdeas.setBought, { id, bought: false });
    expect((await avisos(t)).slice(-2)).toEqual([
      "alice: Bob dice que aún no está comprado",
      "luis: Bob dice que aún no está comprado",
    ]);
  });

  test("si lo regalas sin nadie más, no se programa nada", async () => {
    const t = convexTest(schema, modules);
    const { id } = await sembrar(t);
    const alice = t.withIdentity(ALICE);
    await alice.mutation(api.savedIdeas.setBought, { id, bought: true });
    await alice.mutation(api.savedIdeas.unclaim, { id });
    expect(await programados(t)).toEqual([]);
  });

  test("lo que se deshace en menos de dos minutos no avisa a nadie", async () => {
    const t = convexTest(schema, modules);
    const { id } = await sembrar(t);
    const bob = t.withIdentity(BOB);
    await bob.mutation(api.savedIdeas.claim, { id });
    pasan(10_000);
    await bob.mutation(api.savedIdeas.unclaim, { id });
    expect(await avisos(t)).toEqual([]);

    await bob.mutation(api.savedIdeas.claim, { id });
    pasan(GIFT_PUSH_DELAY_MS);
    await bob.mutation(api.savedIdeas.setBought, { id, bought: true });
    pasan(10_000);
    await bob.mutation(api.savedIdeas.setBought, { id, bought: false });
    expect(await avisos(t)).toEqual(["alice: Bob se ha apuntado · Entre 2"]);
  });

  test("quitarse, dejar la ficha o cerrar la cuenta avisa a los que siguen", async () => {
    const t = convexTest(schema, modules);
    const { personId, id } = await sembrar(t);
    for (const u of [BOB, LUIS]) await t.withIdentity(u).mutation(api.savedIdeas.claim, { id });
    pasan(GIFT_PUSH_DELAY_MS);
    await t.withIdentity(BOB).mutation(api.savedIdeas.setBought, { id, bought: true });
    pasan(GIFT_PUSH_DELAY_MS);
    await t.withIdentity(BOB).mutation(api.personShares.leave, { personId });
    expect((await avisos(t)).slice(-2)).toEqual([
      "alice: Bob ya no participa · Falta comprarlo",
      "luis: Bob ya no participa · Falta comprarlo",
    ]);

    await t.withIdentity(LUIS).mutation(api.account.deleteMyAccount, {});
    expect((await avisos(t)).slice(-1)[0]).toBe("alice: Alguien ya no participa · Lo regalas tú");
    expect(JSON.stringify((await programados(t)).slice(-1)[0])).not.toMatch(/luis/i);
  });

  test("no le llega a quien lo apagó, ni si la idea ya no está", async () => {
    const t = convexTest(schema, modules);
    const { id } = await sembrar(t);
    const alice = t.withIdentity(ALICE);
    await t.withIdentity(BOB).mutation(api.savedIdeas.claim, { id });
    await alice.mutation(api.settings.setMine, { giftUpdates: false });
    expect((await alice.query(api.settings.getMine, {})).giftUpdates).toBe(false);
    expect(await avisos(t)).toEqual([]);
    await alice.mutation(api.settings.setMine, { giftUpdates: true });
    expect(await avisos(t)).toHaveLength(1);
    await alice.mutation(api.savedIdeas.give, { id, occasionLabel: "Cumpleaños", year: 2026, reaction: "loved" });
    expect(await avisos(t)).toEqual([]);
  });

  test("al llegar al tope diario deja de avisar, pero apuntarse funciona", async () => {
    const t = convexTest(schema, modules);
    const { id } = await sembrar(t);
    const bob = t.withIdentity(BOB);
    for (let i = 0; i < GIFT_PUSH_PER_DAY + 3; i++) {
      await bob.mutation(api.savedIdeas.claim, { id });
      await bob.mutation(api.savedIdeas.unclaim, { id });
    }
    await bob.mutation(api.savedIdeas.claim, { id });
    expect(await programados(t)).toHaveLength(GIFT_PUSH_PER_DAY);
  });
});
