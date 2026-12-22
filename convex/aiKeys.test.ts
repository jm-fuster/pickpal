/// <reference types="vite/client" />
// @vitest-environment edge-runtime

// Clave de IA propia: lo que hay que acertar es que el texto cifrado no salga
// por ninguna puerta pública, que lo que lo escribe o lo devuelve exija el
// secreto de servidor, y que los topes de dinero corten antes de llamar.

import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { findModel, worstCaseMicros } from "./aiModels";
import { currentMonthUTC } from "./aiKeys";

const modules = import.meta.glob("./**/*.ts");

const ALICE = { subject: "user_alice", issuer: "https://test.clerk.dev" };
const BOB = { subject: "user_bob", issuer: "https://test.clerk.dev" };
const SECRET = "secreto-de-prueba";
const CIPHERTEXT = `v1.${"A".repeat(16)}.${"B".repeat(60)}`;
const INPUT_TOKENS = 5_000;
const HAIKU = findModel("anthropic", "claude-haiku-5-5")!;
const SONNET = findModel("anthropic", "claude-sonnet-5-5")!;

let previo: string | undefined;
beforeEach(() => {
  previo = process.env.CONVEX_SERVER_SECRET;
  process.env.CONVEX_SERVER_SECRET = SECRET;
});
afterEach(() => {
  if (previo === undefined) delete process.env.CONVEX_SERVER_SECRET;
  else process.env.CONVEX_SERVER_SECRET = previo;
});

const saveArgs = {
  secret: SECRET,
  provider: "anthropic" as const,
  model: "claude-haiku-5-5",
  ciphertext: CIPHERTEXT,
  last4: "wxyz",
};

async function withKey() {
  const t = convexTest(schema, modules);
  await t.withIdentity(ALICE).mutation(api.aiKeys.save, saveArgs);
  return t;
}

/** Una ficha de `owner`. La clave propia solo se usa en fichas propias. */
async function personOf(t: ReturnType<typeof convexTest>, owner: string) {
  return t.run((ctx) =>
    ctx.db.insert("people", { clerkUserId: owner, name: "Ana", relationship: "Amiga", interests: [] }),
  );
}

describe("guardar la clave", () => {
  test("exige el secreto de servidor", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.withIdentity(ALICE).mutation(api.aiKeys.save, { ...saveArgs, secret: "otro" }),
    ).rejects.toThrow(/No autorizado/);
  });

  test("rechaza un modelo fuera del catálogo o de otro proveedor", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.withIdentity(ALICE).mutation(api.aiKeys.save, { ...saveArgs, model: "gpt-6-luna" }),
    ).rejects.toThrow(/no está disponible/);
    await expect(
      t.withIdentity(ALICE).mutation(api.aiKeys.save, { ...saveArgs, model: "claude-opus-5-5" }),
    ).rejects.toThrow(/no está disponible/);
  });

  test("rechaza algo que no parece un texto cifrado (una clave en claro, por ejemplo)", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.withIdentity(ALICE).mutation(api.aiKeys.save, { ...saveArgs, ciphertext: "sk-ant-api03-abcdefghijklmnop" }),
    ).rejects.toThrow(/Clave no válida/);
  });

  test("getMine nunca devuelve el texto cifrado, y solo al dueño", async () => {
    const t = await withKey();
    const mine = await t.withIdentity(ALICE).query(api.aiKeys.getMine, {});
    expect(mine).toMatchObject({ provider: "anthropic", model: "claude-haiku-5-5", last4: "wxyz" });
    expect(JSON.stringify(mine)).not.toContain(CIPHERTEXT);
    expect(await t.withIdentity(BOB).query(api.aiKeys.getMine, {})).toBeNull();
  });

  test("sustituirla conserva los topes y el gasto", async () => {
    const t = await withKey();
    await t.withIdentity(ALICE).mutation(api.aiKeys.setLimits, { monthlyLimitUsd: 5, totalLimitUsd: null });
    await t.withIdentity(ALICE).mutation(api.aiKeys.save, { ...saveArgs, provider: "openai", model: "gpt-6-luna", last4: "1234" });
    const mine = await t.withIdentity(ALICE).query(api.aiKeys.getMine, {});
    expect(mine).toMatchObject({ provider: "openai", last4: "1234", monthlyLimitMicros: 5_000_000 });
  });

  test("las comprobaciones de clave tienen tope diario", async () => {
    const t = convexTest(schema, modules);
    for (let i = 0; i < 10; i++) {
      await t.withIdentity(ALICE).mutation(api.aiKeys.countKeyCheck, { secret: SECRET });
    }
    await expect(
      t.withIdentity(ALICE).mutation(api.aiKeys.countKeyCheck, { secret: SECRET }),
    ).rejects.toThrow(/Límite diario/);
  });
});

