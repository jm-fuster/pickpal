"use client";

import { useRef, useState, type ReactNode } from "react";
import { Check, Gift, PencilLine, Plus, ShoppingBag, Users } from "lucide-react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { DetailSheetFrame } from "@/components/lista/ListParts";
import { ListItemLink } from "@/components/lista/ListItemLink";
import { EditedNotice, OtherStores } from "@/components/lista/PersonListSection";
import { ActionMenu, type MenuGroup } from "@/components/people/ActionMenu";
import {
  canBuyIdea,
  claimedItem,
  giveClaim,
  IdeaStores,
  ideaCents,
  ideaOriginKind,
  ideaPrice,
  ideaRange,
  ideaVisual,
  isOwnIdea,
  itemVisual,
  joinLabel,
  OriginLabel,
  useClaimBought,
  useClaimMenu,
  useClaimParts,
  useIdeaClaim,
  useIdeaMenu,
  VisualBox,
  type GiveTarget,
  type ImportantDate,
  type SavedIdea,
  type SharedItem,
  type Visual,
} from "@/components/people/ideaParts";
import { SplitPrice } from "@/components/people/SplitPrice";
import { buyerLine, giversLine } from "@/lib/givers";
import { linkHostname } from "@/lib/links";
import { userErrorMessage } from "@/lib/errors";
import { formatApproxPrice, parsePriceInput, priceInputValue } from "@/lib/price";
import { STORE_ICONS, storeIdForUrl, type StoreId } from "@/lib/stores";
import { cn } from "@/lib/utils";

/**
 * El precio de lo que vas a regalar, que se cambia tocándolo: un botón con el
 * lápiz que pasa a un campo en euros. Se guarda con Enter o al salir; Escape
 * lo deja como estaba. Con `clearable`, vaciarlo vuelve al precio de antes
 * (el que puso la dueña de la lista); si no, vaciarlo no cambia nada.
 */
function PriceEditor({
  text,
  cents,
  onSave,
  clearable = false,
}: {
  text: string | null;
  cents: number | null;
  onSave: (cents: number | null) => Promise<unknown>;
  clearable?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);
  const busy = useRef(false);

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setValue(priceInputValue(cents));
          setInvalid(false);
          setEditing(true);
        }}
        className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-base press hover:bg-muted active:bg-muted pointer-coarse:min-h-11"
      >
        {text ?? <span className="text-muted-foreground">Añadir precio</span>}
        <PencilLine className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="sr-only">(cambiar)</span>
      </button>
    );
  }

  const commit = async () => {
    if (busy.current) return;
    const parsed = parsePriceInput(value);
    if (parsed === "invalid") {
      setInvalid(true);
      return;
    }
    if (parsed !== cents && (parsed !== null || clearable)) {
      busy.current = true;
      try {
        await onSave(parsed);
      } catch (err) {
        toast.error(userErrorMessage(err, "No se pudo guardar el precio"));
        return;
      } finally {
        busy.current = false;
      }
    }
    setEditing(false);
  };

  return (
    <div className="space-y-1">
      <div className="relative w-36">
        <Input
          autoFocus
          inputMode="decimal"
          aria-label="Precio en euros"
          aria-invalid={invalid || undefined}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setInvalid(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void commit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setEditing(false);
            }
          }}
          onBlur={() => void commit()}
          className="pr-8"
        />
        <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
          €
        </span>
      </div>
      {invalid && <p className="text-xs text-destructive">Escribe solo el número, como 40 o 39,99.</p>}
    </div>
  );
}

/** «Lo regalas tú» o «Comprado», bajo el precio de lo que has marcado. */
function MineLine({ bought }: { bought: boolean }) {
  const Icon = bought ? ShoppingBag : Check;
  return (
    <p
      role="status"
      className={cn("flex items-center gap-1.5 text-sm font-medium", bought ? "text-brand" : "text-brand-secondary")}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {bought ? "Comprado" : "Lo regalas tú"}
    </p>
  );
}

/** Quién la regala y, si la regaláis varios, quién la ha comprado. */
function GiftLines({ idea }: { idea: SavedIdea }) {
  const line = giversLine(idea);
  if (line === null) return null;
  if (idea.givenBy === "other") return <p className="text-sm text-muted-foreground">{line}</p>;
  if (idea.otherGivers.length === 0) return <MineLine bought={idea.bought} />;
  return (
    <div role="status" className="space-y-1 text-sm font-medium">
      <p className="flex items-start gap-1.5 text-brand-secondary">
        <Users className="mt-0.5 size-4 shrink-0" aria-hidden />
        {line}
      </p>
      {idea.bought && (
        <p className="flex items-start gap-1.5 text-brand">
          <ShoppingBag className="mt-0.5 size-4 shrink-0" aria-hidden />
          {buyerLine(idea)}
        </p>
      )}
    </div>
  );
}

