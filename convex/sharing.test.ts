/// <reference types="vite/client" />
// @vitest-environment edge-runtime

// Compartir personas convierte la propiedad de `people` en muchos-a-muchos
// (docs/dudas.md → "Compartir personas entre usuarios"). Estos tests cubren
// las diez decisiones que importan a nivel de datos: quién ve qué, quién
// puede borrar, cómo se sale, y qué pasa cuando quien creó la ficha se va.

import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { INVITE_LOOKUP_DAILY_LIMIT } from "./personShares";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

// `recommendations.upsert` solo lo llama la API route, con el secreto de servidor.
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

const ALICE = { subject: "user_alice", issuer: "https://test.clerk.dev" };
const BOB = { subject: "user_bob", issuer: "https://test.clerk.dev" };
const CAROL = { subject: "user_carol", issuer: "https://test.clerk.dev" };

const PERSON = {
  name: "Marta",
  relationship: "family",
  interests: ["cerámica"],
};

async function crearYCompartir(t: ReturnType<typeof convexTest>) {
  const alice = t.withIdentity(ALICE);
  const personId = await alice.mutation(api.people.create, PERSON);
  await alice.mutation(api.personShares.invite, {
    personId,
    clerkUserId: BOB.subject,
  });
  return personId;
}

/** Una tanda de la IA de `who` para Marta, con una sola idea. */
async function generar(
  t: ReturnType<typeof convexTest>,
  who: typeof ALICE,
  personId: Id<"people">,
  title: string,
) {
  await t.withIdentity(who).mutation(api.recommendations.upsert, {
    secret: SECRET,
    personId,
    occasionLabel: "Cumpleaños",
    giftType: "fisica",
    ideas: [
      {
        title,
        description: "Para su taller",
        priceMinEuros: 30,
        priceMaxEuros: 45,
        category: "ceramica",
        amazonQuery: "rodillo ceramica",
      },
    ],
  });
}

const titulosGenerados = (tandas: { ideas: { title: string }[] }[]) =>
  tandas.flatMap((tanda) => tanda.ideas.map((i) => i.title));

const autoresDeTandas = (t: ReturnType<typeof convexTest>) =>
  t.run(async (ctx) =>
    (await ctx.db.query("recommendations").collect()).map((r) => r.clerkUserId).sort(),
  );

describe("ver la ficha", () => {
  test("el invitado la ve entera", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    const vista = await t.withIdentity(BOB).query(api.people.getById, { id: personId });
    expect(vista?.name).toBe("Marta");
  });

  test("un tercero sin invitar sigue sin verla", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    const vista = await t.withIdentity(CAROL).query(api.people.getById, { id: personId });
    expect(vista).toBeNull();
  });

  test("aparece en la lista del invitado, no en la de un tercero", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    const deBob = await t.withIdentity(BOB).query(api.people.getAll, {});
    const deCarol = await t.withIdentity(CAROL).query(api.people.getAll, {});
    expect(deBob.map((p) => p._id)).toContain(personId);
    expect(deCarol).toHaveLength(0);
  });

  test("el invitado puede editar la ficha compartida", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    await t.withIdentity(BOB).mutation(api.people.update, {
      id: personId,
      notes: "Le encanta el senderismo",
    });
    const vista = await t.withIdentity(ALICE).query(api.people.getById, { id: personId });
    expect(vista?.notes).toBe("Le encanta el senderismo");
  });
});

describe("borrar solo lo permite quien la creó", () => {
  test("el invitado no puede borrar la ficha", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    await expect(
      t.withIdentity(BOB).mutation(api.people.remove, { id: personId }),
    ).rejects.toThrow(/no encontrada/i);

    expect(
      await t.withIdentity(ALICE).query(api.people.getById, { id: personId }),
    ).not.toBeNull();
  });

  test("quien la creó sí puede borrarla, aunque esté compartida", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    await t.withIdentity(ALICE).mutation(api.people.remove, { id: personId });

    expect(
      await t.withIdentity(BOB).query(api.people.getById, { id: personId }),
    ).toBeNull();
  });
});

