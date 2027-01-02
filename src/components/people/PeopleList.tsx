"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { EyeOff, Notebook, Plus, Search, Share2 } from "lucide-react";
import { useAuth } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { HiddenPeople } from "@/components/people/HiddenPeople";
import { PersonCard, type NextDate } from "@/components/people/PersonCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { useFlip } from "@/components/layout/useFlip";
import { GiftAskCard } from "@/components/people/GiftAskCard";
import { IncomingListsCard } from "@/components/lista/IncomingListsCard";
import { MyGiftsCard, useMyGifts } from "@/components/lista/MyGiftsCard";
import { BirthOffersCard } from "@/components/people/BirthOffersCard";
import { BulkShareDialog } from "@/components/people/BulkShareDialog";
import { IncomingSharesCard } from "@/components/people/IncomingSharesCard";
import { NoticeStack } from "@/components/people/NoticeStack";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Input } from "@/components/ui/input";
import { computeDaysUntil, monthsWindowDays } from "@/lib/dates";
import { occasionGifts } from "@/lib/myGifts";
import { cn } from "@/lib/utils";

/** El botón de ideas sale en la fila mientras la próxima fecha quede a 4 meses o menos. */
const WINDOW_MONTHS = 4;

/** Con menos personas que esto, la lista entera cabe a la vista y el buscador sobra. */
const SEARCH_MIN_PEOPLE = 8;

// Una columna por debajo de lg y dos en tableta; en escritorio, tres a lo
// ancho y una en la columna junto a la ficha. Es también la rejilla del
// esqueleto.
const GRID = {
  page: "grid gap-3 lg:grid-cols-2",
  wide: "grid gap-3 lg:grid-cols-2 xl:grid-cols-3",
  column: "grid gap-3",
} as const;

/** «Lucía» encuentra «lucia»: sin tildes ni mayúsculas. */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/**
 * Todas tus personas en una sola lista, por la fecha que llega antes, con los
 * avisos encima (12-dic-2026). Sustituye a la Agenda, que solo enseñaba a
 * quien tenía una fecha en los próximos 4 meses, y a la rejilla de fichas, que
 * salía en el orden en que se crearon.
 *
 * En el móvil y la tableta es la página /seres-queridos (`page`). Desde xl
 * la pinta el layout de /seres-queridos: a lo ancho sin nadie abierto
 * (`wide`) y en una columna con la ficha de `selectedId` al lado (`column`).
 *
 * Ver docs/design-system.md · «Seres queridos: una sola lista».
 */
