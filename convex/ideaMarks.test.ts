/// <reference types="vite/client" />
// @vitest-environment edge-runtime

// «Lo regalo yo» en las ideas de la ficha (12-dic-2026): una idea la regala
// una sola persona, solo quien tiene la ficha puede marcarla, nadie ve el id
// de quien la marcó, «Lo que vas a regalar» la recoge con su precio, y la
// marca se va al irse de la ficha o al borrar la cuenta.

import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const ALICE = { subject: "user_alice", issuer: "https://test.clerk.dev", givenName: "Alicia" };
const BOB = { subject: "user_bob", issuer: "https://test.clerk.dev", givenName: "Bob" };
const EVE = { subject: "user_eve", issuer: "https://test.clerk.dev" };

type T = ReturnType<typeof convexTest>;

const SUGERENCIA = {
  occasionLabel: "Cumpleaños",
  title: "Novela de Elena Ferrante",
  description: "La saga de Nápoles",
  priceMinEuros: 20,
  priceMaxEuros: 25,
  category: ["libros"],
  amazonQuery: "elena ferrante",
  giftType: "fisica" as const,
};

/** Una ficha de Alicia compartida con Bob, con su cumpleaños y una sugerencia guardada. */
async function sembrar(t: T) {
  const alice = t.withIdentity(ALICE);
  const personId = await alice.mutation(api.people.create, {
    name: "Marta",
    relationship: "family",
    interests: ["lectura"],
  });
  const cumple = await alice.mutation(api.importantDates.create, {
    personId,
    label: "Cumpleaños",
    month: 3,
    day: 24,
    recurring: true,
  });
  await alice.mutation(api.personShares.invite, { personId, clerkUserId: BOB.subject });
  const ideaId = (await alice.mutation(api.savedIdeas.save, {
    personId,
    importantDateId: cumple,
    ...SUGERENCIA,
  })) as Id<"savedIdeas">;
  return { personId, cumple, ideaId };
}

const idea = async (t: T, who: typeof ALICE | typeof BOB, personId: Id<"people">) =>
  (await t.withIdentity(who).query(api.savedIdeas.getByPerson, { personId }))[0];

describe("savedIdeas.claim", () => {
  test("la marca quien tiene la ficha; ella la ve suya y el otro, con su nombre", async () => {
    const t = convexTest(schema, modules);
    const { personId, ideaId } = await sembrar(t);

    expect(await idea(t, ALICE, personId)).toMatchObject({ givenBy: null, giverName: null });
    await t.withIdentity(BOB).mutation(api.savedIdeas.claim, { id: ideaId });

    expect(await idea(t, BOB, personId)).toMatchObject({ givenBy: "me" });
    expect(await idea(t, ALICE, personId)).toMatchObject({ givenBy: "other", giverName: "Bob" });
    // El id de quien la marcó no sale nunca.
    expect(JSON.stringify(await idea(t, ALICE, personId))).not.toContain(BOB.subject);
  });

  test("una sola persona: la segunda no la pisa, y marcarla otra vez no hace nada", async () => {
    const t = convexTest(schema, modules);
    const { personId, ideaId } = await sembrar(t);
    await t.withIdentity(BOB).mutation(api.savedIdeas.claim, { id: ideaId });
    await t.withIdentity(BOB).mutation(api.savedIdeas.claim, { id: ideaId });

    await expect(t.withIdentity(ALICE).mutation(api.savedIdeas.claim, { id: ideaId })).rejects.toThrow(
      /otra persona/,
    );
    // Alicia tampoco puede quitarle la marca a Bob.
    await t.withIdentity(ALICE).mutation(api.savedIdeas.unclaim, { id: ideaId });
    expect(await idea(t, BOB, personId)).toMatchObject({ givenBy: "me" });

    await t.withIdentity(BOB).mutation(api.savedIdeas.unclaim, { id: ideaId });
    expect(await idea(t, ALICE, personId)).toMatchObject({ givenBy: null });
  });

  test("sin la ficha no se marca, ni se cambia el precio", async () => {
    const t = convexTest(schema, modules);
    const { ideaId } = await sembrar(t);
    await expect(t.withIdentity(EVE).mutation(api.savedIdeas.claim, { id: ideaId })).rejects.toThrow(/No autorizado/);
    await expect(
      t.withIdentity(EVE).mutation(api.savedIdeas.setPrice, { id: ideaId, priceCents: 100 }),
    ).rejects.toThrow(/No autorizado/);
  });
});