describe("invitar", () => {
  test("solo quien creó la ficha puede invitar", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    await expect(
      t.withIdentity(BOB).mutation(api.personShares.invite, {
        personId,
        clerkUserId: CAROL.subject,
      }),
    ).rejects.toThrow(/solo quien creó/i);
  });

  test("no puedes invitarte a ti mismo", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity(ALICE);
    const personId = await alice.mutation(api.people.create, PERSON);

    await expect(
      alice.mutation(api.personShares.invite, {
        personId,
        clerkUserId: ALICE.subject,
      }),
    ).rejects.toThrow();
  });

  test("invitar dos veces a la misma persona no duplica el acceso", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    await t.withIdentity(ALICE).mutation(api.personShares.invite, {
      personId,
      clerkUserId: BOB.subject,
    });

    const miembros = await t
      .withIdentity(ALICE)
      .query(api.personShares.listMembers, { personId });
    expect(miembros.invitees).toHaveLength(1);
  });
});

describe("comprobar un email antes de invitar", () => {
  // La ruta de compartir dice si un email tiene cuenta. Este paso previo
  // impide usarla para averiguarlo sin límite (docs/security.md §9).
  test("solo quien creó la ficha puede hacerlo", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    await expect(
      t.withIdentity(BOB).mutation(api.personShares.reserveInviteLookup, {
        personId,
      }),
    ).rejects.toThrow(/solo quien creó/i);
    await expect(
      t.withIdentity(CAROL).mutation(api.personShares.reserveInviteLookup, {
        personId,
      }),
    ).rejects.toThrow(/solo quien creó/i);
  });

  test("cada comprobación gasta cupo, y el cupo diario tiene tope", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity(ALICE);
    const personId = await alice.mutation(api.people.create, PERSON);

    for (let i = 0; i < INVITE_LOOKUP_DAILY_LIMIT; i++) {
      await alice.mutation(api.personShares.reserveInviteLookup, { personId });
    }
    await expect(
      alice.mutation(api.personShares.reserveInviteLookup, { personId }),
    ).rejects.toThrow(/límite diario/i);
  });
});

describe("desligarse", () => {
  test("el invitado deja de ver la ficha, que sigue existiendo para el resto", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    await t.withIdentity(BOB).mutation(api.personShares.leave, { personId });

    expect(
      await t.withIdentity(BOB).query(api.people.getById, { id: personId }),
    ).toBeNull();
    expect(
      await t.withIdentity(ALICE).query(api.people.getById, { id: personId }),
    ).not.toBeNull();
  });

  test("no puedes desligarte de una ficha que no te han compartido", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    await expect(
      t.withIdentity(CAROL).mutation(api.personShares.leave, { personId }),
    ).rejects.toThrow();
  });
});

