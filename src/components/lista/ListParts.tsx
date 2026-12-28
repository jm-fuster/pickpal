"use client";

import { useState, type ReactNode } from "react";
import { ArrowUpRight, ExternalLink, Heart, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useMediaQuery } from "@/components/layout/useMediaQuery";
import type { MenuAction, MenuGroup } from "@/components/people/ActionMenu";
import { VisualBox, type Visual } from "@/components/people/ideaParts";
import { linkHostname } from "@/lib/links";
import { formatApproxPrice } from "@/lib/price";
import { STORE_ICONS, storeIdForUrl } from "@/lib/stores";
import { cn } from "@/lib/utils";

// Las piezas de las dos caras de una lista: la de quien la escribe
// (OwnerListView) y la de quien la lee en su ficha (SharedListSection).
// «Escaparate y libreta» (2-nov-2026, docs/design-system.md): lo que más
// ilusión le haría va en tarjetas grandes que se deslizan, el resto en filas
// con una baldosa y una sola acción, y todo lo demás vive en la hoja que se
// abre al tocar una cosa.

type MetaSource = { priceCents: number | null; url?: string | null };

/**
 * «unos 25 €» y la tienda, con su logo si es una de las conocidas: lo que cabe
 * bajo el título, sin enlaces (el enlace está en la hoja). El logo distingue
 * cosas que comparten baldosa, y separa precio y tienda sin un punto medio.
 */
export function ItemMeta({ item }: { item: MetaSource }) {
  const host = item.url ? linkHostname(item.url) : null;
  const store = item.url ? storeIdForUrl(item.url) : null;
  if (item.priceCents === null && !host) return null;
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-2 align-bottom">
      {item.priceCents !== null && <span className="shrink-0">{formatApproxPrice(item.priceCents)}</span>}
      {host && (
        <span className="inline-flex min-w-0 items-center gap-1">
          {store && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={STORE_ICONS[store]} alt="" aria-hidden className="size-3.5 shrink-0 rounded-sm bg-white object-contain p-px" />
          )}
          <span className="truncate">{host}</span>
        </span>
      )}
    </span>
  );
}

/**
 * Una fila de la lista: baldosa, título y una línea, y a la derecha su única
 * acción. Tocar el resto de la fila abre la hoja.
 */
