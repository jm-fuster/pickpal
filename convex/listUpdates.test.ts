/// <reference types="vite/client" />
// @vitest-environment edge-runtime

// «Cuando alguien apunta algo en su lista» (convex/listUpdates.ts): lo nuevo
// en las listas que te comparten sale en el correo diario, solo con la cifra.

import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { buildListUpdatesEmail, listUpdateText } from "./emails";

const modules = import.meta.glob("./**/*.ts");
type T = ReturnType<typeof convexTest>;

const ISSUER = "https://test.clerk.dev";
const MARTA = { subject: "user_marta", issuer: ISSUER, email: "marta@example.com" };
const BOB = { subject: "user_bob", issuer: ISSUER, email: "bob@example.com" };

beforeEach(() => {
  // Ningún cumpleaños cae hoy: solo sale lo de las listas.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-10T08:00:00Z"));
  vi.stubEnv("RESEND_API_KEY", "re_test");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Marta le comparte su lista a Bob, que tiene los correos encendidos. */
async function setup(t: T) {
  await t.withIdentity(BOB).mutation(api.settings.setMine, {
    emailNotificationsEnabled: true,
    emailNotifyDaysBefore: [7],
  });
  const shareId = await t.run((ctx) =>
    ctx.db.insert("listShares", {
      ownerClerkUserId: MARTA.subject,
      readerClerkUserId: BOB.subject,
      ownerName: "Marta",
    }),
  );
  return { shareId };
}

const apuntar = (t: T, title: string) =>
  t.run((ctx) => ctx.db.insert("listItems", { ownerClerkUserId: MARTA.subject, title }));

const avisoDeBob = async (t: T) =>
  (await t.action(internal.notifications.findEventsNeedingEmail, {})).find(
    (u) => u.clerkUserId === BOB.subject,
  );

function mockResend() {
  const calls: { to: string; subject: string; text: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      calls.push({ to: body.to, subject: body.subject, text: body.text });
      return new Response("{}", { status: 200 });
    }),
  );
  return calls;
}

describe("aviso de lo nuevo en una lista", () => {
  test("cuenta solo lo apuntado después de concederse el acceso", async () => {
    const t = convexTest(schema, modules);
    await apuntar(t, "Ya estaba antes");
    vi.advanceTimersByTime(1000);
    await setup(t);
    vi.advanceTimersByTime(1000);
    await apuntar(t, "Vela de higo");
    await apuntar(t, "Bufanda");

    const aviso = await avisoDeBob(t);
    expect(aviso?.events).toEqual([]);
    expect(aviso?.listUpdates).toEqual([
      expect.objectContaining({ ownerName: "Marta", managed: false, count: 2 }),
    ]);
  });

  test("el correo sale una vez, sin títulos, y lo avisado deja de ser nuevo", async () => {
    const t = convexTest(schema, modules);
    await setup(t);
    vi.advanceTimersByTime(1000);
    await apuntar(t, "Vela de higo");
    const calls = mockResend();

    await t.action(internal.emails.runDailyEmailNotifications, {});
    expect(calls).toHaveLength(1);
    expect(calls[0].to).toBe(BOB.email);
    expect(calls[0].subject).toBe("PickPal · Marta ha apuntado 1 cosa nueva en su lista");
    expect(calls[0].text).not.toContain("Vela");

    await t.action(internal.emails.runDailyEmailNotifications, {});
    expect(calls).toHaveLength(1);

    vi.advanceTimersByTime(1000);
    await apuntar(t, "Bufanda");
    expect((await avisoDeBob(t))?.listUpdates).toEqual([expect.objectContaining({ count: 1 })]);
  });

  test("no avisa con el interruptor apagado ni de una lista oculta", async () => {
    const t = convexTest(schema, modules);
    const { shareId } = await setup(t);
    vi.advanceTimersByTime(1000);
    await apuntar(t, "Vela de higo");

    await t.withIdentity(BOB).mutation(api.settings.setMine, { listUpdatesEmail: false });
    expect(await avisoDeBob(t)).toBeUndefined();
    expect((await t.withIdentity(BOB).query(api.settings.getMine, {})).listUpdatesEmail).toBe(false);

    await t.withIdentity(BOB).mutation(api.settings.setMine, { listUpdatesEmail: true });
    await t.run((ctx) => ctx.db.patch(shareId, { hidden: true }));
    expect(await avisoDeBob(t)).toBeUndefined();
  });
});

describe("textos", () => {
  test("una lista a cargo no dice de quién es", () => {
    expect(listUpdateText({ ownerName: "Marta", managed: true, count: 3 })).toBe(
      "Marta ha apuntado 3 cosas nuevas en una lista que lleva",
    );
    const email = buildListUpdatesEmail(
      [
        { ownerName: "Marta", managed: false, count: 1 },
        { ownerName: "Luis", managed: false, count: 2 },
      ],
      null,
    );
    expect(email.subject).toBe("PickPal · Novedades en las listas que te comparten");
    expect(email.text).toContain("Luis ha apuntado 2 cosas nuevas en su lista");
  });
});
