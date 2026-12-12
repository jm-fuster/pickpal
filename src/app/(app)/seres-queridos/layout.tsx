"use client";

import { usePathname } from "next/navigation";
import { PeopleList } from "@/components/people/PeopleList";
import { useIsXl } from "@/components/layout/useIsXl";

// La lista, la ficha de una persona y su generador de ideas. Nueva persona y
// la edición van a página entera.
const SPLIT = /^\/seres-queridos(?:\/(?!new(?:\/|$))([^/]+)(?:\/gifts)?)?\/?$/;

/**
 * Escritorio (desde xl): la lista a la izquierda y, al lado, la ficha de la
 * persona elegida, como una app de contactos (12-dic-2026, opción A). Tocar
 * una fila navega a su ficha, igual que en el móvil, pero la lista no se va:
 * vive en el layout, que no se desmonta al navegar, y conserva la búsqueda y
 * el scroll. La URL es la de la ficha, así que «atrás» y los enlaces van bien.
 *
 * La columna se reserva con CSS desde el primer pintado (sin salto al
 * hidratar), pero la lista solo se monta en xl: el móvil no paga sus consultas
 * en cada ficha.
 *
 * Ver docs/design-system.md · «Seres queridos: una sola lista».
 */
export default function PeopleLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isXl = useIsXl();
  const match = SPLIT.exec(pathname);
  if (!match) return children;
  const selectedId = match[1];

  return (
    <div className="flex flex-1 flex-col xl:grid xl:grid-cols-[28rem_minmax(0,1fr)] xl:items-start">
      {/* Columna con su propio scroll: la ficha baja con la página y la lista
          se queda. Su barra solo asoma con el ratón encima (scroll-quiet). */}
      <aside
        aria-label="Seres queridos"
        className="hidden border-r border-border/60 px-6 py-8 xl:sticky xl:top-0 xl:block xl:h-dvh xl:overflow-y-auto xl:scroll-quiet"
      >
        {isXl && <PeopleList inAside selectedId={selectedId} openFirst={!selectedId} />}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
