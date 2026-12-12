"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PeopleList } from "@/components/people/PeopleList";
import { useIsXl } from "@/components/layout/useIsXl";
import { cn } from "@/lib/utils";

// La lista, la ficha de una persona y su generador de ideas. Nueva persona y
// la edición van a página entera.
const SPLIT = /^\/seres-queridos(?:\/(?!new(?:\/|$))([^/]+)(?:\/gifts)?)?\/?$/;

// Esc no cierra la ficha si es de otra cosa: un diálogo, un menú o un campo
// que se está editando.
const ownsEscape = (e: KeyboardEvent) => {
  if (e.defaultPrevented) return true;
  const t = e.target as HTMLElement | null;
  if (t?.closest("input, textarea, select, [contenteditable='true']")) return true;
  return document.querySelector("[role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox']") !== null;
};

/**
 * Escritorio (desde xl): sin nadie abierto, la lista a lo ancho, en tres
 * columnas; al tocar una tarjeta, la lista se estrecha a una columna y la
 * ficha sale a su lado, como una app de contactos (12-dic-2026). La ficha se
 * cierra con su ✕, con Esc o tocando otra vez su tarjeta, y la lista vuelve a
 * lo ancho. La URL sigue al estado (/seres-queridos o la de la ficha), así
 * que «atrás» y los enlaces van bien.
 *
 * La lista vive en el layout, que no se desmonta al navegar: conserva la
 * búsqueda y el scroll al abrir y cerrar fichas. Su caja se reserva con CSS
 * desde el primer pintado (sin salto al hidratar), pero la lista solo se
 * monta en xl: el móvil no paga sus consultas en cada ficha.
 *
 * Ver docs/design-system.md · «Seres queridos: una sola lista».
 */
export default function PeopleLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isXl = useIsXl();
  const match = SPLIT.exec(pathname);
  const selectedId = match?.[1];
  const open = selectedId !== undefined;

  useEffect(() => {
    if (!isXl || !open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !ownsEscape(e)) router.push("/seres-queridos");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isXl, open, router]);

  if (!match) return children;

  return (
    <div className={cn("flex flex-1 flex-col", open && "xl:grid xl:grid-cols-[28rem_minmax(0,1fr)] xl:items-start")}>
      {/* Siempre el mismo div, cambie o no de forma: si no, la lista se
          remontaría al abrir una ficha y perdería la búsqueda. A lo ancho es
          el contenido principal; en columna, la lista junto a la ficha, con
          scroll propio y su barra solo con el ratón encima (scroll-quiet). */}
      <div
        role={open ? "complementary" : "main"}
        aria-label={open ? "Seres queridos" : undefined}
        className={cn(
          "hidden xl:block",
          open
            ? "border-r border-border/60 px-6 py-8 xl:sticky xl:top-0 xl:h-dvh xl:overflow-y-auto xl:scroll-quiet"
            : "p-8",
        )}
      >
        {isXl && <PeopleList variant={open ? "column" : "wide"} selectedId={selectedId} />}
      </div>
      {open ? <div className="flex min-w-0 flex-1 flex-col">{children}</div> : children}
    </div>
  );
}