describe("savedIdeas.setPrice", () => {
  test("deja un precio cerrado y rechaza lo que no es un precio", async () => {
    const t = convexTest(schema, modules);
    const { personId, ideaId } = await sembrar(t);
    await t.withIdentity(ALICE).mutation(api.savedIdeas.setPrice, { id: ideaId, priceCents: 2250 });
    expect(await idea(t, ALICE, personId)).toMatchObject({ priceMinEuros: 22.5, priceMaxEuros: 22.5 });

    for (const priceCents of [0, -100, 12.5, 2_000_000]) {
      await expect(
        t.withIdentity(ALICE).mutation(api.savedIdeas.setPrice, { id: ideaId, priceCents }),
      ).rejects.toThrow(/Precio inválido/);
    }
  });
});

describe("savedIdeas.myGifts", () => {
  test("recoge tus ideas marcadas con su persona, su ocasión y su precio", async () => {
    const t = convexTest(schema, modules);
    const { personId, cumple, ideaId } = await sembrar(t);
    const propia = await t.withIdentity(ALICE).mutation(api.savedIdeas.addOwn, {
      personId,
      importantDateId: null,
      title: "Clase de cerámica",
    });
    await t.withIdentity(ALICE).mutation(api.savedIdeas.claim, { id: ideaId });
    await t.withIdentity(ALICE).mutation(api.savedIdeas.claim, { id: propia });

    const regalos = await t.withIdentity(ALICE).query(api.savedIdeas.myGifts, {});
    expect(regalos).toHaveLength(2);
    expect(regalos.find((g) => g.ideaId === ideaId)).toMatchObject({
      title: "Novela de Elena Ferrante",
      personId,
      personName: "Marta",
      importantDateId: cumple,
      occasionLabel: "Cumpleaños",
      priceMinCents: 2000,
      priceMaxCents: 2500,
    });
    // Una idea tuya sin precio no suma 0 €: no tiene precio.
    expect(regalos.find((g) => g.ideaId === propia)).toMatchObject({
      source: "own",
      occasionLabel: null,
      priceMinCents: null,
      priceMaxCents: null,
    });
    // Las de Alicia no son de Bob.
    expect(await t.withIdentity(BOB).query(api.savedIdeas.myGifts, {})).toEqual([]);
  });
});

describe("la marca se va con quien la puso", () => {
  test("al irse de la ficha compartida", async () => {
    const t = convexTest(schema, modules);
    const { personId, ideaId } = await sembrar(t);
    await t.withIdentity(BOB).mutation(api.savedIdeas.claim, { id: ideaId });
    await t.withIdentity(BOB).mutation(api.personShares.leave, { personId });

    expect(await idea(t, ALICE, personId)).toMatchObject({ givenBy: null, giverName: null });
    expect(await t.withIdentity(BOB).query(api.savedIdeas.myGifts, {})).toEqual([]);
  });

  test("al borrar la cuenta", async () => {
    const t = convexTest(schema, modules);
    const { personId, ideaId } = await sembrar(t);
    await t.withIdentity(BOB).mutation(api.savedIdeas.claim, { id: ideaId });
    await t.withIdentity(BOB).mutation(api.account.deleteMyAccount, {});

    const doc = await t.run((ctx) => ctx.db.get(ideaId));
    expect(doc?.giverClerkUserId).toBeUndefined();
    expect(doc?.giverName).toBeUndefined();
    expect(await idea(t, ALICE, personId)).toMatchObject({ givenBy: null });
  });

  test("y en la exportación solo sale si la marcaste tú", async () => {
    const t = convexTest(schema, modules);
    const { ideaId } = await sembrar(t);
    await t.withIdentity(BOB).mutation(api.savedIdeas.claim, { id: ideaId });

    const deAlicia = await t.withIdentity(ALICE).query(api.exportData.mine, {});
    // Bob sale en «compartidoCon», pero su marca no.
    const ideas = JSON.stringify(deAlicia.seresQueridos[0].ideasGuardadas);
    expect(ideas).not.toContain(BOB.subject);
    expect(ideas).not.toContain("Bob");
    expect(deAlicia.seresQueridos[0].ideasGuardadas[0]).toMatchObject({ loRegalasTu: false });

    const deBob = await t.withIdentity(BOB).query(api.exportData.mine, {});
    expect(deBob.fichasQueTeComparten[0].ideasQueVasARegalar).toEqual([
      { titulo: "Novela de Elena Ferrante", precioMinEuros: 20, precioMaxEuros: 25, comprado: false, entreCuantos: null },
    ]);
  });
});

