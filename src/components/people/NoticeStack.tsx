"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type Stack = {
  register: (el: HTMLElement) => () => void;
  isHidden: (el: HTMLElement) => boolean;
};

const StackContext = createContext<Stack | null>(null);

/** Orden de documento: el aviso que va primero en la página. */
const byPosition = (a: HTMLElement, b: HTMLElement) =>
  a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;

/**
 * Los avisos de arriba de «Seres queridos», plegados (13-dic-2026): con dos o
 * más, el primero sale entero y el resto queda tras «N avisos más». Cada
 * tarjeta sigue pidiendo sus datos; cada aviso se apunta aquí con `<Notice>`
 * al montarse, y la pila decide cuál se ve por su orden en la página. Al
 * responder el primero se desmonta y sube el siguiente.
 *
 * `display: contents`: los avisos siguen siendo hijos del `gap` de la lista.
 * Una sección cuyos avisos están todos plegados se esconde por CSS
 * (`[data-notice-group]` en globals.css), con su título.
 *
 * Ver docs/design-system.md · «Avisos plegados».
 */
export function NoticeStack({ children }: { children: React.ReactNode }) {
  const [notices, setNotices] = useState<HTMLElement[]>([]);
  const [open, setOpen] = useState(false);

  const register = useCallback((el: HTMLElement) => {
    setNotices((prev) => [...prev, el].sort(byPosition));
    return () => setNotices((prev) => prev.filter((n) => n !== el));
  }, []);

  const folded = !open && notices.length > 1;
  const stack = useMemo<Stack>(
    () => ({ register, isHidden: (el) => folded && el !== notices[0] }),
    [register, folded, notices],
  );

  const more = notices.length - 1;
  const unfold = () => {
    setOpen(true);
    // El botón desaparece al abrir: el foco va al segundo aviso, que es lo
    // que acaba de aparecer, en vez de perderse.
    const next = notices[1];
    if (next) requestAnimationFrame(() => next.focus());
  };

  return (
    <StackContext.Provider value={stack}>
      <div className="contents">
        {children}
        {folded && (
          <button
            type="button"
            aria-expanded={false}
            onClick={unfold}
            // Pegado al aviso de encima: el gap de la lista es de 32.
            className={cn(
              "-mt-5 flex min-h-11 w-full items-center gap-2 rounded-xl px-4 text-left text-sm font-medium ring-1 ring-secondary/40 press press-soft",
              "bg-[color-mix(in_oklab,var(--secondary)_5%,var(--card))] hover:bg-[color-mix(in_oklab,var(--secondary)_10%,var(--card))] active:bg-[color-mix(in_oklab,var(--secondary)_10%,var(--card))]",
              "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            )}
          >
            {more === 1 ? "1 aviso más" : `${more} avisos más`}
            <ChevronDown className="ml-auto size-4 text-muted-foreground" aria-hidden />
          </button>
        )}
      </div>
    </StackContext.Provider>
  );
}

/**
 * Un aviso de la pila: se apunta al montarse y se pliega si no es el primero.
 * Fuera de una `NoticeStack` se ve siempre.
 */
export function Notice({ className, children }: { className?: string; children: React.ReactNode }) {
  const stack = useContext(StackContext);
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  // Solo `register`, que es estable: `isHidden` cambia con cada aviso, y
  // depender de la pila entera lo volvería a apuntar cada vez.
  const register = stack?.register;
  useLayoutEffect(() => {
    if (register && el) return register(el);
  }, [register, el]);
  const hidden = stack !== null && el !== null && stack.isHidden(el);
  // El que estaba plegado y sale (al desplegar, o al responder el de arriba)
  // entra con un fundido; el que ya se veía al cargar no se mueve.
  const [wasHidden, setWasHidden] = useState(false);
  if (hidden && !wasHidden) setWasHidden(true);
  return (
    // tabIndex -1: enfocable desde «N avisos más», pero fuera del tabulador.
    <div ref={setEl} data-notice="" hidden={hidden} tabIndex={-1} className={cn(
        "outline-none",
        wasHidden && !hidden && "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-200",
        className,
      )}>
      {children}
    </div>
  );
}
