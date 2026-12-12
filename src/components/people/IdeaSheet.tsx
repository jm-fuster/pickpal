"use client";

import type { ReactNode } from "react";
import { Gift } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { DetailSheetFrame } from "@/components/lista/ListParts";
import { ListItemLink } from "@/components/lista/ListItemLink";
import { EditedNotice, OtherStores } from "@/components/lista/PersonListSection";
import { ActionMenu, type MenuGroup } from "@/components/people/ActionMenu";
import {
  IdeaStores,
  ideaOriginKind,
  ideaPrice,
  ideaVisual,
  isOwnIdea,
  itemVisual,
  OriginLabel,
  useClaimMenu,
  useIdeaMenu,
  VisualBox,
  type GiveTarget,
  type ImportantDate,
  type SavedIdea,
  type SharedItem,
  type Visual,
} from "@/components/people/ideaParts";
import { linkHostname } from "@/lib/links";
import { formatApproxPrice } from "@/lib/price";
import { STORE_ICONS, storeIdForUrl, type StoreId } from "@/lib/stores";
import { cn } from "@/lib/utils";

/**
 * La hoja de una tesela de «Lo que tienes pensado»: la foto grande, de dónde
 * viene y para qué ocasión con su «⋯», el título y el precio, y debajo lo de
 * cada tipo. Acaba siempre en «Ya se lo he regalado». El marco es el de la
 * hoja de una cosa de una lista (DetailSheetFrame).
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
  price: string | null;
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
      {price && <p className="mt-1 text-base">{price}</p>}
      {description ? (
        <SheetDescription className="mt-3 whitespace-pre-line">{description}</SheetDescription>
      ) : (
        <SheetDescription className="sr-only">{title}</SheetDescription>
      )}
      <div className="mt-5 space-y-3">
        {children}
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() => {
            onOpenChange(false);
            onGive();
          }}
        >
          <Gift aria-hidden />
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
  // «Ya se lo he regalado» ya es el botón de abajo: en el «⋯» de la hoja sobraría.
  const groups = useIdeaMenu(idea, dates, onGive).slice(1);
  const occasion = dates.find((d) => d._id === idea.importantDateId)?.label;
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
      price={ideaPrice(idea)}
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
  const claim = { title: item.title, claimId: item.claimId, occasionId: item.occasionId, occasionLabel: item.occasionLabel };
  const groups = useClaimMenu(claim, dates, onGive).slice(1);
  const visual = itemVisual(item);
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
      price={item.priceCents !== null ? formatApproxPrice(item.priceCents) : null}
      description={item.note || undefined}
      onGive={() =>
        onGive({ kind: "claim", claimId: item.claimId, title: item.title, occasionLabel: item.occasionLabel })
      }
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
