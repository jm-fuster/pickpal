import { v, ConvexError } from "convex/values";
import { mutation, query, MutationCtx, QueryCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { requireUser } from "./auth";
import { checkAndIncrement } from "./rateLimit";
import { validatePersonInput } from "./validators";
import { clearIdeaMarks } from "./ideaMarks";
import { deleteHiddenForLeave, mutedPeople } from "./hiddenPeople";

const MAX_INVITEES_PER_PERSON = 20;
/** Fichas de una vez en «Compartir fichas» y en «Listo» de las recibidas. */
export const MAX_BULK_PEOPLE = 100;
const MAX_OWNER_NAME = 80;
const INVITE_DAILY_LIMIT = 20;
export const INVITE_LOOKUP_DAILY_LIMIT = 30;
const MAX_CLERK_ID_LENGTH = 100;

/**
 * ¿Puede `clerkUserId` ver/editar `person`? Dueño (`people.clerkUserId`) o
 * invitado (fila en `personShares`). Punto único de la comprobación que antes
 * era una simple igualdad — cualquier archivo que necesite saber si alguien
 * tiene acceso a una persona pasa por aquí.
 */
export async function personHasAccess(
  ctx: QueryCtx | MutationCtx,
  person: Doc<"people"> | null,
  clerkUserId: string,
): Promise<boolean> {
  if (!person) return false;
  if (person.clerkUserId === clerkUserId) return true;
  const share = await ctx.db
    .query("personShares")
    .withIndex("by_person_and_user", (q) =>
      q.eq("personId", person._id).eq("clerkUserId", clerkUserId),
    )
    .unique();
  return share !== null;
}

/**
 * Busca la persona y exige acceso (dueño o invitado). Mismo mensaje si no
 * existe o si no es tuya ni te la han compartido — el cliente no puede
 * distinguir los dos casos (docs/security.md §5).
 */
export async function assertPersonAccess(
  ctx: QueryCtx | MutationCtx,
  personId: Id<"people">,
  clerkUserId: string,
  notFoundMessage = "Persona no encontrada.",
): Promise<Doc<"people">> {
  const person = await ctx.db.get(personId);
  if (!(await personHasAccess(ctx, person, clerkUserId))) {
    throw new ConvexError(notFoundMessage);
  }
  return person as Doc<"people">;
}

/**
 * Solo quien la creó. Compartir amplía casi todos los permisos, pero no
 * estos: borrar la ficha para todos e invitar a más gente siguen siendo cosa
 * exclusiva del dueño (decisión 1 y "empieza por el punto 3" de
 * docs/encargo-compartir.md).
 */
export function assertIsOwner(
  person: Doc<"people"> | null,
  clerkUserId: string,
  message = "Persona no encontrada.",
): Doc<"people"> {
  if (!person || person.clerkUserId !== clerkUserId) {
    throw new ConvexError(message);
  }
  return person;
}

/**
 * Todas las fichas a las que `clerkUserId` tiene acceso: las suyas y las que
 * le han compartido. Lo usa el cron de avisos por correo, que no tiene sesión
 * y decide por cada destinatario: cada ficha compartida pasa además por
 * `personHasAccess`, el mismo punto único que usa la app, para que ni una
 * fila huérfana ni una repetida le metan a nadie un aviso de más.
 */
export async function peopleWithAccess(
  ctx: QueryCtx,
  clerkUserId: string,
): Promise<Doc<"people">[]> {
  const owned = await ctx.db
    .query("people")
    .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
    .collect();
  const shares = await ctx.db
    .query("personShares")
    .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
    .collect();
  const seen = new Set<Id<"people">>(owned.map((p) => p._id));
  const people = [...owned];
  for (const share of shares) {
    if (seen.has(share.personId)) continue;
    const person = await ctx.db.get(share.personId);
    if (!(await personHasAccess(ctx, person, clerkUserId))) continue;
    seen.add(share.personId);
    people.push(person as Doc<"people">);
  }
  return people;
}

/**
 * La relación que se le copia al invitado al compartir: la del dueño, salvo
 * «Pareja», que casi nunca lo es también para quien recibe la ficha (la pareja
 * de Lucía es la cuñada de su hermano). Esa se queda sin elegir ("").
 */
export function relationshipForInvitee(ownerRelationship: string): string {
  return ownerRelationship === "partner" ? "" : ownerRelationship;
}

/**
 * La ficha como la ve un invitado: con su relación, si tiene una propia. Las
 * filas anteriores al 12-dic-2026 no la tienen y siguen viendo la del dueño.
 */
export function asSeenBy(
  person: Doc<"people">,
  share: Doc<"personShares"> | null,
): Doc<"people"> {
  if (!share || share.relationship === undefined) return person;
  return { ...person, relationship: share.relationship };
}

/** La fila de invitado de `clerkUserId` en una ficha, si la tiene. */
export async function shareOf(
  ctx: QueryCtx | MutationCtx,
  personId: Id<"people">,
  clerkUserId: string,
): Promise<Doc<"personShares"> | null> {
  return await ctx.db
    .query("personShares")
    .withIndex("by_person_and_user", (q) =>
      q.eq("personId", personId).eq("clerkUserId", clerkUserId),
    )
    .unique();
}

/** El nombre de pila de quien llama, del JWT, para la tarjeta del invitado. */
export async function callerFirstName(ctx: MutationCtx): Promise<string | undefined> {
  const identity = await ctx.auth.getUserIdentity();
  const name =
    identity?.givenName?.trim() ||
    identity?.name?.trim().split(/\s+/)[0] ||
    undefined;
  return name ? name.slice(0, MAX_OWNER_NAME) : undefined;
}

/**
 * Da acceso a `target` a una ficha ya comprobada como de quien llama. No gasta
 * cupo: eso lo decide quien la llama. Devuelve `false` si ya lo tenía.
 */
async function grantShare(
  ctx: MutationCtx,
  person: Doc<"people">,
  target: string,
  ownerName: string | undefined,
): Promise<boolean> {
  if (await shareOf(ctx, person._id, target)) return false;
  const shareCount = (
    await ctx.db
      .query("personShares")
      .withIndex("by_person", (q) => q.eq("personId", person._id))
      .take(MAX_INVITEES_PER_PERSON)
  ).length;
  if (shareCount >= MAX_INVITEES_PER_PERSON) {
    throw new ConvexError(
      `La ficha de ${person.name} ya tiene el máximo de personas invitadas.`,
    );
  }
  await ctx.db.insert("personShares", {
    personId: person._id,
    clerkUserId: target,
    role: "invitee",
    relationship: relationshipForInvitee(person.relationship),
    pending: true,
    ownerName,
  });
  return true;
}

function assertValidTarget(target: string, caller: string) {
  if (target.length === 0 || target.length > MAX_CLERK_ID_LENGTH) {
    throw new ConvexError("Identificador de usuario inválido.");
  }
  if (target === caller) {
    throw new ConvexError("No puedes compartir la ficha contigo mismo.");
  }
}

/** Las fichas de una petición en bloque, sin repetir, y todas de quien llama. */
async function ownedPeople(
  ctx: MutationCtx,
  personIds: Id<"people">[],
  clerkUserId: string,
): Promise<Doc<"people">[]> {
  const unique = [...new Set(personIds)];
  if (unique.length === 0 || unique.length > MAX_BULK_PEOPLE) {
    throw new ConvexError(`Elige entre 1 y ${MAX_BULK_PEOPLE} fichas.`);
  }
  const people: Doc<"people">[] = [];
  for (const id of unique) {
    people.push(
      assertIsOwner(
        await ctx.db.get(id),
        clerkUserId,
        "Solo puedes compartir fichas que hayas creado tú.",
      ),
    );
  }
  return people;
}

/** Usado por `deletePersonCascade`: sin esto, borrar una persona compartida
 * dejaría filas de `personShares` huérfanas apuntando a un `personId` muerto. */
export async function deleteSharesForPerson(
  ctx: MutationCtx,
  personId: Id<"people">,
) {
  const shares = await ctx.db
    .query("personShares")
    .withIndex("by_person", (q) => q.eq("personId", personId))
    .collect();
  for (const s of shares) await ctx.db.delete(s._id);
}

/**
 * Todas las fichas ajenas que se han compartido con `clerkUserId`: las deja
 * de ver todas de golpe. Se usa al borrar la cuenta — es la versión en bloque
 * de `leave`, para las fichas que este usuario no posee.
 */
export async function deleteSharesForUser(
  ctx: MutationCtx,
  clerkUserId: string,
) {
  const shares = await ctx.db
    .query("personShares")
    .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
    .collect();
  for (const s of shares) await ctx.db.delete(s._id);
}

/**
 * El invitado con la fila más antigua de `personId`, o `null` si no hay
 * ninguno. Es quien recibe la propiedad si quien creó la ficha cierra su
 * cuenta (decisión 6 de docs/dudas.md): bloquear el borrado no es opción
 * —irse es un derecho RGPD— y borrar en cascada castigaría a alguien que no
 * tomó esa decisión.
 */
export async function oldestInviteeClerkUserId(
  ctx: MutationCtx,
  personId: Id<"people">,
): Promise<string | null> {
  const [oldest] = await ctx.db
    .query("personShares")
    .withIndex("by_person", (q) => q.eq("personId", personId))
    .order("asc")
    .take(1);
  return oldest?.clerkUserId ?? null;
}

/**
 * Si `person` tiene invitados, transfiere la propiedad al más antiguo —y
 * borra su fila de invitado, que ya no aplica— y devuelve su `clerkUserId`.
 * Si no tiene ninguno, no toca nada y devuelve `null`: quien la llama decide
 * qué hacer (normalmente, borrar la ficha con `deletePersonCascade`).
 */
export async function transferToOldestInviteeOrNull(
  ctx: MutationCtx,
  person: Doc<"people">,
): Promise<string | null> {
  const heir = await oldestInviteeClerkUserId(ctx, person._id);
  if (!heir) return null;
  // Los invitados sin relación propia veían la del dueño que se va: se les
  // deja fijada, para que no pasen a ver la del heredero.
  const shares = await ctx.db
    .query("personShares")
    .withIndex("by_person", (q) => q.eq("personId", person._id))
    .collect();
  // Y el nombre de quien se va no se queda en filas ajenas (sale de su JWT).
  for (const s of shares) {
    if (s.clerkUserId === heir) continue;
    await ctx.db.patch(s._id, {
      ownerName: undefined,
      ...(s.relationship === undefined ? { relationship: person.relationship } : {}),
    });
  }
  // La ficha pasa a llevar la relación del heredero, si había elegido una.
  const heirShare = shares.find((s) => s.clerkUserId === heir);
  const heirRelationship = heirShare?.relationship;
  await ctx.db.patch(person._id, {
    clerkUserId: heir,
    ...(heirRelationship ? { relationship: heirRelationship } : {}),
  });
  if (heirShare) await ctx.db.delete(heirShare._id);
  return heir;
}

export const listMembers = query({
  args: { personId: v.id("people") },
  handler: async (ctx, { personId }) => {
    const clerkUserId = await requireUser(ctx);
    const person = await assertPersonAccess(ctx, personId, clerkUserId);
    const shares = await ctx.db
      .query("personShares")
      .withIndex("by_person", (q) => q.eq("personId", personId))
      .collect();
    return {
      ownerClerkUserId: person.clerkUserId,
      isOwner: person.clerkUserId === clerkUserId,
      invitees: shares.map((s) => ({
        clerkUserId: s.clerkUserId,
        since: s._creationTime,
      })),
    };
  },
});

/**
 * Paso previo a buscar un email en Clerk desde
 * `src/app/api/people/[personId]/share/route.ts`. Esa ruta contesta distinto
 * si el email tiene cuenta o no, así que sin este paso cualquier usuario podía
 * usarla para averiguar, sin límite, si un email está registrado en PickPal.
 * Exige ser el dueño de la ficha, igual que `invite`, y gasta una unidad de
 * `invite_lookup` antes de que la ruta toque Clerk. Ver docs/security.md §9.
 */
export const reserveInviteLookup = mutation({
  args: { personId: v.id("people") },
  handler: async (ctx, { personId }) => {
    const clerkUserId = await requireUser(ctx);
    assertIsOwner(
      await ctx.db.get(personId),
      clerkUserId,
      "Solo quien creó la ficha puede compartirla.",
    );
    await checkAndIncrement(
      ctx,
      clerkUserId,
      "invite_lookup",
      INVITE_LOOKUP_DAILY_LIMIT,
    );
    return null;
  },
});

/**
 * Concede acceso a `clerkUserId` (ya resuelto server-side a partir de un
 * email por `src/app/api/people/[personId]/share/route.ts`, vía Clerk). Solo
 * el dueño puede invitar — no hay reparto de la capacidad de compartir.
 */
export const invite = mutation({
  args: { personId: v.id("people"), clerkUserId: v.string() },
  handler: async (ctx, { personId, clerkUserId: targetClerkUserId }) => {
    const clerkUserId = await requireUser(ctx);
    const person = assertIsOwner(
      await ctx.db.get(personId),
      clerkUserId,
      "Solo quien creó la ficha puede compartirla.",
    );
    assertValidTarget(targetClerkUserId, clerkUserId);

    const existing = await shareOf(ctx, personId, targetClerkUserId);
    if (existing) return existing._id;

    await grantShare(ctx, person, targetClerkUserId, await callerFirstName(ctx));
    await checkAndIncrement(
      ctx,
      clerkUserId,
      "invite_person",
      INVITE_DAILY_LIMIT,
    );
    return (await shareOf(ctx, personId, targetClerkUserId))!._id;
  },
});

/**
 * El paso previo de «Compartir fichas» (varias a la vez, desde Seres
 * queridos), como `reserveInviteLookup` para una: todas tienen que ser de
 * quien llama, y la pregunta a Clerk gasta una unidad de `invite_lookup`.
 */
export const reserveBulkInviteLookup = mutation({
  args: { personIds: v.array(v.id("people")) },
  handler: async (ctx, { personIds }) => {
    const clerkUserId = await requireUser(ctx);
    await ownedPeople(ctx, personIds, clerkUserId);
    await checkAndIncrement(
      ctx,
      clerkUserId,
      "invite_lookup",
      INVITE_LOOKUP_DAILY_LIMIT,
    );
    return null;
  },
});

/**
 * Comparte varias fichas tuyas con una cuenta (ya resuelta desde su email por
 * `src/app/api/people/share/route.ts`). Gasta una sola unidad de
 * `invite_person`: el cupo limita a cuánta gente das acceso, y es una persona.
 * Las fichas que ya tenía se saltan; si alguna está llena, no se comparte
 * ninguna (la mutation entera se deshace).
 */
export const inviteMany = mutation({
  args: { personIds: v.array(v.id("people")), clerkUserId: v.string() },
  handler: async (ctx, { personIds, clerkUserId: target }) => {
    const clerkUserId = await requireUser(ctx);
    const people = await ownedPeople(ctx, personIds, clerkUserId);
    assertValidTarget(target, clerkUserId);
    const ownerName = await callerFirstName(ctx);
    let created = 0;
    for (const person of people) {
      if (await grantShare(ctx, person, target, ownerName)) created++;
    }
    if (created > 0) {
      await checkAndIncrement(ctx, clerkUserId, "invite_person", INVITE_DAILY_LIMIT);
    }
    return { created };
  },
});

/**
 * Las fichas que te acaban de compartir y aún no has confirmado, para
 * «Lucía te ha compartido 4 fichas» en Seres queridos.
 */
export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const clerkUserId = await requireUser(ctx);
    const shares = await ctx.db
      .query("personShares")
      .withIndex("by_user", (q) => q.eq("clerkUserId", clerkUserId))
      .collect();
    const result: Array<{
      personId: Id<"people">;
      name: string;
      avatarUrl: string | null;
      relationship: string;
      ownerName: string | null;
    }> = [];
    const muted = await mutedPeople(ctx, clerkUserId);
    for (const share of shares) {
      if (!share.pending || muted.has(share.personId)) continue;
      const person = await ctx.db.get(share.personId);
      if (!person) continue;
      result.push({
        personId: person._id,
        name: person.name,
        avatarUrl: person.avatarUrl ?? null,
        relationship: asSeenBy(person, share).relationship,
        ownerName: share.ownerName ?? null,
      });
    }
    return result;
  },
});

