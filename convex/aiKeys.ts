import { v, ConvexError } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireUser } from "./auth";
import { checkAndIncrement } from "./rateLimit";
import { assertServerCaller } from "./recommendationUsage";
import {
  AI_PROVIDER_IDS,
  MAX_LIMIT_USD,
  MICROS_PER_USD,
  MIN_LIMIT_USD,
  defaultModelOf,
  findModel,
  worstCaseMicros,
  type AiModel,
  type AiProviderId,
} from "./aiModels";

/**
 * Clave de IA propia (19-dic-2026). Quien la pone genera con su cuenta de
 * Anthropic, OpenAI o Google en vez de con la de PickPal, y puede ponerse un
 * tope de gasto mensual y otro total. Ver docs/security.md §4 y
 * docs/ia-regalos.md, «Clave propia».
 *
 * La clave nunca llega aquí en claro: la cifra la route `/api/ai-key` en el
 * servidor de Next y Convex guarda solo el texto cifrado. Las funciones que lo
 * escriben o lo devuelven (`save`, `forGeneration` vía
 * `recommendationUsage.reserve`) exigen el secreto de servidor; lo que ve el
 * navegador (`getMine`) son el proveedor, el modelo, los cuatro últimos
 * caracteres y el gasto.
 *
 * El gasto es una ESTIMACIÓN (tokens × la tarifa de `aiModels.ts`), no la
 * factura del proveedor. El tope de verdad se pone en la consola del proveedor.
 */

/** Comprobaciones de clave contra el proveedor al guardar, por usuario y día. */
export const KEY_CHECK_DAILY_LIMIT = 10;

const providerValidator = v.union(
  v.literal("anthropic"),
  v.literal("openai"),
  v.literal("google"),
);

// "v1.<iv>.<cifrado+tag>", en base64url. Ver src/lib/server/aiKeyCrypto.ts.
const CIPHERTEXT_RE = /^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{20,1400}$/;
const LAST4_RE = /^[\x21-\x7e]{4}$/;