describe("ajustes de la clave", () => {
  test("setModel solo acepta modelos del mismo proveedor", async () => {
    const t = await withKey();
    await t.withIdentity(ALICE).mutation(api.aiKeys.setModel, { model: "claude-sonnet-5-5" });
    expect((await t.withIdentity(ALICE).query(api.aiKeys.getMine, {}))?.model).toBe("claude-sonnet-5-5");
    await expect(
      t.withIdentity(ALICE).mutation(api.aiKeys.setModel, { model: "gemini-3.6-flash" }),
    ).rejects.toThrow(/no está disponible/);
  });

  test("los topes se validan y null los quita", async () => {
    const t = await withKey();
    for (const bad of [0, 0.5, -1, Number.NaN, Number.POSITIVE_INFINITY, 1_000_000]) {
      await expect(
        t.withIdentity(ALICE).mutation(api.aiKeys.setLimits, { monthlyLimitUsd: bad, totalLimitUsd: null }),
      ).rejects.toThrow(/tope tiene que estar/);
    }
    await t.withIdentity(ALICE).mutation(api.aiKeys.setLimits, { monthlyLimitUsd: 2.5, totalLimitUsd: 10 });
    let mine = await t.withIdentity(ALICE).query(api.aiKeys.getMine, {});
    expect(mine).toMatchObject({ monthlyLimitMicros: 2_500_000, totalLimitMicros: 10_000_000 });
    await t.withIdentity(ALICE).mutation(api.aiKeys.setLimits, { monthlyLimitUsd: null, totalLimitUsd: null });
    mine = await t.withIdentity(ALICE).query(api.aiKeys.getMine, {});
    expect(mine).toMatchObject({ monthlyLimitMicros: null, totalLimitMicros: null });
  });

  test("quitar la clave vuelve a la versión gratuita", async () => {
    const t = await withKey();
    await t.withIdentity(ALICE).mutation(api.aiKeys.remove, {});
    expect(await t.withIdentity(ALICE).query(api.aiKeys.getMine, {})).toBeNull();
    const reserved = await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET });
    expect(reserved.ownKey).toBeNull();
    expect(reserved.limit).toBe(10);
  });
});

