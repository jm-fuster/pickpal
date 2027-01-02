import { ConvexError } from "convex/values";
import { z } from "zod";
import { httpAction, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { sha256Hex, TOKEN_PATTERN, type ApiScope } from "./apiKeys";
import { cleanPhoto, MAX_PHOTO_SIDE, type PhotoProblem } from "./photoMetadata";
import { LIST_PHOTO_TYPES, MAX_LIST_PHOTO_BYTES } from "./validators";

/**
 * La API pública y el servidor MCP de «Mi lista» (docs/api.md). Son HTTP
 * actions de Convex, como `/baja`: no pasan por el proxy de Next ni por Clerk.
 * Lo único que autoriza una llamada es la clave de API, que llega en
 * `Authorization: Bearer …` y nunca en la dirección (las direcciones acaban en
 * registros). Esta capa solo:
 *
 * 1. Rechaza lo que viene de un navegador (cabecera `Origin`): las claves son
 *    para scripts y asistentes, no para guardarlas en una página. Sin cabeceras
 *    CORS, además, un navegador no puede ni mandar la cabecera
 *    `Authorization` a otro origen. Es también la defensa contra DNS rebinding
 *    que pide la especificación de MCP.
 * 2. Comprueba la forma de la clave y calcula su SHA-256. La clave en claro no
 *    sale de aquí: a las mutations solo les llega el hash.
 * 3. Valida la forma del cuerpo con zod y llama a `convex/apiAccess.ts`, que
 *    comprueba permisos y listas y aplica las mismas validaciones y cupos que
 *    la app.
 * 4. Traduce los errores. Los de validación de la app ya están escritos para
 *    el usuario (`ConvexError` con texto), así que se devuelven tal cual; los
 *    demás salen como «Error interno» y el detalle va al log.
 */

const MAX_BODY_BYTES = 512 * 1024;
const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
} as const;

class Problem extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...SECURITY_HEADERS, ...headers },
  });
}

const UNAUTHORIZED_HEADERS = { "WWW-Authenticate": 'Bearer realm="PickPal"' };

function problemResponse(p: Problem): Response {
  return json(
    { error: { code: p.code, message: p.message } },
    p.status,
    p.status === 401 ? { ...UNAUTHORIZED_HEADERS, ...p.headers } : p.headers,
  );
}

const unauthorized = () => new Problem(401, "unauthorized", "Clave de API no válida o caducada.");
/** La ruta existe pero no con ese método (RFC 9110 §15.5.6: 405 con `Allow`). */
const methodNotAllowed = (allow: string) =>
  new Problem(405, "method_not_allowed", "Método no permitido en esta ruta.", { Allow: allow });

/** Un navegador siempre manda `Origin` en peticiones que no son GET, y en las CORS. */
function fromBrowser(req: Request): boolean {
  return req.headers.get("origin") !== null;
}

/** El hash de la clave del `Authorization`, o `null` si no hay o no tiene forma de clave. */
async function bearerHash(req: Request): Promise<string | null> {
  const match = /^Bearer[ ]+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!match || !TOKEN_PATTERN.test(match[1])) return null;
  return sha256Hex(match[1]);
}

/**
 * El cuerpo como JSON, con el tope en bytes: `Content-Length` puede faltar
 * (cuerpo por trozos) o mentir, así que se lee el stream contando lo que llega
 * y se corta en cuanto pasa del tope, sin guardar el resto en memoria.
 */
async function readJson(req: Request): Promise<unknown> {
  const tooLarge = () => new Problem(413, "payload_too_large", "El cuerpo es demasiado grande.");
  if (Number(req.headers.get("content-length") ?? "0") > MAX_BODY_BYTES) throw tooLarge();
  const chunks: Uint8Array[] = [];
  let total = 0;
  if (req.body) {
    const reader = req.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        throw tooLarge();
      }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Problem(400, "invalid_json", "El cuerpo no es JSON válido.");
  }
}

const NOT_FOUND_MESSAGES = new Set(["Lista no encontrada.", "Elemento no encontrado."]);

/** De cualquier error a un `Problem` que se puede enseñar. */
function toProblem(err: unknown): Problem {
  if (err instanceof Problem) return err;
  if (err instanceof ConvexError) {
    const data: unknown = err.data;
    if (data && typeof data === "object" && "code" in data && "message" in data) {
      const { code, message } = data as { code: string; message: string };
      const status = code === "unauthorized" ? 401 : code === "forbidden" ? 403 : 404;
      return new Problem(status, code, message);
    }
    if (typeof data === "string") {
      if (data.startsWith("Límite diario")) return new Problem(429, "rate_limited", data);
      if (NOT_FOUND_MESSAGES.has(data)) return new Problem(404, "not_found", data);
      return new Problem(400, "invalid_request", data);
    }
  }
  console.error("[publicApi]", err);
  return new Problem(500, "internal_error", "Error interno.");
}

