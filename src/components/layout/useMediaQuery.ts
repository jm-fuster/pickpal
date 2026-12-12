"use client";

import { useSyncExternalStore } from "react";

/**
 * Si la consulta de medios se cumple ahora, y se vuelve a pintar cuando cambia.
 * En el servidor, `false`: lo que dependa de esto debe valer también así en el
 * primer pintado.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