describe("savedIdeas.setBought", () => {
  test("solo quien la regala; el resto de la ficha no se entera", async () => {
    const t = convexTest(schema, modules);
    const { personId, ideaId } = await sembrar(t);
    const alice = t.withIdentity(ALICE);
    const bob = t.withIdentity(BOB);
    // Sin marca no hay nada que comprar.
    await expect(bob.mutation(api.savedIdeas.setBought, { id: ideaId, bought: true })).rejects.toThrow(/Lo regalo yo/);

    await bob.mutation(api.savedIdeas.claim, { id: ideaId });
    await expect(alice.mutation(api.savedIdeas.setBought, { id: ideaId, bought: true })).rejects.toThrow(/Lo regalo yo/);
    await expect(
      t.withIdentity(EVE).mutation(api.savedIdeas.setBought, { id: ideaId, bought: true }),
    ).rejects.toThrow(/No autorizado/);

    await bob.mutation(api.savedIdeas.setBought, { id: ideaId, bought: true });
    expect(await idea(t, BOB, personId)).toMatchObject({ givenBy: "me", bought: true });
    expect((await bob.query(api.savedIdeas.myGifts, {}))[0]).toMatchObject({ bought: true });
    const deAlicia = await idea(t, ALICE, personId);
    expect(deAlicia).toMatchObject({ givenBy: "other", bought: false });
    expect(deAlicia).not.toHaveProperty("boughtAt");

    // Exportación: en la de Bob sí, en la de Alicia no.
    expect((await bob.query(api.exportData.mine, {})).fichasQueTeComparten[0].ideasQueVasARegalar[0]).toMatchObject({
      comprado: true,
    });
    const [exportada] = (await alice.query(api.exportData.mine, {})).seresQueridos[0].ideasGuardadas;
    expect(exportada).toMatchObject({ loRegalasTu: false, comprado: false });
    expect(exportada).not.toHaveProperty("boughtAt");
  });

  test("se deshace, y se va con la marca", async () => {
    const t = convexTest(schema, modules);
    const { personId, ideaId } = await sembrar(t);
    const bob = t.withIdentity(BOB);
    const comprar = async () => {
      await bob.mutation(api.savedIdeas.claim, { id: ideaId });
      await bob.mutation(api.savedIdeas.setBought, { id: ideaId, bought: true });
    };
    const boughtAt = () => t.run(async (ctx) => (await ctx.db.get(ideaId))?.boughtAt ?? null);

    await comprar();
    await bob.mutation(api.savedIdeas.setBought, { id: ideaId, bought: false });
    expect(await idea(t, BOB, personId)).toMatchObject({ givenBy: "me", bought: false });

    await comprar();
    await bob.mutation(api.savedIdeas.unclaim, { id: ideaId });
    expect(await boughtAt()).toBeNull();

    await comprar();
    await bob.mutation(api.personShares.leave, { personId });
    expect(await boughtAt()).toBeNull();
  });
});

