import { v, ConvexError } from "convex/values";
import { internalMutation, internalQuery, MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { checkAndIncrement } from "./rateLimit";
import type { ApiScope } from "./apiKeys";
import { isPhotoInUse } from "./ideaPhotos";
import {
  addItemFor,
  createPhotoUploadFor,
  importItemsFor,
  myItemsFor,
  removeItemFor,
  setFavoriteFor,
  setItemPhotoFor,
  updateItemFor,
} from "./lists";
import { isAllowedListPhoto } from "./validators";

/**
 * Lo que puede hacer una clave de API (convex/apiKeys.ts). Solo lo llama la
 * capa HTTP (convex/publicApi.ts), que recibe la clave, calcula su SHA-256 y
 * pasa solo el hash: la clave en claro no llega nunca a los argumentos de una
 * función (el dashboard los enseña).
 *
 Cada llamada son dos pasos:
 *
 * 1. `meter`, una mutation propia que solo comprueba que la clave vale, gasta
 *    una unidad de `api_request` y apunta `lastUsedAt`. Va aparte para que la
 *    unidad se gaste aunque la operación falle después: si fuera en la misma
 *    transacción, cualquier error (un 404, una fila inválida, un 403) la
 *    devolvería, y las llamadas fallidas saldrían gratis.
 * 2. La operación, que vuelve a comprobar la clave (existe, no ha caducado,
 *    tiene el permiso, cubre esa lista) y llama al mismo núcleo que la app
 *    (`addItemFor`, `importItemsFor`…) con el dueño de la clave como usuario.
 *    La comprobación y la escritura van en la misma transacción: una clave
 *    revocada entre los dos pasos no escribe nada. Las lecturas son queries.
 *
 * El saludo de MCP (`initialize`, `ping`, `tools/list`) solo usa `whoami`, que
 * no gasta cupo: un cliente que se reconecta o hace ping no se come el límite.
 *
 * Los errores de acceso llevan un `code` para que la capa HTTP elija el
 * estado. Los demás son los `ConvexError` de siempre, con el mensaje en texto.
 */

/** Llamadas a la API por usuario y día, sumando todas sus claves. */
export const API_REQUEST_DAILY_LIMIT = 1000;
/** `lastUsedAt` se reescribe como mucho una vez por minuto. */
const LAST_USED_GRANULARITY_MS = 60 * 1000;
const LIST_NOT_FOUND = "Lista no encontrada.";
const ITEM_NOT_FOUND = "Elemento no encontrado.";
const UPLOAD_NOT_FOUND =
  "No hay ninguna foto recién subida con ese storageId. Pide otra dirección de subida y vuelve a subirla.";
const UPLOAD_REJECTED =
  "Esa foto no vale: súbela con la cabecera Content-Type image/jpeg, image/png o image/webp, y de como mucho 1,5 MB.";

export type ApiErrorCode = "unauthorized" | "forbidden" | "not_found";

function apiError(code: ApiErrorCode, message: string): ConvexError<{ code: ApiErrorCode; message: string }> {
  return new ConvexError({ code, message });
}

/** La clave de ese hash si existe y no ha caducado, o `null`. Solo lee. */
async function validKey(ctx: QueryCtx | MutationCtx, tokenHash: string): Promise<Doc<"apiKeys"> | null> {
  const key = await ctx.db
    .query("apiKeys")
    .withIndex("by_token_hash", (q) => q.eq("tokenHash", tokenHash))
    .unique();
  return key && key.expiresAt > Date.now() ? key : null;
}

/**
 * La clave de ese hash, si vale y tiene el permiso. Mismo error si no existe,
 * si se revocó o si caducó: quien llama no distingue los casos. Solo lee: el
 * cupo lo gasta `meter`.
 */
async function authorize(
  ctx: QueryCtx | MutationCtx,
  tokenHash: string,
  scope: ApiScope | null,
): Promise<Doc<"apiKeys">> {
  const key = await validKey(ctx, tokenHash);
  if (!key) throw apiError("unauthorized", "Clave de API no válida o caducada.");
  if (scope !== null && !key.scopes.includes(scope)) {
    throw apiError("forbidden", `Esta clave no tiene el permiso ${scope}.`);
  }
  return key;
}

/**
 * Cuenta una llamada: una unidad de `api_request` y, como mucho una vez por
 * minuto, `lastUsedAt`. Se llama antes de cada operación y en su propia
 * transacción (ver arriba). Una clave que no vale no gasta nada: no hay a
 * quién cobrárselo.
 */
export const meter = internalMutation({
  args: { tokenHash: v.string() },
  handler: async (ctx, { tokenHash }) => {
    const key = await validKey(ctx, tokenHash);
    if (!key) throw apiError("unauthorized", "Clave de API no válida o caducada.");
    await checkAndIncrement(ctx, key.clerkUserId, "api_request", API_REQUEST_DAILY_LIMIT);
    const now = Date.now();
    if (key.lastUsedAt === undefined || now - key.lastUsedAt >= LAST_USED_GRANULARITY_MS) {
      await ctx.db.patch(key._id, { lastUsedAt: now });
    }
    return null;
  },
});

function covers(key: Doc<"apiKeys">, listId: Id<"managedLists"> | undefined): boolean {
  return listId === undefined ? key.ownList : key.managedListIds.includes(listId);
}

/**
 * Las listas que la clave puede tocar y que siguen siendo de su dueño. Una
 * lista a cargo que ya no lleva (la borró) desaparece de aquí sin más.
 */
async function grantedLists(ctx: QueryCtx | MutationCtx, key: Doc<"apiKeys">) {
  const lists: { id: string; kind: "own" | "managed"; forName: string | null }[] = [];
  if (key.ownList) lists.push({ id: "own", kind: "own", forName: null });
  for (const id of key.managedListIds) {
    const list = await ctx.db.get(id);
    if (list && list.managerClerkUserId === key.clerkUserId) {
      lists.push({ id, kind: "managed", forName: list.forName });
    }
  }
  return lists;
}

/**
 * `"own"` o el id de una lista a cargo, tal como llega de fuera. Sin lista,
 * la única que cubre la clave, si cubre una sola de las que siguen vivas (las
 * mismas que enseña `whoami`: una lista a cargo borrada no cuenta). Mismo
 * error si el id está mal formado, si no existe, si es de otro o si la clave
 * no la cubre. El núcleo (`ownerList`) vuelve a comprobar que la lleva el
 * dueño.
 */
async function resolveList(
  ctx: QueryCtx | MutationCtx,
  key: Doc<"apiKeys">,
  list: string | undefined,
): Promise<Id<"managedLists"> | undefined> {
  if (list === undefined) {
    const lists = await grantedLists(ctx, key);
    if (lists.length !== 1) {
      throw new ConvexError(
        lists.length === 0
          ? LIST_NOT_FOUND
          : 'Esta clave cubre varias listas: indica cuál ("own" o el id de la lista).',
      );
    }
    return lists[0].kind === "own" ? undefined : (lists[0].id as Id<"managedLists">);
  }
  if (list === "own") {
    if (!key.ownList) throw apiError("not_found", LIST_NOT_FOUND);
    return undefined;
  }
  const id = ctx.db.normalizeId("managedLists", list);
  if (!id || !covers(key, id)) throw apiError("not_found", LIST_NOT_FOUND);
  return id;
}

const listRef = (listId: Id<"managedLists"> | undefined) => (listId === undefined ? "own" : (listId as string));

/** Un elemento de una lista que la clave cubre y que sigue siendo del dueño. */
async function resolveItem(ctx: QueryCtx | MutationCtx, key: Doc<"apiKeys">, itemId: string): Promise<Doc<"listItems">> {
  const id = ctx.db.normalizeId("listItems", itemId);
  const item = id ? await ctx.db.get(id) : null;
  if (!item || item.ownerClerkUserId !== key.clerkUserId || !covers(key, item.managedListId)) {
    throw apiError("not_found", ITEM_NOT_FOUND);
  }
  if (item.managedListId !== undefined) {
    const list = await ctx.db.get(item.managedListId);
    if (!list || list.managerClerkUserId !== key.clerkUserId) throw apiError("not_found", ITEM_NOT_FOUND);
  }
  return item;
}

type OwnerItemView = Awaited<ReturnType<typeof myItemsFor>>[number];

/** Lo que sale por la API de cada elemento: lo mismo que ve el dueño. */
function itemOut(i: OwnerItemView) {
  return {
    id: i._id as string,
    title: i.title,
    url: i.url ?? null,
    note: i.note ?? null,
    favorite: i.favorite,
    priceCents: i.priceCents,
    photoUrl: i.photoUrl,
    createdAt: new Date(i._creationTime).toISOString(),
  };
}

/** El elemento como queda después de un cambio. */
async function itemAfter(ctx: MutationCtx, key: Doc<"apiKeys">, item: Doc<"listItems">) {
  const items = await myItemsFor(ctx, key.clerkUserId, item.managedListId);
  const updated = items.find((i) => i._id === item._id);
  if (!updated) throw apiError("not_found", ITEM_NOT_FOUND);
  return itemOut(updated);
}

const itemInput = v.object({
  title: v.string(),
  url: v.optional(v.string()),
  note: v.optional(v.string()),
  priceCents: v.optional(v.number()),
});

/**
 * Qué es esta clave: permisos, listas y caducidad. No pide permiso ni gasta
 * cupo por sí sola: el saludo de MCP la usa sin `meter`.
 */
export const whoami = internalQuery({
  args: { tokenHash: v.string() },
  handler: async (ctx, { tokenHash }) => {
    const key = await authorize(ctx, tokenHash, null);
    return {
      name: key.name,
      scopes: key.scopes,
      expiresAt: new Date(key.expiresAt).toISOString(),
      lists: await grantedLists(ctx, key),
    };
  },
});

export const listItems = internalQuery({
  args: { tokenHash: v.string(), list: v.optional(v.string()) },
  handler: async (ctx, { tokenHash, list }) => {
    const key = await authorize(ctx, tokenHash, "list:read");
    const listId = await resolveList(ctx, key, list);
    const items = await myItemsFor(ctx, key.clerkUserId, listId);
    return { list: listRef(listId), items: items.map(itemOut) };
  },
});

/**
 * Apunta uno o varios. Uno solo va por `addItemFor` (cupo `create_list_item`);
 * varios, por `importItemsFor` (una unidad de `import_list` por llamada, todos
 * o ninguno), igual que «Pegar una lista».
 */
export const addItems = internalMutation({
  args: { tokenHash: v.string(), list: v.optional(v.string()), items: v.array(itemInput) },
  handler: async (ctx, { tokenHash, list, items }) => {
    const key = await authorize(ctx, tokenHash, "list:write");
    const listId = await resolveList(ctx, key, list);
    const ids =
      items.length === 1
        ? [await addItemFor(ctx, key.clerkUserId, listId, items[0])]
        : (await importItemsFor(ctx, key.clerkUserId, listId, items)).ids;
    return { list: listRef(listId), ids: ids.map((id) => id as string) };
  },
});

/**
 * Cambia lo que llegue y deja el resto. `null` en `url`, `note` o
 * `priceCents` lo quita. `favorite` va aparte, como en la app, porque no es
 * una edición (no pone `editedAt`).
 */
export const updateItem = internalMutation({
  args: {
    tokenHash: v.string(),
    itemId: v.string(),
    patch: v.object({
      title: v.optional(v.string()),
      url: v.optional(v.union(v.string(), v.null())),
      note: v.optional(v.union(v.string(), v.null())),
      priceCents: v.optional(v.union(v.number(), v.null())),
      favorite: v.optional(v.boolean()),
    }),
  },
  handler: async (ctx, { tokenHash, itemId, patch }) => {
    const key = await authorize(ctx, tokenHash, "list:write");
    const item = await resolveItem(ctx, key, itemId);
    const edits = patch.title !== undefined || patch.url !== undefined ||
      patch.note !== undefined || patch.priceCents !== undefined;
    if (!edits && patch.favorite === undefined) {
      throw new ConvexError("No hay nada que cambiar.");
    }
    if (edits) {
      await updateItemFor(
        ctx,
        key.clerkUserId,
        item._id,
        {
          title: patch.title ?? item.title,
          url: patch.url === undefined ? item.url : (patch.url ?? undefined),
          note: patch.note === undefined ? item.note : (patch.note ?? undefined),
        },
        patch.priceCents,
      );
    }
    if (patch.favorite !== undefined) {
      await setFavoriteFor(ctx, key.clerkUserId, item._id, patch.favorite);
    }
    return itemAfter(ctx, key, item);
  },
});

/**
 * Primer paso para poner una foto: la misma dirección de subida que usa la
 * app, con su cupo (`list_photo_upload`). Pide ya el elemento para
 * que un id malo falle aquí, antes de gastar cupo y de subir nada.
 */
export const createPhotoUpload = internalMutation({
  args: { tokenHash: v.string(), itemId: v.string() },
  handler: async (ctx, { tokenHash, itemId }) => {
    const key = await authorize(ctx, tokenHash, "list:write");
    await resolveItem(ctx, key, itemId);
    return { uploadUrl: await createPhotoUploadFor(ctx, key.clerkUserId) };
  },
});

/**
 * Un archivo recién subido que todavía no es la foto de nada. Mismo error si el
 * id está mal, si no existe o si ya está en uso (puede ser la foto de otra
 * persona).
 */
async function resolveUpload(ctx: QueryCtx | MutationCtx, storageId: string) {
  const id = ctx.db.system.normalizeId("_storage", storageId);
  const upload = id ? await ctx.db.system.get("_storage", id) : null;
  if (!upload || (await isPhotoInUse(ctx, upload._id))) throw new ConvexError(UPLOAD_NOT_FOUND);
  return upload;
}

/**
 * ¿Se puede leer este archivo para ponerlo de foto? Va antes de que la capa
 * HTTP lo abra. Pide el mismo tipo declarado y el mismo tamaño que la app,
 * aunque el tipo de verdad lo saca luego `cleanPhoto` de los bytes: lo que no
 * los cumple lo puede borrar `lists.dropUnusableUploads` en cualquier momento,
 * y aceptarlo aquí haría que fallara solo a veces.
 */
export const checkPhotoUpload = internalQuery({
  args: { tokenHash: v.string(), itemId: v.string(), storageId: v.string() },
  handler: async (ctx, { tokenHash, itemId, storageId }) => {
    const key = await authorize(ctx, tokenHash, "list:write");
    await resolveItem(ctx, key, itemId);
    const upload = await resolveUpload(ctx, storageId);
    if (!isAllowedListPhoto(upload)) throw new ConvexError(UPLOAD_REJECTED);
    return upload._id;
  },
});

/**
 * Pone la foto ya limpia (`photoId`) por el mismo núcleo que la app y borra el
 * archivo que se subió (`uploadId`), que puede llevar la ubicación. Vuelve a
 * mirar que siga ahí: de dos llamadas a la vez con el mismo, solo pasa una. Si
 * falla no cambia nada, y lo que sobre lo recoge `lists.sweepOrphanPhotos`.
 */
export const setItemPhoto = internalMutation({
  args: {
    tokenHash: v.string(),
    itemId: v.string(),
    uploadId: v.id("_storage"),
    photoId: v.id("_storage"),
  },
  handler: async (ctx, { tokenHash, itemId, uploadId, photoId }) => {
    const key = await authorize(ctx, tokenHash, "list:write");
    const item = await resolveItem(ctx, key, itemId);
    await resolveUpload(ctx, uploadId);
    await setItemPhotoFor(ctx, key.clerkUserId, item._id, photoId);
    await ctx.storage.delete(uploadId);
    return itemAfter(ctx, key, item);
  },
});

/**
 * Borra una subida que `cleanPhoto` ha rechazado, sin esperar al barrido:
 * puede llevar la ubicación y ya se sabe que no va a ser foto de nada.
 */
export const discardPhotoUpload = internalMutation({
  args: { tokenHash: v.string(), uploadId: v.id("_storage") },
  handler: async (ctx, { tokenHash, uploadId }) => {
    await authorize(ctx, tokenHash, "list:write");
    await resolveUpload(ctx, uploadId);
    await ctx.storage.delete(uploadId);
    return null;
  },
});

/** Borra un elemento. `reason: "got"` es «Ya lo tengo», como en la app. */
export const deleteItem = internalMutation({
  args: { tokenHash: v.string(), itemId: v.string(), reason: v.optional(v.literal("got")) },
  handler: async (ctx, { tokenHash, itemId, reason }) => {
    const key = await authorize(ctx, tokenHash, "list:delete");
    const item = await resolveItem(ctx, key, itemId);
    await removeItemFor(ctx, key.clerkUserId, item._id, reason);
    return { deleted: item._id as string };
  },
});