export function PeopleList({
  variant = "page",
  selectedId,
}: {
  variant?: keyof typeof GRID;
  selectedId?: string;
}) {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const ready = isLoaded && isSignedIn;
  const people = useQuery(api.people.getAll, ready ? {} : "skip");
  // La misma consulta que los avisos: la próxima fecha de cada persona sale de
  // aquí, en el navegador.
  const upcoming = useQuery(api.importantDates.getUpcoming, ready ? {} : "skip");

  // Las que has ocultado de la lista: salen al final, plegadas.
  const hidden = useQuery(api.hiddenPeople.mine, ready ? {} : "skip");
  const mutedById = useMemo(
    () => hidden && new Map(hidden.map((h) => [h.personId, h.muted])),
    [hidden],
  );

  const gifts = useMyGifts();
  // «Decidido» o «Comprado» en la fila: cómo vas con el regalo de su próxima ocasión.
  const giftByOccasion = useMemo(() => occasionGifts(gifts ?? []), [gifts]);

  const [query, setQuery] = useState("");
  // Al buscar, las filas que quedan se deslizan a su sitio en vez de saltar.
  const { ref: rowsRef, capture: captureRows } = useFlip<HTMLUListElement>();

  // Hasta que no están las tres consultas no hay lista: pintarla solo con las
  // personas y reordenarla al llegar las fechas la haría saltar, y las ocultas
  // se verían un momento.
  const allRows = useMemo(() => {
    if (!people || !upcoming || !mutedById) return undefined;
    const today = new Date();
    const windowDays = monthsWindowDays(WINDOW_MONTHS, today);
    const nextByPerson = new Map<Id<"people">, NextDate>();
    for (const { date, person } of upcoming) {
      const days = computeDaysUntil(date, today);
      if (days === null) continue;
      const current = nextByPerson.get(person._id);
      if (!current || days < current.days) {
        nextByPerson.set(person._id, { dateId: date._id, label: date.label, days, month: date.month, day: date.day });
      }
    }
    return people
      .map((person) => {
        const next = nextByPerson.get(person._id) ?? null;
        return {
          person,
          next,
          showIdeas: next !== null && next.days <= windowDays,
          hidden: mutedById.has(person._id),
          muted: mutedById.get(person._id) === true,
        };
      })
      .sort((a, b) => {
        // Quien no tiene fechas va al final; a igualdad, por nombre.
        const da = a.next?.days ?? Infinity;
        const db = b.next?.days ?? Infinity;
        return da !== db ? da - db : a.person.name.localeCompare(b.person.name, "es");
      });
  }, [people, upcoming, mutedById]);
  const rows = useMemo(() => allRows?.filter((r) => !r.hidden), [allRows]);

  // Al mostrar a la última oculta su sección desaparece: el foco pasa a su fila
  // cuando llega. Sin deslizar la página, que con el dedo sería un salto.
  const focusRow = useRef<Id<"people"> | null>(null);
  const focusRowWhenShown = useCallback((id: Id<"people"> | null) => {
    focusRow.current = id;
  }, []);
  useEffect(() => {
    if (!focusRow.current) return;
    const link = rowsRef.current?.querySelector<HTMLElement>(`[data-flip="${focusRow.current}"] a`);
    if (!link) return;
    focusRow.current = null;
    link.focus({ preventScroll: true });
  }, [rows, rowsRef]);

  // «3 ideas» en la fila: cuántas ideas guardadas tiene la próxima fecha de
  // cada uno. Las 100 fechas más cercanas, el tope de la consulta; ordenadas
  // por id para que la suscripción no cambie si solo cambia el orden.
  // De todas, también las ocultas: si no, ocultar o mostrar cambiaría la consulta
  // y los botones de todas las filas se irían hasta que contestara.
  const dateIds = useMemo(
    () =>
      allRows
        ?.flatMap((r) => (r.next ? [r.next.dateId] : []))
        .slice(0, 100)
        .sort(),
    [allRows],
  );
  const ideaCounts = useQuery(api.savedIdeas.countsByDate, ready && dateIds ? { dateIds } : "skip");
  const ideasByDate = useMemo(
    () => new Map((ideaCounts ?? []).map((c) => [c.dateId, c.count])),
    [ideaCounts],
  );
  const actionsReady = gifts !== undefined && ideaCounts !== undefined;

  // Para «Compartir fichas», que las marca todas: sin las ocultas. Una oculta
  // se comparte desde su ficha.
  const ownPeople = useMemo(
    () => (rows ?? []).flatMap((r) => (r.person.clerkUserId === userId ? [r.person] : [])),
    [rows, userId],
  );

  const showSearch = (rows?.length ?? 0) >= SEARCH_MIN_PEOPLE;
  // Se vacía al irse el buscador: si no, al volver a mostrar a alguien
  // reaparecía con el texto de antes y tapaba a los demás.
  if (rows && !showSearch && query) setQuery("");
  // Sin buscador no filtra: si se borran personas con algo escrito, no se
  // queda un filtro invisible.
  const needle = showSearch ? fold(query.trim()) : "";
  const matches = (r: { person: { name: string } }) => !needle || fold(r.person.name).includes(needle);
  const visible = rows?.filter(matches);
  const hiddenRows = (allRows ?? []).filter((r) => r.hidden && matches(r));
  // En la columna, la ficha de al lado ya tiene su h1.
  const inColumn = variant === "column";
  const Title = inColumn ? "h2" : "h1";

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between gap-3">
        {/* En la columna de escritorio, un punto menos: con 4xl no cabe al lado del botón. */}
        <Title className={cn("min-w-0 font-medium", inColumn ? "text-3xl" : "text-4xl")}>Seres queridos</Title>
        <div className="flex shrink-0 items-center gap-2">
          {/* «Compartir» va aquí, como icono, haya buscador o no (13-dic-2026).
              Solo con fichas tuyas: las que te comparten no las puedes compartir. */}
          {ownPeople.length > 0 && (
            <BulkShareDialog
              people={ownPeople}
              trigger={
                <Button variant="outline" size="icon-lg" aria-label="Compartir fichas" className="max-sm:size-11">
                  <Share2 className="size-4 max-sm:size-5" aria-hidden />
                </Button>
              }
            />
          )}
          {/* En el móvil, solo el «+»: el título y el botón con texto no caben en una línea. */}
          <Link
            href="/seres-queridos/new"
            className={cn(buttonVariants({ size: "lg" }), "max-sm:size-11 max-sm:px-0")}
          >
            <Plus className="size-4 max-sm:size-5" aria-hidden />
            <span className="max-sm:sr-only">Nueva persona</span>
          </Link>
        </div>
      </div>

      {/* Con dos o más avisos, el primero entero y el resto tras «N avisos más». */}
      <NoticeStack>
        <IncomingSharesCard />
        <IncomingListsCard />
        <BirthOffersCard />
        <GiftAskCard />
      </NoticeStack>
      <MyGiftsCard gifts={gifts} />

      {!ready || rows === undefined || visible === undefined ? (
        <div className={GRID[variant]} role="status" data-loading>
          <span className="sr-only">Cargando seres queridos…</span>
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              aria-hidden
              className="h-20 rounded-xl border border-dashed border-border/60 motion-safe:animate-pulse"
            />
          ))}
        </div>
      ) : allRows?.length === 0 ? (
        <EmptyState
          icon={Notebook}
          title="Una libreta en blanco"
          description="Empieza por alguien cercano, como tu pareja o tu madre. Apunta lo que le gusta y sus fechas."
          cta={
            <Link href="/seres-queridos/new" className={buttonVariants({ size: "lg" })}>
              Añadir la primera persona
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {showSearch && (
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground"
                aria-hidden
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => {
                  captureRows();
                  setQuery(e.target.value);
                }}
                placeholder="Buscar"
                aria-label="Buscar por nombre"
                autoComplete="off"
                className="bg-card pl-9"
              />
            </div>
          )}

          {visible.length > 0 ? (
            <ul
              ref={rowsRef}
              className={cn(
                GRID[variant],
                "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-(--dur-swap)",
              )}
            >
              {visible.map(({ person, next, showIdeas }) => (
                // min-w-0: en la rejilla, sin él un nombre largo ensancha la fila.
                <li key={person._id} data-flip={person._id} className="min-w-0">
                  <PersonCard
                    person={person}
                    currentUserId={userId}
                    next={next}
                    showIdeas={showIdeas}
                    gift={next ? giftByOccasion.get(`${person._id}|${next.dateId}`) : null}
                    ideas={next ? (ideasByDate.get(next.dateId) ?? 0) : 0}
                    actionsReady={actionsReady}
                    isSelected={selectedId === person._id}
                  />
                </li>
              ))}
            </ul>
          ) : rows.length === 0 ? (
            <EmptyState compact icon={EyeOff} description="Has ocultado todas las fichas." />
          ) : hiddenRows.length === 0 ? (
            <EmptyState compact description="Nadie con ese nombre." />
          ) : null}

          {/* Sin ninguna oculta se desmonta: la próxima que ocultes sale plegada. */}
          {allRows?.some((r) => r.hidden) && (
            <HiddenPeople
              rows={hiddenRows}
              searching={needle !== ""}
              currentUserId={userId}
              selectedId={selectedId}
              gridClassName={GRID[variant]}
              focusRowWhenShown={focusRowWhenShown}
            />
          )}
        </div>
      )}
    </div>
  );
}