/**
 * «Listo» en las fichas recibidas: guarda qué es cada una para ti y las da
 * por vistas. "" la deja sin elegir. Una ficha que ya no ves (te has
 * desligado entretanto) se salta.
 */
export const confirmIncoming = mutation({
  args: {
    choices: v.array(
      v.object({ personId: v.id("people"), relationship: v.string() }),
    ),
  },
  handler: async (ctx, { choices }) => {
    const clerkUserId = await requireUser(ctx);
    if (choices.length > MAX_BULK_PEOPLE) {
      throw new ConvexError("Demasiadas fichas.");
    }
    for (const { personId, relationship } of choices) {
      if (relationship !== "") validatePersonInput({ relationship });
      const share = await shareOf(ctx, personId, clerkUserId);
      if (!share) continue;
      await ctx.db.patch(share._id, { relationship, pending: undefined });
    }
    return null;
  },
});

/** Desligarse: deja de ver una ficha que te han compartido. No es borrado —
 * el dueño y el resto de invitados la conservan igual (decisión 1). Sí se
 * borran las ideas que le pediste a la IA para ella: son solo tuyas
 * (decisión 7), ya no puedes verlas, y si se quedaran saldrían en la
 * exportación del dueño. */
export const leave = mutation({
  args: { personId: v.id("people") },
  handler: async (ctx, { personId }) => {
    const clerkUserId = await requireUser(ctx);
    const share = await ctx.db
      .query("personShares")
      .withIndex("by_person_and_user", (q) =>
        q.eq("personId", personId).eq("clerkUserId", clerkUserId),
      )
      .unique();
    if (!share) {
      throw new ConvexError("No tienes esta ficha compartida contigo.");
    }
    await ctx.db.delete(share._id);
    const recs = await ctx.db
      .query("recommendations")
      .withIndex("by_user_person_occasion_type", (q) =>
        q.eq("clerkUserId", clerkUserId).eq("personId", personId),
      )
      .collect();
    for (const r of recs) await ctx.db.delete(r._id);
    await deleteHiddenForLeave(ctx, clerkUserId, personId);
    // Lo que había dicho que regalaba de esa ficha deja de estar cogido.
    await clearIdeaMarks(ctx, clerkUserId, personId);
  },
});