describe("qué se comparte y qué no", () => {
  test("las tandas generadas por cada uno siguen siendo privadas", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);
    const key = { personId, occasionLabel: "Cumpleaños", giftType: "fisica" };
    const IDEA = {
      title: "Rodillo de cerámica",
      description: "Para su taller",
      priceMinEuros: 30,
      priceMaxEuros: 45,
      category: "ceramica",
      amazonQuery: "rodillo ceramica",
    };

    await t.withIdentity(ALICE).mutation(api.recommendations.upsert, {
      ...key,
      ideas: [IDEA],
      secret: SECRET,
    });

    // Bob tiene acceso a la persona, pero no a la tanda de Alice: la suya
    // (si genera) es una fila aparte, indexada también por su clerkUserId.
    const deBob = await t.withIdentity(BOB).query(api.recommendations.getByPersonOccasion, key);
    expect(deBob).toBeNull();

    await t.withIdentity(BOB).mutation(api.recommendations.upsert, {
      ...key,
      ideas: [{ ...IDEA, title: "Otra idea" }],
      secret: SECRET,
    });
    const deAliceTrasBob = await t
      .withIdentity(ALICE)
      .query(api.recommendations.getByPersonOccasion, key);
    // La de Alice no se ha visto tocada por que Bob genere la suya.
    expect(deAliceTrasBob?.ideas.map((i) => i.title)).toEqual(["Rodillo de cerámica"]);
  });

  test("la exportación lleva solo tus tandas, también las de fichas que te comparten", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);
    await generar(t, ALICE, personId, "Idea de Alice");
    await generar(t, BOB, personId, "Idea privada de Bob");

    const deAlice = await t.withIdentity(ALICE).query(api.exportData.mine, {});
    expect(titulosGenerados(deAlice.seresQueridos[0].ideasGeneradasPorLaIA)).toEqual(["Idea de Alice"]);

    const deBob = await t.withIdentity(BOB).query(api.exportData.mine, {});
    expect(deBob.seresQueridos).toHaveLength(0);
    expect(titulosGenerados(deBob.fichasQueTeComparten[0].ideasGeneradasPorLaIA)).toEqual([
      "Idea privada de Bob",
    ]);
  });

  test("desligarte borra tus tandas de esa ficha y deja las del resto", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);
    await generar(t, ALICE, personId, "Idea de Alice");
    await generar(t, BOB, personId, "Idea privada de Bob");

    await t.withIdentity(BOB).mutation(api.personShares.leave, { personId });

    expect(await autoresDeTandas(t)).toEqual([ALICE.subject]);
  });

  test("borrar la cuenta se lleva tus tandas, también de la ficha que pasa a otro", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);
    await generar(t, ALICE, personId, "Idea de Alice");
    await generar(t, BOB, personId, "Idea privada de Bob");

    // Alice se va: Marta pasa a Bob, pero las ideas que pidió Alice no.
    await t.withIdentity(ALICE).mutation(api.account.deleteMyAccount, {});
    expect(await autoresDeTandas(t)).toEqual([BOB.subject]);
    const deBob = await t.withIdentity(BOB).query(api.exportData.mine, {});
    expect(titulosGenerados(deBob.seresQueridos[0].ideasGeneradasPorLaIA)).toEqual([
      "Idea privada de Bob",
    ]);

    // Y si la invitada se va, igual con las suyas en la ficha de otro.
    await t.withIdentity(BOB).mutation(api.personShares.invite, {
      personId,
      clerkUserId: CAROL.subject,
    });
    await generar(t, CAROL, personId, "Idea de Carol");
    await t.withIdentity(CAROL).mutation(api.account.deleteMyAccount, {});
    expect(await autoresDeTandas(t)).toEqual([BOB.subject]);
  });

  test("la migración borra las tandas que quedaron de quien ya no tiene la ficha", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);
    await generar(t, ALICE, personId, "Idea de Alice");
    await generar(t, BOB, personId, "Idea privada de Bob");
    // Como quedaba antes del 4-nov-2026: Bob se desligó y su tanda se quedó.
    await t.run(async (ctx) => {
      for (const s of await ctx.db.query("personShares").collect()) await ctx.db.delete(s._id);
    });

    const prueba = await t.mutation(internal.migrations.purgeOrphanRecommendations, { dryRun: true });
    expect(prueba).toMatchObject({ checked: 2, orphans: 1, isDone: true });
    expect(await autoresDeTandas(t)).toEqual([ALICE.subject, BOB.subject]);

    await t.mutation(internal.migrations.purgeOrphanRecommendations, { dryRun: false });
    expect(await autoresDeTandas(t)).toEqual([ALICE.subject]);
  });

  test("renombrar un evento mueve las tandas de todos, no solo las de quien renombra", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);
    const id = await t.withIdentity(ALICE).mutation(api.importantDates.create, {
      personId,
      label: "Cumpleaños",
      month: 9,
      day: 10,
    });
    await generar(t, ALICE, personId, "Idea de Alice");
    await generar(t, BOB, personId, "Idea privada de Bob");

    await t.withIdentity(BOB).mutation(api.importantDates.update, { id, label: "Cumple" });

    const key = { personId, occasionLabel: "Cumple", giftType: "fisica" };
    const deAlice = await t.withIdentity(ALICE).query(api.recommendations.getByPersonOccasion, key);
    const deBob = await t.withIdentity(BOB).query(api.recommendations.getByPersonOccasion, key);
    expect(deAlice?.ideas.map((i) => i.title)).toEqual(["Idea de Alice"]);
    expect(deBob?.ideas.map((i) => i.title)).toEqual(["Idea privada de Bob"]);
  });

  test("las ideas guardadas sí se comparten, con autoría", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    await t.withIdentity(ALICE).mutation(api.savedIdeas.save, {
      personId,
      occasionLabel: "Cumpleaños",
      title: "Rodillo de cerámica",
      description: "Para su taller",
      priceMinEuros: 30,
      priceMaxEuros: 45,
      category: "ceramica",
      amazonQuery: "rodillo ceramica",
    });

    const vistasPorBob = await t.withIdentity(BOB).query(api.savedIdeas.getByPerson, { personId });
    expect(vistasPorBob).toHaveLength(1);
    expect(vistasPorBob[0].clerkUserId).toBe(ALICE.subject);
  });

  test("el historial de regalos es conjunto, con autoría", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);

    await t.withIdentity(BOB).mutation(api.giftHistory.create, {
      personId,
      giftName: "Libro de setas",
      occasionLabel: "Cumpleaños",
      year: 2025,
      reaction: "loved",
    });

    const vistoPorAlice = await t.withIdentity(ALICE).query(api.giftHistory.getByPerson, { personId });
    expect(vistoPorAlice).toHaveLength(1);
    expect(vistoPorAlice[0].clerkUserId).toBe(BOB.subject);

    // Cualquiera con acceso puede corregir o quitar la entrada, no solo quien
    // la registró: es un historial conjunto, no una lista de tareas propia.
    await t.withIdentity(ALICE).mutation(api.giftHistory.remove, { id: vistoPorAlice[0]._id });
    expect(await t.withIdentity(BOB).query(api.giftHistory.getByPerson, { personId })).toHaveLength(0);
  });
});

