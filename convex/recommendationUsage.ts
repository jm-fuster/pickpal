import { v, ConvexError } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireUser } from "./auth";
import { checkAndIncrement } from "./rateLimit";
import { ownKeyOf, reserveOwnKeySpend, type OwnKeyReservation } from "./aiKeys";

const DAILY_LIMIT = 10;

/**
 * Con clave de IA propia (`convex/aiKeys.ts`) la IA la paga quien genera, pero
 * cada tanda sigue usando lo de PickPal (Pexels, Brandfetch, Convex). Por eso
 * hay tope también aquí, más alto que el gratuito. Más allá de esto, el gasto
 * lo acotan los topes de dinero de la propia clave.
 *
 * Las fotos, en cambio, no suben con la clave: Pexels da 200 búsquedas por
 * hora a toda la app y cada tanda gasta 9, así que una cuenta con 30 tandas en
 * una hora dejaría sin fotos a todos. Pasadas las `DAILY_LIMIT` del día, las
 * tandas salen sin foto (`stockPhotos: false` en `reserve`) y la card usa la
 * cabecera de icono, como cuando Pexels falla. Así una cuenta no pide más
 * fotos al día con clave propia que sin ella.
 */
export const OWN_KEY_DAILY_LIMIT = 30;
const OWN_KEY_ATTEMPT_DAILY_LIMIT = 60;

/**
 * Intentos al día, cuenten o no. `refund` devuelve la unidad cuando la
 * generación falla, también si Gemini devuelve algo que no valida, y eso
 * depende en parte de lo que hay en la ficha: unas notas que le pidan «solo
 * tres ideas» harían fallar cada intento y salir gratis. Este cubo no se
 * devuelve nunca, así que acota las llamadas a Gemini de una cuenta aunque
 * todas fallen. Con margen para quien reintenta durante una caída del
 * proveedor: 10 que salen y 20 que no.
 */
const ATTEMPT_DAILY_LIMIT = 30;