describe("reservar con clave propia", () => {
  test("en una ficha que no es suya se usa la versión gratuita", async () => {
    const t = await withKey();
    const bobsPerson = await personOf(t, BOB.subject);
    const reserved = await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, {
      secret: SECRET,
      inputTokens: INPUT_TOKENS,
      personId: bobsPerson,
    });
    expect(reserved).toMatchObject({ limit: 10, ownKey: null });
    const mine = await t.withIdentity(ALICE).query(api.aiKeys.getMine, {});
    expect(mine).toMatchObject({ monthSpentMicros: 0, totalSpentMicros: 0 });
  });

  test("sin decir para qué ficha tampoco se usa la clave", async () => {
    const t = await withKey();
    const reserved = await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET });
    expect(reserved.ownKey).toBeNull();
  });

  test("sin clave no hay nada que reservar ni que devolver", async () => {
    const t = convexTest(schema, modules);
    const reserved = await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET });
    expect(reserved).toMatchObject({ limit: 10, remaining: 9, ownKey: null });
  });

  test("con clave: 30 al día, la clave cifrada y el peor caso reservado", async () => {
    const t = await withKey();
    const reserved = await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, {
      secret: SECRET,
      inputTokens: INPUT_TOKENS,
      personId: await personOf(t, ALICE.subject),
    });
    const worst = worstCaseMicros(HAIKU, INPUT_TOKENS);
    expect(reserved).toMatchObject({ limit: 30, remaining: 29 });
    expect(reserved.ownKey).toEqual({
      provider: "anthropic",
      model: "claude-haiku-5-5",
      ciphertext: CIPHERTEXT,
      month: currentMonthUTC(),
      reservedMicros: worst,
      reservedAt: expect.any(Number),
    });
    const mine = await t.withIdentity(ALICE).query(api.aiKeys.getMine, {});
    expect(mine).toMatchObject({ monthSpentMicros: worst, totalSpentMicros: worst });
  });

  test("settle cambia la reserva por el gasto real y cuenta la tanda", async () => {
    const t = await withKey();
    const { ownKey } = await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, {
      secret: SECRET,
      inputTokens: INPUT_TOKENS,
      personId: await personOf(t, ALICE.subject),
    });
    await t.withIdentity(ALICE).mutation(api.aiKeys.settle, {
      secret: SECRET,
      month: ownKey!.month,
      reservedMicros: ownKey!.reservedMicros,
      reservedAt: ownKey!.reservedAt,
      actualMicros: 1_234,
      succeeded: true,
    });
    const mine = await t.withIdentity(ALICE).query(api.aiKeys.getMine, {});
    expect(mine).toMatchObject({ monthSpentMicros: 1_234, totalSpentMicros: 1_234, monthGenerations: 1 });
  });

  test("settle exige el secreto: si no, cualquiera se bajaría el gasto", async () => {
    const t = await withKey();
    await expect(
      t.withIdentity(ALICE).mutation(api.aiKeys.settle, {
        secret: "otro",
        month: currentMonthUTC(),
        reservedMicros: 1_000_000,
        reservedAt: Date.now(),
        actualMicros: 0,
        succeeded: false,
      }),
    ).rejects.toThrow(/No autorizado/);
  });

  test("el tope mensual corta antes de llamar y no reserva nada", async () => {
    const t = await withKey();
    const alices = await personOf(t, ALICE.subject);
    await t.withIdentity(ALICE).mutation(api.aiKeys.setModel, { model: "claude-sonnet-5-5" });
    await t.withIdentity(ALICE).mutation(api.aiKeys.setLimits, { monthlyLimitUsd: 1, totalLimitUsd: null });
    const worst = worstCaseMicros(SONNET, INPUT_TOKENS);
    const fits = Math.floor(1_000_000 / worst);
    for (let i = 0; i < fits; i++) {
      await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET, inputTokens: INPUT_TOKENS, personId: alices });
    }
    // Queda algo, pero no el peor caso de una tanda: lo dice así, no «tope alcanzado».
    await expect(
      t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET, inputTokens: INPUT_TOKENS, personId: alices }),
    ).rejects.toThrow(/A tu tope de este mes le quedan/);
    const before = await t.withIdentity(ALICE).query(api.aiKeys.getMine, {});
    expect(before?.monthSpentMicros).toBe(fits * worst);
    // Y no gastó la unidad del día.
    const check = await t.withIdentity(ALICE).query(api.recommendationUsage.check, {});
    expect(check.count).toBe(fits);
  });

  test("con el tope gastado entero, dice que se ha alcanzado", async () => {
    const t = await withKey();
    const alices = await personOf(t, ALICE.subject);
    await t.withIdentity(ALICE).mutation(api.aiKeys.setLimits, { monthlyLimitUsd: 1, totalLimitUsd: null });
    const { ownKey } = await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET, inputTokens: INPUT_TOKENS, personId: alices });
    await t.withIdentity(ALICE).mutation(api.aiKeys.settle, {
      secret: SECRET, month: ownKey!.month, reservedMicros: ownKey!.reservedMicros, reservedAt: ownKey!.reservedAt,
      actualMicros: 1_000_000, succeeded: true,
    });
    await expect(
      t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET, inputTokens: INPUT_TOKENS, personId: alices }),
    ).rejects.toThrow(/ha llegado a su tope de este mes/);
  });

  test("el tope total corta, y ponerlo a cero lo libera", async () => {
    const t = await withKey();
    const alices = await personOf(t, ALICE.subject);
    await t.withIdentity(ALICE).mutation(api.aiKeys.setModel, { model: "claude-sonnet-5-5" });
    await t.withIdentity(ALICE).mutation(api.aiKeys.setLimits, { monthlyLimitUsd: null, totalLimitUsd: 1 });
    const fits = Math.floor(1_000_000 / worstCaseMicros(SONNET, INPUT_TOKENS));
    for (let i = 0; i < fits; i++) {
      await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET, inputTokens: INPUT_TOKENS, personId: alices });
    }
    await expect(
      t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET, inputTokens: INPUT_TOKENS, personId: alices }),
    ).rejects.toThrow(/tope total/);
    await t.withIdentity(ALICE).mutation(api.aiKeys.resetTotal, {});
    await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET, inputTokens: INPUT_TOKENS, personId: alices });
  });

  test("poner el total a cero a mitad de una tanda no pierde lo que costó", async () => {
    const t = await withKey();
    const alices = await personOf(t, ALICE.subject);
    const { ownKey } = await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET, inputTokens: INPUT_TOKENS, personId: alices });
    await new Promise((r) => setTimeout(r, 5));
    await t.withIdentity(ALICE).mutation(api.aiKeys.resetTotal, {});
    await t.withIdentity(ALICE).mutation(api.aiKeys.settle, {
      secret: SECRET, month: ownKey!.month, reservedMicros: ownKey!.reservedMicros, reservedAt: ownKey!.reservedAt,
      actualMicros: 1_234, succeeded: true,
    });
    const mine = await t.withIdentity(ALICE).query(api.aiKeys.getMine, {});
    expect(mine?.totalSpentMicros).toBe(1_234);
    expect(mine?.monthSpentMicros).toBe(1_234);
  });

  test("la clave de Alice no sirve para Bob", async () => {
    const t = await withKey();
    const reserved = await t.withIdentity(BOB).mutation(api.recommendationUsage.reserve, { secret: SECRET });
    expect(reserved.ownKey).toBeNull();
  });
});

