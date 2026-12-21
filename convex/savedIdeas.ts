import { mutation, query, MutationCtx } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import { requireUser } from "./auth";
import { checkAndIncrement } from "./rateLimit";
import { validateListItemPrice, validateOwnIdeaInput, validateParts, validateSavedIdeaInput } from "./validators";
import { assertPersonAccess, callerFirstName, personHasAccess } from "./personShares";
import { announceGift, notYetAnnounced } from "./giftPush";
import {
  addGiver,
  giftView,
  giversOf,
  ideasGivenBy,
  MAX_IDEA_MARKS_READ,
  removeGiver,
  withoutGiverFields,
} from "./ideaMarks";
import { addHistoryEntry, historyFields } from "./giftHistory";
import { findEventByLabel } from "./eventLabels";
import { deleteSavedIdea, IDEA_PHOTO_REJECTED, ideaPhotoUrl, isUsablePhoto } from "./ideaPhotos";

/**
 * El evento en el que entra una idea al guardarla. Con id, tiene que ser de la
 * misma persona: tener acceso a las dos fichas no basta. Sin id (clientes
 * anteriores a este campo), se busca por nombre; si no hay uno claro, la idea
 * queda en «Sin ocasión».
 */
async function resolveSaveEvent(
  ctx: MutationCtx,
  personId: Id<"people">,
  importantDateId: Id<"importantDates"> | undefined,
  occasionLabel: string,
): Promise<Doc<"importantDates"> | null> {
  if (importantDateId !== undefined) {
    const date = await ctx.db.get(importantDateId);
    if (!date || date.personId !== personId) throw new ConvexError("No autorizado");
    return date;
  }
  const dates = await ctx.db
    .query("importantDates")
    .withIndex("by_person", (q) => q.eq("personId", personId))
    .collect();
  const match = findEventByLabel(dates, occasionLabel);
  return match.kind === "match" ? dates.find((d) => d._id === match.id) ?? null : null;
}

/**
 * La tienda de marca de una idea, sacada de la tanda que generó quien guarda.
 * No se acepta la que manda el navegador: el botón enseña la marca y no el
 * dominio, y quien comparte una ficha podía guardar un «Nike» que llevara a
 * cualquier web. Una tanda por ocasión y tipo: 100 cubre de sobra.
 */
async function brandStoresFromOwnBatch(
  ctx: MutationCtx,
  clerkUserId: string,
  personId: Id<"people">,
  title: string,
) {
  const batches = await ctx.db
    .query("recommendations")
    .withIndex("by_user_person_occasion_type", (q) =>
      q.eq("clerkUserId", clerkUserId).eq("personId", personId),
    )
    .take(100);
  for (const batch of batches) {
    const idea = batch.ideas.find((i) => i.title === title);
    if (idea?.matchedBrandStores?.length) return idea.matchedBrandStores;
  }
  return undefined;
}

export const getByPerson = query({
  args: { personId: v.id("people") },
  handler: async (ctx, { personId }) => {
    const clerkUserId = await requireUser(ctx);
    // Las ideas guardadas SÍ se comparten, con autoría (decisión 10): no se
    // filtran por quién las guardó.
    const person = await ctx.db.get(personId);
    if (!(await personHasAccess(ctx, person, clerkUserId))) return [];
    const ideas = await ctx.db
      .query("savedIdeas")
      .withIndex("by_person", (q) => q.eq("personId", personId))
      .order("desc")
      .take(200);
    // `photoUrl`: la foto que pegaste en una idea propia, o `null`. El id del
    // archivo no sale: lo ve todo el que tiene la ficha, y no le sirve a nadie
    // más que para intentar reutilizarlo (`isUsablePhoto`). Tampoco los de
    // quien la va a regalar: salen sus nombres de pila (`giftView`).
    return Promise.all(
      ideas.map(async (idea) => {
        const { photoStorageId, ...rest } = withoutGiverFields(idea);
        void photoStorageId;
        return { ...rest, ...(await giftView(ctx, idea, clerkUserId)), photoUrl: await ideaPhotoUrl(ctx, idea) };
      }),
    );
  },
});

