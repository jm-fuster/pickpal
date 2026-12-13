import type { HTMLAttributes, ReactNode } from "react";
import type { VariantProps } from "class-variance-authority";
import { Check, Ellipsis, Gift, Lightbulb, NotebookPen, Plus, type LucideIcon } from "lucide-react";
import { Count } from "@/components/layout/Count";
import { badgeVariants } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button-variants";
import type { BeatProps } from "@/components/landing/motion";
import { PERSON, type TileSpec } from "@/components/landing/sample";
import { giftImageFor } from "@/lib/giftImages";
import { listItemImageKey, listItemPhoto } from "@/lib/listItemImage";
import { cn } from "@/lib/utils";

// Piezas de las réplicas de la landing. Copian las clases de los componentes
// reales sin importarlos: aquellos son de cliente y llevan datos y acciones;
// estos son spans y párrafos quietos dentro de un MockFrame inerte. Si cambia
// el original, se cambia aquí (lista de sincronía en docs/design-system.md).

/**
 * `ui/avatar` con su dibujo (`AvatarImage`), sin su `"use client"`. Decorativo:
 * va dentro de un MockFrame, que ya nombra a la persona en su aria-label.
 */
export function PersonAvatar({ src, className }: { src: string; className?: string }) {
  return (
    <span
      className={cn(
        "relative flex shrink-0 rounded-full after:absolute after:inset-0 after:rounded-full after:border after:border-border after:mix-blend-darken dark:after:mix-blend-lighten",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" width={80} height={80} className="aspect-square size-full rounded-full object-cover" />
    </span>
  );
}

/**
 * El título de un bloque de la ficha («Gustos», «Historial de regalos»): el
 * `h2` de la app, en la letra de los titulares. Aquí un párrafo, porque dentro
 * de una réplica no hay títulos. Hasta el 2-nov-2026 iba en versalitas.
 */
export function SectionTitle({ children }: { children: ReactNode }) {
  return <p className="font-heading text-base font-semibold">{children}</p>;
}

/** Fila de lectura de la ficha, etiqueta y valor. Las props sueltas llevan el compás. */
export function ViewRow({
  label,
  children,
  className,
  ...rest
}: { label: string; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "-mx-2 grid grid-cols-[6rem_minmax(0,1fr)] items-start gap-x-3 rounded-md px-2 py-1.5 text-sm",
        className,
      )}
      {...rest}
    >
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}

/** La línea de lo que falta por apuntar («Faltan sus marcas.»). */
export function MissingLine({ children }: { children: ReactNode }) {
  return <p className="-mx-2 px-2 py-1 text-xs text-muted-foreground">{children}</p>;
}

type ButtonLook = VariantProps<typeof buttonVariants>;

/** Un botón que solo se ve: un span con las clases de `buttonVariants`. */
export function FakeButton({
  variant = "default",
  size = "default",
  className,
  children,
  ...rest
}: {
  variant?: ButtonLook["variant"];
  size?: ButtonLook["size"];
  className?: string;
  children: ReactNode;
} & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn(buttonVariants({ variant, size }), className)} {...rest}>
      {children}
    </span>
  );
}

/** El ⋯ o el lápiz de una fila: icono de 14 px en una caja de 28. */
export function FakeIconButton({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="inline-flex size-7 items-center justify-center rounded-[min(var(--radius-md),12px)] text-muted-foreground">
      <Icon className="size-3.5" />
    </span>
  );
}

/** Una etiqueta de la ficha (`Badge` secundario). Las props sueltas llevan el compás. */
export function TagChip({ className, children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn(badgeVariants({ variant: "secondary" }), className)} {...rest}>
      {children}
    </span>
  );
}

/**
 * Apila sus hijos en una sola celda: mide lo que el más ancho, así que cambiar
 * de etiqueta a mitad de escena no mueve nada de alrededor.
 */
export function StackCell({ className, children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn("inline-grid [&>*]:col-start-1 [&>*]:row-start-1", className)} {...rest}>
      {children}
    </span>
  );
}

