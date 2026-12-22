import { v, ConvexError } from "convex/values";
import { action, internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { requireUser } from "./auth";
import { checkAndIncrement } from "./rateLimit";
import { MAX_MANAGED_LISTS } from "./lists";

/**
 * Claves de API de grano fino (docs/security.md §13, docs/api.md).
 *
 * Sirven para que una herramienta de fuera (un script, un asistente de IA por
 * MCP) apunte cosas en «Mi lista» sin la sesión de Clerk. Cada clave lleva:
 *
 * - **Qué puede hacer** (`scopes`): ver (`list:read`), apuntar y editar
 *   (`list:write`) y borrar (`list:delete`), por separado.
 * - **Sobre qué listas**: la propia (`ownList`) y/o algunas de las que llevas
 *   para otros (`managedListIds`). Nada más de la cuenta: ni fichas, ni
 *   fechas, ni quién lee la lista, ni marcas.
 * - **Cuándo caduca**, siempre (como mucho un año).
 *
 * La clave en claro se genera en una action (en las mutations `Math.random`
 * y `crypto` van sembrados para que sean deterministas, así que no sirven para
 * un secreto) y solo existe en su respuesta. Se guarda su SHA-256: con 256
 * bits aleatorios no hace falta un hash lento, y quien lea la tabla no puede
 * llamar a la API con lo que hay en ella.
 */

export const API_SCOPES = ["list:read", "list:write", "list:delete"] as const;
export type ApiScope = (typeof API_SCOPES)[number];
export const scopeValidator = v.union(
  v.literal("list:read"),
  v.literal("list:write"),
  v.literal("list:delete"),
);

/** Prefijo fijo: hace la clave reconocible si aparece pegada donde no debe. */
export const TOKEN_PREFIX = "pickpal_";
const TOKEN_BYTES = 32;
/** 32 bytes en base64url sin relleno son 43 caracteres. */
export const TOKEN_PATTERN = /^pickpal_[A-Za-z0-9_-]{43}$/;
/** Lo que se enseña de la clave en Ajustes: el prefijo y 6 caracteres. */
const VISIBLE_CHARS = TOKEN_PREFIX.length + 6;

export const MAX_API_KEYS = 10;
export const CREATE_API_KEY_DAILY_LIMIT = 10;
export const API_KEY_EXPIRY_DAYS = [7, 30, 90, 365] as const;
export const MAX_API_KEY_NAME = 40;
const DAY_MS = 24 * 60 * 60 * 1000;
const KEY_NOT_FOUND = "Clave no encontrada.";

function base64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function newToken(): string {
  const bytes = new Uint8Array(TOKEN_BYTES);
  crypto.getRandomValues(bytes);
  return TOKEN_PREFIX + base64url(bytes);
}

/** Nombre de 1 a 40 caracteres, sin caracteres de control. */
export function normalizeApiKeyName(raw: string): string {
  const name = raw.trim();
  if (name.length === 0) throw new ConvexError("Ponle un nombre a la clave.");
  if (name.length > MAX_API_KEY_NAME) throw new ConvexError("El nombre es demasiado largo.");
  if (/[\u0000-\u001f\u007f]/.test(name)) throw new ConvexError("El nombre lleva caracteres no válidos.");
  return name;
}

const createArgs = {
  name: v.string(),
  scopes: v.array(scopeValidator),
  ownList: v.boolean(),
  managedListIds: v.array(v.id("managedLists")),
  expiresInDays: v.number(),
};

/**
 * Crea una clave y la devuelve en claro, la única vez que sale. Exige sesión:
 * `ctx.runMutation` lleva la misma identidad, y `insertKey` la vuelve a leer
 * en vez de recibir el usuario como argumento.
 */
export const create = action({
  args: createArgs,
  handler: async (ctx, args): Promise<{ keyId: Id<"apiKeys">; token: string }> => {
    if (!(await ctx.auth.getUserIdentity())) {
      throw new ConvexError("Sesión no encontrada. Inicia sesión para continuar.");
    }
    const token = newToken();
    const keyId: Id<"apiKeys"> = await ctx.runMutation(internal.apiKeys.insertKey, {
      ...args,
      tokenHash: await sha256Hex(token),
      prefix: token.slice(0, VISIBLE_CHARS),
    });
    return { keyId, token };
  },
});

/**
 * Valida lo que pide la clave y la guarda. Todas las comprobaciones van antes
 * del cupo, así que una petición inválida no lo gasta.
 */
export const insertKey = internalMutation({
  args: { ...createArgs, tokenHash: v.string(), prefix: v.string() },
  handler: async (ctx, args) => {
    const clerkUserId = await requireUser(ctx);
    const name = normalizeApiKeyName(args.name);

    const scopes = API_SCOPES.filter((s) => args.scopes.includes(s));
    if (scopes.length === 0) throw new ConvexError("Elige al menos un permiso.");

    const managedListIds = [...new Set(args.managedListIds)];
    if (!args.ownList && managedListIds.length === 0) {
      throw new ConvexError("Elige al menos una lista.");
    }
    if (managedListIds.length > MAX_MANAGED_LISTS) {
      throw new ConvexError("Lista no encontrada.");
    }
    for (const id of managedListIds) {
      const list = await ctx.db.get(id);
      if (!list || list.managerClerkUserId !== clerkUserId) {
        throw new ConvexError("Lista no encontrada.");
      }
    }

    if (!(API_KEY_EXPIRY_DAYS as readonly number[]).includes(args.expiresInDays)) {
      throw new ConvexError("Caducidad no válida.");
    }

    const existing = await ctx.db
      .query("apiKeys")
      .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
      .take(MAX_API_KEYS);
    if (existing.length >= MAX_API_KEYS) {
      throw new ConvexError(
        `Ya tienes ${MAX_API_KEYS} claves, el máximo. Revoca alguna para crear otra.`,
      );
    }

    await checkAndIncrement(ctx, clerkUserId, "create_api_key", CREATE_API_KEY_DAILY_LIMIT);

    return ctx.db.insert("apiKeys", {
      clerkUserId,
      name,
      tokenHash: args.tokenHash,
      prefix: args.prefix,
      scopes,
      ownList: args.ownList,
      managedListIds,
      expiresAt: Date.now() + args.expiresInDays * DAY_MS,
    });
  },
});

/**
 * Tus claves, la más nueva primero. Nunca devuelve el hash. Una lista a cargo
 * que ya no llevas sale con `forName: null` y `gone: true`: la clave ya no
 * puede tocarla (se comprueba en cada llamada), pero se enseña para que se
 * entienda qué pedía.
 */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const clerkUserId = await requireUser(ctx);
    const keys = await ctx.db
      .query("apiKeys")
      .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
      .order("desc")
      .take(MAX_API_KEYS);
    return Promise.all(
      keys.map(async (k) => ({
        keyId: k._id,
        name: k.name,
        prefix: k.prefix,
        scopes: k.scopes,
        ownList: k.ownList,
        managedLists: await Promise.all(
          k.managedListIds.map(async (id) => {
            const list = await ctx.db.get(id);
            const ok = list !== null && list.managerClerkUserId === clerkUserId;
            return { listId: id, forName: ok ? list.forName : null, gone: !ok };
          }),
        ),
        createdAt: k._creationTime,
        expiresAt: k.expiresAt,
        lastUsedAt: k.lastUsedAt ?? null,
      })),
    );
  },
});

/**
 * Las direcciones que hay que darle a la herramienta. Salen del propio
 * deployment (`CONVEX_SITE_URL`), así que valen en dev y en prod.
 */
export const endpoints = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    const site = process.env.CONVEX_SITE_URL ?? null;
    return site ? { apiBase: `${site}/api/v1`, mcpUrl: `${site}/mcp` } : null;
  },
});

/** Revoca una clave: se borra y deja de valer en la siguiente llamada. */
export const revoke = mutation({
  args: { keyId: v.id("apiKeys") },
  handler: async (ctx, { keyId }) => {
    const clerkUserId = await requireUser(ctx);
    const key = await ctx.db.get(keyId);
    if (!key || key.clerkUserId !== clerkUserId) throw new ConvexError(KEY_NOT_FOUND);
    await ctx.db.delete(keyId);
  },
});