describe("savedIdeas.setParts", () => {
  test("de 2 a 20, solo quien la regala, y se va con la marca", async () => {
    const t = convexTest(schema, modules);
    const { personId, ideaId } = await sembrar(t);
    const bob = t.withIdentity(BOB);
    const alice = t.withIdentity(ALICE);
    const dividir = (quien: typeof bob, parts: number | null) =>
      quien.mutation(api.savedIdeas.setParts, { id: ideaId, parts });
    await expect(dividir(bob, 2)).rejects.toThrow(/Lo regalo yo/);
    await bob.mutation(api.savedIdeas.claim, { id: ideaId });
    await expect(dividir(alice, 2)).rejects.toThrow(/Lo regalo yo/);
    await expect(dividir(t.withIdentity(EVE), 2)).rejects.toThrow(/No autorizado/);
    for (const mal of [0, 1, 21, 2.5, -3, NaN]) await expect(dividir(bob, mal)).rejects.toThrow(/entre 2 y 20/);

    await dividir(bob, 3);
    expect(await idea(t, BOB, personId)).toMatchObject({ parts: 3 });
    // El precio del regalo no se toca.
    expect((await bob.query(api.savedIdeas.myGifts, {}))[0]).toMatchObject({
      parts: 3,
      priceMinCents: 2000,
      priceMaxCents: 2500,
    });
    expect((await bob.query(api.exportData.mine, {})).fichasQueTeComparten[0].ideasQueVasARegalar[0]).toMatchObject({
      entreCuantos: 3,
    });
    // Alicia no se entera, ni en la ficha ni en su exportación.
    expect(await idea(t, ALICE, personId)).toMatchObject({ givenBy: "other", parts: null });
    const [exportada] = (await alice.query(api.exportData.mine, {})).seresQueridos[0].ideasGuardadas;
    expect(exportada).toMatchObject({ entreCuantos: null });
    expect(exportada).not.toHaveProperty("parts");

    await dividir(bob, null);
    expect(await idea(t, BOB, personId)).toMatchObject({ givenBy: "me", parts: null });
    await dividir(bob, 4);
    await bob.mutation(api.savedIdeas.unclaim, { id: ideaId });
    await bob.mutation(api.savedIdeas.claim, { id: ideaId });
    expect(await idea(t, BOB, personId)).toMatchObject({ givenBy: "me", parts: null });
  });
});