/**
 * Una foto de ejemplo en su hueco: el `FadeImg` de la app sin el fundido, que
 * es de cliente. `className` va en el hueco (medidas, radio) y la imagen lo
 * llena. Decorativa siempre: quien la lleva ya dice en texto qué es. `eager`
 * solo en el hero; las demás esperan a acercarse a la pantalla.
 */
export function Photo({ src, className, eager = false }: { src: string; className?: string; eager?: boolean }) {
  return (
    <span className={cn("block overflow-hidden bg-muted/40", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" loading={eager ? "eager" : "lazy"} decoding="async" className="size-full object-cover" />
    </span>
  );
}

/**
 * La foto o el icono de algo de una lista, como `itemVisual`: la foto de
 * ejemplo si el título nombra el objeto y, si no, el icono de su categoría.
 */
export function ItemVisual({
  title,
  className,
  iconSize = "size-6",
  eager,
}: {
  title: string;
  className?: string;
  iconSize?: string;
  eager?: boolean;
}) {
  const stock = listItemPhoto(title);
  if (stock) return <Photo src={stock} className={className} eager={eager} />;
  const v = giftImageFor(listItemImageKey(title));
  return (
    <span className={cn("flex items-center justify-center", v.container, className)}>
      <v.icon className={cn(iconSize, v.iconClass)} strokeWidth={1.5} />
    </span>
  );
}

// Como `OriginLabel` de ideaParts.tsx, en el tamaño de la tesela compacta.
function TileOrigin({ kind }: { kind: TileSpec["kind"] }) {
  if (kind === "list") return <span className="truncate text-2xs font-medium text-brand">Lo pidió</span>;
  const own = kind === "own";
  const Icon = own ? NotebookPen : Lightbulb;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-0.5 text-2xs font-medium", own ? "text-foreground" : "text-muted-foreground")}>
      <Icon className="size-2.5 shrink-0" aria-hidden />
      <span className="truncate">{own ? "Tu idea" : "Sugerencia"}</span>
    </span>
  );
}

// Como `itemVisual` e `ideaVisual` de ideaParts.tsx: lo de su lista y lo
// sugerido llevan foto; lo tuyo, sin foto, la libreta en terracota.
function TileVisual({ spec, className, eager }: { spec: TileSpec; className: string; eager?: boolean }) {
  if (spec.kind === "suggested") return <Photo src={spec.photo} className={className} eager={eager} />;
  if (spec.kind === "list") return <ItemVisual title={spec.title} className={className} eager={eager} />;
  return (
    <span className={cn("flex items-center justify-center bg-secondary/15", className)}>
      <NotebookPen className="size-6 text-brand-secondary" strokeWidth={1.5} />
    </span>
  );
}

/**
 * El sello de «Ya se lo he regalado» (`GivenSeal` de OccasionPanel): cae
 * sobre la foto. Va dentro de la tesela, así que se apaga con ella.
 */
function Seal({ stamp }: { stamp: BeatProps }) {
  return (
    <span className="absolute inset-0 grid place-items-center">
      <span
        className="-rotate-8 rounded-md border-2 border-current bg-card/85 px-2 py-1 text-xs font-semibold tracking-widest text-brand-secondary uppercase"
        {...stamp}
      >
        Regalado
      </span>
    </span>
  );
}

/**
 * Lo que tienes pensado. Desvío asumido del `TILE` de OccasionPanel: la foto
 * mide 80 px y no 96 hasta que la tarjeta pasa de 42rem, y el texto va un paso
 * más pequeño, para que en el hero quepan dos filas sin que la réplica se coma
 * la pantalla. Lo de su lista lleva, como en la app, la marca «Lo regalas tú»
 * (`GiverPill`), su avatar y el borde en terracota. `stamp` es el compás del
 * sello «Regalado».
 */
export function CompactTile({
  spec,
  stamp,
  eager,
  className,
  ...rest
}: { spec: TileSpec; stamp?: BeatProps; eager?: boolean; className?: string } & HTMLAttributes<HTMLDivElement>) {
  const mine = spec.kind === "list";
  return (
    <div
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-xl border bg-card",
        mine ? "border-brand-secondary/50" : "border-border/60",
        className,
      )}
      {...rest}
    >
      <div className="relative">
        <TileVisual spec={spec} className="h-20 w-full @2xl:h-24" eager={eager} />
        {mine && (
          <>
            <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-brand-secondary px-1.5 py-0.5 text-2xs font-medium text-primary-foreground dark:text-secondary-foreground">
              <Check className="size-2.5 shrink-0" />
              Lo regalas tú
            </span>
            <PersonAvatar src={PERSON.avatar} className="absolute bottom-1.5 left-1.5 size-6 ring-2 ring-card" />
          </>
        )}
        {stamp && <Seal stamp={stamp} />}
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-2.5 pt-2">
        <div className="flex items-center justify-between gap-1">
          <TileOrigin kind={spec.kind} />
          <Ellipsis className="size-3.5 shrink-0 text-muted-foreground" />
        </div>
        <p className="line-clamp-2 font-sans text-sm leading-snug font-medium">{spec.title}</p>
        <p className="text-xs text-muted-foreground">{spec.price}</p>
      </div>
    </div>
  );
}

