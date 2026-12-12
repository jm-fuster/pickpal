/// <reference types="vite/client" />
// @vitest-environment edge-runtime

import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const ISSUER = "https://test.clerk.dev";
const MARTA = { subject: "user_marta", issuer: ISSUER };
const BOB = { subject: "user_bob", issuer: ISSUER };
const sub = (n: number) => ({ endpoint: `https://push.example.com/${n}`, p256dh: "AbC-_1", auth: "xY_2" });

describe("push", () => {
  test("rechaza endpoints que no son https y claves raras", async () => {
    const t = convexTest(schema, modules).withIdentity(MARTA);
    await expect(t.mutation(api.push.subscribe, { ...sub(1), endpoint: "http://x.com/1" })).rejects.toThrow();
    await expect(t.mutation(api.push.subscribe, { ...sub(1), auth: "no válido" })).rejects.toThrow();
  });

  test("un móvil que cambia de cuenta pasa a la nueva", async () => {
    const t = convexTest(schema, modules);
    await t.withIdentity(MARTA).mutation(api.push.subscribe, sub(1));
    await t.withIdentity(BOB).mutation(api.push.subscribe, sub(1));
    expect(await t.withIdentity(MARTA).query(api.push.isSubscribed, { endpoint: sub(1).endpoint })).toBe(false);
    expect(await t.withIdentity(BOB).query(api.push.isSubscribed, { endpoint: sub(1).endpoint })).toBe(true);
  });

  test("tope de 10: se va el más antiguo", async () => {
    const t = convexTest(schema, modules);
    for (let i = 0; i < 11; i++) await t.withIdentity(MARTA).mutation(api.push.subscribe, sub(i));
    const subs = await t.query(internal.push.subscriptionsFor, { clerkUserId: MARTA.subject });
    expect(subs).toHaveLength(10);
    expect(subs.map((s: { endpoint: string }) => s.endpoint)).not.toContain(sub(0).endpoint);
  });

  test("solo apaga lo suyo", async () => {
    const t = convexTest(schema, modules);
    await t.withIdentity(MARTA).mutation(api.push.subscribe, sub(1));
    await t.withIdentity(BOB).mutation(api.push.unsubscribe, { endpoint: sub(1).endpoint });
    expect(await t.withIdentity(MARTA).query(api.push.isSubscribed, { endpoint: sub(1).endpoint })).toBe(true);
  });

  test("un fallo al activar deja una línea limpia en el log, sin quién", async () => {
    const t = convexTest(schema, modules).withIdentity(MARTA);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await t.mutation(api.push.reportSubscribeFailure, {
      step: "subscribe",
      error: "AbortError: Registration failed - push service error\n<script>",
      browser: "Brave · Android",
    });
    expect(warn).toHaveBeenCalledWith(
      "[push] No se pudo activar (subscribe) en Brave · Android: AbortError: Registration failed - push service errorscript",
    );
    expect(String(warn.mock.calls[0][0])).not.toContain(MARTA.subject);
    warn.mockRestore();
  });

  test("el log de fallos tiene tope diario", async () => {
    const t = convexTest(schema, modules).withIdentity(MARTA);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const args = { step: "register" as const, error: "x", browser: "Safari · iOS" };
    for (let i = 0; i < 20; i++) await t.mutation(api.push.reportSubscribeFailure, args);
    await expect(t.mutation(api.push.reportSubscribeFailure, args)).rejects.toThrow();
    warn.mockRestore();
  });
});
