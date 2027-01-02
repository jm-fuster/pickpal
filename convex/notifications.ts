import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { ActionCtx, internalAction, internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { Doc, Id } from "./_generated/dataModel";
import {
  countUnclaimedForManager,
  countUnclaimedForReader,
  ownMarksOnPerson,
} from "./lists";
import { ideasGivenBy, MAX_IDEA_MARKS_READ } from "./ideaMarks";
import { peopleWithAccess } from "./personShares";
import { mutedPeople } from "./hiddenPeople";
import { listUpdatesFor, type ListUpdate } from "./listUpdates";

/**
 * Días enteros entre hoy (UTC, hora 0) y la fecha objetivo (UTC, hora 0).
 * Devuelve negativo si la fecha ya pasó.
 */
function daysFromTodayUTC(target: Date): number {
  const now = new Date();
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const t = Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    target.getUTCDate(),
  );
  return Math.round((t - today) / 86_400_000);
}

const isLeapYear = (year: number) =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/**
 * Date (UTC, hora 0) de month/day en `year`, con el mismo fallback
 * 29-feb→28-feb en años no bisiestos que `src/lib/dates.ts`. Sin él,
 * `Date.UTC(year, 1, 29)` rueda al 1-mar y el recordatorio de un cumpleaños
 * 29-feb se programaría/etiquetaría un día tarde respecto a la cuenta atrás
 * que ve el usuario en la app.
 */
function occurrenceInYearUTC(year: number, month: number, day: number): Date {
  if (month === 2 && day === 29 && !isLeapYear(year)) {
    return new Date(Date.UTC(year, 1, 28));
  }
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Para una fecha importante, calcula `{ daysUntil, occurrenceYear }` de la
 * próxima ocurrencia. Devuelve null si no hay (no recurrente y ya pasó).
 *
 * - No recurrente: usa `year` literal. Si no hay year o ya pasó → null.
 * - Recurrente (default): usa el próximo aniversario futuro de (mes/día).
 *   Si el aniversario de este año ya pasó, salta al siguiente.
 */
function nextOccurrence(
  date: Doc<"importantDates">,
): { daysUntil: number; occurrenceYear: number } | null {
  const now = new Date();
  const todayUTC = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );

  if (date.recurring === false) {
    if (date.year === undefined) return null;
    const target = occurrenceInYearUTC(date.year, date.month, date.day);
    const daysUntil = daysFromTodayUTC(target);
    if (daysUntil < 0) return null;
    return { daysUntil, occurrenceYear: date.year };
  }

  const thisYear = todayUTC.getUTCFullYear();
  let target = occurrenceInYearUTC(thisYear, date.month, date.day);
  let occurrenceYear = thisYear;
  if (daysFromTodayUTC(target) < 0) {
    occurrenceYear = thisYear + 1;
    target = occurrenceInYearUTC(occurrenceYear, date.month, date.day);
  }
  return { daysUntil: daysFromTodayUTC(target), occurrenceYear };
}

export type EventToNotify = {
  dateId: Id<"importantDates">;
  personId: Id<"people">;
  occurrenceYear: number;
  label: string;
  personName: string;
  personAvatarUrl?: string;
  /** El día en que cae esta vez: un 29-feb en un año que no es bisiesto, el 28,
   * como la cuenta atrás de la app. */
  month: number;
  day: number;
  daysUntil: number;
  /** Elementos sin marcar en las listas que el destinatario asoció a esta
   * persona («Mi lista», decisión 18). Ausente si no hay ninguno o si ya tiene
   * regalo para esta ocasión. */
  listUnclaimed?: number;
  /** Elementos de esas mismas listas que el destinatario tiene marcados con
   * «Lo regalo yo» sin decir para qué ocasión y le faltan por comprar. Solo
   * los suyos, nunca los de otros lectores. Ausente si no hay ninguno. */
  listMine?: number;
  /** Regalos elegidos para esta ocasión que faltan por comprar; 0, ya los
   * tiene. Ausente si no ha elegido ninguno. Nunca cuáles son ni con quién. */
  giftsToBuy?: number;
};

/**
 * Cómo va el destinatario con los regalos de una persona: lo que regala de sus
 * listas y de las ideas de la ficha («Lo regalo yo» o «Me apunto»). Una idea a
 * medias está comprada en cuanto la compra cualquiera de los que la regalan, y
 * el tiempo juntos no se compra (como `canBuyIdea` en el cliente).
 */