/** La casilla punteada del final de la rejilla, «Apuntar una idea». */
export function AddTile({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex h-full min-h-28 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-input/50 p-3 text-center text-muted-foreground",
        className,
      )}
      {...rest}
    >
      <Plus className="size-4" />
      <span className="text-xs font-medium text-foreground">Apuntar una idea</span>
    </div>
  );
}

/**
 * Los chips de ocasión de encima de la tarjeta: el de la ocasión abierta, con
 * cuántas cosas tienes pensadas, y «+ Ocasión». Sin la fecha («24 sep») que
 * lleva el chip real, como el resto de la landing.
 */
export function OccasionChips({ label, count }: { label: string; count: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-2">
      <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-primary bg-primary px-3.5 text-sm text-primary-foreground">
        <span className="font-medium">{label}</span>
        <Count inverted className="ml-0">
          {count}
        </Count>
      </span>
      <span className="inline-flex h-9 items-center gap-1 rounded-full border border-dashed border-input px-3.5 text-sm font-medium">
        <Plus className="size-4" />
        Ocasión
      </span>
    </div>
  );
}

/**
 * OccasionPanel en su estado urgente, con la tarjeta como la deja la app desde
 * el 12-dic-2026: título con su «⋯», la línea de cuándo, «Buscar ideas» debajo
 * y la rejilla de dos columnas (tres desde 42rem) que acaba en «Apuntar una
 * idea». El tinte va en una capa aparte encima de la neutra para poder
 * fundirlo (`urgentBeat`); sin compás, la capa urgente es el fotograma final.
 * Nunca un h2: dentro de una réplica no hay títulos.
 */
export function OccasionCard({
  title,
  meta,
  urgentBeat,
  titleBeat,
  children,
}: {
  title: string;
  meta: ReactNode;
  urgentBeat?: BeatProps;
  titleBeat?: BeatProps;
  children: ReactNode;
}) {
  return (
    <div className="relative @container rounded-2xl p-5 shadow-sm">
      <div className="absolute inset-0 rounded-2xl border border-border/60 bg-card" />
      <div
        className="absolute inset-0 rounded-2xl border border-primary/60 bg-[color-mix(in_oklab,var(--primary)_5%,var(--background))]"
        {...urgentBeat}
      />
      <div className="relative space-y-4">
        <div className="min-w-0 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <p className="origin-bottom-left font-heading text-2xl leading-tight font-semibold" {...titleBeat}>
              {title}
            </p>
            <FakeIconButton icon={Ellipsis} />
          </div>
          <p className="text-sm text-muted-foreground">{meta}</p>
        </div>
        {/* Desvío asumido: en la app es el botón primario. Aquí va en
            outline para que el único verde lleno de la página sea el
            «Empezar gratis» de verdad: en el móvil quedaban dos barras
            verdes iguales, una debajo de otra, y solo una funcionaba. */}
        <FakeButton variant="outline" className="w-full sm:w-auto">
          <Gift className="size-4" />
          Buscar ideas
        </FakeButton>
        <div className="space-y-3">
          <p className="text-sm font-medium">Lo que tienes pensado</p>
          <div className="grid grid-cols-2 gap-2.5 @2xl:grid-cols-3">{children}</div>
        </div>
      </div>
    </div>
  );
}
