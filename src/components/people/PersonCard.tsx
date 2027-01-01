import type { ReactNode } from "react";
import Link from "next/link";
import { Bookmark, Check, Gift, Plus, ShoppingBag } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card, CardContent } from "@/components/ui/card";
import { nextDatePhrase } from "@/lib/dates";
import type { OccasionGift } from "@/lib/myGifts";
import { URGENT_DAYS } from "@/lib/nextOccasion";
import { NEW_OCCASION, OCCASION_PARAM, relationshipLabel } from "@/lib/options";
import { cn } from "@/lib/utils";
import type { Doc, Id } from "../../../convex/_generated/dataModel";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

// El nombre se estira sobre toda la tarjeta: así la fila entera es su enlace
// sin anidar controles.
const STRETCHED =
  "max-w-full truncate text-base font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring";

/** La fecha más cercana de la persona, ya calculada por la página. */
export type NextDate = {
  dateId: Id<"importantDates">;
  label: string;
  days: number;
  month: number;
  day: number;
};

/**
 * Una persona en «Seres queridos» (12-dic-2026): la fila de la lista única que
 * sustituye a la Agenda y a la rejilla de fichas. Nombre y relación arriba, su
 * próxima fecha debajo y, a la derecha, en qué punto estás con su regalo (13-dic-2026):
 * «Decidido» si ya lo tienes, «3 ideas» si guardaste alguna para esa
 * ocasión (abre la ficha en ella) o, si la fecha está cerca (`showIdeas`), el
 * botón de ideas. Sin fechas, «Añadir ocasión» va en la línea
 * de la fecha y no a la derecha: así no le quita sitio a un nombre largo. Toda la fila abre la ficha: el enlace del nombre se estira sobre la
 * tarjeta con `after:inset-0`, y el botón va por encima (`z-10`) para no anidar
 * un control dentro de otro.
 *
 * Desde xl la ficha se abre al lado de la lista: la fila de la persona
 * abierta lleva `isSelected` (anillo y `aria-current`), y tocarla otra vez
 * cierra la ficha (enlaza a la lista).
 *
 * Ver docs/design-system.md · «Seres queridos: una sola lista».
 */
