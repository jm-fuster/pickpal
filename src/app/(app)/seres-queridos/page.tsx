"use client";

import { PeopleList } from "@/components/people/PeopleList";
import { useIsXl } from "@/components/layout/useIsXl";

/**
 * La pantalla de entrada: la lista de seres queridos. Desde xl la pinta el
 * layout, a lo ancho, para que no se remonte al abrir y cerrar fichas, y aquí
 * no hay nada (layout.tsx).
 */
export default function PeoplePage() {
  const isXl = useIsXl();
  if (isXl) return null;
  // xl:hidden: en la hidratación `isXl` aún vale false, y así la lista no
  // sale dos veces mientras tanto.
  return (
    <main className="flex flex-1 flex-col p-4 sm:p-6 lg:p-8 xl:hidden">
      <PeopleList />
    </main>
  );
}