export const save = mutation({
  args: {
    personId: v.id("people"),
    occasionLabel: v.string(),
    // Opcional solo para no romper a los clientes abiertos durante el
    // despliegue: el generador actual siempre lo manda.
    importantDateId: v.optional(v.id("importantDates")),
    title: v.string(),
    description: v.string(),
    priceMinEuros: v.number(),
    priceMaxEuros: v.number(),
    category: v.union(v.string(), v.array(v.string())),
    amazonQuery: v.string(),
    suggestedStores: v.optional(v.array(v.string())),
    giftType: v.optional(
      v.union(
        v.literal("fisica"),
        v.literal("experiencia"),
        v.literal("tiempo-juntos"),
        v.literal("sorprendeme"),
      ),
    ),
    // Allowlist verificada en validateSavedIdeaInput (ALLOWED_IMAGE_KEYS).
    imageKey: v.optional(v.string()),
    // Foto de stock Pexels; prefijo de URL verificado en validateSavedIdeaInput.
    image: v.optional(
      v.object({
        url: v.string(),
        photographer: v.optional(v.string()),
        photographerUrl: v.optional(v.string()),
      }),
    ),
    // Se acepta para no romper a los clientes abiertos, pero se ignora: la
    // tienda de marca sale de la tanda guardada (`brandStoresFromOwnBatch`).
    matchedBrandStores: v.optional(
      v.array(
        v.object({
          brand: v.string(),
          domain: v.string(),
          logoUrl: v.optional(v.string()),
          supportsSearch: v.optional(v.boolean()),
        }),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const clerkUserId = await requireUser(ctx);
    await assertPersonAccess(ctx, args.personId, clerkUserId, "No autorizado");
    validateSavedIdeaInput(args);
    const { importantDateId, occasionLabel, matchedBrandStores: _fromClient, ...rest } = args;
    void _fromClient;
    const matchedBrandStores = await brandStoresFromOwnBatch(ctx, clerkUserId, args.personId, args.title);
    const idea = matchedBrandStores ? { ...rest, matchedBrandStores } : rest;
    const date = await resolveSaveEvent(ctx, args.personId, importantDateId, occasionLabel);
    // Dedupe server-side: la misma persona y el mismo título son la misma
    // idea, sea cual sea la ocasión (docs/encargo-ocasiones.md, decisión 14).
    // Guardarla otra vez, desde otra ocasión, un doble clic o una doble
    // pestaña, no crea una segunda fila, no la mueve ni consume rate limit.
    const existing = await ctx.db
      .query("savedIdeas")
      .withIndex("by_person", (q) => q.eq("personId", args.personId))
      .collect();
    const duplicate = existing.find((s) => s.title === args.title);
    if (duplicate) return duplicate._id;
    await checkAndIncrement(ctx, clerkUserId, "save_idea", 50);
    return ctx.db.insert("savedIdeas", {
      clerkUserId,
      ...idea,
      occasionLabel: date?.label ?? occasionLabel,
      importantDateId: date?._id,
    });
  },
});

/**
 * «Apuntar una idea» desde la ficha: una idea que se te ocurre a ti, sin la
 * IA. Entra en la misma tabla que las sugerencias guardadas para que comparta
 * con ellas ocasión, menú y «Ya se lo he regalado». No se manda a Gemini: la
 * ruta de recomendaciones solo lee el historial.
 */
export const addOwn = mutation({
  args: {
    personId: v.id("people"),
    // null = «Sin ocasión».
    importantDateId: v.union(v.id("importantDates"), v.null()),
    title: v.string(),
    url: v.optional(v.string()),
    note: v.optional(v.string()),
    priceCents: v.optional(v.number()),
    // Recién subida con `lists.generatePhotoUploadUrl`. Se comprueba aquí.
    photoStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const clerkUserId = await requireUser(ctx);
    await assertPersonAccess(ctx, args.personId, clerkUserId, "No autorizado");
    const title = args.title.trim();
    const note = args.note?.trim() || undefined;
    const url = args.url?.trim() || undefined;
    validateOwnIdeaInput({ title, url, note, priceCents: args.priceCents });
    let date: Doc<"importantDates"> | null = null;
    if (args.importantDateId !== null) {
      // Como al mover: el evento tiene que ser de esta misma ficha.
      date = await ctx.db.get(args.importantDateId);
      if (!date || date.personId !== args.personId) throw new ConvexError("No autorizado");
    }
    // Mismo criterio que `save`: el título es la idea. Aquí se dice, porque lo
    // ha escrito a mano y si no pasa nada parecería que no se guardó.
    const existing = await ctx.db
      .query("savedIdeas")
      .withIndex("by_person", (q) => q.eq("personId", args.personId))
      .take(500);
    if (existing.some((s) => s.title === title)) {
      throw new ConvexError("Ya tienes una idea con ese nombre.");
    }
    if (args.photoStorageId !== undefined && !(await isUsablePhoto(ctx, args.photoStorageId))) {
      // El archivo rechazado se queda sin dueño y lo recoge el barrido de
      // fotos huérfanas (`lists.sweepOrphanPhotos`).
      throw new ConvexError(IDEA_PHOTO_REJECTED);
    }
    await checkAndIncrement(ctx, clerkUserId, "save_idea", 50);
    const euros = args.priceCents !== undefined ? args.priceCents / 100 : 0;
    return ctx.db.insert("savedIdeas", {
      clerkUserId,
      personId: args.personId,
      occasionLabel: date?.label ?? "Sin ocasión",
      importantDateId: date?._id,
      title,
      description: note ?? "",
      priceMinEuros: euros,
      priceMaxEuros: euros,
      category: [],
      amazonQuery: "",
      source: "own",
      url,
      photoStorageId: args.photoStorageId,
    });
  },
});

export const move = mutation({
  args: {
    id: v.id("savedIdeas"),
    // null = «Sin ocasión».
    importantDateId: v.union(v.id("importantDates"), v.null()),
  },
  handler: async (ctx, { id, importantDateId }) => {
    const clerkUserId = await requireUser(ctx);
    const entry = await ctx.db.get(id);
    if (!entry) throw new ConvexError("No autorizado");
    // Mover es de quien tiene acceso a la ficha, como quitar: la ocasión es
    // una propiedad de la idea y la idea es de la ficha (decisión 6).
    await assertPersonAccess(ctx, entry.personId, clerkUserId, "No autorizado");
    if (importantDateId !== null) {
      // El evento de destino tiene que colgar de la misma persona que la
      // idea. Comprobar solo el acceso dejaría mover una idea de tu madre a
      // un evento de tu padre si tienes las dos fichas.
      const date = await ctx.db.get(importantDateId);
      if (!date || date.personId !== entry.personId) throw new ConvexError("No autorizado");
    }
    await ctx.db.patch(id, { importantDateId: importantDateId ?? undefined });
  },
});

export const remove = mutation({
  args: { id: v.id("savedIdeas") },
  handler: async (ctx, { id }) => {
    const clerkUserId = await requireUser(ctx);
    const entry = await ctx.db.get(id);
    if (!entry) throw new ConvexError("No autorizado");
    // Igual que el historial: quitar una idea guardada es de quien tiene
    // acceso a la ficha, no solo de quien la guardó.
    await assertPersonAccess(ctx, entry.personId, clerkUserId, "No autorizado");
    await deleteSavedIdea(ctx, entry);
  },
});

/**
 * Una idea de la ficha y quien llama tiene acceso a ella. El mismo error si
 * no existe que si es de otra ficha.
 */
async function ideaWithAccess(ctx: MutationCtx, id: Id<"savedIdeas">, clerkUserId: string) {
  const idea = await ctx.db.get(id);
  if (!idea) throw new ConvexError("No autorizado");
  await assertPersonAccess(ctx, idea.personId, clerkUserId, "No autorizado");
  return idea;
}

/** Lo mismo, y además quien llama la regala: solo así se compra o se divide. */
async function ideaGivenByCaller(ctx: MutationCtx, id: Id<"savedIdeas">, clerkUserId: string) {
  const idea = await ideaWithAccess(ctx, id, clerkUserId);
  const givers = await giversOf(ctx, idea);
  if (!givers.some((g) => g.clerkUserId === clerkUserId)) {
    throw new ConvexError("Márcalo antes con «Lo regalo yo».");
  }
  return { idea, givers };
}

/**
 * «Lo regalo yo» en una idea de la ficha, tuya o sugerida, y «Me apunto» si ya
 * la regala alguien con quien la compartes (21-dic-2026). Sin invitar ni
 * aceptar: quien tiene la ficha ya puede editarla entera. Marcarla otra vez no
 * hace nada.
 */
export const claim = mutation({
  args: { id: v.id("savedIdeas") },
  handler: async (ctx, { id }) => {
    const clerkUserId = await requireUser(ctx);
    const idea = await ideaWithAccess(ctx, id, clerkUserId);
    if ((await addGiver(ctx, idea, clerkUserId, await callerFirstName(ctx))) === "full") {
      throw new ConvexError("Ya no cabe nadie más en este regalo.");
    }
  },
});

/** Quitar tu «Lo regalo yo». Los demás que la regalan siguen. */
export const unclaim = mutation({
  args: { id: v.id("savedIdeas") },
  handler: async (ctx, { id }) => {
    const clerkUserId = await requireUser(ctx);
    await removeGiver(ctx, await ideaWithAccess(ctx, id, clerkUserId), clerkUserId);
  },
});

/**
 * «Ya lo he comprado» y su vuelta atrás, en una idea que regalas. Lo ven todos
 * los que la regalan, con quién la compró, y lo deshace cualquiera de ellos.
 * El resto de la ficha sigue viendo solo quién la regala.
 */
export const setBought = mutation({
  args: { id: v.id("savedIdeas"), bought: v.boolean() },
  handler: async (ctx, { id, bought }) => {
    const clerkUserId = await requireUser(ctx);
    const { idea, givers } = await ideaGivenByCaller(ctx, id, clerkUserId);
    // Si dos la dan por comprada a la vez, consta la primera.
    if (bought === (idea.boughtAt !== undefined)) return;
    const boughtAt = bought ? Date.now() : undefined;
    await ctx.db.patch(id, { boughtAt, boughtByClerkUserId: bought ? clerkUserId : undefined });
    // Los demás que la regalan se enteran, para no comprarla dos veces.
    if (givers.length < 2) return;
    if (boughtAt !== undefined) {
      await announceGift(ctx, { kind: "bought", ideaId: id, boughtAt }, clerkUserId);
    } else if (idea.boughtAt !== undefined && !notYetAnnounced(idea.boughtAt)) {
      await announceGift(ctx, { kind: "unbought", ideaId: id, actorId: clerkUserId }, clerkUserId);
    }
  },
});

/**
 * Entre cuántos se paga una idea que regalas, contándote, o `null` para no
 * dividirla. Nunca menos de los que la regaláis en PickPal. El precio de la
 * idea sigue siendo el del regalo entero.
 */
export const setParts = mutation({
  args: { id: v.id("savedIdeas"), parts: v.union(v.number(), v.null()) },
  handler: async (ctx, { id, parts }) => {
    const clerkUserId = await requireUser(ctx);
    const { givers } = await ideaGivenByCaller(ctx, id, clerkUserId);
    if (parts !== null) validateParts(parts);
    if ((parts ?? 1) < givers.length) {
      throw new ConvexError(`Ya sois ${givers.length} en este regalo.`);
    }
    await ctx.db.patch(id, { parts: parts ?? undefined });
  },
});

/**
 * «Ya se lo he regalado»: la apunta en el historial y la quita de las ideas,
 * todo a la vez. Vale para todos los que la regalan. Si dos la dan por regalada
 * a la vez, la segunda falla en vez de repetirla en el historial.
 */
export const give = mutation({
  args: { id: v.id("savedIdeas"), ...historyFields },
  handler: async (ctx, { id, ...fields }) => {
    const clerkUserId = await requireUser(ctx);
    const idea = await ctx.db.get(id);
    // El mismo mensaje si no existe que si no es tuya (docs/security.md §5).
    const person = idea && (await ctx.db.get(idea.personId));
    if (!idea || !(await personHasAccess(ctx, person, clerkUserId))) {
      throw new ConvexError("Esta idea ya no está. Mira si otra persona la ha pasado al historial.");
    }
    await addHistoryEntry(ctx, clerkUserId, { ...fields, personId: idea.personId, giftName: idea.title });
    await deleteSavedIdea(ctx, idea);
  },
});

/**
 * Lo que va a costar una idea, en céntimos (`validateListItemPrice`, hasta
 * 10.000 €). Es un dato de la idea, como su ocasión: lo cambia quien tiene la
 * ficha. Se guarda como precio cerrado (mínimo = máximo), también en una
 * sugerencia, que deja así su horquilla.
 */
export const setPrice = mutation({
  args: { id: v.id("savedIdeas"), priceCents: v.number() },
  handler: async (ctx, { id, priceCents }) => {
    const clerkUserId = await requireUser(ctx);
    await ideaWithAccess(ctx, id, clerkUserId);
    validateListItemPrice(priceCents);
    const euros = priceCents / 100;
    await ctx.db.patch(id, { priceMinEuros: euros, priceMaxEuros: euros });
  },
});

/**
 * «Lo que vas a regalar», la parte de las ideas: las que has marcado con «Lo
 * regalo yo» o «Me apunto» en las fichas que ves, con su persona, su ocasión y su precio.
 * Lo de las listas sale de `lists.myGifts`. Si ya no ves la ficha, no sale
 * (irse de ella quita la marca, pero no se fía todo a eso).
 */
export const myGifts = query({
  args: {},
  handler: async (ctx) => {
    const clerkUserId = await requireUser(ctx);
    const marked = await ideasGivenBy(ctx, clerkUserId, MAX_IDEA_MARKS_READ);
    const people = new Map<Id<"people">, Doc<"people"> | null>();
    const gifts = [];
    for (const idea of marked) {
      if (!people.has(idea.personId)) {
        const person = await ctx.db.get(idea.personId);
        people.set(idea.personId, (await personHasAccess(ctx, person, clerkUserId)) ? person : null);
      }
      const person = people.get(idea.personId);
      if (!person) continue;
      const date = idea.importantDateId ? await ctx.db.get(idea.importantDateId) : null;
      const occasion = date && date.personId === idea.personId ? date : null;
      const own = idea.source === "own";
      // Una idea tuya sin precio lo guarda como 0.
      const hasPrice = !own || idea.priceMaxEuros > 0;
      gifts.push({
        ideaId: idea._id,
        title: idea.title,
        personId: person._id,
        personName: person.name,
        importantDateId: occasion?._id ?? null,
        occasionLabel: occasion?.label ?? null,
        priceMinCents: hasPrice ? Math.round(idea.priceMinEuros * 100) : null,
        priceMaxCents: hasPrice ? Math.round(idea.priceMaxEuros * 100) : null,
        bought: idea.boughtAt !== undefined,
        parts: idea.parts ?? null,
        source: idea.source ?? null,
        giftType: idea.giftType ?? null,
        imageKey: idea.imageKey ?? null,
        imageUrl: idea.image?.url ?? null,
        photoUrl: await ideaPhotoUrl(ctx, idea),
      });
    }
    return gifts;
  },
});

// Topes de `countsByDate`: una fecha por persona, las 100 más cercanas (el
// cliente no manda más), y hasta 50 ideas por ocasión, que en la práctica no
// se alcanzan. Así una llamada lee como mucho unas 5.000 filas.
const MAX_COUNT_DATES = 100;
const MAX_COUNTED_IDEAS = 50;

/**
 * Cuántas ideas guardadas tiene cada ocasión, para la fila de «Seres queridos»
 * («3 ideas», 13-dic-2026). Recibe la próxima fecha de cada persona de la
 * lista y devuelve solo la cifra. Una fecha de una ficha que no ves, o que ya
 * no existe, no sale.
 */
export const countsByDate = query({
  args: { dateIds: v.array(v.id("importantDates")) },
  handler: async (ctx, { dateIds }) => {
    const clerkUserId = await requireUser(ctx);
    if (dateIds.length > MAX_COUNT_DATES) throw new ConvexError("Demasiadas fechas");
    const access = new Map<Id<"people">, boolean>();
    const counts: Array<{ dateId: Id<"importantDates">; count: number }> = [];
    for (const dateId of new Set(dateIds)) {
      const date = await ctx.db.get(dateId);
      if (!date) continue;
      let allowed = access.get(date.personId);
      if (allowed === undefined) {
        allowed = await personHasAccess(ctx, await ctx.db.get(date.personId), clerkUserId);
        access.set(date.personId, allowed);
      }
      if (!allowed) continue;
      const ideas = await ctx.db
        .query("savedIdeas")
        .withIndex("by_important_date", (q) => q.eq("importantDateId", dateId))
        .take(MAX_COUNTED_IDEAS);
      if (ideas.length > 0) counts.push({ dateId, count: ideas.length });
    }
    return counts;
  },
});