const todayUTC = (): string => {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

/**
 * `reserve`/`refund` modifican la cuota diaria y deben invocarse SOLO desde la
 * API route server-side (`/api/recommendations`), nunca desde el navegador: un
 * cliente autenticado que llamara a `refund` directamente podría decrementar su
 * propio contador y saltarse el límite de 10/día. Como la route las invoca con
 * `fetchMutation` —que solo alcanza funciones públicas, no `internal*`— las
 * dejamos públicas pero exigimos un secreto compartido server-only. El valor de
 * `CONVEX_SERVER_SECRET` debe ser idéntico en el entorno de Convex y en el de
 * Next. Fail-closed: si no está configurado, se rechaza.
 */
/**
 * Comparación en tiempo constante. `===` sobre strings corta en el primer byte
 * que difiere, así que el tiempo de respuesta filtra cuántos caracteres del
 * secreto se han acertado. Sobre la red el ruido tapa casi siempre esa señal,
 * pero el coste de no depender de ello es este bucle. La longitud sí se
 * compara de golpe: no es lo que hay que proteger.
 */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function assertServerCaller(secret: string) {
  const expected = process.env.CONVEX_SERVER_SECRET;
  if (!expected || !timingSafeEqual(secret, expected)) {
    throw new ConvexError("No autorizado.");
  }
}

/**
 * La clave propia del usuario si se puede usar en esta ficha, o `null`. Solo
 * en fichas propias: en una compartida la ficha es del dueño, y elegir a qué
 * proveedor y a qué cuenta va le toca a él, no a un invitado. Ahí se genera
 * con la versión gratuita, como siempre (docs/privacy.md §4.1 bis). Sin
 * `personId`, tampoco: no se sabe de quién es la ficha.
 */
async function usableOwnKey(
  ctx: QueryCtx | MutationCtx,
  clerkUserId: string,
  personId: Id<"people"> | undefined,
) {
  const storedKey = await ownKeyOf(ctx, clerkUserId);
  if (!storedKey || !personId) return null;
  const person = await ctx.db.get(personId);
  return person?.clerkUserId === clerkUserId ? storedKey : null;
}

/**
 * Comprueba si el usuario tiene cuota disponible sin consumirla.
 * Lanza ConvexError si ya alcanzó el límite. Con `personId` aplica el mismo
 * límite que `reserve` para esa ficha (30 con clave propia en una ficha
 * propia, 10 en las demás); sin él, el gratuito.
 */
export const check = query({
  args: { personId: v.optional(v.id("people")) },
  handler: async (ctx, { personId }) => {
    const clerkUserId = await requireUser(ctx);
    const day = todayUTC();
    const existing = await ctx.db
      .query("recommendationUsage")
      .withIndex("by_user_day", (q) =>
        q.eq("clerkUserId", clerkUserId).eq("day", day),
      )
      .unique();
    const count = existing?.count ?? 0;
    const limit = (await usableOwnKey(ctx, clerkUserId, personId)) ? OWN_KEY_DAILY_LIMIT : DAILY_LIMIT;
    if (count >= limit) {
      throw new ConvexError(
        `Has alcanzado el límite diario de ${limit} recomendaciones. Vuelve mañana.`,
      );
    }
    return { count, limit, remaining: limit - count };
  },
});

/**
 * Reserva atómicamente una unidad de cuota ANTES de llamar al proveedor de IA.
 * Lanza ConvexError si el usuario ya alcanzó el límite diario.
 *
 * Al incrementar dentro de la mutation (transacción Convex), dos peticiones
 * concurrentes en el límite no pueden superar las 10 generaciones/día — la
 * pareja check+consume anterior dejaba una ventana entre verificar y consumir.
 * Devuelve { count, limit, remaining } tras reservar.
 */
export const reserve = mutation({
  // `inputTokens`: estimación del prompt (`estimateInputTokens`), para
  // reservar el peor caso contra los topes de la clave propia. Sin clave no se usa.
  //
  // `personId`: la ficha para la que se genera. La clave propia solo se usa en
  // fichas propias (`usableOwnKey`).
  args: {
    secret: v.string(),
    inputTokens: v.optional(v.number()),
    personId: v.optional(v.id("people")),
  },
  handler: async (ctx, { secret, inputTokens, personId }) => {
    const clerkUserId = await requireUser(ctx);
    assertServerCaller(secret);
    const day = todayUTC();
    const key = await usableOwnKey(ctx, clerkUserId, personId);
    const limit = key ? OWN_KEY_DAILY_LIMIT : DAILY_LIMIT;

    const existing = await ctx.db
      .query("recommendationUsage")
      .withIndex("by_user_day", (q) =>
        q.eq("clerkUserId", clerkUserId).eq("day", day),
      )
      .unique();

    const count = existing?.count ?? 0;
    if (count >= limit) {
      throw new ConvexError(
        `Has alcanzado el límite diario de ${limit} recomendaciones. Vuelve mañana.`,
      );
    }
    await checkAndIncrement(
      ctx,
      clerkUserId,
      "generate_ideas_attempt",
      key ? OWN_KEY_ATTEMPT_DAILY_LIMIT : ATTEMPT_DAILY_LIMIT,
    );

    // Lanza si no cabe en los topes de dinero; la transacción entera se deshace.
    let ownKey: OwnKeyReservation | null = null;
    if (key) {
      const tokens =
        typeof inputTokens === "number" && Number.isFinite(inputTokens)
          ? Math.min(Math.max(Math.ceil(inputTokens), 0), 200_000)
          : 20_000;
      ownKey = await reserveOwnKeySpend(ctx, key, tokens);
    }

    if (existing) {
      await ctx.db.patch(existing._id, { count: count + 1 });
    } else {
      await ctx.db.insert("recommendationUsage", {
        clerkUserId,
        day,
        count: 1,
      });
    }
    return {
      // Día UTC del bucket reservado. `refund` lo recibe para no fallar si el
      // fallo del proveedor cruza la medianoche UTC entre reservar y reembolsar.
      day,
      count: count + 1,
      limit,
      remaining: limit - (count + 1),
      // Con clave propia: proveedor, modelo, clave CIFRADA y la reserva de
      // gasto, que la route liquida con `aiKeys.settle`. Esta mutation exige
      // el secreto de servidor, así que el texto cifrado no llega al navegador.
      ownKey,
      // Fotos de Pexels para esta tanda: solo en las `DAILY_LIMIT` primeras del
      // día (ver `OWN_KEY_DAILY_LIMIT`). Sin clave propia, siempre.
      stockPhotos: count + 1 <= DAILY_LIMIT,
    };
  },
});

/**
 * Devuelve una unidad reservada con `reserve`. Solo se llama desde la API
 * route cuando la generación falla y no se guardó nada: el usuario no pierde
 * cuota por una caída ajena. Nunca baja el contador de 0, y no devuelve el
 * intento (`ATTEMPT_DAILY_LIMIT`).
 */
export const refund = mutation({
  // `day` es el bucket que devolvió `reserve`. Opcional por compatibilidad: si
  // no se pasa, cae al día UTC actual (comportamiento previo).
  args: { day: v.optional(v.string()), secret: v.string() },
  handler: async (ctx, { day: providedDay, secret }) => {
    const clerkUserId = await requireUser(ctx);
    assertServerCaller(secret);
    const day = providedDay ?? todayUTC();

    const existing = await ctx.db
      .query("recommendationUsage")
      .withIndex("by_user_day", (q) =>
        q.eq("clerkUserId", clerkUserId).eq("day", day),
      )
      .unique();

    if (existing && existing.count > 0) {
      await ctx.db.patch(existing._id, { count: existing.count - 1 });
    }
    return null;
  },
});