async function giftsOnPerson(ctx: QueryCtx, personId: Id<"people">, clerkUserId: string) {
  const marks = await ownMarksOnPerson(ctx, personId, clerkUserId);
  const ideas = await ideasGivenBy(ctx, clerkUserId, MAX_IDEA_MARKS_READ, personId);
  return [
    ...marks.map((c) => ({ from: "list", dateId: c.importantDateId, toBuy: c.boughtAt === undefined })),
    ...ideas.map((i) => ({
      from: "idea",
      dateId: i.importantDateId,
      toBuy: i.boughtAt === undefined && i.giftType !== "tiempo-juntos",
    })),
  ];
}

export type UserToNotify = {
  clerkUserId: string;
  /** Sin correo: los correos están apagados y solo hay avisos en el móvil. */
  email: string | null;
  /** Tiene algún móvil o navegador con «En este móvil» (convex/push.ts). */
  push: boolean;
  events: EventToNotify[];
  /** Lo nuevo en las listas que le comparten (convex/listUpdates.ts). */
  listUpdates: ListUpdate[];
};

/** Quien tiene los avisos encendidos, con su correo y con cuántos días antes. */
type NotificationTarget = {
  clerkUserId: string;
  email: string | null;
  push: boolean;
  leadDays: number[];
  /** «Cuando alguien apunta algo en su lista»: sin valor en ajustes, encendido. */
  listUpdates: boolean;
};

// Ajustes leídos por consulta. Cada consulta de Convex tiene un tope de
// lecturas; hasta el 4-nov-2026 el cron lo hacía todo en una sola, para todos
// los usuarios a la vez, y con unos 300 con avisos y una docena de fichas cada
// uno la pasaba: fallaba entera y no salía ningún correo, ningún día.
const TARGETS_PAGE = 200;

/** Una página de `userSettings`, ya filtrada a quien tiene los avisos encendidos. */
export const notificationTargetsPage = internalQuery({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const page = await ctx.db.query("userSettings").paginate(paginationOpts);
    const targets: NotificationTarget[] = [];
    for (const s of page.page) {
      const email =
        s.emailNotificationsEnabled === true && typeof s.email === "string" && s.email.length > 0
          ? s.email
          : null;
      // Los avisos en el móvil no dependen del interruptor del correo: basta
      // con tener un móvil suscrito. Usan las mismas antelaciones.
      const push =
        (await ctx.db
          .query("pushSubscriptions")
          .withIndex("by_user", (q) => q.eq("clerkUserId", s.clerkUserId))
          .first()) !== null;
      if (email === null && !push) continue;
      // Backward-compat: docs antiguos guardan número, nuevos array. Sin
      // elegir nada, 14 días, lo mismo que enseña Ajustes.
      const raw = (s.emailNotifyDaysBefore ?? [14]) as number | number[];
      // «Tus fechas» apagado: sin antelaciones, no sale ninguna fecha.
      const leadDays = s.dateReminders === false ? [] : typeof raw === "number" ? [raw] : raw;
      const listUpdates = s.listUpdatesEmail !== false;
      if (leadDays.length === 0 && !listUpdates) continue;
      targets.push({
        clerkUserId: s.clerkUserId,
        email,
        push,
        leadDays,
        // Por correo y por el móvil, como las fechas.
        listUpdates,
      });
    }
    return { targets, isDone: page.isDone, continueCursor: page.continueCursor };
  },
});

/**
 * A quién hay que avisar hoy y de qué: una consulta por página de ajustes y
 * otra por usuario, cada una con su propio tope de lecturas. Si la de un
 * usuario falla, se apunta y se sigue con los demás.
 */
export async function forEachUserToNotify(
  ctx: ActionCtx,
  fn: (user: UserToNotify) => Promise<void>,
) {
  let cursor: string | null = null;
  for (;;) {
    const page: { targets: NotificationTarget[]; isDone: boolean; continueCursor: string } =
      await ctx.runQuery(internal.notifications.notificationTargetsPage, {
        paginationOpts: { numItems: TARGETS_PAGE, cursor },
      });
    for (const target of page.targets) {
      let user: UserToNotify | null;
      try {
        user = await ctx.runQuery(internal.notifications.findEventsForUser, target);
      } catch (err) {
        console.error(`[emails] No se pudieron calcular los avisos de ${target.clerkUserId}:`, err);
        continue;
      }
      if (user) await fn(user);
    }
    if (page.isDone) return;
    cursor = page.continueCursor;
  }
}

/** Todo lo que saldría hoy, junto. Para los tests y para mirarlo a mano. */
export const findEventsNeedingEmail = internalAction({
  args: {},
  handler: async (ctx): Promise<UserToNotify[]> => {
    const users: UserToNotify[] = [];
    await forEachUserToNotify(ctx, async (user) => {
      users.push(user);
    });
    return users;
  },
});

