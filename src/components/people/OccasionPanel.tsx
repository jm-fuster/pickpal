"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Gift, History, PencilLine, Plus, Trash2 } from "lucide-react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { ListItemLink } from "@/components/lista/ListItemLink";
import { AddRowButton } from "@/components/layout/AddRowButton";
import { Count } from "@/components/layout/Count";
import { useFlip } from "@/components/layout/useFlip";
import { useIndicator, useSwapIn } from "@/components/layout/useIndicator";
import { ActionMenu } from "@/components/people/ActionMenu";
import { OwnIdeaForm } from "@/components/people/OwnIdeaForm";
import { EditImportantDateInline, ImportantDateForm } from "@/components/people/OccasionForms";
import { ClaimSheet, IdeaSheet } from "@/components/people/IdeaSheet";
import {
  claimedItem,
  GiverPill,
  ideaOriginKind,
  ideaPrice,
  ideaVisual,
  itemVisual,
  OriginLabel,
  useClaimMenu,
  useIdeaMenu,
  VisualBox,
  type GiveTarget,
  type ImportantDate,
  type SavedIdea,
  type SharedItem,
} from "@/components/people/ideaParts";
import { formatOccurrence } from "@/lib/dates";
import { userErrorMessage } from "@/lib/errors";
import { formatBudget, occasionWhen, URGENT_DAYS } from "@/lib/nextOccasion";
import { lastGiftFor, type OccasionChip } from "@/lib/occasions";
import { formatApproxPrice } from "@/lib/price";
import { byOriginThenNewest, formatEventDate } from "@/lib/savedIdeaGroups";
import type { StoreId } from "@/lib/stores";
import { cn } from "@/lib/utils";

type Chip = OccasionChip<ImportantDate>;
type HistoryEntry = { giftName: string; occasionLabel: string; year?: number; _creationTime: number };

/**
 * La pestaña «Regalos» va por ocasiones, una cada vez (12-dic-2026,
 * docs/design-system.md · «Ficha: una ocasión cada vez»). Arriba, un chip por
 * ocasión y «+ Ocasión», que abre el formulario: las ocasiones se crean y se
 * editan aquí, donde se usan, y no en «Sobre {nombre}». Debajo, la elegida:
 * cuándo es, lo que le regalaste la última vez, «Buscar ideas» y todo lo que
 * tienes pensado para ella, venga de donde venga (lo que marcaste de su lista,
 * tus ideas y las sugerencias guardadas, en ese orden). Editar y quitar la
 * ocasión, en su «⋯».
 *
 * Sin ninguna ocasión en la ficha no hay chips: «Ideas para {nombre}», con
 * «Añadir una ocasión» como acción principal (sin evento la IA no sugiere,
 * decidido el 14-oct-2026) y lo que tengas apuntado sin ocasión.
 */