describe("lo que pidió la revisión del 20-dic", () => {
  test("con clave, las tandas pasadas las 10 del día salen sin fotos de Pexels", async () => {
    const t = await withKey();
    const alices = await personOf(t, ALICE.subject);
    const photos: boolean[] = [];
    for (let i = 0; i < 12; i++) {
      const r = await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, {
        secret: SECRET,
        inputTokens: INPUT_TOKENS,
        personId: alices,
      });
      photos.push(r.stockPhotos);
    }
    expect(photos).toEqual([...Array(10).fill(true), false, false]);
  });

  test("sin clave, las 10 tandas llevan fotos", async () => {
    const t = convexTest(schema, modules);
    for (let i = 0; i < 10; i++) {
      const r = await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, { secret: SECRET });
      expect(r.stockPhotos).toBe(true);
    }
  });

  test("check da el mismo límite que reserve para cada ficha", async () => {
    const t = await withKey();
    const alices = await personOf(t, ALICE.subject);
    const bobs = await personOf(t, BOB.subject);
    expect((await t.withIdentity(ALICE).query(api.recommendationUsage.check, { personId: alices })).limit).toBe(30);
    expect((await t.withIdentity(ALICE).query(api.recommendationUsage.check, { personId: bobs })).limit).toBe(10);
    expect((await t.withIdentity(ALICE).query(api.recommendationUsage.check, {})).limit).toBe(10);
  });

  test("quitar la clave borra también el gasto por mes", async () => {
    const t = await withKey();
    await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, {
      secret: SECRET,
      inputTokens: INPUT_TOKENS,
      personId: await personOf(t, ALICE.subject),
    });
    await t.withIdentity(ALICE).mutation(api.aiKeys.remove, {});
    expect(await t.run((ctx) => ctx.db.query("aiSpend").collect())).toEqual([]);
  });

  test("la primera tanda de un mes borra el gasto de los anteriores, y solo de quien genera", async () => {
    const t = await withKey();
    await t.run(async (ctx) => {
      await ctx.db.insert("aiSpend", { clerkUserId: ALICE.subject, month: "2026-01", spentMicros: 5, generations: 1 });
      await ctx.db.insert("aiSpend", { clerkUserId: ALICE.subject, month: "2025-12", spentMicros: 5, generations: 1 });
      await ctx.db.insert("aiSpend", { clerkUserId: BOB.subject, month: "2026-01", spentMicros: 5, generations: 1 });
    });
    const { ownKey } = await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, {
      secret: SECRET,
      inputTokens: INPUT_TOKENS,
      personId: await personOf(t, ALICE.subject),
    });
    const rows = await t.run((ctx) => ctx.db.query("aiSpend").collect());
    expect(rows.map((r) => `${r.clerkUserId} ${r.month}`).sort()).toEqual(
      [`${ALICE.subject} ${currentMonthUTC()}`, `${BOB.subject} 2026-01`].sort(),
    );
    // Una tanda del mes pasado que se liquida ahora no encuentra su fila y no falla.
    await t.withIdentity(ALICE).mutation(api.aiKeys.settle, {
      secret: SECRET, month: "2026-01", reservedMicros: ownKey!.reservedMicros, reservedAt: ownKey!.reservedAt,
      actualMicros: 100, succeeded: true,
    });
  });
});

describe("borrar la cuenta", () => {
  test("se lleva la clave y el gasto", async () => {
    const t = await withKey();
    await t.withIdentity(ALICE).mutation(api.recommendationUsage.reserve, {
      secret: SECRET,
      inputTokens: INPUT_TOKENS,
      personId: await personOf(t, ALICE.subject),
    });
    await t.withIdentity(ALICE).mutation(api.account.deleteMyAccount, {});
    const left = await t.run(async (ctx) => ({
      keys: await ctx.db.query("aiKeys").collect(),
      spend: await ctx.db.query("aiSpend").collect(),
    }));
    expect(left).toEqual({ keys: [], spend: [] });
  });
});
