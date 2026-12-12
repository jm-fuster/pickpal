"use client";

import { startTransition, useMemo, useState, useSyncExternalStore, ViewTransition } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Notebook, Plus, Search } from "lucide-react";
import { useAuth } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { PersonCard, type NextDate } from "@/components/people/PersonCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { GiftAskCard } from "@/components/people/GiftAskCard";
import { IncomingListsCard } from "@/components/lista/IncomingListsCard";
import { MyGiftsCard } from "@/components/lista/MyGiftsCard";
import { BirthOffersCard } from "@/components/people/BirthOffersCard";
import { BulkShareDialog } from "@/components/people/BulkShareDialog";
import { IncomingSharesCard } from "@/components/people/IncomingSharesCard";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Input } from "@/components/ui/input";
import { computeDaysUntil, monthsWindowDays } from "@/lib/dates";
import { cn } from "@/lib/utils";

/** El botón de ideas sale en la fila mientras la próxima fecha quede a 4 meses o menos. */
const WINDOW_MONTHS = 4;

// Una columna por debajo de lg, dos en tableta y una otra vez desde xl, donde
// el panel de ideas ocupa el resto. Es también la rejilla del esqueleto.
const GRID = "grid gap-3 lg:grid-cols-2 xl:grid-cols-1";

// A partir de xl el panel de ideas está siempre abierto al lado de la lista,
// con la persona de la fecha más cercana hasta que eliges otra; por debajo no
// existe y el botón de la fila enlaza a /gifts. Solo se monta en xl (así el
// móvil no carga su chunk ni sus consultas), y en su propio chunk para que la
// lista pinte antes.
const GiftsPanel = dynamic(() => import("@/components/gifts/GiftsPanel").then((m) => m.GiftsPanel));
const XL_QUERY = "(min-width: 80rem)";
const subscribeXl = (onChange: () => void) => {
  const mq = window.matchMedia(XL_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};
const isXlNow = () => window.matchMedia(XL_QUERY).matches;

type Selected = { personId: Id<"people">; occasion: string };

/** «Lucía» encuentra «lucia»: sin tildes ni mayúsculas. */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/**
 * La pantalla de entrada (12-dic-2026): todas tus personas en una sola lista,
 * por la fecha que llega antes. Sustituye a la Agenda, que solo enseñaba a
 * quien tenía una fecha en los próximos 4 meses, y a la rejilla de fichas, que
 * salía en el orden en que se crearon. Aquí van además todos los avisos.
 *
 * Ver docs/design-system.md · «Seres queridos: una sola lista».
 */
export default function PeoplePage() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const ready = isLoaded && isSignedIn;
  const people = useQuery(api.people.getAll, ready ? {} : "skip");
  // La misma consulta que la campana: la próxima fecha de cada persona sale de
  // aquí, en el navegador.
  const upcoming = useQuery(api.importantDates.getUpcoming, ready ? {} : "skip");

  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Selected | null>(null);
  const isXl = useSyncExternalStore(subscribeXl, isXlNow, () => false);

  // Hasta que no están las dos consultas no hay lista: pintarla solo con las
  // personas y reordenarla al llegar las fechas la haría saltar.
  const rows = useMemo(() => {
    if (!people || !upcoming) return undefined;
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
        return { person, next, showIdeas: next !== null && next.days <= windowDays };
      })
      .sort((a, b) => {
        // Quien no tiene fechas va al final; a igualdad, por nombre.
        const da = a.next?.days ?? Infinity;
        const db = b.next?.days ?? Infinity;
        return da !== db ? da - db : a.person.name.localeCompare(b.person.name, "es");
      });
  }, [people, upcoming]);

  const ownPeople = useMemo(
    () => (people ?? []).filter((p) => p.clerkUserId === userId),
    [people, userId],
  );

  // La elegida, si sigue en la lista; si no, la primera, que es la de la fecha
  // más cercana. El panel nunca se queda vacío mientras haya alguien.
  const current: Selected | null =
    selected && rows?.some((r) => r.person._id === selected.personId)
      ? selected
      : rows && rows.length > 0
        ? { personId: rows[0].person._id, occasion: rows[0].next?.label ?? "" }
        : null;

  const needle = fold(query.trim());
  const visible = rows && needle ? rows.filter((r) => fold(r.person.name).includes(needle)) : rows;

  return (
    <main className="flex flex-1 flex-col p-4 sm:p-6 lg:p-8">
      {/* A partir de xl todo cabe en la columna de 480: el panel de ideas es
          fijo y empieza en left-[48.5rem], así que lo que fuera más ancho
          quedaría tapado en cuanto se abre. */}
      <div className="flex flex-col gap-8 xl:max-w-[480px]">
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 text-4xl font-medium">Seres queridos</h1>
          {/* En el móvil, solo el «+»: el título y el botón con texto no caben en una línea. */}
          <Link
            href="/seres-queridos/new"
            className={cn(buttonVariants({ size: "lg" }), "max-sm:size-11 max-sm:px-0")}
          >
            <Plus className="size-4 max-sm:size-5" aria-hidden />
            <span className="max-sm:sr-only">Nueva persona</span>
          </Link>
        </div>

        <IncomingSharesCard />
        <IncomingListsCard />
        <BirthOffersCard />
        <GiftAskCard />
        <MyGiftsCard />

        {!ready || rows === undefined || visible === undefined ? (
          <div className={GRID} role="status" data-loading>
            <span className="sr-only">Cargando seres queridos…</span>
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                aria-hidden
                className="h-20 rounded-xl border border-dashed border-border/60 motion-safe:animate-pulse"
              />
            ))}
          </div>
        ) : rows.length === 0 ? (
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
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground"
                  aria-hidden
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar"
                  aria-label="Buscar por nombre"
                  autoComplete="off"
                  className="bg-card pl-9"
                />
              </div>
              {/* Solo con fichas tuyas: las que te comparten no las puedes compartir. */}
              {ownPeople.length > 0 && (
                <BulkShareDialog people={ownPeople} trigger={<Button variant="outline">Compartir</Button>} />
              )}
            </div>

            {visible.length > 0 ? (
              <ul className={`${GRID} motion-safe:animate-in motion-safe:fade-in motion-safe:duration-(--dur-swap)`}>
                {visible.map(({ person, next, showIdeas }) => (
                  // min-w-0: en la rejilla, sin él un nombre largo ensancha la fila.
                  <li key={person._id} className="min-w-0">
                    <PersonCard
                      person={person}
                      currentUserId={userId}
                      next={next}
                      showIdeas={showIdeas}
                      onSelect={() =>
                        startTransition(() => setSelected({ personId: person._id, occasion: next?.label ?? "" }))
                      }
                      isSelected={current?.personId === person._id}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact description="Nadie con ese nombre." />
            )}
          </div>
        )}
      </div>

      {/* Otra persona, otro panel: el viejo se apaga y el nuevo llega desde su
          lado (clases panel-* de globals.css). En una transición para que
          <ViewTransition> lo anime. */}
      {isXl && current && (
        <ViewTransition
          key={`${current.personId}-${current.occasion}`}
          enter="panel-enter"
          exit="panel-exit"
          default="none"
        >
          <div className="fixed top-8 right-8 bottom-8 left-[48.5rem] hidden flex-col xl:flex sidebar-collapsed:left-[37.75rem]">
            <GiftsPanel personId={current.personId} initialOccasion={current.occasion || undefined} embedded />
          </div>
        </ViewTransition>
      )}
    </main>
  );
}
