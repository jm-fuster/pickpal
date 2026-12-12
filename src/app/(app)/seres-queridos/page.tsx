"use client";

import { PeopleList } from "@/components/people/PeopleList";
import { useIsXl } from "@/components/layout/useIsXl";

/**
 * La pantalla de entrada: la lista de seres queridos. Desde xl la lista la
 * pinta el layout en su columna y aquí no hay nada; el layout abre la ficha
 * de la primera persona (layout.tsx y PeopleList).
 */
export default function PeoplePage() {
  const isXl = useIsXl();
  if (isXl) return null;
  // xl:hidden: en la hidratación `isXl` aún vale false, y así la lista no
  // asoma en la parte derecha antes de quitarse.
  return (
    <main className="flex flex-1 flex-col p-4 sm:p-6 lg:p-8 xl:hidden">
      <PeopleList />
    </main>
  );
}
