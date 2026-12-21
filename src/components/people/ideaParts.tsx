"use client";

import { Check, ExternalLink, Gift, Lightbulb, NotebookPen, Plus, ShoppingBag, Trash2, Undo2, Users, X } from "lucide-react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import type { FunctionReturnType } from "convex/server";
import type { OptimisticLocalStore } from "convex/browser";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { BrandStoreLink } from "@/components/gifts/BrandStoreLink";
import { FadeImg } from "@/components/layout/FadeImg";
import type { MenuGroup } from "@/components/people/ActionMenu";
import { matchFavoriteBrands } from "@/lib/brands";
import { userErrorMessage } from "@/lib/errors";
import { giversPill, joinPartsAfterLeaving, type Givers } from "@/lib/givers";
import { giftImageFor, resolveGiftImage } from "@/lib/giftImages";
import { listItemImageKey, listItemPhoto } from "@/lib/listItemImage";
import type { GiftType } from "@/lib/gifts";
import { formatApproxPrice, formatShare, givenCents, shareCents } from "@/lib/price";
import { formatEventDate, moveDestinations } from "@/lib/savedIdeaGroups";
import { generateCompareUrl, generateStoreSearchUrl, sanitizeFavoriteStores, STORE_ICONS, STORE_LABELS, type StoreId } from "@/lib/stores";
import { cn } from "@/lib/utils";

export type SavedIdea = NonNullable<FunctionReturnType<typeof api.savedIdeas.getByPerson>>[number];
export type ImportantDate = NonNullable<FunctionReturnType<typeof api.importantDates.getByPerson>>[number];
export type SharedList = FunctionReturnType<typeof api.lists.forPerson>[number];
export type SharedItem = SharedList["items"][number];

/** Lo que se pasa al historial con «Ya se lo he regalado». */
export type GiveTarget =
  | { kind: "idea"; idea: SavedIdea }
  | { kind: "claim"; claimId: Id<"listClaims">; title: string; occasionLabel?: string | null; priceCents?: number | null };

export const isOwnIdea = (idea: SavedIdea) => idea.source === "own";

export type Origin = "list" | "own" | "suggested";

export const ideaOriginKind = (idea: SavedIdea): Origin => (isOwnIdea(idea) ? "own" : "suggested");

/**
 * De dónde viene una idea, de más a menos segura: «Lo pidió» (de su lista, en
 * verde de marca; en la tesela va además su avatar sobre la foto), «Tu idea»
 * con la libreta y «Sugerencia» con una bombilla, la más discreta. Sin
 * chispas ni nada que suene a IA (decidido el 3-nov-2026).
 */
export function OriginLabel({ origin, className }: { origin: Origin; className?: string }) {
  if (origin === "list") {
    return <span className={cn("text-xs font-medium text-brand", className)}>Lo pidió</span>;
  }
  const own = origin === "own";
  const Icon = own ? NotebookPen : Lightbulb;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium",
        own ? "text-foreground" : "text-muted-foreground",
        className,
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      {own ? "Tu idea" : "Sugerencia"}
    </span>
  );
}

/** «40–50 €» en las sugeridas; «unos 70 €» en las tuyas, o nada si no le pusiste precio. */
export function ideaPrice(idea: SavedIdea): string | null {
  if (isOwnIdea(idea)) {
    return idea.priceMaxEuros > 0 ? formatApproxPrice(Math.round(idea.priceMaxEuros * 100)) : null;
  }
  const min = Math.round(idea.priceMinEuros);
  const max = Math.round(idea.priceMaxEuros);
  return min === max ? `${min} €` : `${min}–${max} €`;
}

/** El precio de una idea en céntimos si es uno solo; con horquilla o sin precio, `null`. */
export function ideaCents(idea: SavedIdea): number | null {
  const max = Math.round(idea.priceMaxEuros * 100);
  return max > 0 && Math.round(idea.priceMinEuros * 100) === max ? max : null;
}