export function PersonCard({
  person,
  currentUserId,
  next,
  showIdeas = false,
  gift = null,
  ideas = 0,
  actionsReady = true,
  isSelected = false,
  trailing,
}: {
  person: Doc<"people">;
  // Cuando no coincide con clerkUserId, la ficha te la ha compartido otra
  // persona (convex/personShares.ts) — se marca para que no parezca tuya.
  currentUserId?: string | null;
  /** `null` si no tiene ninguna fecha por delante. */
  next: NextDate | null;
  /** La próxima fecha entra en la ventana de ideas: sale el botón. */
  showIdeas?: boolean;
  /**
   * Ya tienes algo marcado con «Lo regalo yo» para su próxima fecha: en vez
   * del botón de ideas, «Decidido», o «Comprado» si ya no te falta nada por
   * comprar. Dice que hay regalo, nunca cuál.
   */
  gift?: OccasionGift | null;
  /** Ideas guardadas para su próxima fecha: sale «N ideas» en vez del botón de ideas. */
  ideas?: number;
  /**
   * Ya se sabe si está decidido y cuántas ideas tiene. Hasta entonces no sale
   * nada a la derecha: pintar «Regalar» y cambiarlo al llegar la cifra salta.
   */
  actionsReady?: boolean;
  /** Su ficha es la que está abierta al lado (solo pasa desde xl): tocarla la cierra. */
  isSelected?: boolean;
  /** En vez de cómo va su regalo: «Mostrar», en las fichas ocultas. */
  trailing?: ReactNode;
}) {
  const isShared = currentUserId != null && person.clerkUserId !== currentUserId;
  // Con la fecha a una semana o menos, la fila se marca; una oculta, nunca.
  const urgent = trailing === undefined && next !== null && next.days <= URGENT_DAYS;
  // «Cumpleaños, en 12 días»: la parte del cuándo no se parte en dos líneas,
  // así en un móvil estrecho el salto cae en la coma.
  const when = next ? nextDatePhrase(next.label, next.days, next.month, next.day).slice(next.label.length + 2) : "";

  return (
    // `ring` y no `border`: es el contorno que pinta `Card`. `py-0` quita el
    // relleno vertical propio de `Card`, que se sumaba al `p-4` del contenido y
    // dejaba filas de 112 px; con 80 caben más personas sin deslizar.
    <Card
      className={cn(
        "relative h-full py-0 shadow-sm press-card hover:bg-muted/40 has-[[data-press]:active]:bg-muted/70",
        urgent && "ring-primary/60",
        isSelected && "ring-2 ring-primary",
      )}
    >
      <CardContent className="flex flex-wrap items-center gap-3 p-4 sm:gap-4">
        <Avatar className="size-12">
          {person.avatarUrl ? <AvatarImage src={person.avatarUrl} alt="" /> : null}
          <AvatarFallback>{initials(person.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          {/* Si no caben en una línea, la relación baja antes de que el nombre se corte. */}
          <p className="flex flex-wrap items-baseline gap-x-2">
            <Link
              href={isSelected ? "/seres-queridos" : `/seres-queridos/${person._id}`}
              aria-current={isSelected ? "page" : undefined}
              data-press
              className={STRETCHED}
            >
              {person.name}
            </Link>
            <span className="text-sm text-muted-foreground">{relationshipLabel(person.relationship)}</span>
            {isShared && (
              <Badge variant="outline" className="shrink-0">
                Compartida
              </Badge>
            )}
          </p>
          {next ? (
            <p className="text-sm">
              {next.label}, <span className="whitespace-nowrap">{when}</span>
            </p>
          ) : (
            <Link
              href={`/seres-queridos/${person._id}?${OCCASION_PARAM}=${NEW_OCCASION}`}
              className={cn(buttonVariants({ variant: "outline", size: "xs" }), "relative z-10 mt-1 text-[0.8rem]")}
            >
              <Plus aria-hidden />
              Añadir ocasión
              <span className="sr-only"> para {person.name}</span>
            </Link>
          )}
        </div>

        {/* Al generador de su próxima fecha; desde xl se abre al lado de la
            lista, como la ficha. Sin aria-label: el nombre accesible es el
            texto que se ve en cada ancho, como pide WCAG 2.5.3. */}
        {trailing !== undefined ? trailing : !actionsReady || !next ? null : gift ? (
          <span
            className={cn(
              "flex shrink-0 items-center gap-1 text-sm font-medium",
              gift === "bought" ? "text-brand" : "text-brand-secondary",
            )}
          >
            {gift === "bought" ? <ShoppingBag className="size-4" aria-hidden /> : <Check className="size-4" aria-hidden />}
            {gift === "bought" ? "Comprado" : "Decidido"}
          </span>
        ) : ideas > 0 ? (
          <Link
            href={`/seres-queridos/${person._id}?${OCCASION_PARAM}=${next.dateId}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "z-10 shrink-0")}
          >
            <Bookmark className="size-4" aria-hidden />
            {/* En el móvil, solo la cifra: así no corta nombres largos. El
                nombre accesible sigue siendo «3 ideas para Marta». */}
            {ideas}
            <span className="max-sm:sr-only"> {ideas === 1 ? "idea" : "ideas"}</span>
            <span className="sr-only"> para {person.name}</span>
          </Link>
        ) : showIdeas && (
          <Link
            href={`/seres-queridos/${person._id}/gifts?occasion=${encodeURIComponent(next.label)}`}
            className={cn(buttonVariants({ size: "sm" }), "z-10 shrink-0")}
          >
            <Gift className="size-4" aria-hidden />
            <span className="sm:hidden">Regalar</span>
            <span className="hidden sm:inline">Ideas de regalo</span>
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