describe("lists.setClaimBought", () => {
  test("lo ve quien marcó, nunca la dueña ni otra lectora, y sobrevive a que lo quite de su lista", async () => {
    const t = convexTest(schema, modules);
    const laura = t.withIdentity({ subject: "user_laura", issuer: "https://test.clerk.dev", givenName: "Laura" });
    const alex = t.withIdentity(ALICE);
    const bob = t.withIdentity(BOB);
    const itemId = await laura.mutation(api.lists.addItem, { title: "Regadera de latón" });
    const fichas: Id<"people">[] = [];
    for (const lector of [ALICE, BOB]) {
      const personId = await t.withIdentity(lector).mutation(api.people.create, {
        name: "Laura",
        relationship: "friend",
        interests: [],
      });
      fichas.push(personId);
      await t.run(async (ctx) => {
        await ctx.db.insert("listShares", {
          ownerClerkUserId: "user_laura",
          readerClerkUserId: lector.subject,
          ownerName: "Laura",
          personId,
        });
      });
    }
    const claimId = await alex.mutation(api.lists.claim, { itemId });
    const deLaura = async () =>
      JSON.stringify([
        await laura.query(api.lists.myItems, {}),
        { ...(await laura.query(api.exportData.mine, {})), exportadoEl: null },
      ]);
    const deBob = async () => JSON.stringify(await bob.query(api.lists.forPerson, { personId: fichas[1] }));
    const antes = [await deLaura(), await deBob()];

    await expect(bob.mutation(api.lists.setClaimBought, { claimId, bought: true })).rejects.toThrow(/Marca no encontrada/);
    await expect(laura.mutation(api.lists.setClaimBought, { claimId, bought: true })).rejects.toThrow(
      /Marca no encontrada/,
    );
    await alex.mutation(api.lists.setClaimBought, { claimId, bought: true });
    // Dividirlo sigue la misma regla.
    await expect(bob.mutation(api.lists.setClaimParts, { claimId, parts: 3 })).rejects.toThrow(/Marca no encontrada/);
    await expect(laura.mutation(api.lists.setClaimParts, { claimId, parts: 3 })).rejects.toThrow(/Marca no encontrada/);
    await alex.mutation(api.lists.setClaimParts, { claimId, parts: 3 });

    expect([await deLaura(), await deBob()]).toEqual(antes);
    const [lista] = await alex.query(api.lists.forPerson, { personId: fichas[0] });
    expect(lista.items[0]).toMatchObject({ state: "mine", bought: true, parts: 3 });
    expect((await alex.query(api.lists.myGifts, {}))[0]).toMatchObject({ parts: 3 });
    expect((await alex.query(api.exportData.mine, {})).marcasEnListasDeOtros[0]).toMatchObject({
      comprado: true,
      entreCuantos: 3,
    });

    await laura.mutation(api.lists.removeItem, { id: itemId, reason: "got" });
    const [despues] = await alex.query(api.lists.forPerson, { personId: fichas[0] });
    expect(despues.removed[0]).toMatchObject({ reason: "got", bought: true, parts: 3 });
  });

  test("ya regalado no se cambia", async () => {
    const t = convexTest(schema, modules);
    const laura = t.withIdentity({ subject: "user_laura", issuer: "https://test.clerk.dev" });
    const alex = t.withIdentity(ALICE);
    const itemId = await laura.mutation(api.lists.addItem, { title: "Vela" });
    await t.run(async (ctx) => {
      await ctx.db.insert("listShares", { ownerClerkUserId: "user_laura", readerClerkUserId: ALICE.subject });
    });
    const claimId = await alex.mutation(api.lists.claim, { itemId });
    await alex.mutation(api.lists.markGiven, { claimId });
    await expect(alex.mutation(api.lists.setClaimBought, { claimId, bought: true })).rejects.toThrow(/por regalado/);
    await expect(alex.mutation(api.lists.setClaimParts, { claimId, parts: 2 })).rejects.toThrow(/por regalado/);
  });
});

describe("lists.setClaimPrice", () => {
  test("solo quien marcó, y vacío vuelve al precio del dueño", async () => {
    const t = convexTest(schema, modules);
    const laura = t.withIdentity({ subject: "user_laura", issuer: "https://test.clerk.dev", givenName: "Laura" });
    const alex = t.withIdentity(ALICE);
    const itemId = await laura.mutation(api.lists.addItem, { title: "Regadera de latón", priceCents: 3500 });
    await t.run(async (ctx) => {
      await ctx.db.insert("listShares", {
        ownerClerkUserId: "user_laura",
        readerClerkUserId: ALICE.subject,
        ownerName: "Laura",
      });
    });
    await alex.mutation(api.lists.claim, { itemId });
    const [regalo] = await alex.query(api.lists.myGifts, {});
    expect(regalo).toMatchObject({ priceCents: 3500 });

    await alex.mutation(api.lists.setClaimPrice, { claimId: regalo.claimId, priceCents: 3000 });
    expect((await alex.query(api.lists.myGifts, {}))[0]).toMatchObject({ priceCents: 3000 });
    await expect(
      t.withIdentity(BOB).mutation(api.lists.setClaimPrice, { claimId: regalo.claimId, priceCents: 1 }),
    ).rejects.toThrow(/Marca no encontrada/);

    await alex.mutation(api.lists.setClaimPrice, { claimId: regalo.claimId, priceCents: null });
    expect((await alex.query(api.lists.myGifts, {}))[0]).toMatchObject({ priceCents: 3500 });
  });
});