/** El precio de una idea como horquilla en céntimos; `null` si no tiene. */
export function ideaRange(idea: SavedIdea): { minCents: number; maxCents: number } | null {
  if (idea.priceMaxEuros <= 0) return null;
  return { minCents: Math.round(idea.priceMinEuros * 100), maxCents: Math.round(idea.priceMaxEuros * 100) };
}

/** Para el historial: lo que ponéis entre los que la regaláis. Con horquilla, `null`. */
export function ideaGivenCents(idea: SavedIdea): number | null {
  const cents = ideaCents(idea);
  return cents === null ? null : givenCents(cents, idea.parts, idea.otherGivers.length + 1);
}

/** «Me apunto» con lo que vas a poner: «Me apunto · unos 45 €». */
export function joinLabel(idea: SavedIdea): string {
  const range = ideaRange(idea);
  return idea.joinParts !== null && range
    ? `Me apunto · ${formatShare(range, idea.joinParts, isOwnIdea(idea))}`
    : "Me apunto";
}

/** El precio de la tesela: «unos 90 €» o, a medias, «unos 30 € · entre 3». */
export function ideaTilePrice(idea: SavedIdea): string | null {
  const range = ideaRange(idea);
  return idea.parts !== null && range
    ? `${formatShare(range, idea.parts, isOwnIdea(idea))} · entre ${idea.parts}`
    : ideaPrice(idea);
}

/** Lo mismo en algo de su lista. */
export function itemTilePrice(item: Pick<SharedItem, "priceCents" | "myPriceCents" | "parts">): string | null {
  const cents = item.myPriceCents ?? item.priceCents;
  if (cents === null) return null;
  return item.parts !== null
    ? `${formatShare({ minCents: cents, maxCents: cents }, item.parts, true)} · entre ${item.parts}`
    : formatApproxPrice(cents);
}

/** El tiempo juntos no se compra: en esas ideas no sale «Ya lo he comprado». */
export const canBuyIdea = (idea: { giftType?: string | null }) => idea.giftType !== "tiempo-juntos";

/**
 * Quién va a regalar algo de «Lo que tienes pensado», sobre su foto: «Lo
 * regalas tú» o «Con Ana» en terracota, «Comprado» en verde cuando ya está, o
 * «Lo regala Ana» en discreto si no participas. Sin marca, nada.
 */
export function GiverPill({
  givenBy,
  otherGivers = [],
  bought = false,
  className,
}: {
  givenBy: Givers["givenBy"];
  otherGivers?: Givers["otherGivers"];
  bought?: boolean;
  className?: string;
}) {
  const text = giversPill({ givenBy, otherGivers });
  if (text === null) return null;
  const mine = givenBy === "me";
  const Icon = bought ? ShoppingBag : otherGivers.length > 0 ? Users : Check;
  return (
    <span
      className={cn(
        "inline-flex max-w-[calc(100%-1rem)] items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        !mine
          ? "bg-card/90 text-muted-foreground"
          : bought
            ? "bg-primary text-primary-foreground"
            : "bg-brand-secondary text-primary-foreground dark:text-secondary-foreground",
        className,
      )}
    >
      {mine && <Icon className="size-3 shrink-0" aria-hidden />}
      <span className="truncate">{mine && bought ? "Comprado" : text}</span>
    </span>
  );
}

export type Visual =
  | { kind: "photo"; url: string; stock?: boolean }
  | { kind: "icon"; Icon: typeof Gift; container: string; iconClass: string };

const TERRACOTTA = { container: "bg-secondary/15", iconClass: "text-brand-secondary" };

/**
 * La foto de stock de una sugerencia, o el icono de su categoría; las tuyas,
 * la foto que pegaste o, sin foto, una libreta.
 */
export function ideaVisual(idea: {
  source?: string | null;
  photoUrl: string | null;
  image?: { url: string } | null;
  imageKey?: string | null;
  giftType?: string | null;
}): Visual {
  if (idea.source === "own") {
    return idea.photoUrl ? { kind: "photo", url: idea.photoUrl } : { kind: "icon", Icon: NotebookPen, ...TERRACOTTA };
  }
  if (idea.image?.url) return { kind: "photo", url: idea.image.url };
  const v = resolveGiftImage(idea.imageKey ?? undefined, (idea.giftType ?? "fisica") as GiftType);
  return { kind: "icon", Icon: v.icon, container: v.container, iconClass: v.iconClass };
}

