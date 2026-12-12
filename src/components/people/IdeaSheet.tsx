"use client";

import { Gift, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { ListItemLink } from "@/components/lista/ListItemLink";
import { useMediaQuery } from "@/components/layout/useMediaQuery";
import { ActionMenu } from "@/components/people/ActionMenu";
import {
  IdeaStores,
  ideaOriginKind,
  ideaPrice,
  ideaVisual,
  isOwnIdea,
  OriginLabel,
  useIdeaMenu,
  VisualBox,
  type GiveTarget,
  type ImportantDate,
  type SavedIdea,
} from "@/components/people/ideaParts";
import type { StoreId } from "@/lib/stores";
import { cn } from "@/lib/utils";

/**
 * La idea entera, al tocar su tesela: la foto grande, de dónde viene y para
 * qué ocasión, el título, el precio, la descripción completa, dónde comprarla
 * y «Ya se lo he regalado». En escritorio entra por la derecha; en el móvil
 * sube desde abajo, como la hoja de «Mi lista». Mover y quitar siguen en el
 * «⋯», el mismo de la tesela.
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
  const wide = useMediaQuery("(min-width: 48rem)");
  // «Ya se lo he regalado» ya es el botón de abajo: en el «⋯» de la hoja sobraría.
  const groups = useIdeaMenu(idea, dates, onGive).slice(1);
  const price = ideaPrice(idea);
  const occasion = dates.find((d) => d._id === idea.importantDateId)?.label;
  const own = isOwnIdea(idea);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={wide ? "right" : "bottom"}
        showCloseButton={false}
        className={cn(
          "gap-0 overflow-y-auto",
          wide
            ? "w-full p-5 data-[side=right]:sm:max-w-md"
            : "mx-auto max-h-[90dvh] w-full max-w-lg rounded-t-2xl px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]",
        )}
      >
        {!wide && <div aria-hidden className="mx-auto mb-3 h-1 w-9 shrink-0 rounded-full bg-input/50" />}
        <VisualBox visual={ideaVisual(idea)} className="h-40 w-full shrink-0 rounded-xl" iconSize="size-12" />
        <div className="mt-4 flex min-h-8 items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <OriginLabel origin={ideaOriginKind(idea)} />
            {occasion && <span className="truncate">· {occasion}</span>}
          </p>
          <ActionMenu label={`Más acciones para ${idea.title}`} groups={groups} />
        </div>
        <SheetTitle className="mt-1 font-heading text-xl leading-tight font-semibold">{idea.title}</SheetTitle>
        {price && <p className="mt-1 text-base">{price}</p>}
        {idea.description ? (
          <SheetDescription className="mt-3 whitespace-pre-line">{idea.description}</SheetDescription>
        ) : (
          <SheetDescription className="sr-only">Idea de regalo</SheetDescription>
        )}
        {own && idea.url && <ListItemLink url={idea.url} className="touch-target mt-3 self-start text-sm" />}
        <div className="mt-5 space-y-3">
          <IdeaStores idea={idea} favoriteStores={favoriteStores} favoriteBrands={favoriteBrands} />
          <Button
            variant="outline"
            size="lg"
            className="w-full"
            onClick={() => {
              onOpenChange(false);
              onGive({ kind: "idea", idea });
            }}
          >
            <Gift aria-hidden />
            Ya se lo he regalado
          </Button>
        </div>
        <SheetClose
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className={cn("absolute bg-background/80 hover:bg-background", wide ? "top-7 right-7" : "top-2 right-2")}
              aria-label="Cerrar"
            />
          }
        >
          <X aria-hidden />
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}