export const findEventsForUser = internalQuery({
  args: {
    clerkUserId: v.string(),
    email: v.union(v.string(), v.null()),
    push: v.boolean(),
    leadDays: v.array(v.number()),
    listUpdates: v.boolean(),
  },
  handler: async (ctx, s): Promise<UserToNotify | null> => {
    const { leadDays } = s;
    // Sus fichas y las que le han compartido: quien tiene acceso a una ficha
    // recibe los avisos de sus fechas con sus propios ajustes, en el mismo
    // correo del día que los de las suyas (docs/email-notifications.md,
    // «Fichas compartidas»).
    // Menos las que ha ocultado con los avisos silenciados.
    const muted = await mutedPeople(ctx, s.clerkUserId);
    const people = (await peopleWithAccess(ctx, s.clerkUserId)).filter((p) => !muted.has(p._id));

    const events: EventToNotify[] = [];
    for (const person of people) {
      const dates = await ctx.db
        .query("importantDates")
        .withIndex("by_person", (q) => q.eq("personId", person._id))
        .collect();
      // Se lee como mucho una vez por ficha, y solo si algo sale hoy.
      let gifts: Awaited<ReturnType<typeof giftsOnPerson>> | null = null;
      for (const date of dates) {
        const next = nextOccurrence(date);
        if (next === null) continue;
        if (!leadDays.includes(next.daysUntil)) continue;

        // Dedupe por destinatario y (dateId, year, leadDays). El aviso que
        // recibió la dueña no tapa el del invitado, y uno a 14 días no
        // bloquea el de 7 para la misma ocurrencia. `first` y no `unique`:
        // una fila repetida no debe tumbar el cron de todos.
        const already = await ctx.db
          .query("emailNotifications")
          .withIndex("by_user_date_year_lead", (q) =>
            q
              .eq("clerkUserId", s.clerkUserId)
              .eq("importantDateId", date._id)
              .eq("occurrenceYear", next.occurrenceYear)
              .eq("leadDays", next.daysUntil),
          )
          .first();
        if (already) continue;

        gifts ??= await giftsOnPerson(ctx, person._id, s.clerkUserId);
        const forThis = gifts.filter((g) => g.dateId === date._id);
        const hasGift = forThis.length > 0;
        const giftsToBuy = forThis.filter((g) => g.toBuy).length;
        // Lo marcado de su lista sin ocasión (o con una que ya no existe).
        const listMine = gifts.filter(
          (g) => g.from === "list" && g.toBuy && !dates.some((d) => d._id === g.dateId),
        ).length;

        // Solo las cifras, y solo de las listas que este usuario asoció a la
        // persona, cada una por su permiso: si la abuela guarda en la ficha
        // de Lucía la lista de Lucía, cuenta esa y no la propia de Marta.
        // Quien lleva una lista a cargo suma además la suya, la que asoció a
        // esa ficha (`managedLists.personId`). El correo nunca lleva títulos
        // de la lista de nadie. Con regalo elegido, lo que queda libre sobra.
        const listUnclaimed = hasGift
          ? 0
          : (await countUnclaimedForReader(ctx, person._id, s.clerkUserId)) +
            (await countUnclaimedForManager(ctx, person._id, s.clerkUserId));

        const on = occurrenceInYearUTC(next.occurrenceYear, date.month, date.day);
        events.push({
          dateId: date._id,
          personId: person._id,
          occurrenceYear: next.occurrenceYear,
          label: date.label,
          personName: person.name,
          personAvatarUrl: person.avatarUrl,
          month: on.getUTCMonth() + 1,
          day: on.getUTCDate(),
          daysUntil: next.daysUntil,
          ...(listUnclaimed > 0 ? { listUnclaimed } : {}),
          ...(listMine > 0 ? { listMine } : {}),
          ...(hasGift ? { giftsToBuy } : {}),
        });
      }
    }

    const listUpdates = s.listUpdates ? await listUpdatesFor(ctx, s.clerkUserId, muted) : [];
    if (events.length === 0 && listUpdates.length === 0) return null;
    return { clerkUserId: s.clerkUserId, email: s.email, push: s.push, events, listUpdates };
  },
});

export const markEmailsSent = internalMutation({
  args: {
    clerkUserId: v.string(),
    items: v.array(
      v.object({
        dateId: v.id("importantDates"),
        occurrenceYear: v.number(),
        leadDays: v.number(),
      }),
    ),
  },
  handler: async (ctx, { clerkUserId, items }) => {
    const sentAt = Date.now();
    for (const item of items) {
      await ctx.db.insert("emailNotifications", {
        clerkUserId,
        importantDateId: item.dateId,
        occurrenceYear: item.occurrenceYear,
        leadDays: item.leadDays,
        sentAt,
      });
    }
  },
});