// ─── Forma de las entradas ───────────────────────────────────────────────────
// Solo tipos y un tope generoso de tamaño: los límites de verdad (120
// caracteres de título, enlaces http/https, precio entero…) los aplica el
// núcleo de `lists.ts`, con los mismos mensajes que la app.

const listRef = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const itemRef = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const storageRef = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const itemInput = z.strictObject({
  title: z.string().max(1000),
  url: z.string().max(4096).optional(),
  note: z.string().max(4000).optional(),
  priceCents: z.number().optional(),
});
const itemsInput = z.array(itemInput).min(1).max(100);
const itemPatch = z.strictObject({
  title: z.string().max(1000).optional(),
  url: z.string().max(4096).nullable().optional(),
  note: z.string().max(4000).nullable().optional(),
  priceCents: z.number().nullable().optional(),
  favorite: z.boolean().optional(),
});

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  // Sin los `issues` de zod: dicen la forma interna del schema (docs/security.md §5).
  if (!parsed.success) throw new Problem(400, "invalid_request", "Parámetros inválidos.");
  return parsed.data;
}

const PHOTO_PROBLEMS: Record<PhotoProblem, string> = {
  unreadable:
    "No se ha podido leer esa foto: tiene que ser un JPG, PNG o WebP entero y sin animación. " +
    "Vuelve a guardarla en uno de esos formatos y súbela otra vez.",
  "too-many-pixels": `Esa foto mide demasiado: como mucho ${MAX_PHOTO_SIDE} px por lado. Redúcela y súbela otra vez.`,
};

// ─── Operaciones (las comparten REST y MCP) ─────────────────────────────────

// Cada llamada a REST y cada `tools/call` de MCP pasan antes por `meter`, que
// gasta cupo en su propia transacción (ver convex/apiAccess.ts). El saludo de
// MCP no.
const meter = (ctx: ActionCtx, tokenHash: string) => ctx.runMutation(internal.apiAccess.meter, { tokenHash });

const ops = {
  whoami: (ctx: ActionCtx, tokenHash: string) => ctx.runQuery(internal.apiAccess.whoami, { tokenHash }),
  listItems: (ctx: ActionCtx, tokenHash: string, list: string | undefined) =>
    ctx.runQuery(internal.apiAccess.listItems, { tokenHash, list }),
  addItems: (ctx: ActionCtx, tokenHash: string, list: string | undefined, items: z.infer<typeof itemsInput>) =>
    ctx.runMutation(internal.apiAccess.addItems, { tokenHash, list, items }),
  updateItem: (ctx: ActionCtx, tokenHash: string, itemId: string, patch: z.infer<typeof itemPatch>) =>
    ctx.runMutation(internal.apiAccess.updateItem, { tokenHash, itemId, patch }),
  deleteItem: (ctx: ActionCtx, tokenHash: string, itemId: string, reason: "got" | undefined) =>
    ctx.runMutation(internal.apiAccess.deleteItem, { tokenHash, itemId, reason }),
  createPhotoUpload: async (ctx: ActionCtx, tokenHash: string, itemId: string) => ({
    ...(await ctx.runMutation(internal.apiAccess.createPhotoUpload, { tokenHash, itemId })),
    method: "POST",
    contentTypes: LIST_PHOTO_TYPES,
    maxBytes: MAX_LIST_PHOTO_BYTES,
    maxSidePixels: MAX_PHOTO_SIDE,
  }),
  /**
   * Lo que en la app hace el navegador antes de subir la foto (quitarle la
   * ubicación y los demás metadatos) se hace aquí, entre la subida y el
   * apunte: se guarda una copia limpia y el archivo subido se borra.
   */
  setItemPhoto: async (ctx: ActionCtx, tokenHash: string, itemId: string, storageId: string) => {
    const uploadId = await ctx.runQuery(internal.apiAccess.checkPhotoUpload, { tokenHash, itemId, storageId });
    const upload = await ctx.storage.get(uploadId);
    const photo = upload ? cleanPhoto(new Uint8Array(await upload.arrayBuffer())) : "unreadable";
    if (typeof photo === "string") {
      await ctx.runMutation(internal.apiAccess.discardPhotoUpload, { tokenHash, uploadId });
      throw new ConvexError(PHOTO_PROBLEMS[photo]);
    }
    const photoId = await ctx.storage.store(new Blob([photo.bytes], { type: photo.type }));
    return ctx.runMutation(internal.apiAccess.setItemPhoto, { tokenHash, itemId, uploadId, photoId });
  },
};