/**
 * «Ya lo he comprado», en el sitio donde estaba «Lo regalo yo». El segundo
 * toque de un doble toque no cuenta: si no, marcarlo deprisa lo daría también
 * por comprado.
 */
function BuyButton({ onBuy }: { onBuy: () => unknown }) {
  return (
    <Button
      size="lg"
      className="w-full"
      onClick={(e) => {
        if (e.detail < 2) void onBuy();
      }}
    >
      <ShoppingBag aria-hidden />
      Ya lo he comprado
    </Button>
  );
}

/**
 * La hoja de una tesela de «Lo que tienes pensado»: la foto grande, de dónde
 * viene y para qué ocasión con su «⋯», el título y el precio, quién lo regala
 * y debajo lo de cada tipo. Acaba en el paso que toca (`nextAction`: «Lo regalo
 * yo» y después «Ya lo he comprado») y siempre en «Ya se lo he regalado», que
 * pasa a ser el botón principal cuando ya está comprado. El marco es el de la hoja de una cosa de
 * una lista (DetailSheetFrame).
 */
function DetailSheet({
  open,
  onOpenChange,
  visual,
  photoOverlay,
  origin,
  menu,
  title,
  price,
  status,
  nextAction,
  bought = false,
  description,
  onGive,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visual: Visual;
  photoOverlay?: ReactNode;
  origin: ReactNode;
  menu: { label: string; groups: MenuGroup[] };
  title: string;
  price: ReactNode;
  status?: ReactNode;
  nextAction?: ReactNode;
  bought?: boolean;
  description?: string;
  onGive: () => void;
  children?: ReactNode;
}) {
  return (
    <DetailSheetFrame open={open} onOpenChange={onOpenChange}>
      <div className="relative shrink-0">
        <VisualBox visual={visual} className="h-40 w-full rounded-xl" iconSize="size-12" />
        {photoOverlay}
      </div>
      <div className="mt-4 flex min-h-8 items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">{origin}</p>
        <ActionMenu label={menu.label} groups={menu.groups} />
      </div>
      <SheetTitle className="mt-1 text-xl leading-tight font-semibold">{title}</SheetTitle>
      {price && <div className="mt-1 text-base">{price}</div>}
      {status && <div className="mt-2">{status}</div>}
      {description ? (
        <SheetDescription className="mt-3 whitespace-pre-line">{description}</SheetDescription>
      ) : (
        <SheetDescription className="sr-only">{title}</SheetDescription>
      )}
      <div className="mt-5 space-y-3">
        {children}
        {nextAction}
        <Button
          variant={bought ? "default" : "outline"}
          size="lg"
          className="w-full"
          onClick={() => {
            onOpenChange(false);
            onGive();
          }}
        >
          <Check aria-hidden />
          Ya se lo he regalado
        </Button>
      </div>
    </DetailSheetFrame>
  );
}

function OccasionOf({ label }: { label?: string | null }) {
  return label ? <span className="truncate">· {label}</span> : null;
}

/**
 * Una idea, sugerida o tuya: la descripción entera, el enlace que pegaste y
 * dónde comprarla (la tienda de su marca y las de búsqueda con su nombre).
 * En el «⋯», mover y quitar.
 */
export function IdeaSheet({
  idea,
  open,
  onOpenChange,
  dates,
  favoriteStores,
  favoriteBrands,
  onGive,
}: {
  idea: SavedIdea;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dates: ImportantDate[];
  favoriteStores: StoreId[];
  favoriteBrands: string[];
  onGive: (target: GiveTarget) => void;
}) {
  // «Lo regalo yo» y «Ya se lo he regalado» ya son los botones de abajo: en
  // el «⋯» de la hoja sobrarían.
  const groups = useIdeaMenu(idea, dates, onGive).slice(1);
  const { claim, setBought, setParts } = useIdeaClaim(idea);
  const setPrice = useMutation(api.savedIdeas.setPrice);
  const occasion = dates.find((d) => d._id === idea.importantDateId)?.label;
  const price = ideaPrice(idea);
  // El campo empieza con el precio si es uno solo; con una horquilla, vacío.
  const cents = ideaCents(idea);
  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      visual={ideaVisual(idea)}
      origin={
        <>
          <OriginLabel origin={ideaOriginKind(idea)} />
          <OccasionOf label={occasion} />
        </>
      }
      menu={{ label: `Más acciones para ${idea.title}`, groups }}
      title={idea.title}
      price={
        idea.givenBy === "me" ? (
          <SplitPrice price={ideaRange(idea)} approx={isOwnIdea(idea)} parts={idea.parts} min={idea.otherGivers.length + 1} onParts={setParts}>
            <PriceEditor
              text={price}
              cents={cents}
              onSave={(c) => setPrice({ id: idea._id, priceCents: c! })}
            />
          </SplitPrice>
        ) : (
          price
        )
      }
      status={idea.givenBy !== null && <GiftLines idea={idea} />}
      nextAction={
        idea.givenBy === null ? (
          <Button size="lg" className="w-full" onClick={() => void claim()}>
            <Gift aria-hidden />
            Lo regalo yo
          </Button>
        ) : idea.joinParts !== null ? (
          <Button size="lg" className="w-full" onClick={() => void claim()}>
            <Plus aria-hidden />
            {joinLabel(idea)}
          </Button>
        ) : idea.givenBy === "me" && !idea.bought && canBuyIdea(idea) ? (
          <BuyButton onBuy={() => setBought(true)} />
        ) : null
      }
      bought={idea.bought}
      description={idea.description || undefined}
      onGive={() => onGive({ kind: "idea", idea })}
    >
      {isOwnIdea(idea) && idea.url && <ListItemLink url={idea.url} className="touch-target text-sm" />}
      <IdeaStores idea={idea} favoriteStores={favoriteStores} favoriteBrands={favoriteBrands} />
    </DetailSheet>
  );
}