/**
 * La foto que subió la dueña; sin ella, una foto de ejemplo del objeto si el
 * título lo nombra (marcada como `stock`); y si no, el icono de la categoría
 * que sale del título (src/lib/listItemImage.ts), el mismo que tendría como
 * idea de regalo.
 */
export function itemVisual(item: { photoUrl: string | null; title: string }): Visual {
  if (item.photoUrl) return { kind: "photo", url: item.photoUrl };
  const stock = listItemPhoto(item.title);
  if (stock) return { kind: "photo", url: stock, stock: true };
  const v = giftImageFor(listItemImageKey(item.title));
  return { kind: "icon", Icon: v.icon, container: v.container, iconClass: v.iconClass };
}

export function VisualBox({ visual, className, iconSize = "size-8" }: { visual: Visual; className?: string; iconSize?: string }) {
  if (visual.kind === "photo") {
    return <FadeImg src={visual.url} aria-hidden className={className} />;
  }
  const { Icon } = visual;
  return (
    <div aria-hidden className={cn("flex items-center justify-center", visual.container, className)}>
      <Icon className={cn(iconSize, visual.iconClass)} strokeWidth={1.5} />
    </div>
  );
}

/**
 * Dónde comprar una sugerencia, en la hoja de la idea: la tienda oficial de
 * una marca favorita, si la menciona, a todo el ancho, y debajo las tiendas
 * de búsqueda con su logo y su nombre, de dos en dos. En la tesela no va
 * nada de esto: con las once tiendas de un usuario eran doce botones por
 * tarjeta (12-dic-2026). Solo para regalos físicos; experiencias y planes,
 * nada: no se compran en una tienda.
 */
