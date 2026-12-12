/// <reference types="vite/client" />
// @vitest-environment edge-runtime

// Baja de los recordatorios con un clic (convex/unsubscribe.ts y convex/http.ts).
// El enlace no lleva sesión, así que lo único que lo autoriza es la firma: estos
// tests fijan que sin ella no se apaga nada, que abrir el enlace tampoco, y que
// los recordatorios salen con texto plano y con las cabeceras de baja.

import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { buildListInviteEmail, buildReminderText } from "./emails";
import { unsubscribeToken, verifyUnsubscribeToken } from "./unsubscribe";

const modules = import.meta.glob("./**/*.ts");

const SECRET = "s".repeat(40);
const SITE = "https://ejemplo.convex.site";
const ALICE = { subject: "user_alice", issuer: "https://test.clerk.dev", email: "alice@example.com" };

beforeEach(() => {
  vi.stubEnv("EMAIL_UNSUBSCRIBE_SECRET", SECRET);
  vi.stubEnv("CONVEX_SITE_URL", SITE);
  vi.stubEnv("RESEND_API_KEY", "re_test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function aliceConAvisos() {
  const t = convexTest(schema, modules);
  const alice = t.withIdentity(ALICE);
  await alice.mutation(api.settings.setMine, { emailNotificationsEnabled: true, emailNotifyDaysBefore: [7] });
  const enabled = async () => (await alice.query(api.settings.getMine, {})).emailNotificationsEnabled;
  return { t, enabled };
}

const link = async (u: string) => `/baja?u=${encodeURIComponent(u)}&t=${await unsubscribeToken(u, SECRET)}`;

describe("la firma del enlace", () => {
  test("vale para su cuenta y para ninguna otra", async () => {
    const t = await unsubscribeToken("user_alice", SECRET);
    expect(await verifyUnsubscribeToken("user_alice", t, SECRET)).toBe(true);
    expect(await verifyUnsubscribeToken("user_bob", t, SECRET)).toBe(false);
    expect(await verifyUnsubscribeToken("user_alice", t.slice(0, -1) + "A", SECRET)).toBe(false);
    expect(await verifyUnsubscribeToken("user_alice", t, "otra".repeat(10))).toBe(false);
    expect(await verifyUnsubscribeToken("user_alice", "", SECRET)).toBe(false);
  });
});

describe("/baja", () => {
  test("abrir el enlace no da de baja: solo enseña el botón", async () => {
    const { t, enabled } = await aliceConAvisos();
    const res = await t.fetch(await link("user_alice"), { method: "GET" });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<form method="post"');
    expect(await enabled()).toBe(true);
  });

  test("el POST con la firma buena apaga los recordatorios", async () => {
    const { t, enabled } = await aliceConAvisos();
    const res = await t.fetch(await link("user_alice"), {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    });
    expect(res.status).toBe(200);
    expect(await enabled()).toBe(false);
  });

  test("sin firma, con la de otra cuenta o sin clave configurada, no toca nada", async () => {
    const { t, enabled } = await aliceConAvisos();
    const ajena = `/baja?u=user_alice&t=${await unsubscribeToken("user_bob", SECRET)}`;
    for (const path of ["/baja?u=user_alice", "/baja", ajena]) {
      const res = await t.fetch(path, { method: "POST" });
      expect(res.status).toBe(400);
    }
    vi.stubEnv("EMAIL_UNSUBSCRIBE_SECRET", "");
    expect((await t.fetch(await link("user_alice"), { method: "POST" })).status).toBe(400);
    expect(await enabled()).toBe(true);
  });
});

describe("el recordatorio que sale hacia Resend", () => {
  function mockResend() {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)));
        return new Response("{}", { status: 200 });
      }),
    );
    return bodies;
  }

  // Ids reales: el validador de la action comprueba de qué tabla son.
  async function eventsIn(t: ReturnType<typeof convexTest>) {
    const { personId, dateId } = await t.run(async (ctx) => {
      const personId = await ctx.db.insert("people", { clerkUserId: "user_alice", name: "Marta", relationship: "family", interests: [] });
      const dateId = await ctx.db.insert("importantDates", { personId, label: "Cumpleaños", month: 12, day: 15 });
      return { personId, dateId };
    });
    return [{ ...event, dateId, personId }];
  }

  const event = {
    occurrenceYear: 2026,
    label: "Cumpleaños",
    personName: "Marta",
    month: 12,
    day: 15,
    daysUntil: 7,
    listUnclaimed: 2,
  };

  test("lleva texto plano y las cabeceras de baja con un clic", async () => {
    const t = convexTest(schema, modules);
    const bodies = mockResend();
    await t.action(internal.emails.sendBatchedReminderEmail, { to: "a@example.com", clerkUserId: "user_alice", events: await eventsIn(t) });
    const body = bodies[0] as { text: string; html: string; headers: Record<string, string> };
    const url = `${SITE}${await link("user_alice")}`;
    expect(body.headers["List-Unsubscribe"]).toBe(`<${url}>`);
    expect(body.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(body.text).toContain("Marta: Cumpleaños, 15/12 (en 7 días)");
    expect(body.text).toContain(url);
    expect(body.html).toContain("date de baja con un clic");
  });

  test("sin clave sale igual, pero sin cabeceras ni enlace de baja", async () => {
    vi.stubEnv("EMAIL_UNSUBSCRIBE_SECRET", "");
    const t = convexTest(schema, modules);
    const bodies = mockResend();
    await t.action(internal.emails.sendBatchedReminderEmail, { to: "a@example.com", clerkUserId: "user_alice", events: await eventsIn(t) });
    const body = bodies[0] as { text: string; html: string; headers?: unknown };
    expect(body.headers).toBeUndefined();
    expect(body.text).not.toContain("/baja");
    expect(body.html).not.toContain("date de baja");
  });
});

describe("versión en texto", () => {
  test("el recordatorio con varios eventos enlaza a «Seres queridos»", () => {
    const text = buildReminderText(
      [
        { dateId: "d" as Id<"importantDates">, personId: "p" as Id<"people">, occurrenceYear: 2026, label: "Santo", personName: "Luis", month: 1, day: 2, daysUntil: 0 },
        { dateId: "e" as Id<"importantDates">, personId: "q" as Id<"people">, occurrenceYear: 2026, label: "Boda", personName: "Ana", month: 1, day: 3, daysUntil: 1 },
      ],
      null,
    );
    expect(text).toContain("Tienes varias ocasiones próximas:");
    expect(text).toContain("Luis: Santo, 02/01 (hoy)");
    expect(text).toContain("Ana: Boda, 03/01 (mañana)");
    expect(text).toContain("/seres-queridos");
  });

  test("el aviso de lista compartida no lleva HTML en el texto", () => {
    const { text } = buildListInviteEmail({ ownerName: "Marta <b>", ownerEmail: "marta@example.com" });
    expect(text).toContain("Marta <b> te ha compartido su lista (marta@example.com)");
    expect(text).not.toContain("&lt;");
  });
});
