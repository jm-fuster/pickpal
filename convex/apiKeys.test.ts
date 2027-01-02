/// <reference types="vite/client" />
// @vitest-environment edge-runtime

// Claves de API de grano fino (convex/apiKeys.ts, convex/apiAccess.ts y
// convex/publicApi.ts). Lo que se fija aquí es lo que promete la clave: que no
// se guarda en claro, que solo hace lo que dicen sus permisos, solo sobre sus
// listas y solo hasta que caduca o se revoca, y que por la API no se salta
// ninguna validación ni cupo de la app.

import { convexTest } from "convex-test";
import { afterEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { sha256Hex, TOKEN_PATTERN } from "./apiKeys";
import { exif, insertAt, JPEG, PNG, text } from "./photo.fixtures";

const modules = import.meta.glob("./**/*.ts");

const ALICE = { subject: "user_alice", issuer: "https://test.clerk.dev", email: "alice@example.com" };
const BOB = { subject: "user_bob", issuer: "https://test.clerk.dev", email: "bob@example.com" };

type T = ReturnType<typeof convexTest>;
type Scope = "list:read" | "list:write" | "list:delete";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function nuevaClave(
  t: T,
  who = ALICE,
  opts: Partial<{
    name: string;
    scopes: Scope[];
    ownList: boolean;
    managedListIds: Id<"managedLists">[];
    expiresInDays: number;
  }> = {},
) {
  return t.withIdentity(who).action(api.apiKeys.create, {
    name: "Migración",
    scopes: ["list:read", "list:write"],
    ownList: true,
    managedListIds: [],
    expiresInDays: 30,
    ...opts,
  });
}

function rest(t: T, token: string | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  return t.fetch(`/api/v1${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

let rpcId = 0;
async function mcp(t: T, token: string | null, method: string, params?: unknown) {
  const res = await t.fetch("/mcp", {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
  });
  return { status: res.status, body: res.status === 200 ? await res.json() : null };
}

describe("crear una clave", () => {
  test("sale una vez en claro y solo se guarda su hash", async () => {
    const t = convexTest(schema, modules);
    const { token, keyId } = await nuevaClave(t);
    expect(token).toMatch(TOKEN_PATTERN);

    const fila = await t.run((ctx) => ctx.db.get(keyId));
    expect(fila!.tokenHash).toBe(await sha256Hex(token));
    expect(JSON.stringify(fila)).not.toContain(token);
    expect(token.startsWith(fila!.prefix)).toBe(true);
    expect(fila!.prefix.length).toBeLessThan(20);

    const [vista] = await t.withIdentity(ALICE).query(api.apiKeys.mine, {});
    expect(vista).not.toHaveProperty("tokenHash");
    expect(JSON.stringify(vista)).not.toContain(token);
  });

  test("dos claves nunca se repiten", async () => {
    const t = convexTest(schema, modules);
    const a = await nuevaClave(t);
    const b = await nuevaClave(t);
    expect(a.token).not.toBe(b.token);
  });

  test("sin sesión no se crea", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.action(api.apiKeys.create, {
        name: "x",
        scopes: ["list:read"],
        ownList: true,
        managedListIds: [],
        expiresInDays: 30,
      }),
    ).rejects.toThrow(/Sesión/);
  });

  test("pide nombre, algún permiso, alguna lista y una caducidad de las previstas", async () => {
    const t = convexTest(schema, modules);
    await expect(nuevaClave(t, ALICE, { name: "  " })).rejects.toThrow(/nombre/);
    await expect(nuevaClave(t, ALICE, { scopes: [] })).rejects.toThrow(/permiso/);
    await expect(nuevaClave(t, ALICE, { ownList: false })).rejects.toThrow(/lista/);
    await expect(nuevaClave(t, ALICE, { expiresInDays: 0 })).rejects.toThrow(/Caducidad/);
    await expect(nuevaClave(t, ALICE, { expiresInDays: 3650 })).rejects.toThrow(/Caducidad/);
    // Nada de eso gastó cupo.
    expect(await t.withIdentity(ALICE).query(api.apiKeys.mine, {})).toEqual([]);
  });

  test("no puede pedir una lista a cargo de otra persona", async () => {
    const t = convexTest(schema, modules);
    const deBob = await t.withIdentity(BOB).mutation(api.lists.createManagedList, { forName: "Pablo" });
    await expect(nuevaClave(t, ALICE, { managedListIds: [deBob] })).rejects.toThrow("Lista no encontrada.");
  });

  test("como mucho 10 claves", async () => {
    const t = convexTest(schema, modules);
    for (let i = 0; i < 10; i++) await nuevaClave(t);
    await expect(nuevaClave(t)).rejects.toThrow(/máximo/);
  });
});

describe("la API REST", () => {
  test("sin clave, con una mal formada o inventada: 401, sin decir cuál", async () => {
    const t = convexTest(schema, modules);
    await nuevaClave(t);
    const sin = await rest(t, null, "GET", "/me");
    expect(sin.status).toBe(401);
    expect(sin.headers.get("www-authenticate")).toMatch(/Bearer/);
    expect((await rest(t, "hola", "GET", "/me")).status).toBe(401);
    const inventada = "pickpal_" + "A".repeat(43);
    const res = await rest(t, inventada, "GET", "/me");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: "unauthorized", message: "Clave de API no válida o caducada." } });
  });

  test("la clave no vale en la dirección", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    expect((await t.fetch(`/api/v1/me?token=${token}`)).status).toBe(401);
  });

  test("/me dice permisos, listas y caducidad", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const res = await rest(t, token, "GET", "/me");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body.scopes).toEqual(["list:read", "list:write"]);
    expect(body.lists).toEqual([{ id: "own", kind: "own", forName: null }]);
  });

  test("apuntar, leer, editar y borrar en tu lista", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t, ALICE, { scopes: ["list:read", "list:write", "list:delete"] });

    const add = await rest(t, token, "POST", "/lists/own/items", {
      title: "  Auriculares  ",
      url: "https://tienda.example/auriculares",
      priceCents: 4999,
    });
    expect(add.status).toBe(201);
    const { ids } = await add.json();
    expect(ids).toHaveLength(1);

    // Lo ve la app igual que si lo hubiera apuntado a mano.
    const enLaApp = await t.withIdentity(ALICE).query(api.lists.myItems, {});
    expect(enLaApp.map((i) => [i.title, i.priceCents])).toEqual([["Auriculares", 4999]]);

    const patch = await rest(t, token, "PATCH", `/items/${ids[0]}`, { note: "Negros", url: null, favorite: true });
    expect(patch.status).toBe(200);
    expect(await patch.json()).toMatchObject({ title: "Auriculares", note: "Negros", url: null, favorite: true, priceCents: 4999 });

    const list = await (await rest(t, token, "GET", "/lists/own/items")).json();
    expect(list.items.map((i: { id: string }) => i.id)).toEqual(ids);

    expect((await rest(t, token, "DELETE", `/items/${ids[0]}`)).status).toBe(200);
    expect(await t.withIdentity(ALICE).query(api.lists.myItems, {})).toEqual([]);
  });

  test("varios de golpe: todo o nada, con el número de fila", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const mal = await rest(t, token, "POST", "/lists/own/items", {
      items: [{ title: "Libro" }, { title: "Taza", url: "javascript:alert(1)" }],
    });
    expect(mal.status).toBe(400);
    expect((await mal.json()).error.message).toMatch(/^Fila 2: /);
    expect(await t.withIdentity(ALICE).query(api.lists.myItems, {})).toEqual([]);

    const bien = await rest(t, token, "POST", "/lists/own/items", {
      items: [{ title: "Libro", priceCents: 1500 }, { title: "Taza" }],
    });
    expect(bien.status).toBe(201);
    const items = await t.withIdentity(ALICE).query(api.lists.myItems, {});
    // En el orden en que llegaron, como «Pegar una lista».
    expect(items.map((i) => [i.title, i.priceCents])).toEqual([["Libro", 1500], ["Taza", null]]);
  });

  test("sin el permiso, 403 y no cambia nada", async () => {
    const t = convexTest(schema, modules);
    const soloLeer = (await nuevaClave(t, ALICE, { scopes: ["list:read"] })).token;
    const add = await rest(t, soloLeer, "POST", "/lists/own/items", { title: "Libro" });
    expect(add.status).toBe(403);
    expect(await t.withIdentity(ALICE).query(api.lists.myItems, {})).toEqual([]);

    const id = await t.withIdentity(ALICE).mutation(api.lists.addItem, { title: "Libro" });
    const sinBorrar = (await nuevaClave(t)).token;
    expect((await rest(t, sinBorrar, "DELETE", `/items/${id}`)).status).toBe(403);
    expect(await t.withIdentity(ALICE).query(api.lists.myItems, {})).toHaveLength(1);

    const soloEscribir = (await nuevaClave(t, ALICE, { scopes: ["list:write"] })).token;
    expect((await rest(t, soloEscribir, "GET", "/lists/own/items")).status).toBe(403);
  });

  test("solo las listas de la clave: ni las otras tuyas ni las de nadie", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity(ALICE);
    const lucia = await alice.mutation(api.lists.createManagedList, { forName: "Lucía" });
    const enLaPropia = await alice.mutation(api.lists.addItem, { title: "Mío" });
    const deLucia = await alice.mutation(api.lists.addItem, { title: "De Lucía", listId: lucia });
    const deBob = await t.withIdentity(BOB).mutation(api.lists.addItem, { title: "De Bob" });

    const { token } = await nuevaClave(t, ALICE, {
      scopes: ["list:read", "list:write", "list:delete"],
      ownList: false,
      managedListIds: [lucia],
    });

    expect((await rest(t, token, "GET", "/lists/own/items")).status).toBe(404);
    expect((await rest(t, token, "POST", "/lists/own/items", { title: "x" })).status).toBe(404);
    expect((await rest(t, token, "PATCH", `/items/${enLaPropia}`, { title: "x" })).status).toBe(404);
    expect((await rest(t, token, "DELETE", `/items/${enLaPropia}`)).status).toBe(404);
    expect((await rest(t, token, "DELETE", `/items/${deBob}`)).status).toBe(404);
    expect((await rest(t, token, "GET", "/lists/noexiste/items")).status).toBe(404);

    const leida = await (await rest(t, token, "GET", `/lists/${lucia}/items`)).json();
    expect(leida.items.map((i: { title: string }) => i.title)).toEqual(["De Lucía"]);
    expect((await rest(t, token, "PATCH", `/items/${deLucia}`, { title: "Para Lucía" })).status).toBe(200);

    expect((await alice.query(api.lists.myItems, {})).map((i) => i.title)).toEqual(["Mío"]);
    expect((await t.withIdentity(BOB).query(api.lists.myItems, {})).map((i) => i.title)).toEqual(["De Bob"]);
  });

  test("una lista a cargo que ya no llevas deja de valer", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity(ALICE);
    const lucia = await alice.mutation(api.lists.createManagedList, { forName: "Lucía" });
    const { token } = await nuevaClave(t, ALICE, { ownList: false, managedListIds: [lucia] });
    await alice.mutation(api.lists.deleteManagedList, { listId: lucia });

    expect((await rest(t, token, "GET", `/lists/${lucia}/items`)).status).toBe(404);
    expect((await (await rest(t, token, "GET", "/me")).json()).lists).toEqual([]);
    const [vista] = await alice.query(api.apiKeys.mine, {});
    expect(vista.managedLists).toEqual([{ listId: lucia, forName: null, gone: true }]);
  });

  test("revocada o caducada, 401", async () => {
    vi.useFakeTimers();
    const t = convexTest(schema, modules);
    const a = await nuevaClave(t, ALICE, { expiresInDays: 7 });
    const b = await nuevaClave(t);
    expect((await rest(t, a.token, "GET", "/me")).status).toBe(200);

    await t.withIdentity(ALICE).mutation(api.apiKeys.revoke, { keyId: b.keyId });
    expect((await rest(t, b.token, "GET", "/me")).status).toBe(401);

    vi.setSystemTime(Date.now() + 7 * 24 * 60 * 60 * 1000 + 1);
    expect((await rest(t, a.token, "GET", "/me")).status).toBe(401);
  });

  test("nadie revoca la clave de otro", async () => {
    const t = convexTest(schema, modules);
    const { keyId, token } = await nuevaClave(t);
    await expect(t.withIdentity(BOB).mutation(api.apiKeys.revoke, { keyId })).rejects.toThrow("Clave no encontrada.");
    expect((await rest(t, token, "GET", "/me")).status).toBe(200);
  });

  test("desde un navegador, no", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const res = await rest(t, token, "GET", "/me", undefined, { Origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  test("las validaciones y los cupos de la app siguen valiendo", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const largo = await rest(t, token, "POST", "/lists/own/items", { title: "x".repeat(121) });
    expect(largo.status).toBe(400);
    expect((await largo.json()).error.message).toBe("Título demasiado largo.");

    const precio = await rest(t, token, "POST", "/lists/own/items", { title: "x", priceCents: 10.5 });
    expect(precio.status).toBe(400);

    const raro = await rest(t, token, "POST", "/lists/own/items", { title: "x", owner: "user_bob" });
    expect(raro.status).toBe(400);
    expect(await raro.json()).toEqual({ error: { code: "invalid_request", message: "Parámetros inválidos." } });

    // `import_list`: 5 al día, igual que «Pegar una lista».
    for (let i = 0; i < 5; i++) {
      expect((await rest(t, token, "POST", "/lists/own/items", { items: [{ title: `a${i}` }, { title: `b${i}` }] })).status).toBe(201);
    }
    const sexta = await rest(t, token, "POST", "/lists/own/items", { items: [{ title: "c" }, { title: "d" }] });
    expect(sexta.status).toBe(429);
  });

  test("un error inesperado no enseña detalles", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const res = await rest(t, token, "GET", "/no/existe/esto/tampoco");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not_found", message: "Ruta no encontrada." } });
  });

  test("apunta cuándo se usó por última vez", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    expect((await t.withIdentity(ALICE).query(api.apiKeys.mine, {}))[0].lastUsedAt).toBeNull();
    await rest(t, token, "GET", "/me");
    expect((await t.withIdentity(ALICE).query(api.apiKeys.mine, {}))[0].lastUsedAt).toEqual(expect.any(Number));
  });
});

describe("cupo y límites (revisión)", () => {
  const llamadas = (t: T) =>
    t.run(async (ctx) =>
      (await ctx.db.query("rateLimitBuckets").collect())
        .filter((b) => b.bucket === "api_request")
        .reduce((n, b) => n + b.count, 0),
    );

  test("una llamada que falla también gasta cupo", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t, ALICE, { scopes: ["list:read"] });
    expect((await rest(t, token, "POST", "/lists/own/items", { title: "x" })).status).toBe(403);
    expect((await rest(t, token, "GET", "/lists/noexiste/items")).status).toBe(404);
    expect((await rest(t, token, "PATCH", "/items/noexiste", { title: "x" })).status).toBe(403);
    expect(await llamadas(t)).toBe(3);
  });

  test("una clave que no vale no gasta el cupo de nadie", async () => {
    const t = convexTest(schema, modules);
    await nuevaClave(t);
    expect((await rest(t, "pickpal_" + "A".repeat(43), "GET", "/me")).status).toBe(401);
    expect(await llamadas(t)).toBe(0);
  });

  test("el saludo de MCP no gasta cupo; cada herramienta, sí", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    await mcp(t, token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "1" } });
    await mcp(t, token, "ping");
    await mcp(t, token, "tools/list");
    expect(await llamadas(t)).toBe(0);
    await mcp(t, token, "tools/call", { name: "get_items", arguments: {} });
    await mcp(t, token, "tools/call", { name: "add_items", arguments: { items: [{ title: "" }] } });
    expect(await llamadas(t)).toBe(2);
  });

  test("sin lista vale la única que queda, aunque la clave nombrara otra ya borrada", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity(ALICE);
    const lucia = await alice.mutation(api.lists.createManagedList, { forName: "Lucía" });
    const { token } = await nuevaClave(t, ALICE, { managedListIds: [lucia] });
    await alice.mutation(api.lists.deleteManagedList, { listId: lucia });
    const res = await mcp(t, token, "tools/call", { name: "add_items", arguments: { items: [{ title: "Libro" }] } });
    expect(res.body.result.isError).toBeUndefined();
    expect((await alice.query(api.lists.myItems, {})).map((i) => i.title)).toEqual(["Libro"]);
  });

  test("el tope del cuerpo es en bytes, no en caracteres", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    // 200.000 «€» son 200.000 caracteres pero 600.000 bytes (> 512 KB).
    const res = await rest(t, token, "POST", "/lists/own/items", { title: "€".repeat(200_000) });
    expect(res.status).toBe(413);
  });

  test("un cuerpo por trozos sin Content-Length se corta al pasar el tope", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const trozo = new Uint8Array(64 * 1024).fill(0x20); // espacios
    let enviados = 0;
    // Un stream que no se acaba nunca: si se leyera entero, el test no terminaría.
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        enviados += trozo.byteLength;
        controller.enqueue(trozo);
      },
    });
    const res = await t.fetch("/api/v1/lists/own/items", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body,
      duplex: "half",
    } as RequestInit);
    expect(res.status).toBe(413);
    expect(enviados).toBeGreaterThan(512 * 1024); // se leyó de verdad hasta pasar el tope
    expect(enviados).toBeLessThan(1024 * 1024);
    expect(await t.withIdentity(ALICE).query(api.lists.myItems, {})).toEqual([]);
  });

  test("una ruta que existe con otro método da 405 con Allow; una que no existe, 404", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const casos: [string, string, string][] = [
      ["DELETE", "/me", "GET"],
      ["PUT", "/lists/own/items", "GET, POST"],
      ["DELETE", "/lists/own/items", "GET, POST"],
      ["GET", "/items/abc", "PATCH, DELETE"],
      ["PUT", "/items/abc", "PATCH, DELETE"],
    ];
    for (const [method, path, allow] of casos) {
      const res = await rest(t, token, method, path, method === "PUT" ? { title: "x" } : undefined);
      expect(res.status, `${method} ${path}`).toBe(405);
      expect(res.headers.get("allow")).toBe(allow);
      expect(await res.json()).toEqual({
        error: { code: "method_not_allowed", message: "Método no permitido en esta ruta." },
      });
    }
    expect((await rest(t, token, "PUT", "/nada")).status).toBe(404);
    // Sin clave, sigue siendo 401 antes que 405: no se enseña qué rutas hay.
    expect((await rest(t, null, "PUT", "/items/abc")).status).toBe(401);
  });
});

describe("el servidor MCP", () => {
  test("sin clave no se conecta", async () => {
    const t = convexTest(schema, modules);
    const res = await mcp(t, null, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "1" } });
    expect(res.status).toBe(401);
  });

  test("se conecta y solo ofrece las herramientas que permite la clave", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t, ALICE, { scopes: ["list:read"] });
    const init = await mcp(t, token, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
    expect(init.body.result.protocolVersion).toBe("2025-06-18");
    expect(init.body.result.capabilities).toHaveProperty("tools");

    const notif = await t.fetch("/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    });
    expect(notif.status).toBe(202);

    const lista = await mcp(t, token, "tools/list");
    expect(lista.body.result.tools.map((x: { name: string }) => x.name)).toEqual(["list_lists", "get_items"]);

    // Y aunque llame a una que no le sale, no hace nada.
    const call = await mcp(t, token, "tools/call", { name: "add_items", arguments: { items: [{ title: "x" }] } });
    expect(call.body.result.isError).toBe(true);
    expect(await t.withIdentity(ALICE).query(api.lists.myItems, {})).toEqual([]);
  });

  test("apunta varios y los lee", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const add = await mcp(t, token, "tools/call", {
      name: "add_items",
      arguments: { items: [{ title: "Libro", priceCents: 1500 }, { title: "Vela" }] },
    });
    expect(add.body.result.isError).toBeUndefined();
    expect(add.body.result.structuredContent.ids).toHaveLength(2);

    const get = await mcp(t, token, "tools/call", { name: "get_items", arguments: {} });
    expect(get.body.result.structuredContent.items.map((i: { title: string }) => i.title)).toEqual(["Libro", "Vela"]);
  });

  test("los errores de la herramienta llegan al modelo como resultado", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const res = await mcp(t, token, "tools/call", { name: "add_items", arguments: { items: [{ title: "" }] } });
    expect(res.body.result.isError).toBe(true);
    expect(res.body.result.content[0].text).toBe("El título es obligatorio.");

    const desconocida = await mcp(t, token, "tools/call", { name: "borrar_todo", arguments: {} });
    expect(desconocida.body.error.code).toBe(-32602);
  });

  test("con varias listas hay que decir cuál", async () => {
    const t = convexTest(schema, modules);
    const lucia = await t.withIdentity(ALICE).mutation(api.lists.createManagedList, { forName: "Lucía" });
    const { token } = await nuevaClave(t, ALICE, { managedListIds: [lucia] });
    const sin = await mcp(t, token, "tools/call", { name: "add_items", arguments: { items: [{ title: "x" }] } });
    expect(sin.body.result.isError).toBe(true);
    const con = await mcp(t, token, "tools/call", { name: "add_items", arguments: { list: lucia, items: [{ title: "x" }] } });
    expect(con.body.result.isError).toBeUndefined();
    expect(await t.withIdentity(ALICE).query(api.lists.myItems, { listId: lucia })).toHaveLength(1);
  });

  test("GET no abre stream y los lotes no se aceptan", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    for (const method of ["GET", "PUT", "PATCH", "DELETE"]) {
      const res = await t.fetch("/mcp", { method, headers: { Authorization: `Bearer ${token}` } });
      expect(res.status, method).toBe(405);
      expect(res.headers.get("allow")).toBe("POST");
    }
    const lote = await t.fetch("/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([{ jsonrpc: "2.0", id: 1, method: "ping" }]),
    });
    expect(lote.status).toBe(400);
  });
});

describe("poner una foto por MCP", () => {
  const usar = async (t: T, token: string, name: string, args: unknown) => {
    const { result } = (await mcp(t, token, "tools/call", { name, arguments: args })).body;
    return { error: result.isError ? (result.content[0].text as string) : null, out: result.structuredContent };
  };
  /** Como el `curl` a la dirección de subida, con el tipo que declare. */
  const subir = (t: T, bytes: Uint8Array<ArrayBuffer>, type = "image/jpeg") =>
    t.run((ctx) => ctx.storage.store(new Blob([bytes], { type })));
  const archivos = (t: T) => t.run((ctx) => ctx.db.system.query("_storage").collect());
  const contenido = async (t: T, id: Id<"_storage">) =>
    new Uint8Array(await t.run(async (ctx) => (await ctx.storage.get(id))!.arrayBuffer()));
  const apuntar = async (t: T, token: string, title = "Vela") =>
    (await usar(t, token, "add_items", { items: [{ title }] })).out.ids[0] as Id<"listItems">;

  test("pide dirección, sube y la pone, sin la ubicación", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const itemId = await apuntar(t, token);

    const paso1 = await usar(t, token, "create_photo_upload", { itemId });
    expect(paso1.error).toBeNull();
    expect(paso1.out).toMatchObject({ method: "POST", maxBytes: 1_500_000 });
    expect(paso1.out.uploadUrl).toMatch(/^https:/);

    const storageId = await subir(t, insertAt(JPEG, 2, exif({ orientation: 1, extra: "GPS 40.4168" })), "image/png");
    const paso2 = await usar(t, token, "set_item_photo", { itemId, storageId });
    expect(paso2.error).toBeNull();
    expect(paso2.out).toMatchObject({ id: itemId, title: "Vela" });
    expect(paso2.out.photoUrl).toMatch(/^https:/);

    // Solo queda la copia limpia, con el tipo de verdad: la subida decía otro.
    const guardados = await archivos(t);
    expect(guardados).toHaveLength(1);
    expect(guardados[0]._id).not.toBe(storageId);
    expect(guardados[0].contentType).toBe("image/jpeg");
    expect(await contenido(t, guardados[0]._id)).toEqual(JPEG);

    // Y no cuenta como edición, igual que en la app.
    expect((await t.run((ctx) => ctx.db.get(itemId)))!.editedAt).toBeUndefined();
  });

  test("cambiarla borra la anterior, y un storageId vale una vez", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const itemId = await apuntar(t, token);
    const primera = await subir(t, JPEG, "image/jpeg");
    expect((await usar(t, token, "set_item_photo", { itemId, storageId: primera })).error).toBeNull();
    expect((await usar(t, token, "set_item_photo", { itemId, storageId: primera })).error).toMatch(/recién subida/);

    const segunda = await subir(t, PNG, "image/png");
    expect((await usar(t, token, "set_item_photo", { itemId, storageId: segunda })).error).toBeNull();
    expect((await archivos(t)).map((f) => f.contentType)).toEqual(["image/png"]);
  });

  test("lo que no es una foto no se pone, diga lo que diga la subida, y se borra al momento", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const itemId = await apuntar(t, token);
    const enorme = PNG.slice();
    enorme.set([0, 0, 0x3e, 0x80], 16); // 16.000 px de ancho
    const malas: [Uint8Array<ArrayBuffer>, RegExp][] = [
      [text("<script>alert(1)</script>"), /No se ha podido leer esa foto/],
      [enorme, /como mucho 4096 px por lado/],
    ];
    for (const [bytes, error] of malas) {
      const storageId = await subir(t, bytes);
      expect((await usar(t, token, "set_item_photo", { itemId, storageId })).error).toMatch(error);
      expect(await archivos(t)).toEqual([]);
    }
    expect((await t.run((ctx) => ctx.db.get(itemId)))!.photoStorageId).toBeUndefined();
  });

  test("lo que pesa demasiado o no dice su tipo no se abre, y el error explica qué falta", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const itemId = await apuntar(t, token);
    const malas = [
      await subir(t, insertAt(PNG, PNG.length, new Uint8Array(1_500_000)), "image/png"),
      await subir(t, JPEG, ""),
      await subir(t, JPEG, "application/x-www-form-urlencoded"), // lo que manda curl sin cabecera
    ];
    for (const storageId of malas) {
      expect((await usar(t, token, "set_item_photo", { itemId, storageId })).error).toMatch(/Content-Type.*1,5 MB/);
    }
  });

  test("dos llamadas a la vez con el mismo storageId: solo pasa una", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const [vela, libro] = [await apuntar(t, token), await apuntar(t, token, "Libro")];
    const storageId = await subir(t, JPEG);
    const [a, b] = await Promise.all(
      [vela, libro].map((itemId) => usar(t, token, "set_item_photo", { itemId, storageId })),
    );
    expect([a.error, b.error].filter((e) => e === null)).toHaveLength(1);
    expect([a.error, b.error].filter((e) => /recién subida/.test(e ?? ""))).toHaveLength(1);
  });

  test("la foto que ya es de otra cosa ni se coge ni se borra", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const itemId = await apuntar(t, token);
    const deBob = await t.withIdentity(BOB).mutation(api.lists.addItem, { title: "Libro" });
    const foto = await subir(t, JPEG, "image/jpeg");
    await t.withIdentity(BOB).mutation(api.lists.setItemPhoto, { id: deBob, storageId: foto });

    const ajena = await usar(t, token, "set_item_photo", { itemId, storageId: foto });
    const inventada = await usar(t, token, "set_item_photo", { itemId, storageId: "noexiste" });
    expect(ajena.error).toMatch(/recién subida/);
    expect(inventada.error).toBe(ajena.error);
    expect((await archivos(t)).map((f) => f._id)).toEqual([foto]);
  });

  test("pide permiso de escribir y un elemento que cubra la clave, antes de gastar cupo", async () => {
    const t = convexTest(schema, modules);
    const lucia = await t.withIdentity(ALICE).mutation(api.lists.createManagedList, { forName: "Lucía" });
    const deLucia = await t.withIdentity(ALICE).mutation(api.lists.addItem, { title: "Puzle", listId: lucia });
    const deBob = await t.withIdentity(BOB).mutation(api.lists.addItem, { title: "Libro" });
    const storageId = await subir(t, JPEG, "image/jpeg");

    const { token } = await nuevaClave(t);
    for (const itemId of [deLucia, deBob, "noexiste"]) {
      expect((await usar(t, token, "create_photo_upload", { itemId })).error).toBe("Elemento no encontrado.");
      expect((await usar(t, token, "set_item_photo", { itemId, storageId })).error).toBe("Elemento no encontrado.");
    }

    const { token: soloVer } = await nuevaClave(t, ALICE, { scopes: ["list:read", "list:delete"] });
    const mio = await t.withIdentity(ALICE).mutation(api.lists.addItem, { title: "Vela" });
    expect((await usar(t, soloVer, "create_photo_upload", { itemId: mio })).error).toMatch(/list:write/);
    expect((await usar(t, soloVer, "set_item_photo", { itemId: mio, storageId })).error).toMatch(/list:write/);

    const cubos = await t.run((ctx) => ctx.db.query("rateLimitBuckets").collect());
    expect(cubos.some((c) => c.bucket === "list_photo_upload")).toBe(false);
    expect((await archivos(t)).map((f) => f._id)).toEqual([storageId]);
  });

  test("comparte el cupo de fotos con la app", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    const itemId = await apuntar(t, token);
    for (let i = 0; i < 29; i++) await t.withIdentity(ALICE).mutation(api.lists.generatePhotoUploadUrl, {});
    expect((await usar(t, token, "create_photo_upload", { itemId })).error).toBeNull();
    expect((await usar(t, token, "create_photo_upload", { itemId })).error).toMatch(/Límite diario alcanzado \(30\)/);
  });
});

describe("la cuenta", () => {
  test("borrarla revoca sus claves", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t);
    await t.withIdentity(ALICE).mutation(api.account.deleteMyAccount, {});
    expect((await rest(t, token, "GET", "/me")).status).toBe(401);
    expect(await t.run((ctx) => ctx.db.query("apiKeys").collect())).toEqual([]);
  });

  test("la exportación lleva las claves, sin hash ni clave", async () => {
    const t = convexTest(schema, modules);
    const { token } = await nuevaClave(t, ALICE, { name: "Script" });
    const datos = await t.withIdentity(ALICE).query(api.exportData.mine, {});
    expect(datos.clavesDeApi).toEqual([
      expect.objectContaining({ nombre: "Script", permisos: ["list:read", "list:write"], miLista: true, ultimoUso: null }),
    ]);
    const texto = JSON.stringify(datos);
    expect(texto).not.toContain(token);
    expect(texto).not.toContain(await sha256Hex(token));
    const deBob = await t.withIdentity(BOB).query(api.exportData.mine, {});
    expect(deBob.clavesDeApi).toEqual([]);
  });
});
