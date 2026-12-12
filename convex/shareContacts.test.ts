/// <reference types="vite/client" />
// @vitest-environment edge-runtime

import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const ISSUER = "https://test.clerk.dev";
const ME = { subject: "user_me", issuer: ISSUER };

async function fichaDe(t: ReturnType<typeof convexTest>, owner: string) {
  return t.withIdentity({ subject: owner, issuer: ISSUER }).mutation(api.people.create, {
    name: "Marta",
    relationship: "family",
    interests: [],
  });
}

describe("sugerencias al compartir", () => {
  test("junta fichas y listas en las dos direcciones, sin repetir ni incluirte", async () => {
    const t = convexTest(schema, modules);
    const mia = await fichaDe(t, ME.subject);
    const ajena = await fichaDe(t, "user_pablo");
    await t.run(async (ctx) => {
      await ctx.db.insert("personShares", { personId: mia, clerkUserId: "user_laura", role: "invitee" });
      await ctx.db.insert("personShares", { personId: ajena, clerkUserId: ME.subject, role: "invitee" });
      await ctx.db.insert("personShares", { personId: ajena, clerkUserId: "user_ana", role: "invitee" });
      await ctx.db.insert("listShares", { ownerClerkUserId: ME.subject, readerClerkUserId: "user_laura" });
      await ctx.db.insert("listShares", { ownerClerkUserId: "user_luis", readerClerkUserId: ME.subject });
    });

    const contacts = await t.withIdentity(ME).query(api.shareContacts.mine, {});
    expect([...contacts].sort()).toEqual(["user_ana", "user_laura", "user_luis", "user_pablo"]);
  });

  test("no saca a los otros lectores de una lista ajena", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("listShares", { ownerClerkUserId: "user_luis", readerClerkUserId: ME.subject });
      await ctx.db.insert("listShares", { ownerClerkUserId: "user_luis", readerClerkUserId: "user_otro" });
    });
    expect(await t.withIdentity(ME).query(api.shareContacts.mine, {})).toEqual(["user_luis"]);
  });

  test("un lector que te bloqueó sigue saliendo; alguien a quien bloqueaste tú, no", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("listShares", { ownerClerkUserId: ME.subject, readerClerkUserId: "user_lo_bloquea", hidden: true });
      await ctx.db.insert("listShares", { ownerClerkUserId: "user_bloqueado", readerClerkUserId: ME.subject, hidden: true });
    });
    expect(await t.withIdentity(ME).query(api.shareContacts.mine, {})).toEqual(["user_lo_bloquea"]);
  });

  test("las más recientes primero", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("listShares", { ownerClerkUserId: ME.subject, readerClerkUserId: "user_antes" });
      await ctx.db.insert("listShares", { ownerClerkUserId: ME.subject, readerClerkUserId: "user_despues" });
    });
    expect(await t.withIdentity(ME).query(api.shareContacts.mine, {})).toEqual(["user_despues", "user_antes"]);
  });

  test("sin sesión no contesta", async () => {
    const t = convexTest(schema, modules);
    await expect(t.query(api.shareContacts.mine, {})).rejects.toThrow();
  });
});