export function OccasionPanel({
  personId,
  personName,
  personAvatarUrl,
  dates,
  chips,
  selected,
  onSelect,
  creating,
  onCreatingChange,
  savedIdeas,
  myItems,
  giftHistory,
  favoriteStores,
  favoriteBrands,
  onGive,
  stampedId,
  onRemoveOccasion,
}: {
  personId: Id<"people">;
  personName: string;
  personAvatarUrl?: string;
  dates: ImportantDate[];
  chips: Chip[];
  selected: Chip | null;
  onSelect: (key: Chip["key"]) => void;
  creating: boolean;
  onCreatingChange: (open: boolean) => void;
  savedIdeas: SavedIdea[];
  /** Lo que has marcado de sus listas y aún no has regalado. */
  myItems: SharedItem[];
  giftHistory: HistoryEntry[];
  favoriteStores: StoreId[];
  favoriteBrands: string[];
  onGive: (target: GiveTarget) => void;
  /** La idea (o la marca de su lista) que acaba de pasar al historial. */
  stampedId?: string | null;
  onRemoveOccasion: (date: ImportantDate) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  // La tesela abierta en su hoja. Se busca entre todas, no solo las de esta
  // ocasión: al moverla a otra, la hoja sigue abierta con la ocasión nueva.
  const [sheet, setSheet] = useState<{ kind: "idea" | "claim"; id: string; open: boolean } | null>(null);
  const sheetIdea = sheet?.kind === "idea" ? savedIdeas.find((s) => s._id === sheet.id) : undefined;
  const sheetItem = sheet?.kind === "claim" ? myItems.find((i) => i._id === sheet.id) : undefined;
  const onSheetOpenChange = (open: boolean) => setSheet((cur) => (cur ? { ...cur, open } : null));
  const knownDate = (id?: Id<"importantDates"> | null) => id != null && dates.some((d) => d._id === id);

  // Sin ninguna ocasión que enseñar (ni por delante ni pasada con algo
  // apuntado), no hay chips: «Ideas para {nombre}» con «Añadir una ocasión» y
  // lo que tengas sin ocasión.
  const noOccasions = chips.every((c) => c.kind === "none");
  const inSelected = (occasionId?: Id<"importantDates"> | null) =>
    noOccasions || selected?.kind === "none" ? !knownDate(occasionId) : occasionId === selected?.key;

  const items = myItems.filter((i) => inSelected(i.occasionId));
  // Lo que vas a regalar tú, primero; después, de más a menos seguro.
  const ideas = savedIdeas
    .filter((s) => inSelected(s.importantDateId))
    .sort((a, b) => Number(b.givenBy === "me") - Number(a.givenBy === "me") || byOriginThenNewest(a, b));
  const count = items.length + ideas.length;

  const event = selected && selected.kind !== "none" ? selected.event : null;
  const upcoming = selected?.kind === "event" ? selected : null;
  const urgent = upcoming !== null && upcoming.days <= URGENT_DAYS;
  const canAdd = noOccasions || selected?.kind !== "past";
  const budget = event ? formatBudget(event.budgetMin, event.budgetMax) : null;
  const lastGift = event ? lastGiftFor(event.label, giftHistory) : null;

  const title = noOccasions ? `Ideas para ${personName}` : event ? event.label : "Sin ocasión";
  const select = (key: Chip["key"]) => {
    setAdding(false);
    setEditing(false);
    onSelect(key);
  };

  // El relleno del chip elegido (y el del carril) viaja al nuevo, y lo de la
  // ocasión entra con un fundido en vez de saltar.
  const layout = `${selected?.key}|${chips.map((c) => `${c.key}:${c.count}`).join()}`;
  const { ref: chipsRef, mark: chipsMark } = useIndicator<HTMLDivElement>({ active: '[aria-pressed="true"]', shape: "fill" }, layout);
  const { ref: railRef, mark: railMark } = useIndicator<HTMLDivElement>({ active: '[aria-pressed="true"]', shape: "fill" }, layout);
  const body = useSwapIn<HTMLDivElement>(selected?.key);
  // Quitar, mover o apuntar una idea: las demás teselas se deslizan a su sitio
  // (useFlip). Las acciones viven en menús y hojas, que React hace burbujear
  // hasta aquí aunque se pinten fuera, así que se mide en cualquier clic menos
  // al cambiar de ocasión: ahí cambia todo y entra con su fundido.
  const { ref: tilesRef, capture: captureTiles } = useFlip<HTMLUListElement>();
  // El sello: se mide al caer, y cuando la tesela sale las demás se deslizan.
  useEffect(() => {
    if (stampedId) captureTiles();
  }, [stampedId, captureTiles]);
  const onClickCapture = (e: React.MouseEvent) => {
    if (!(e.target as Element).closest?.('[aria-label="Ocasiones"]')) captureTiles();
  };

  const chipName = (chip: Chip) => (chip.kind === "none" ? "Sin ocasión" : chip.event.label);
  const chipWhen = (chip: Chip) =>
    chip.kind === "none" ? null : chip.kind === "past" ? "Ya pasó" : formatEventDate(chip.event);

  return (
    <div className="@container space-y-4" onClickCapture={onClickCapture}>
      {/* Chips hasta que la columna mide 42rem; desde ahí, el carril de dentro
          de la tarjeta (docs/design-system.md · «Ocasiones en un carril»). */}
      {!noOccasions && (
        <div ref={chipsRef} role="group" aria-label="Ocasiones" className="group/chips relative flex flex-wrap gap-2 @2xl:hidden">
          <span
            ref={chipsMark}
            aria-hidden
            className={cn(MARK, "rounded-full bg-primary")}
          />
          {chips.map((chip) => {
            const on = chip.key === selected?.key;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={on}
                onClick={() => select(chip.key)}
                className={cn(
                  "relative inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm press pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1",
                  on
                    ? "border-primary bg-primary text-primary-foreground group-data-[ink=on]/chips:border-transparent group-data-[ink=on]/chips:bg-transparent"
                    : "border-input bg-card hover:bg-muted active:bg-muted",
                )}
              >
                <span className="font-medium">{chipName(chip)}</span>
                {chipWhen(chip) && (
                  <span className={on ? "text-primary-foreground/80" : "text-muted-foreground"}>{chipWhen(chip)}</span>
                )}
                {chip.count > 0 && (
                  <Count inverted={on} className="ml-0">
                    {chip.count}
                  </Count>
                )}
              </button>
            );
          })}
          <button
            type="button"
            aria-expanded={creating}
            onClick={() => onCreatingChange(!creating)}
            className={cn(
              "relative inline-flex h-9 items-center gap-1 rounded-full border px-3.5 text-sm font-medium press pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1",
              creating ? "border-primary bg-primary text-primary-foreground" : "border-dashed border-input hover:bg-muted active:bg-muted",
            )}
          >
            <Plus className="size-4" aria-hidden />
            Ocasión
          </button>
        </div>
      )}

      {creating && (
        <ImportantDateForm
          personId={personId}
          open
          onOpenChange={onCreatingChange}
          onCreated={(id) => select(id)}
        />
      )}

      <section
        aria-labelledby="ocasion-titulo"
        className={cn(
          "overflow-hidden rounded-2xl border shadow-sm",
          urgent ? "border-primary/60 bg-primary/5" : "border-border/60 bg-card",
          !noOccasions && "@2xl:grid @2xl:grid-cols-[13rem_minmax(0,1fr)]",
        )}
      >
        {/* El carril: las ocasiones dentro de su tarjeta, para que se vea que
            solo cambian esto y no «Sobre {nombre}», que va al lado. */}
        {!noOccasions && (
          <div
            ref={railRef}
            role="group"
            aria-label="Ocasiones"
            className="group/rail relative hidden flex-col gap-0.5 border-r border-border/60 p-2.5 @2xl:flex"
          >
            <span ref={railMark} aria-hidden className={cn(MARK, "rounded-xl bg-muted")} />
            {chips.map((chip) => {
              const on = chip.key === selected?.key;
              const when = chipWhen(chip);
              return (
                <button
                  key={chip.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => select(chip.key)}
                  className={cn(
                    "relative flex min-h-11 w-full items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm press press-soft",
                    on ? "bg-muted text-foreground group-data-[ink=on]/rail:bg-transparent" : "text-muted-foreground hover:bg-muted/50 active:bg-muted/50 hover:text-foreground",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{chipName(chip)}</span>
                    {when && <span className="block text-xs text-muted-foreground">{when}</span>}
                  </span>
                  {chip.count > 0 && <Count className="ml-0 mt-0.5 shrink-0">{chip.count}</Count>}
                </button>
              );
            })}
            <button
              type="button"
              aria-expanded={creating}
              onClick={() => onCreatingChange(!creating)}
              className={cn(
                "mt-2 flex min-h-11 w-full items-center gap-1.5 rounded-xl border px-3 text-sm font-medium press press-soft",
                creating ? "border-primary bg-primary text-primary-foreground" : "border-dashed border-input hover:bg-muted/50 active:bg-muted/50",
              )}
            >
              <Plus className="size-4" aria-hidden />
              Ocasión
            </button>
          </div>
        )}

        {/* Contenedor propio: la rejilla de ideas se mide sin el carril. */}
        <div ref={body} className="@container min-w-0 space-y-5 p-5 sm:p-6">
          {editing && event ? (
            <EditImportantDateInline date={event} onClose={() => setEditing(false)} />
          ) : (
            <div className="space-y-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h2
                    id="ocasion-titulo"
                    className={cn("min-w-0 leading-tight font-semibold", urgent ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl")}
                  >
                    {title}
                  </h2>
                  {event && (
                    <ActionMenu
                      label={`Más acciones para ${event.label}`}
                      className="-mr-2 shrink-0"
                      groups={[
                        {
                          actions: [
                            { label: "Editar ocasión", icon: PencilLine, onSelect: () => setEditing(true) },
                            { label: "Quitar ocasión", icon: Trash2, destructive: true, onSelect: () => onRemoveOccasion(event) },
                          ],
                        },
                      ]}
                    />
                  )}
                </div>
                {upcoming && (
                  <p className="text-sm text-muted-foreground sm:text-base">
                    {/* «Mañana, 10 de septiembre · 40 – 80 €»: el cuándo y el día son una frase; el punto solo separa el dinero. */}
                    <span className={cn(urgent && "font-medium text-foreground")}>{occasionWhen(upcoming.days)}</span>
                    {", "}
                    {formatOccurrence(upcoming.event.month, upcoming.event.day, upcoming.days)}
                    {budget && ` · ${budget}`}
                  </p>
                )}
                {selected?.kind === "past" && (
                  <p className="text-sm text-muted-foreground">
                    Ya pasó, {formatEventDate(selected.event)}
                    {budget && ` · ${budget}`}
                  </p>
                )}
                {lastGift && (
                  <p className="flex items-center gap-1.5 pt-0.5 text-sm text-muted-foreground">
                    <History className="size-3.5 shrink-0" aria-hidden />
                    <span className="min-w-0">
                      {event!.label}
                      {lastGift.year ? ` ${lastGift.year}` : ""}: {lastGift.giftName}
                    </span>
                  </p>
                )}
              </div>
              {upcoming && (
                <Link
                  href={`/seres-queridos/${personId}/gifts?from=person&occasion=${encodeURIComponent(upcoming.event.label)}`}
                  className={cn(buttonVariants(), "w-full sm:w-auto")}
                >
                  <Gift className="size-4" aria-hidden />
                  Buscar ideas
                </Link>
              )}
              {noOccasions && !creating && (
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => onCreatingChange(true)}>
                    <Plus className="size-4" aria-hidden />
                    Añadir una ocasión
                  </Button>
                  {!adding && (
                    <Button variant="outline" onClick={() => setAdding(true)}>
                      <Plus className="size-4" aria-hidden />
                      Apuntar una idea
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          {adding && (
            <OwnIdeaForm
              personId={personId}
              dates={dates}
              defaultDateId={selected?.kind === "event" ? selected.event._id : undefined}
              onDone={() => setAdding(false)}
            />
          )}

          {/* Sin nada pensado, solo la fila para apuntar: un título encima de un
              botón no dice nada que el botón no diga. */}
          {count === 0 && canAdd && !noOccasions && !adding && (
            <AddRowButton onClick={() => setAdding(true)}>Apuntar una idea</AddRowButton>
          )}

          {count > 0 && (
            <div className="space-y-3">
              {/* Con «Sin ocasión» o sin ocasiones, el título ya lo dice. */}
              {event && <p className="text-sm font-medium">Lo que tienes pensado</p>}
              {/* Rejilla también en el móvil: con una sola ocasión a la vista sobra
                  sitio en vertical, y un carrusel bajo los chips eran dos cosas
                  que se deslizaban de lado. */}
              <ul ref={tilesRef} className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-4">
                {items.map((item) => (
                  <li key={item._id} data-flip={item._id} className={cn(stampedId && stampedId === item.claimId && GIVEN_OUT)}>
                    <ItemTile
                      item={item}
                      personName={personName}
                      personAvatarUrl={personAvatarUrl}
                      dates={dates}
                      onGive={onGive}
                      stamped={Boolean(stampedId) && stampedId === item.claimId}
                      onOpen={() => setSheet({ kind: "claim", id: item._id, open: true })}
                    />
                  </li>
                ))}
                {ideas.map((idea) => (
                  <li key={idea._id} data-flip={idea._id} className={cn(stampedId === idea._id && GIVEN_OUT)}>
                    <IdeaTile
                      idea={idea}
                      dates={dates}
                      onGive={onGive}
                      stamped={stampedId === idea._id}
                      onOpen={() => setSheet({ kind: "idea", id: idea._id, open: true })}
                    />
                  </li>
                ))}
                {canAdd && !adding && !noOccasions && (
                  <li data-flip="add">
                    <button
                      type="button"
                      onClick={() => setAdding(true)}
                      className="flex h-full min-h-36 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-input/50 p-4 text-center text-muted-foreground press press-soft hover:border-input hover:bg-muted/40 active:bg-muted/40 hover:text-foreground @2xl:min-h-48"
                    >
                      <Plus className="size-5" aria-hidden />
                      <span className="text-sm font-medium text-foreground">Apuntar una idea</span>
                    </button>
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      </section>

      {sheetIdea && (
        <IdeaSheet
          idea={sheetIdea}
          open={sheet?.open ?? false}
          onOpenChange={onSheetOpenChange}
          dates={dates}
          favoriteStores={favoriteStores}
          favoriteBrands={favoriteBrands}
          onGive={onGive}
        />
      )}
      {sheetItem?.claimId && (
        <ClaimSheet
          item={{ ...sheetItem, claimId: sheetItem.claimId }}
          personName={personName}
          personAvatarUrl={personAvatarUrl}
          open={sheet?.open ?? false}
          onOpenChange={onSheetOpenChange}
          dates={dates}
          favoriteStores={favoriteStores}
          onGive={onGive}
        />
      )}
    </div>
  );
}

/** La tesela sellada se apaga y deja el hueco (el servidor la quita después). */
const GIVEN_OUT = "motion-safe:animate-given-out";

/**
 * El sello de «Ya se lo he regalado»: cae sobre la foto de la tesela cuando el
 * regalo ya está en el historial. Es el único gesto de la app que celebra
 * algo, porque cierra el ciclo: de la idea al regalo dado.
 */
function GivenSeal() {
  return (
    <span className="pointer-events-none absolute inset-0 grid place-items-center">
      <span className="-rotate-8 rounded-md border-2 border-current bg-card/85 px-2 py-1 text-xs font-semibold tracking-widest text-brand-secondary uppercase motion-safe:animate-seal">
        Regalado
      </span>
    </span>
  );
}

/** La marca que viaja entre chips (useIndicator): la coloca el hook. */
const MARK =
  "pointer-events-none absolute top-0 left-0 opacity-0 motion-safe:transition-[transform,width,height] motion-safe:duration-(--dur-move) motion-safe:ease-(--ease-paper)";

const TILE = "flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card";
/** Las teselas que abren su hoja: toda la superficie responde al ratón. */
const TILE_OPENS = cn(TILE, "relative press-card hover:border-input hover:bg-muted/30 has-[[data-press]:active]:border-input has-[[data-press]:active]:bg-muted/50");
/** Lo que vas a regalar tú lleva el borde en terracota, a juego con su marca. */
const TILE_MINE = "border-brand-secondary/50";
/** Y en verde cuando ya está comprado, como su marca. */
const TILE_BOUGHT = "border-brand/50";

function TileHead({ origin, menu }: { origin: React.ReactNode; menu: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      {origin}
      {menu}
    </div>
  );
}

/**
 * Lo que marcaste de su lista, en la rejilla: foto con su cara, «Lo pidió»,
 * título y precio. Como la de una idea, toda la tesela abre su hoja (nota,
 * enlace, tiendas, «Ya se lo he regalado»). Si lo cambió después de que lo
 * marcaras, una línea lo dice; el «Entendido» está en la hoja.
 */
function ItemTile({
  item,
  personName,
  personAvatarUrl,
  dates,
  onGive,
  stamped,
  onOpen,
}: {
  item: SharedItem;
  personName: string;
  personAvatarUrl?: string;
  dates: ImportantDate[];
  onGive: (target: GiveTarget) => void;
  stamped: boolean;
  onOpen: () => void;
}) {
  const groups = useClaimMenu(
    claimedItem({ ...item, claimId: item.claimId! }),
    dates,
    onGive,
  );
  return (
    <article className={cn(TILE_OPENS, item.bought ? TILE_BOUGHT : TILE_MINE)} aria-label={item.title}>
      {/* Su cara sobre la foto: lo que pidió se distingue sin leer. La etiqueta
          lo dice en texto, así que el avatar es decorativo. */}
      <div className="relative">
        <VisualBox visual={itemVisual(item)} className="h-24 w-full @2xl:h-28" />
        <GiverPill givenBy="me" bought={item.bought} className="absolute top-2 left-2" />
        {stamped && <GivenSeal />}
        <Avatar aria-hidden className="absolute bottom-2 left-2 size-7 ring-2 ring-card">
          {personAvatarUrl ? <AvatarImage src={personAvatarUrl} alt="" /> : null}
          <AvatarFallback className="text-[10px] font-medium">{personName.slice(0, 2).toUpperCase()}</AvatarFallback>
        </Avatar>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3 pt-2">
        <TileHead
          origin={<OriginLabel origin="list" />}
          menu={<ActionMenu label={`Más acciones para ${item.title}`} groups={groups} className="relative z-10" />}
        />
        <TileTitle title={item.title} onOpen={onOpen} />
        {(item.myPriceCents ?? item.priceCents) !== null && (
          <p className="text-sm text-muted-foreground">{formatApproxPrice((item.myPriceCents ?? item.priceCents)!)}</p>
        )}
        {item.editedSinceMark && (
          <p className="mt-auto pt-1 text-xs text-brand-secondary">{personName} lo ha cambiado</p>
        )}
      </div>
    </article>
  );
}

/**
 * El título de una tesela que se abre: es el botón, y su `after:` cubre la
 * tesela entera (con el anillo de foco). El recorte va en el span: un botón
 * no se deja recortar por líneas.
 */
function TileTitle({ title, onOpen }: { title: string; onOpen: () => void }) {
  return (
    <h3 className="font-sans text-base leading-snug font-medium">
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        data-press
        className="block w-full text-left outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
      >
        <span className="line-clamp-2">{title}</span>
      </button>
    </h3>
  );
}

/**
 * Una idea en la rejilla: foto, de dónde viene, título y precio, nada más.
 * Toda la tesela abre la hoja con lo demás (tiendas, descripción, «Ya se lo
 * he regalado»): con las tiendas a la vista eran hasta doce botones por
 * tarjeta. El «⋯» queda por encima del botón del título.
 */
function IdeaTile({
  idea,
  dates,
  onGive,
  stamped,
  onOpen,
}: {
  idea: SavedIdea;
  dates: ImportantDate[];
  onGive: (target: GiveTarget) => void;
  stamped: boolean;
  onOpen: () => void;
}) {
  const groups = useIdeaMenu(idea, dates, onGive);
  const price = ideaPrice(idea);
  return (
    <article className={cn(TILE_OPENS, idea.givenBy === "me" && (idea.bought ? TILE_BOUGHT : TILE_MINE))} aria-label={idea.title}>
      <div className="relative">
        <VisualBox visual={ideaVisual(idea)} className="h-24 w-full @2xl:h-28" />
        <GiverPill givenBy={idea.givenBy} giverName={idea.giverName} bought={idea.bought} className="absolute top-2 left-2" />
        {stamped && <GivenSeal />}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3 pt-2">
        <TileHead
          origin={<OriginLabel origin={ideaOriginKind(idea)} />}
          menu={<ActionMenu label={`Más acciones para ${idea.title}`} groups={groups} className="relative z-10" />}
        />
        <TileTitle title={idea.title} onOpen={onOpen} />
        {price && <p className="text-sm text-muted-foreground">{price}</p>}
      </div>
    </article>
  );
}