describe("la relación es de cada uno", () => {
  test("al compartir se copia la del dueño, salvo «Pareja», que llega sin elegir", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity(ALICE);
    const madre = await alice.mutation(api.people.create, PERSON);
    const pareja = await alice.mutation(api.people.create, { ...PERSON, name: "Nuria", relationship: "partner" });
    for (const personId of [madre, pareja]) {
      await alice.mutation(api.personShares.invite, { personId, clerkUserId: BOB.subject });
    }

    const deBob = await t.withIdentity(BOB).query(api.people.getAll, {});
    expect(deBob.find((p) => p._id === madre)?.relationship).toBe("family");
    expect(deBob.find((p) => p._id === pareja)?.relationship).toBe("");
    expect((await t.withIdentity(BOB).query(api.people.getById, { id: pareja }))?.relationship).toBe("");
    // Para Alice sigue siendo su pareja.
    expect((await alice.query(api.people.getById, { id: pareja }))?.relationship).toBe("partner");
  });

  test("lo que cambia un invitado no lo ve nadie más", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);
    await t.withIdentity(ALICE).mutation(api.personShares.invite, { personId, clerkUserId: CAROL.subject });

    await t.withIdentity(BOB).mutation(api.people.update, { id: personId, relationship: "friend", notes: "Le gusta el té" });

    const deBob = await t.withIdentity(BOB).query(api.people.getById, { id: personId });
    expect(deBob?.relationship).toBe("friend");
    // Las notas sí son de todos.
    expect(deBob?.notes).toBe("Le gusta el té");
    expect((await t.withIdentity(ALICE).query(api.people.getById, { id: personId }))?.relationship).toBe("family");
    expect((await t.withIdentity(CAROL).query(api.people.getById, { id: personId }))?.relationship).toBe("family");
    const agenda = await t.withIdentity(BOB).query(api.importantDates.getUpcoming, {});
    for (const { person } of agenda) expect(person.relationship).toBe("friend");
  });

  test("las filas de antes del campo siguen viendo la del dueño", async () => {
    const t = convexTest(schema, modules);
    const personId = await t.withIdentity(ALICE).mutation(api.people.create, PERSON);
    await t.run((ctx) =>
      ctx.db.insert("personShares", { personId, clerkUserId: BOB.subject, role: "invitee" }),
    );
    expect((await t.withIdentity(BOB).query(api.people.getById, { id: personId }))?.relationship).toBe("family");
    expect(await t.withIdentity(BOB).query(api.personShares.incoming, {})).toEqual([]);
  });

  test("si quien la creó se va, cada invitado conserva la relación que veía", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);
    await t.withIdentity(ALICE).mutation(api.personShares.invite, { personId, clerkUserId: CAROL.subject });
    await t.withIdentity(BOB).mutation(api.people.update, { id: personId, relationship: "friend" });
    // Carol tiene una fila antigua, sin relación propia.
    await t.run(async (ctx) => {
      const fila = await ctx.db
        .query("personShares")
        .withIndex("by_person_and_user", (q) => q.eq("personId", personId).eq("clerkUserId", CAROL.subject))
        .unique();
      await ctx.db.replace(fila!._id, { personId, clerkUserId: CAROL.subject, role: "invitee" });
    });

    await t.withIdentity(ALICE).mutation(api.account.deleteMyAccount, {});

    // Bob hereda la ficha con su relación; Carol sigue con la de Alice.
    const deBob = await t.withIdentity(BOB).query(api.people.getById, { id: personId });
    expect(deBob?.clerkUserId).toBe(BOB.subject);
    expect(deBob?.relationship).toBe("friend");
    expect((await t.withIdentity(CAROL).query(api.people.getById, { id: personId }))?.relationship).toBe("family");
  });

  test("el nombre de quien cierra su cuenta no se queda en la tarjeta de los demás", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity({ ...ALICE, givenName: "Alice" });
    const personId = await alice.mutation(api.people.create, PERSON);
    for (const who of [BOB, CAROL]) {
      await alice.mutation(api.personShares.invite, { personId, clerkUserId: who.subject });
    }
    await alice.mutation(api.account.deleteMyAccount, {});
    const deCarol = await t.withIdentity(CAROL).query(api.personShares.incoming, {});
    expect(deCarol.map((i) => i.ownerName)).toEqual([null]);
  });
});