// ─── REST: /api/v1/… ─────────────────────────────────────────────────────────

export const API_PREFIX = "/api/v1/";

export const restApi = httpAction(async (ctx, req) => {
  try {
    if (fromBrowser(req)) throw new Problem(403, "forbidden", "La API no acepta llamadas desde un navegador.");
    const tokenHash = await bearerHash(req);
    if (!tokenHash) throw unauthorized();
    await meter(ctx, tokenHash);

    const url = new URL(req.url);
    const parts = url.pathname.slice(API_PREFIX.length).split("/").filter(Boolean);
    const method = req.method;

    if (parts.length === 1 && parts[0] === "me") {
      if (method === "GET") return json(await ops.whoami(ctx, tokenHash));
      throw methodNotAllowed("GET");
    }

    if (parts.length === 3 && parts[0] === "lists" && parts[2] === "items") {
      const list = parse(listRef, parts[1]);
      if (method === "GET") return json(await ops.listItems(ctx, tokenHash, list));
      if (method === "POST") {
        const body = await readJson(req);
        // Uno suelto o `{ items: [...] }`.
        const items =
          body && typeof body === "object" && "items" in body
            ? parse(itemsInput, (body as { items: unknown }).items)
            : [parse(itemInput, body)];
        return json(await ops.addItems(ctx, tokenHash, list, items), 201);
      }
      throw methodNotAllowed("GET, POST");
    }

    if (parts.length === 2 && parts[0] === "items") {
      const itemId = parse(itemRef, parts[1]);
      if (method === "PATCH") {
        const patch = parse(itemPatch, await readJson(req));
        return json(await ops.updateItem(ctx, tokenHash, itemId, patch));
      }
      if (method === "DELETE") {
        const reason = url.searchParams.get("reason");
        if (reason !== null && reason !== "got") throw new Problem(400, "invalid_request", "Parámetros inválidos.");
        return json(await ops.deleteItem(ctx, tokenHash, itemId, reason ?? undefined));
      }
      throw methodNotAllowed("PATCH, DELETE");
    }

    throw new Problem(404, "not_found", "Ruta no encontrada.");
  } catch (err) {
    return problemResponse(toProblem(err));
  }
});

// ─── MCP: /mcp ───────────────────────────────────────────────────────────────
// Transporte Streamable HTTP sin estado: cada POST es un mensaje JSON-RPC y la
// respuesta va en JSON, sin SSE ni sesión. GET y DELETE contestan 405, que es
// lo que la especificación prevé para un servidor que no abre streams.

const MCP_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const MCP_SERVER_INFO = { name: "pickpal", title: "PickPal · Mi lista", version: "1.1.0" };
const MCP_INSTRUCTIONS =
  "PickPal is a Spanish gift-planning app. These tools manage the user's wishlist " +
  "(«Mi lista»: things they would like to receive) and, if the key allows it, lists " +
  "they manage for someone without an account (e.g. a child). Call list_lists first " +
  "to see which lists and permissions this key has. Before adding, call get_items to " +
  "avoid duplicates. A list holds at most 100 items and 5 favorites. Adding several " +
  "items in one add_items call is all-or-nothing and spends one of 5 bulk imports per " +
  "day; single adds count against 100 per day. To put a photo on an item: " +
  "create_photo_upload, send the image file to the URL it returns, then set_item_photo " +
  "(one photo per item, 30 uploads per day). PickPal never downloads images from a link, " +
  "so you need to be able to send the file yourself. Errors come back in Spanish.";

const LIST_PROP = {
  type: "string",
  description:
    'Which list: "own" for the user\'s own list, or the id of a managed list from list_lists. ' +
    "Can be omitted when the key covers a single list.",
};
const ITEM_FIELDS = {
  title: { type: "string", maxLength: 120, description: "What the item is, as the user would write it." },
  url: { type: "string", maxLength: 2048, description: "Optional http(s) link to the product." },
  note: { type: "string", maxLength: 500, description: "Optional note: size, colour, model…" },
  priceCents: {
    type: "integer",
    minimum: 1,
    maximum: 1000000,
    description: "Optional approximate price in euro cents (4000 = 40 €).",
  },
};

interface McpTool {
  name: string;
  scope: ApiScope | null;
  definition: Record<string, unknown>;
  run: (ctx: ActionCtx, tokenHash: string, args: unknown) => Promise<unknown>;
}

