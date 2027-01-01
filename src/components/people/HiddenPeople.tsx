"use client";

import { useId, useRef, useState } from "react";
import { BellOff, ChevronDown } from "lucide-react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { PersonCard, type NextDate } from "@/components/people/PersonCard";
import { userErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

export type HiddenRow = { person: Doc<"people">; next: NextDate | null; muted: boolean };

const countLabel = (n: number) => (n === 1 ? "1 ficha oculta" : `${n} fichas ocultas`);

/**
 * Al final de «Seres queridos», las que has ocultado: plegadas tras «N fichas
 * ocultas», con «Mostrar» en cada una para devolverla a la lista. La fila sigue
 * abriendo su ficha. Al buscar salen abiertas, solo las que coinciden: buscar
 * a alguien oculto y no encontrarlo parecería que se ha borrado.
 *
 * Ver docs/design-system.md · «Ocultar de la lista».
 */
export function HiddenPeople({
  rows,
  searching,
  currentUserId,
  selectedId,
  gridClassName,
  focusRowWhenShown,
}: {
  rows: HiddenRow[];
  /** Hay algo escrito en el buscador: `rows` ya viene filtrado. */
  searching: boolean;
  currentUserId?: string | null;
  selectedId?: string;
  /** La misma rejilla que la lista de arriba. */
  gridClassName: string;
  /** Enfoca la fila de esa persona en cuanto salga en la lista de arriba; `null`, ya no. */
  focusRowWhenShown: (personId: Id<"people"> | null) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  // Varias a la vez: pulsar «Mostrar» en otra no apaga la espera de la primera.
  const [showing, setShowing] = useState<ReadonlySet<Id<"people">>>(new Set());
  const toggleRef = useRef<HTMLButtonElement>(null);
  const countRef = useRef<HTMLParagraphElement>(null);
  const showPerson = useMutation(api.hiddenPeople.show);

  if (rows.length === 0) return null;
  const expanded = open || searching;

  const handleShow = async (person: Doc<"people">) => {
    setShowing((prev) => new Set(prev).add(person._id));
    // Su fila se va con el botón pulsado. Para no perder el foco pasa a «N
    // fichas ocultas» (al buscar no es un botón, solo el texto) o, si era la
    // última y esto desaparece, a su fila en la lista.
    const last = rows.length === 1;
    if (last) focusRowWhenShown(person._id);
    try {
      await showPerson({ personId: person._id });
      if (!last) (toggleRef.current ?? countRef.current)?.focus();
      toast.success(`${person.name} vuelve a salir en tu lista`);
    } catch (err) {
      if (last) focusRowWhenShown(null);
      toast.error(userErrorMessage(err, "No se pudo volver a mostrar"));
    } finally {
      setShowing((prev) => new Set([...prev].filter((p) => p !== person._id)));
    }
  };

  return (
    <section aria-label="Fichas ocultas" className="space-y-3">
      {searching ? (
        <p ref={countRef} tabIndex={-1} className="text-sm font-medium text-muted-foreground outline-none">
          {countLabel(rows.length)}
        </p>
      ) : (
        <button
          ref={toggleRef}
          type="button"
          aria-expanded={expanded}
          aria-controls={`${id}-list`}
          onClick={() => setOpen((v) => !v)}
          className="-mx-2 flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium text-muted-foreground press press-soft hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {countLabel(rows.length)}
          <ChevronDown
            className={cn("size-4 motion-safe:transition-transform motion-safe:duration-(--dur-swap)", expanded && "rotate-180")}
            aria-hidden
          />
        </button>
      )}
      <ul id={`${id}-list`} hidden={!expanded} className={expanded ? gridClassName : undefined}>
        {expanded &&
          rows.map(({ person, next, muted }) => (
            <li key={person._id} className="min-w-0">
              <PersonCard
                person={person}
                currentUserId={currentUserId}
                next={next}
                isSelected={selectedId === person._id}
                trailing={
                  <>
                    {muted && (
                      <span className="shrink-0 text-muted-foreground">
                        <BellOff className="size-4" aria-hidden />
                        <span className="sr-only">Avisos silenciados</span>
                      </span>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      className="relative z-10 shrink-0"
                      pending={showing.has(person._id)}
                      onClick={() => handleShow(person)}
                    >
                      Mostrar
                      <span className="sr-only"> a {person.name} en la lista</span>
                    </Button>
                  </>
                }
              />
            </li>
          ))}
      </ul>
    </section>
  );
}