export function IdeaStores({
  idea,
  favoriteStores,
  favoriteBrands,
}: {
  idea: SavedIdea;
  favoriteStores: StoreId[];
  favoriteBrands: string[];
}) {
  if (isOwnIdea(idea) || !idea.amazonQuery) return null;
  const physical = !idea.giftType || idea.giftType === "fisica";
  if (!physical) return null;
  // Las tiendas se congelan al guardar, las mismas que enseñó la tarjeta. Sin
  // el campo (ideas antiguas), las del usuario; vacío, ninguna de sus tiendas
  // lo vendía y se ofrece idealo, como en la tarjeta del generador.
  const stores =
    idea.suggestedStores === undefined
      ? favoriteStores
      : sanitizeFavoriteStores(idea.suggestedStores);
  const noneFit = idea.suggestedStores !== undefined && stores.length === 0;
  const brands = matchFavoriteBrands(idea, favoriteBrands);
  if (stores.length === 0 && brands.length === 0 && !noneFit) return null;
  return (
    <div className="space-y-2">
      {brands.map((brand) => (
        <BrandStoreLink
          key={brand}
          brand={brand}
          query={idea.amazonQuery}
          title={idea.title}
          matchedBrandStores={idea.matchedBrandStores}
          className="w-full pointer-coarse:h-11"
        />
      ))}
      {stores.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {stores.map((store) => (
            <a
              key={store}
              href={generateStoreSearchUrl(
                store,
                idea.amazonQuery,
                { minEuros: idea.priceMinEuros, maxEuros: idea.priceMaxEuros },
                { byRating: true },
              )}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Buscar ${idea.title} en ${STORE_LABELS[store]} (abre en una pestaña nueva)`}
              className="flex h-10 min-w-0 items-center gap-2 rounded-lg border border-border/70 bg-background px-3 text-sm font-medium press hover:bg-muted active:bg-muted pointer-coarse:h-11"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={STORE_ICONS[store]} alt="" aria-hidden className="size-4 shrink-0 rounded-sm bg-white object-contain p-px" />
              <span className="truncate">{STORE_LABELS[store]}</span>
            </a>
          ))}
        </div>
      )}
      {noneFit && (
        <a
          href={generateCompareUrl(idea.amazonQuery)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Comparar precios de ${idea.title} en idealo.es (abre en una pestaña nueva)`}
          className="touch-target inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          Comparar precios en idealo
          <ExternalLink className="size-3.5 shrink-0" aria-hidden />
        </a>
      )}
    </div>
  );
}

/**
 * La ficha cambia al tocar, sin esperar al servidor: el cambio se aplica a las
 * ideas que ya tiene cargadas la ficha (`savedIdeas.getByPerson`) y Convex lo
 * deshace solo si el servidor dice que no. docs/design-system.md · Animaciones.
 */
function patchIdeas(
  store: OptimisticLocalStore,
  personId: Id<"people">,
  change: (ideas: SavedIdea[]) => SavedIdea[],
) {
  const ideas = store.getQuery(api.savedIdeas.getByPerson, { personId });
  if (ideas) store.setQuery(api.savedIdeas.getByPerson, { personId }, change(ideas));
}

/**
 * Lo que haces con una idea de la ficha que regalas: marcarla con «Lo regalo
 * yo» o «Me apunto» (es la misma mutation), decir que está comprada, dividirla
 * y quitar tu marca, que deja la de los demás.
 */
export function useIdeaClaim(idea: SavedIdea) {
  const { personId } = idea;
  const claim = useMutation(api.savedIdeas.claim).withOptimisticUpdate((store, { id }) =>
    patchIdeas(store, personId, (ideas) =>
      // Al apuntarte aún no sabes si está comprada: lo dice el servidor.
      ideas.map((i) =>
        i._id === id && i.givenBy !== "me"
          ? { ...i, givenBy: "me" as const, parts: i.joinParts, joinParts: null }
          : i,
      ),
    ),
  );
  const unclaim = useMutation(api.savedIdeas.unclaim).withOptimisticUpdate((store, { id }) =>
    patchIdeas(store, personId, (ideas) =>
      ideas.map((i) =>
        i._id === id && i.givenBy === "me"
          ? {
              ...i,
              givenBy: i.otherGivers.length > 0 ? ("other" as const) : null,
              bought: false,
              boughtBy: null,
              buyerName: null,
              parts: null,
              joinParts: i.otherGivers.length > 0 ? joinPartsAfterLeaving(i.parts, i.otherGivers.length) : null,
            }
          : i,
      ),
    ),
  );
  const setBought = useMutation(api.savedIdeas.setBought).withOptimisticUpdate((store, { id, bought }) =>
    patchIdeas(store, personId, (ideas) =>
      ideas.map((i) =>
        i._id === id && i.givenBy === "me"
          ? { ...i, bought, boughtBy: bought ? ("me" as const) : null, buyerName: null }
          : i,
      ),
    ),
  );
  const setParts = useMutation(api.savedIdeas.setParts).withOptimisticUpdate((store, { id, parts }) =>
    patchIdeas(store, personId, (ideas) =>
      ideas.map((i) => (i._id === id && i.givenBy === "me" ? { ...i, parts } : i)),
    ),
  );
  return {
    setParts: async (parts: number | null) => {
      try {
        await setParts({ id: idea._id, parts });
      } catch (err) {
        toast.error(userErrorMessage(err, "No se pudo guardar"));
      }
    },
    setBought: async (bought: boolean) => {
      try {
        await setBought({ id: idea._id, bought });
      } catch (err) {
        toast.error(userErrorMessage(err, "No se pudo guardar"));
      }
    },
    claim: async () => {
      try {
        await claim({ id: idea._id });
      } catch (err) {
        toast.error(userErrorMessage(err, "No se pudo marcar"));
      }
    },
    unclaim: async () => {
      try {
        await unclaim({ id: idea._id });
      } catch (err) {
        toast.error(userErrorMessage(err, "No se pudo quitar la marca"));
      }
    },
  };
}

/** Cambia una marca tuya en las listas cargadas, en la ficha y en las que llevas. */
function patchClaim(
  store: OptimisticLocalStore,
  claimId: Id<"listClaims">,
  change: { bought?: boolean; parts?: number | null },
) {
  for (const { args, value } of store.getAllQueries(api.lists.forPerson)) {
    if (!value) continue;
    store.setQuery(
      api.lists.forPerson,
      args,
      value.map((l) => ({
        ...l,
        items: l.items.map((i) => (i.claimId === claimId ? { ...i, ...change } : i)),
        removed: l.removed.map((r) => (r.claimId === claimId ? { ...r, ...change } : r)),
      })),
    );
  }
  for (const { args, value } of store.getAllQueries(api.lists.managedItems)) {
    if (!value) continue;
    store.setQuery(
      api.lists.managedItems,
      args,
      value.map((i) => (i.claimId === claimId ? { ...i, ...change } : i)),
    );
  }
}

/** Entre cuántos se paga algo que marcaste de su lista. */
export function useClaimParts() {
  const setParts = useMutation(api.lists.setClaimParts).withOptimisticUpdate((store, { claimId, parts }) =>
    patchClaim(store, claimId, { parts }),
  );
  return async (claimId: Id<"listClaims">, parts: number | null) => {
    try {
      await setParts({ claimId, parts });
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudo guardar"));
    }
  };
}

/** «Ya lo he comprado» y «Aún no lo he comprado» de algo que marcaste de su lista. */
export function useClaimBought() {
  const setBought = useMutation(api.lists.setClaimBought).withOptimisticUpdate((store, { claimId, bought }) =>
    patchClaim(store, claimId, { bought }),
  );
  return async (claimId: Id<"listClaims">, bought: boolean) => {
    try {
      await setBought({ claimId, bought });
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudo guardar"));
    }
  };
}

/**
 * El «⋯» de una idea guardada, sugerida o tuya: «Lo regalo yo» si nadie la ha
 * cogido, «Me apunto» si la regala otra persona, «Ya lo he comprado» si la regalas tú, pasarla al historial, moverla a otra ocasión (las que vienen y «Sin
 * ocasión», nunca donde ya está), quitar tu marca y quitarla. El primer grupo
 * son las acciones que la hoja enseña como botones. Una idea comprada no se
 * quita de golpe: antes hay que quitar tu marca.
 */
export function useIdeaMenu(
  idea: SavedIdea,
  dates: ImportantDate[],
  onGive: (target: GiveTarget) => void,
): MenuGroup[] {
  const { personId } = idea;
  const move = useMutation(api.savedIdeas.move).withOptimisticUpdate((store, { id, importantDateId }) =>
    patchIdeas(store, personId, (ideas) =>
      ideas.map((i) => (i._id === id ? { ...i, importantDateId: importantDateId ?? undefined } : i)),
    ),
  );
  const remove = useMutation(api.savedIdeas.remove).withOptimisticUpdate((store, { id }) =>
    patchIdeas(store, personId, (ideas) => ideas.filter((i) => i._id !== id)),
  );
  const { claim, unclaim, setBought } = useIdeaClaim(idea);
  const destinations = moveDestinations(dates, idea.importantDateId);
  return [
    {
      actions: [
        ...(idea.givenBy === null ? [{ label: "Lo regalo yo", icon: Gift, onSelect: claim }] : []),
        ...(idea.joinParts !== null ? [{ label: "Me apunto", icon: Plus, onSelect: claim }] : []),
        ...(idea.givenBy === "me" && !idea.bought && canBuyIdea(idea)
          ? [{ label: "Ya lo he comprado", icon: ShoppingBag, onSelect: () => setBought(true) }]
          : []),
        { label: "Ya se lo he regalado", icon: Check, onSelect: () => onGive({ kind: "idea", idea }) },
      ],
    },
    {
      heading: "Mover a otra ocasión",
      actions: destinations.map((dest) => ({
        label: dest.kind === "none" ? "Sin ocasión" : dest.event.label,
        hint: dest.kind === "event" ? formatEventDate(dest.event) : undefined,
        onSelect: async () => {
          try {
            await move({ id: idea._id, importantDateId: dest.kind === "none" ? null : dest.event._id });
            toast.success(`Idea movida a ${dest.kind === "none" ? "«Sin ocasión»" : dest.event.label}`);
          } catch (err) {
            toast.error(userErrorMessage(err, "No se pudo mover la idea"));
          }
        },
      })),
    },
    {
      actions: [
        ...(idea.bought
          ? [
              {
                label: idea.otherGivers.length > 0 ? "Aún no está comprado" : "Aún no lo he comprado",
                icon: Undo2,
                onSelect: () => setBought(false),
              },
            ]
          : []),
        ...(idea.givenBy === "me"
          ? [{ label: "Quitar tu marca", icon: X, destructive: true, onSelect: unclaim }]
          : []),
        ...(idea.bought
          ? []
          : [
              {
                label: "Quitar idea",
                icon: Trash2,
                destructive: true,
                onSelect: async () => {
                  try {
                    await remove({ id: idea._id });
                  } catch {
                    toast.error("No se pudo quitar la idea");
                  }
                },
              },
            ]),
      ],
    },
  ];
}

/** Algo de su lista que marcaste, con lo que hace falta para sus acciones. */
export type ClaimedItem = {
  title: string;
  claimId: Id<"listClaims">;
  occasionId: Id<"importantDates"> | null;
  occasionLabel: string | null;
  bought: boolean;
  /** El del regalo entero; lo que pones tú sale de dividirlo entre `parts`. */
  priceCents: number | null;
  parts: number | null;
};

/** Lo mismo desde un elemento de la lista; el precio, el tuyo si lo cambiaste. */
export const claimedItem = (item: SharedItem & { claimId: Id<"listClaims"> }): ClaimedItem => ({
  title: item.title,
  claimId: item.claimId,
  occasionId: item.occasionId,
  occasionLabel: item.occasionLabel,
  bought: item.bought,
  priceCents: item.myPriceCents ?? item.priceCents,
  parts: item.parts,
});

export const giveClaim = (item: ClaimedItem): GiveTarget => ({
  kind: "claim",
  claimId: item.claimId,
  title: item.title,
  occasionLabel: item.occasionLabel,
  priceCents: item.priceCents === null ? null : shareCents(item.priceCents, item.parts),
});

/**
 * El «⋯» de algo de su lista que has marcado: decir que ya lo has comprado,
 * pasarlo al historial, decir
 * para qué fecha lo guardas (así sube a «Lo que tienes pensado») o quitar tu
 * marca. Ella no ve nada de esto.
 */
export function useClaimMenu(
  item: ClaimedItem,
  dates: ImportantDate[],
  onGive: (target: GiveTarget) => void,
): MenuGroup[] {
  const setOccasion = useMutation(api.lists.setClaimOccasion);
  const unclaim = useMutation(api.lists.unclaim);
  const setBought = useClaimBought();
  const choose = async (importantDateId: Id<"importantDates"> | null) => {
    try {
      await setOccasion({ claimId: item.claimId, importantDateId });
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudo guardar"));
    }
  };
  const options = moveDestinations(dates, item.occasionId ?? undefined);
  return [
    {
      actions: [
        ...(item.bought
          ? []
          : [{ label: "Ya lo he comprado", icon: ShoppingBag, onSelect: () => setBought(item.claimId, true) }]),
        { label: "Ya se lo he regalado", icon: Check, onSelect: () => onGive(giveClaim(item)) },
      ],
    },
    {
      heading: "Para qué ocasión",
      actions: options.map((dest) => ({
        label: dest.kind === "none" ? "Sin ocasión" : dest.event.label,
        hint: dest.kind === "event" ? formatEventDate(dest.event) : undefined,
        onSelect: () => choose(dest.kind === "none" ? null : dest.event._id),
      })),
    },
    {
      actions: [
        ...(item.bought
          ? [{ label: "Aún no lo he comprado", icon: Undo2, onSelect: () => setBought(item.claimId, false) }]
          : []),
        {
          label: "Quitar tu marca",
          icon: X,
          destructive: true,
          onSelect: async () => {
            try {
              await unclaim({ claimId: item.claimId });
            } catch (err) {
              toast.error(userErrorMessage(err, "No se pudo quitar la marca"));
            }
          },
        },
      ],
    },
  ];
}
