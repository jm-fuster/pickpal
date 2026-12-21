"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatShare, MAX_PARTS } from "@/lib/price";

const STEP =
  "flex h-9 w-10 items-center justify-center rounded-lg press outline-none hover:bg-muted active:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-disabled:opacity-40 pointer-coarse:size-11";

/**
 * El precio de lo que regalas (`children`) y, si lo pagáis entre varios, entre
 * cuántos y lo que pone cada uno. «Dividir» empieza en 2; bajar de 2 vuelve a
 * no dividir. Sin precio no sale: no hay qué repartir. No pregunta con quién.
 */
export function SplitPrice({
  price,
  approx,
  parts,
  min = 1,
  onParts,
  children,
}: {
  price: { minCents: number; maxCents: number } | null;
  /** Precio puesto a ojo («unos 90 €»), no una horquilla. */
  approx: boolean;
  parts: number | null;
  /** Cuántos lo regaláis ya en PickPal: no se puede dividir entre menos. */
  min?: number;
  onParts: (parts: number | null) => unknown;
  children?: ReactNode;
}) {
  const divide = useRef<HTMLButtonElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  // El botón que se acaba de tocar desaparece al dividir y al dejar de
  // hacerlo: el foco pasa al que ocupa su lugar en vez de perderse.
  const moveFocus = useRef(false);
  const split = parts !== null;
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (split ? more : divide).current?.focus();
  }, [split]);

  const change = (next: number) => {
    const value = next < 2 ? null : next;
    moveFocus.current = (value === null) === split;
    void onParts(value);
  };

  if (!price) return children;
  return (
    <div className="space-y-2">
      {(children || !split) && (
        <div className="flex flex-wrap items-center gap-x-2">
          {children}
          {!split && (
            <Button ref={divide} variant="ghost" size="sm" onClick={() => change(2)}>
              Dividir
            </Button>
          )}
        </div>
      )}
      {split && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div role="group" aria-label="Entre cuántos se paga" className="inline-flex items-center rounded-lg border border-input">
            <button
              type="button"
              aria-label="Uno menos"
              aria-disabled={parts <= min || undefined}
              onClick={() => parts > min && change(parts - 1)}
              className={STEP}
            >
              <Minus className="size-4" aria-hidden />
            </button>
            <span className="min-w-16 text-center text-sm font-medium tabular-nums">Entre {parts}</span>
            <button
              ref={more}
              type="button"
              aria-label="Uno más"
              aria-disabled={parts >= MAX_PARTS || undefined}
              onClick={() => parts < MAX_PARTS && change(parts + 1)}
              className={STEP}
            >
              <Plus className="size-4" aria-hidden />
            </button>
          </div>
          <p role="status" className="text-sm font-medium tabular-nums">
            <span className="sr-only">Entre {parts}, </span>
            {formatShare(price, parts, approx)} cada uno
          </p>
        </div>
      )}
    </div>
  );
}