/**
 * Algo de su lista que marcaste: su nota, el aviso si lo cambió después, su
 * enlace a todo el ancho y «Buscar en otras tiendas». En el «⋯», para qué
 * ocasión y quitar tu marca. Su cara sobre la foto, como en la tesela.
 */
export function ClaimSheet({
  item,
  personName,
  personAvatarUrl,
  open,
  onOpenChange,
  dates,
  favoriteStores,
  onGive,
}: {
  item: SharedItem & { claimId: NonNullable<SharedItem["claimId"]> };
  personName: string;
  personAvatarUrl?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dates: ImportantDate[];
  favoriteStores: StoreId[];
  onGive: (target: GiveTarget) => void;
}) {
  const claim = claimedItem(item);
  const setBought = useClaimBought();
  const setParts = useClaimParts();
  const groups = useClaimMenu(claim, dates, onGive).slice(1);
  const visual = itemVisual(item);
  const setPrice = useMutation(api.lists.setClaimPrice);
  const cents = claim.priceCents;
  const host = item.url ? linkHostname(item.url) : null;
  const store = item.url ? storeIdForUrl(item.url) : null;
  return (
    <DetailSheet
      open={open}
      onOpenChange={onOpenChange}
      visual={visual}
      photoOverlay={
        <>
          <Avatar aria-hidden className="absolute bottom-2.5 left-2.5 size-9 ring-2 ring-popover">
            {personAvatarUrl ? <AvatarImage src={personAvatarUrl} alt="" /> : null}
            <AvatarFallback className="text-xs font-medium">{personName.slice(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
          {visual.kind === "photo" && visual.stock && (
            <span className="absolute right-2.5 bottom-2.5 rounded-full bg-background/90 px-2 py-0.5 text-xs text-muted-foreground">
              Foto de ejemplo
            </span>
          )}
        </>
      }
      origin={
        <>
          <OriginLabel origin="list" />
          <OccasionOf label={item.occasionLabel} />
        </>
      }
      menu={{ label: `Más acciones para ${item.title}`, groups }}
      title={item.title}
      price={
        <SplitPrice
          price={cents !== null ? { minCents: cents, maxCents: cents } : null}
          approx
          parts={item.parts}
          onParts={(parts) => setParts(item.claimId, parts)}
        >
          <PriceEditor
            text={cents !== null ? formatApproxPrice(cents) : null}
            cents={cents}
            clearable
            onSave={(c) => setPrice({ claimId: item.claimId, priceCents: c })}
          />
        </SplitPrice>
      }
      status={<MineLine bought={item.bought} />}
      nextAction={item.bought ? null : <BuyButton onBuy={() => setBought(item.claimId, true)} />}
      bought={item.bought}
      description={item.note || undefined}
      onGive={() => onGive(giveClaim(claim))}
    >
      {item.editedSinceMark && <EditedNotice name={personName} claimId={item.claimId} />}
      {item.url && host && (
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full min-w-0")}
        >
          {store && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={STORE_ICONS[store]} alt="" aria-hidden className="size-4 shrink-0 rounded-sm bg-white object-contain p-px" />
          )}
          <span className="truncate">Abrir en {host}</span>
          <span className="sr-only">(abre en una pestaña nueva)</span>
        </a>
      )}
      <OtherStores title={item.title} url={item.url} favoriteStores={favoriteStores} />
    </DetailSheet>
  );
}
