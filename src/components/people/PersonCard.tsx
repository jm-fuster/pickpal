import Link from "next/link";
import { Gift } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card, CardContent } from "@/components/ui/card";
import { nextDatePhrase } from "@/lib/dates";
import { URGENT_DAYS } from "@/lib/nextOccasion";
import { relationshipLabel } from "@/lib/options";
import { cn } from "@/lib/utils";
import type { Doc, Id } from "../../../convex/_generated/dataModel";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

// El nombre se estira sobre toda la tarjeta: así la fila entera es su enlace
// (o, desde xl, su botón) sin anidar controles.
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
 * próxima fecha debajo y, si esa fecha está cerca (`showIdeas`), el botón de
 * ideas. Toda la fila abre la ficha: el enlace del nombre se estira sobre la
 * tarjeta con `after:inset-0`, y el botón va por encima (`z-10`) para no anidar
 * un control dentro de otro.
 *
 * Desde xl, con `onSelect`, la fila no navega: elige a la persona y el panel
 * de ideas de al lado, que está siempre abierto, pasa a ser el suyo. El nombre
 * es entonces un botón estirado igual que el enlace, y el botón de ideas
 * desaparece porque el panel ya es eso.
 *
 * Ver docs/design-system.md · «Seres queridos: una sola lista».
 */
export function PersonCard({
  person,
  currentUserId,
  next,
  showIdeas = false,
  onSelect,
  isSelected = false,
}: {
  person: Doc<"people">;
  // Cuando no coincide con clerkUserId, la ficha te la ha compartido otra
  // persona (convex/personShares.ts) — se marca para que no parezca tuya.
  currentUserId?: string | null;
  /** `null` si no tiene ninguna fecha por delante. */
  next: NextDate | null;
  /** La próxima fecha entra en la ventana de ideas: sale el botón. */
  showIdeas?: boolean;
  /** A partir de xl, tocar la fila elige a la persona en vez de navegar. */
  onSelect?: () => void;
  /** Su panel es el que está abierto (solo se marca desde xl). */
  isSelected?: boolean;
}) {
  const isShared = currentUserId != null && person.clerkUserId !== currentUserId;
  // Con la fecha a una semana o menos, la fila se marca.
  const urgent = next !== null && next.days <= URGENT_DAYS;
  // «Cumpleaños, en 12 días»: la parte del cuándo no se parte en dos líneas,
  // así en un móvil estrecho el salto cae en la coma.
  const when = next ? nextDatePhrase(next.label, next.days, next.month, next.day).slice(next.label.length + 2) : "";

  return (
    // `ring` y no `border`: es el contorno que pinta `Card`. `py-0` quita el
    // relleno vertical propio de `Card`, que se sumaba al `p-4` del contenido y
    // dejaba filas de 112 px; con 80 caben más personas sin deslizar.
    <Card
      className={cn(
        "relative h-full py-0 shadow-sm transition-[background-color,box-shadow] hover:bg-muted/40",
        urgent && "ring-primary/60",
        isSelected && "xl:ring-2 xl:ring-primary",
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
              href={`/seres-queridos/${person._id}`}
              className={cn(STRETCHED, onSelect && "xl:hidden")}
            >
              {person.name}
            </Link>
            {onSelect && (
              <button
                type="button"
                onClick={onSelect}
                aria-pressed={isSelected}
                className={cn(STRETCHED, "hidden cursor-pointer text-left xl:inline")}
              >
                {person.name}
              </button>
            )}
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
            <p className="text-sm text-muted-foreground">Sin fechas apuntadas</p>
          )}
        </div>

        {/* Móvil y tableta: navega a las ideas. Desde xl, con `onSelect`, no
            hace falta: el panel de al lado ya es el de esta persona al elegirla.
            Sin aria-label: el nombre accesible es el texto que se ve en cada
            ancho, como pide WCAG 2.5.3. */}
        {showIdeas && next && (
          <Link
            href={`/seres-queridos/${person._id}/gifts?occasion=${encodeURIComponent(next.label)}`}
            className={cn(buttonVariants({ size: "sm" }), "z-10 shrink-0", onSelect && "xl:hidden")}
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