export const currentMonthUTC = (now = new Date()): string =>
  `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

const usd = (micros: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "USD" }).format(
    micros / MICROS_PER_USD,
  );

async function keyOf(ctx: QueryCtx | MutationCtx, clerkUserId: string) {
  return ctx.db
    .query("aiKeys")
    .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
    .unique();
}

/** Borra el gasto apuntado de los meses de `clerkUserId`, todos o los anteriores a `before`. */
async function deleteSpend(ctx: MutationCtx, clerkUserId: string, before?: string) {
  const rows = await ctx.db
    .query("aiSpend")
    .withIndex("by_user_month", (q) =>
      before === undefined
        ? q.eq("clerkUserId", clerkUserId)
        : q.eq("clerkUserId", clerkUserId).lt("month", before),
    )
    .collect();
  for (const row of rows) await ctx.db.delete(row._id);
}

async function monthOf(ctx: QueryCtx | MutationCtx, clerkUserId: string, month: string) {
  return ctx.db
    .query("aiSpend")
    .withIndex("by_user_month", (q) => q.eq("clerkUserId", clerkUserId).eq("month", month))
    .unique();
}

/** El modelo guardado, o el recomendado del proveedor si ya no está en el catálogo. */
export function modelOfKey(key: Pick<Doc<"aiKeys">, "provider" | "model">): AiModel {
  return findModel(key.provider, key.model) ?? defaultModelOf(key.provider as AiProviderId);
}

function assertModel(provider: string, model: string) {
  if (!AI_PROVIDER_IDS.includes(provider as AiProviderId) || !findModel(provider, model)) {
    throw new ConvexError("Ese modelo no está disponible.");
  }
}

function limitToMicros(usdValue: number | null): number | undefined {
  if (usdValue === null) return undefined;
  if (!Number.isFinite(usdValue) || usdValue < MIN_LIMIT_USD || usdValue > MAX_LIMIT_USD) {
    throw new ConvexError(
      `El tope tiene que estar entre ${usd(MIN_LIMIT_USD * MICROS_PER_USD)} y ${usd(MAX_LIMIT_USD * MICROS_PER_USD)}.`,
    );
  }
  return Math.round(usdValue * MICROS_PER_USD);
}

/** Lo que ve Ajustes. Nunca el texto cifrado. */
export const getMine = query({
  args: {},
  handler: async (ctx) => {
    const clerkUserId = await requireUser(ctx);
    const key = await keyOf(ctx, clerkUserId);
    if (!key) return null;
    const month = await monthOf(ctx, clerkUserId, currentMonthUTC());
    return {
      provider: key.provider,
      model: modelOfKey(key).id,
      last4: key.last4,
      updatedAt: key.updatedAt,
      monthlyLimitMicros: key.monthlyLimitMicros ?? null,
      totalLimitMicros: key.totalLimitMicros ?? null,
      monthSpentMicros: month?.spentMicros ?? 0,
      monthGenerations: month?.generations ?? 0,
      totalSpentMicros: key.totalSpentMicros,
      totalSince: key.totalSince,
    };
  },
});

/**
 * Cuenta una comprobación de clave ANTES de que la route la pruebe contra el
 * proveedor. Sin tope, `/api/ai-key` serviría para probar claves robadas desde
 * nuestro servidor. No se devuelve aunque la clave no valga.
 */
export const countKeyCheck = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const clerkUserId = await requireUser(ctx);
    assertServerCaller(secret);
    await checkAndIncrement(ctx, clerkUserId, "ai_key_check", KEY_CHECK_DAILY_LIMIT);
    return null;
  },
});

/**
 * Guarda (o sustituye) la clave ya cifrada. Solo desde `/api/ai-key`, que la
 * ha comprobado contra el proveedor. Sustituirla conserva los topes y el gasto.
 */
export const save = mutation({
  args: {
    secret: v.string(),
    provider: providerValidator,
    model: v.string(),
    ciphertext: v.string(),
    last4: v.string(),
  },
  handler: async (ctx, { secret, provider, model, ciphertext, last4 }) => {
    const clerkUserId = await requireUser(ctx);
    assertServerCaller(secret);
    assertModel(provider, model);
    if (!CIPHERTEXT_RE.test(ciphertext) || !LAST4_RE.test(last4)) {
      throw new ConvexError("Clave no válida.");
    }
    const now = Date.now();
    const existing = await keyOf(ctx, clerkUserId);
    if (existing) {
      await ctx.db.patch(existing._id, { provider, model, ciphertext, last4, updatedAt: now });
    } else {
      await ctx.db.insert("aiKeys", {
        clerkUserId,
        provider,
        model,
        ciphertext,
        last4,
        updatedAt: now,
        totalSpentMicros: 0,
        totalSince: now,
      });
    }
    return null;
  },
});

/** Cambiar de modelo dentro del mismo proveedor no toca la clave. */
export const setModel = mutation({
  args: { model: v.string() },
  handler: async (ctx, { model }) => {
    const clerkUserId = await requireUser(ctx);
    const key = await keyOf(ctx, clerkUserId);
    if (!key) throw new ConvexError("No tienes ninguna clave guardada.");
    assertModel(key.provider, model);
    await ctx.db.patch(key._id, { model });
    return null;
  },
});

/** `null` quita el tope. En dólares; se guarda en millonésimas. */
export const setLimits = mutation({
  args: {
    monthlyLimitUsd: v.union(v.number(), v.null()),
    totalLimitUsd: v.union(v.number(), v.null()),
  },
  handler: async (ctx, { monthlyLimitUsd, totalLimitUsd }) => {
    const clerkUserId = await requireUser(ctx);
    const key = await keyOf(ctx, clerkUserId);
    if (!key) throw new ConvexError("No tienes ninguna clave guardada.");
    // Una clave presente con `undefined` en `db.patch` borra el campo.
    await ctx.db.patch(key._id, {
      monthlyLimitMicros: limitToMicros(monthlyLimitUsd),
      totalLimitMicros: limitToMicros(totalLimitUsd),
    });
    return null;
  },
});

/** Pone a cero el gasto total. El del mes no: es el que cuenta para el tope mensual. */
export const resetTotal = mutation({
  args: {},
  handler: async (ctx) => {
    const clerkUserId = await requireUser(ctx);
    const key = await keyOf(ctx, clerkUserId);
    if (!key) throw new ConvexError("No tienes ninguna clave guardada.");
    await ctx.db.patch(key._id, { totalSpentMicros: 0, totalSince: Date.now() });
    return null;
  },
});

/**
 * Quita la clave: se vuelve a la versión gratuita. Con ella se va todo lo que
 * colgaba de ella: los topes, el total y el gasto por mes (Ajustes lo avisa y
 * pide confirmación). Sin topes, el gasto apuntado ya no sirve para nada.
 * Saltarse un tope propio quitando y poniendo la clave es decisión de quien
 * paga la cuenta: el tope protege de un descuido, no de uno mismo.
 */
export const remove = mutation({
  args: {},
  handler: async (ctx) => {
    const clerkUserId = await requireUser(ctx);
    const key = await keyOf(ctx, clerkUserId);
    if (key) await ctx.db.delete(key._id);
    await deleteSpend(ctx, clerkUserId);
    return null;
  },
});

export type OwnKeyReservation = {
  provider: AiProviderId;
  model: string;
  ciphertext: string;
  month: string;
  reservedMicros: number;
  /** Si el total se pone a cero después, la reserva ya no está en él (`settle`). */
  reservedAt: number;
};

/**
 * Reserva el peor caso de una generación contra los topes, en la misma
 * transacción que la cuota diaria (`recommendationUsage.reserve`). Si no cabe,
 * lanza y no se reserva nada. `settle` cambia luego la reserva por el gasto real.
 */
export async function reserveOwnKeySpend(
  ctx: MutationCtx,
  key: Doc<"aiKeys">,
  inputTokens: number,
): Promise<OwnKeyReservation> {
  const model = modelOfKey(key);
  const reserved = worstCaseMicros(model, inputTokens);
  const month = currentMonthUTC();
  const monthDoc = await monthOf(ctx, key.clerkUserId, month);
  const monthSpent = monthDoc?.spentMicros ?? 0;

  // Dos mensajes: tope alcanzado de verdad, o lo que queda no llega para el
  // peor caso de una tanda (que casi nunca se gasta entero, pero se reserva).
  const capError = (spent: number, limit: number, which: "mes" | "total") => {
    const where = which === "mes" ? "tope de este mes" : "tope total";
    const fix = which === "mes" ? "Súbelo o quítalo en Ajustes." : "Súbelo, ponlo a cero o quítalo en Ajustes.";
    return spent >= limit
      ? new ConvexError(`Tu clave de IA ha llegado a su ${where} (${usd(limit)}). ${fix}`)
      : new ConvexError(
          `A tu ${where} le quedan ${usd(limit - spent)} y una tanda con ${model.label} puede costar hasta ${usd(reserved)}. ${fix}`,
        );
  };
  if (key.monthlyLimitMicros !== undefined && monthSpent + reserved > key.monthlyLimitMicros) {
    throw capError(monthSpent, key.monthlyLimitMicros, "mes");
  }
  if (key.totalLimitMicros !== undefined && key.totalSpentMicros + reserved > key.totalLimitMicros) {
    throw capError(key.totalSpentMicros, key.totalLimitMicros, "total");
  }

  if (monthDoc) {
    await ctx.db.patch(monthDoc._id, { spentMicros: monthSpent + reserved });
  } else {
    // Primera tanda del mes: el gasto de los meses anteriores ya no cuenta
    // para ningún tope, así que se borra (docs/privacy.md §4.1 bis). Una tanda
    // que empezó el mes pasado y se liquida ahora no encuentra su fila, y
    // `settle` la salta: el mes pasado ya no se mira.
    await deleteSpend(ctx, key.clerkUserId, month);
    await ctx.db.insert("aiSpend", {
      clerkUserId: key.clerkUserId,
      month,
      spentMicros: reserved,
      generations: 0,
    });
  }
  await ctx.db.patch(key._id, { totalSpentMicros: key.totalSpentMicros + reserved });

  return {
    provider: key.provider,
    model: model.id,
    ciphertext: key.ciphertext,
    month,
    reservedMicros: reserved,
    reservedAt: Date.now(),
  };
}

/**
 * Cambia la reserva por lo que costó de verdad. Lo llama la route después de
 * la generación, haya ido bien o mal: un JSON que no valida también se cobra.
 */
export const settle = mutation({
  args: {
    secret: v.string(),
    month: v.string(),
    reservedMicros: v.number(),
    reservedAt: v.number(),
    actualMicros: v.number(),
    succeeded: v.boolean(),
  },
  handler: async (ctx, { secret, month, reservedMicros, reservedAt, actualMicros, succeeded }) => {
    const clerkUserId = await requireUser(ctx);
    assertServerCaller(secret);
    if (
      !/^\d{4}-\d{2}$/.test(month) ||
      !Number.isSafeInteger(reservedMicros) ||
      !Number.isSafeInteger(actualMicros) ||
      reservedMicros < 0 ||
      actualMicros < 0
    ) {
      throw new ConvexError("Parámetros inválidos.");
    }
    const delta = actualMicros - reservedMicros;
    const monthDoc = await monthOf(ctx, clerkUserId, month);
    if (monthDoc) {
      await ctx.db.patch(monthDoc._id, {
        spentMicros: Math.max(0, monthDoc.spentMicros + delta),
        generations: monthDoc.generations + (succeeded ? 1 : 0),
      });
    }
    const key = await keyOf(ctx, clerkUserId);
    if (key) {
      // Puesto a cero (o clave quitada y vuelta a poner) mientras generaba: la
      // reserva ya no está en el total, así que se suma el gasto real entero.
      const reservationStillCounted = key.totalSince <= reservedAt;
      await ctx.db.patch(key._id, {
        totalSpentMicros: Math.max(
          0,
          key.totalSpentMicros + (reservationStillCounted ? delta : actualMicros),
        ),
      });
    }
    return null;
  },
});

export { keyOf as ownKeyOf };