const MCP_TOOLS: McpTool[] = [
  {
    name: "list_lists",
    scope: null,
    definition: {
      title: "Lists and permissions",
      description: "Which PickPal lists this API key can access, its permissions and when it expires.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    run: (ctx, tokenHash) => ops.whoami(ctx, tokenHash),
  },
  {
    name: "get_items",
    scope: "list:read",
    definition: {
      title: "Get list items",
      description: "All items of one list, in the order the user sees them.",
      inputSchema: { type: "object", properties: { list: LIST_PROP }, additionalProperties: false },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    run: (ctx, tokenHash, args) => {
      const { list } = parse(z.strictObject({ list: listRef.optional() }), args ?? {});
      return ops.listItems(ctx, tokenHash, list);
    },
  },
  {
    name: "add_items",
    scope: "list:write",
    definition: {
      title: "Add items",
      description:
        "Add 1 to 100 items to a list. Several items are added all-or-nothing: if one is invalid, " +
        "nothing is added and the error says which row (1-based).",
      inputSchema: {
        type: "object",
        properties: {
          list: LIST_PROP,
          items: {
            type: "array",
            minItems: 1,
            maxItems: 100,
            items: {
              type: "object",
              properties: ITEM_FIELDS,
              required: ["title"],
              additionalProperties: false,
            },
          },
        },
        required: ["items"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    run: (ctx, tokenHash, args) => {
      const { list, items } = parse(z.strictObject({ list: listRef.optional(), items: itemsInput }), args ?? {});
      return ops.addItems(ctx, tokenHash, list, items);
    },
  },
  {
    name: "update_item",
    scope: "list:write",
    definition: {
      title: "Update an item",
      description:
        "Change some fields of an item; fields left out stay as they are. null in url, note or " +
        "priceCents removes it. favorite marks it as one of the (at most 5) things the user wants most.",
      inputSchema: {
        type: "object",
        properties: {
          itemId: { type: "string", description: "The item id from get_items or add_items." },
          title: ITEM_FIELDS.title,
          url: { ...ITEM_FIELDS.url, type: ["string", "null"] },
          note: { ...ITEM_FIELDS.note, type: ["string", "null"] },
          priceCents: { ...ITEM_FIELDS.priceCents, type: ["integer", "null"] },
          favorite: { type: "boolean" },
        },
        required: ["itemId"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    run: (ctx, tokenHash, args) => {
      const { itemId, ...patch } = parse(itemPatch.extend({ itemId: itemRef }), args ?? {});
      return ops.updateItem(ctx, tokenHash, itemId, patch);
    },
  },
  {
    name: "create_photo_upload",
    scope: "list:write",
    definition: {
      title: "Get a photo upload URL",
      description:
        "Step 1 of 2 to put a photo on an item. Returns a temporary uploadUrl for one image, valid for " +
        "about an hour. POST the raw image bytes to it with the image's Content-Type (not multipart, no " +
        "API key), for example: " +
        "curl -sS -X POST -H 'Content-Type: image/jpeg' --data-binary @photo.jpg '<uploadUrl>'. " +
        'The response is {"storageId": "..."}: pass it to set_item_photo. JPG, PNG or WebP, not animated, ' +
        `at most 1.5 MB and ${MAX_PHOTO_SIDE} px per side; 1200 px on the long side is plenty, so shrink ` +
        "bigger images first. Use a photo of the thing itself, not of a person. Each call spends one of " +
        "30 uploads per day.",
      inputSchema: {
        type: "object",
        properties: {
          itemId: { type: "string", description: "The item id from get_items or add_items." },
        },
        required: ["itemId"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    run: (ctx, tokenHash, args) => {
      const { itemId } = parse(z.strictObject({ itemId: itemRef }), args ?? {});
      return ops.createPhotoUpload(ctx, tokenHash, itemId);
    },
  },
  {
    name: "set_item_photo",
    scope: "list:write",
    definition: {
      title: "Set an item's photo",
      description:
        "Step 2 of 2: put the uploaded image on the item and return the item with its photoUrl. Replaces " +
        "the photo it had, if any. Location and other metadata are removed from the image. A storageId " +
        "works once; to use the same image on another item, upload it again.",
      inputSchema: {
        type: "object",
        properties: {
          itemId: { type: "string", description: "The item id from get_items or add_items." },
          storageId: { type: "string", description: "The storageId returned by the upload." },
        },
        required: ["itemId", "storageId"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    run: (ctx, tokenHash, args) => {
      const { itemId, storageId } = parse(z.strictObject({ itemId: itemRef, storageId: storageRef }), args ?? {});
      return ops.setItemPhoto(ctx, tokenHash, itemId, storageId);
    },
  },
  {
    name: "delete_item",
    scope: "list:delete",
    definition: {
      title: "Delete an item",
      description:
        'Remove an item from its list. reason "got" means the user already has it; people who had ' +
        "planned to give it are told so instead of just seeing it disappear.",
      inputSchema: {
        type: "object",
        properties: {
          itemId: { type: "string", description: "The item id from get_items." },
          reason: { type: "string", enum: ["got"] },
        },
        required: ["itemId"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    run: (ctx, tokenHash, args) => {
      const { itemId, reason } = parse(
        z.strictObject({ itemId: itemRef, reason: z.literal("got").optional() }),
        args ?? {},
      );
      return ops.deleteItem(ctx, tokenHash, itemId, reason);
    },
  },
];

type JsonRpcId = string | number | null;
const rpcResult = (id: JsonRpcId, result: unknown) => json({ jsonrpc: "2.0", id, result });
const rpcError = (id: JsonRpcId, code: number, message: string, status = 200) =>
  json({ jsonrpc: "2.0", id, error: { code, message } }, status);

const toolText = (value: unknown, isError = false) => ({
  content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
  ...(isError ? { isError: true } : { structuredContent: value }),
});

export const mcp = httpAction(async (ctx, req) => {
  if (fromBrowser(req)) return problemResponse(new Problem(403, "forbidden", "El servidor MCP no acepta llamadas desde un navegador."));
  const tokenHash = await bearerHash(req);
  if (!tokenHash) return problemResponse(unauthorized());

  let message: unknown;
  try {
    message = await readJson(req);
  } catch (err) {
    const p = toProblem(err);
    return p.status === 413 ? problemResponse(p) : rpcError(null, -32700, "Parse error", 400);
  }
  if (Array.isArray(message)) return rpcError(null, -32600, "Batching is not supported", 400);
  if (!message || typeof message !== "object") return rpcError(null, -32600, "Invalid request", 400);
  const msg = message as { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
  if (msg.jsonrpc !== "2.0") return rpcError(null, -32600, "Invalid request", 400);

  // Notificaciones y respuestas del cliente: no llevan respuesta.
  if (msg.id === undefined || typeof msg.method !== "string") return new Response(null, { status: 202, headers: SECURITY_HEADERS });
  if (typeof msg.id !== "string" && typeof msg.id !== "number") return rpcError(null, -32600, "Invalid request", 400);
  const id = msg.id;
  const params = (msg.params && typeof msg.params === "object" ? msg.params : {}) as Record<string, unknown>;

  try {
    switch (msg.method) {
      case "initialize": {
        // Valida la clave ya al conectar, para que una mala se vea en seguida.
        await ops.whoami(ctx, tokenHash);
        const requested = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
        return rpcResult(id, {
          protocolVersion: MCP_PROTOCOL_VERSIONS.includes(requested) ? requested : MCP_PROTOCOL_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: MCP_SERVER_INFO,
          instructions: MCP_INSTRUCTIONS,
        });
      }
      case "ping":
        await ops.whoami(ctx, tokenHash);
        return rpcResult(id, {});
      case "tools/list": {
        const { scopes } = await ops.whoami(ctx, tokenHash);
        const tools = MCP_TOOLS.filter((t) => t.scope === null || scopes.includes(t.scope)).map((t) => ({
          name: t.name,
          ...t.definition,
        }));
        return rpcResult(id, { tools });
      }
      case "tools/call": {
        const tool = MCP_TOOLS.find((t) => t.name === params.name);
        if (!tool) return rpcError(id, -32602, `Unknown tool: ${String(params.name).slice(0, 64)}`);
        try {
          await meter(ctx, tokenHash);
          return rpcResult(id, toolText(await tool.run(ctx, tokenHash, params.arguments)));
        } catch (err) {
          const p = toProblem(err);
          if (p.status === 401) return problemResponse(p);
          // Los fallos de la herramienta van en el resultado, para que el
          // modelo los lea y corrija (no como error del protocolo).
          return rpcResult(id, toolText(p.message, true));
        }
      }
      default:
        return rpcError(id, -32601, "Method not found");
    }
  } catch (err) {
    const p = toProblem(err);
    if (p.status === 401) return problemResponse(p);
    return rpcError(id, p.status === 429 ? -32000 : -32603, p.message);
  }
});

/** GET y DELETE en `/mcp`: sin stream ni sesión que abrir o cerrar. */
export const mcpMethodNotAllowed = httpAction(async () =>
  new Response(null, { status: 405, headers: { Allow: "POST", ...SECURITY_HEADERS } }),
);