describe("fichas recibidas", () => {
  test("salen con el nombre de quien las comparte hasta pulsar «Listo»", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity({ ...ALICE, givenName: "Alice" });
    const personId = await alice.mutation(api.people.create, { ...PERSON, relationship: "partner" });
    await alice.mutation(api.personShares.invite, { personId, clerkUserId: BOB.subject });

    const bob = t.withIdentity(BOB);
    expect(await bob.query(api.personShares.incoming, {})).toEqual([
      { personId, name: "Marta", avatarUrl: null, relationship: "", ownerName: "Alice" },
    ]);

    await bob.mutation(api.personShares.confirmIncoming, { choices: [{ personId, relationship: "family" }] });
    expect(await bob.query(api.personShares.incoming, {})).toEqual([]);
    expect((await bob.query(api.people.getById, { id: personId }))?.relationship).toBe("family");
  });

  test("«Listo» no acepta una relación inventada ni toca fichas que no son suyas", async () => {
    const t = convexTest(schema, modules);
    const personId = await crearYCompartir(t);
    await expect(
      t.withIdentity(BOB).mutation(api.personShares.confirmIncoming, { choices: [{ personId, relationship: "jefa" }] }),
    ).rejects.toThrow(/Relación inválida/);

    // Carol no tiene fila: no pasa nada y no se crea ninguna.
    await t.withIdentity(CAROL).mutation(api.personShares.confirmIncoming, {
      choices: [{ personId, relationship: "friend" }],
    });
    expect(await t.withIdentity(CAROL).query(api.people.getById, { id: personId })).toBeNull();
  });
});

describe("compartir varias fichas a la vez", () => {
  test("las comparte todas, se salta las que ya tenía y gasta una sola invitación", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity(ALICE);
    const ids = [];
    for (const name of ["Carmen", "Antonio", "Pilar"]) {
      ids.push(await alice.mutation(api.people.create, { ...PERSON, name }));
    }
    await alice.mutation(api.personShares.invite, { personId: ids[0], clerkUserId: BOB.subject });

    const { created } = await alice.mutation(api.personShares.inviteMany, {
      personIds: ids,
      clerkUserId: BOB.subject,
    });
    expect(created).toBe(2);
    expect(await t.withIdentity(BOB).query(api.people.getAll, {})).toHaveLength(3);

    const cubo = await t.run((ctx) =>
      ctx.db
        .query("rateLimitBuckets")
        .filter((q) => q.eq(q.field("bucket"), "invite_person"))
        .collect(),
    );
    // Una de la invitación suelta y otra de la de golpe.
    expect(cubo[0].count).toBe(2);
  });

  test("si una no es tuya no se comparte ninguna", async () => {
    const t = convexTest(schema, modules);
    const mia = await t.withIdentity(ALICE).mutation(api.people.create, PERSON);
    const ajena = await crearYCompartir(t); // de Alice, compartida con Bob

    await expect(
      t.withIdentity(BOB).mutation(api.personShares.inviteMany, {
        personIds: [ajena],
        clerkUserId: CAROL.subject,
      }),
    ).rejects.toThrow(/hayas creado tú/);
    await expect(
      t.withIdentity(BOB).mutation(api.personShares.reserveBulkInviteLookup, { personIds: [mia] }),
    ).rejects.toThrow(/hayas creado tú/);
    expect(await t.withIdentity(CAROL).query(api.people.getAll, {})).toHaveLength(0);
  });

  test("no acepta una lista vacía ni compartir contigo mismo", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity(ALICE);
    const personId = await alice.mutation(api.people.create, PERSON);
    await expect(
      alice.mutation(api.personShares.inviteMany, { personIds: [], clerkUserId: BOB.subject }),
    ).rejects.toThrow(/Elige entre 1/);
    await expect(
      alice.mutation(api.personShares.inviteMany, { personIds: [personId], clerkUserId: ALICE.subject }),
    ).rejects.toThrow(/contigo mismo/);
  });
});