export function ItemRow({
  id,
  flipKey,
  highlighted,
  visual,
  title,
  sub,
  badge,
  action,
  dimmed,
  favorite,
  onOpen,
  children,
}: {
  /** Para llevar la vista a lo que se acaba de apuntar. */
  id?: string;
  /** `data-flip` de useFlip: la fila se desliza cuando cambia de sitio. */
  flipKey?: string;
  /** Recién apuntado: se tiñe un momento. */
  highlighted?: boolean;
  visual: Visual;
  title: string;
  sub?: ReactNode;
  badge?: ReactNode;
  action?: ReactNode;
  dimmed?: boolean;
  /** Lo que más ilusión le haría: un corazón en la esquina de la foto. */
  favorite?: boolean;
  /** Sin él la fila no abre nada (lo que ya no está en su lista no tiene hoja). */
  onOpen?: () => void;
  /** Lo que va debajo de la fila: el aviso «lo ha cambiado», un botón. */
  children?: ReactNode;
}) {
  const body = (
    <>
      <span className="relative shrink-0">
        <VisualBox visual={visual} className={cn("size-11 rounded-lg", dimmed && "opacity-60")} iconSize="size-5" />
        {favorite && (
          <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-card shadow-sm ring-1 ring-border/60">
            <Heart className="size-3 fill-current text-brand-secondary" aria-hidden />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm leading-snug font-medium", dimmed && "text-muted-foreground")}>
          {title}
          {favorite && <span className="sr-only">, favorito</span>}
          {badge && <span className="ml-2 inline-block align-middle">{badge}</span>}
        </span>
        {sub && <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{sub}</span>}
      </span>
    </>
  );
  const bodyClass = "flex min-w-0 flex-1 items-center gap-3 rounded-lg py-1 text-left";
  return (
    <li id={id} data-flip={flipKey} className={cn("-mx-2 rounded-lg px-2 py-1.5 transition-[background-color] duration-700", highlighted && "bg-secondary/10")}>
      <div className="flex items-center gap-3">
        {onOpen ? (
          <button type="button" onClick={onOpen} aria-haspopup="dialog" className={cn(bodyClass, "-mx-1.5 px-1.5 -outline-offset-2 press hover:bg-muted/50 active:bg-muted/50")}>
            {body}
          </button>
        ) : (
          <div className={bodyClass}>{body}</div>
        )}
        {action}
      </div>
      {children && <div className="mt-1.5 pl-14">{children}</div>}
    </li>
  );
}

/**
 * El corazón de quien escribe la lista: pasa una cosa a «Lo que más ilusión»
 * o la saca. Es su única acción en la fila; lo demás está en la hoja.
 */
export function FavoriteToggle({
  on,
  label,
  hint,
  onClick,
  overlay,
}: {
  on: boolean;
  /**
   * Qué es, no qué hace, y no cambia: «Lo que más ilusión te haría:
   * Regadera». Si cambiaba con el estado además de `aria-pressed`, el lector
   * de pantalla lo decía dos veces («Sacar de…, pulsado»).
   */
  label: string;
  /** Lo que hace al pulsarlo, para el tooltip: «Pasar a lo que más ilusión te haría». */
  hint: string;
  /** Sin promesa, es que no se ha hecho (el tope lleno) y el corazón no cambia. */
  onClick: () => Promise<unknown> | void;
  /** Sobre la imagen de una tarjeta: lleva fondo para que se lea encima. */
  overlay?: boolean;
}) {
  // Responde al toque sin esperar al servidor: se llena (y se estampa) o se
  // vacía al momento. Cuando contesta, manda lo suyo, y si falla, vuelve.
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [stamping, setStamping] = useState(false);
  const shown = optimistic ?? on;
  const press = () => {
    const done = onClick();
    if (!done) return;
    setOptimistic(!shown);
    setStamping(!shown);
    void done.finally(() => setOptimistic(null));
  };
  return (
    <button
      type="button"
      onClick={press}
      aria-pressed={shown}
      aria-label={label}
      title={hint}
      className={cn(
        "relative grid size-8 shrink-0 place-items-center rounded-full press [--press-scale:0.9] pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5",
        overlay ? "bg-card/90 hover:bg-card active:bg-card" : "hover:bg-muted active:bg-muted",
      )}
    >
      <Heart
        className={cn(
          "size-4.5",
          shown ? "fill-current text-brand-secondary" : "text-subtle-foreground",
          stamping && "motion-safe:animate-stamp",
        )}
        aria-hidden
        onAnimationEnd={() => setStamping(false)}
      />
    </button>
  );
}

/**
 * El marco de la hoja de una cosa: en escritorio (48rem o más) entra por la
 * derecha, `max-w-md` y `p-5`; en el móvil sube desde abajo con su asa. La
 * X va siempre arriba a la derecha, sobre la foto. La usan la hoja de una
 * cosa de una lista y la de una tesela de la ficha (IdeaSheet), para que
 * tocar cualquier regalo abra lo mismo (12-dic-2026).
 */
export function DetailSheetFrame({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const wide = useMediaQuery("(min-width: 48rem)");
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
        {children}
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

/**
 * La hoja que se abre al tocar una cosa: su imagen grande, el título, el
 * precio y lo que haya debajo (nota, acciones, enlaces).
 */
export function ItemSheet({
  open,
  onOpenChange,
  visual,
  title,
  meta,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visual: Visual;
  title: string;
  meta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <DetailSheetFrame open={open} onOpenChange={onOpenChange}>
      <div className="relative shrink-0">
        <VisualBox visual={visual} className="h-40 w-full rounded-xl" iconSize="size-12" />
        {visual.kind === "photo" && visual.stock && (
          <span className="absolute bottom-2 left-2 rounded-full bg-background/90 px-2 py-0.5 text-xs text-muted-foreground">
            Foto de ejemplo
          </span>
        )}
      </div>
      <div className="mt-4 space-y-1">
        <SheetTitle className="text-xl leading-tight font-semibold">{title}</SheetTitle>
        {meta && <SheetDescription>{meta}</SheetDescription>}
      </div>
      <div className="mt-4 space-y-4">{children}</div>
    </DetailSheetFrame>
  );
}


const SHEET_ROW =
  "flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm press press-soft hover:bg-muted active:bg-muted disabled:pointer-events-none disabled:opacity-50";

/** «Abrir en amazon.es»: el enlace de la cosa, con el logo si es una tienda conocida. */
export function SheetLinkRow({ url }: { url: string }) {
  const host = linkHostname(url);
  if (!host) return null;
  const store = storeIdForUrl(url);
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow" className={SHEET_ROW}>
      {store ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={STORE_ICONS[store]} alt="" aria-hidden className="size-4 shrink-0 rounded-sm bg-white object-contain p-px" />
      ) : (
        <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <span className="min-w-0 flex-1 truncate">Abrir en {host}</span>
      <ArrowUpRight className="size-4 shrink-0 text-subtle-foreground" aria-hidden />
      <span className="sr-only">(abre en una pestaña nueva)</span>
    </a>
  );
}

/**
 * Las acciones de un `⋯` pintadas como filas de la hoja: los mismos grupos que
 * ActionMenu, así una acción no cambia de nombre según dónde se abra. Cada
 * acción cierra la hoja al acabar.
 */
export function SheetActions({ groups, onDone }: { groups: MenuGroup[]; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const visible = groups.filter((g) => g.actions.length > 0);
  const run = async (action: MenuAction) => {
    setBusy(true);
    try {
      await action.onSelect();
      onDone();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col">
      {visible.map((group, gi) => (
        <div key={gi} role="group" aria-label={group.heading} className={cn("flex flex-col", gi > 0 && "mt-1 border-t border-border/60 pt-1")}>
          {group.heading && <p className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{group.heading}</p>}
          {group.actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                type="button"
                disabled={busy || action.disabled}
                onClick={() => run(action)}
                className={cn(
                  SHEET_ROW,
                  action.destructive &&
                    "text-destructive hover:text-destructive-foreground active:text-destructive-foreground",
                )}
              >
                {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : <span aria-hidden className="size-4 shrink-0" />}
                <span className="min-w-0 flex-1">{action.label}</span>
                {action.hint && <span className="shrink-0 text-muted-foreground">{action.hint}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
