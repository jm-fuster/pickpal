"use client";

import { useSyncExternalStore } from "react";

const XL_QUERY = "(min-width: 80rem)";

const subscribe = (onChange: () => void) => {
  const mq = window.matchMedia(XL_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};
const isXlNow = () => window.matchMedia(XL_QUERY).matches;

/**
 * Si la ventana mide xl o más (80rem, el breakpoint de Tailwind). Sirve para
 * montar algo solo en escritorio, no para esconderlo: para eso, `xl:` en CSS.
 * En el servidor y en la hidratación vale `false`.
 */
export function useIsXl() {
  return useSyncExternalStore(subscribe, isXlNow, () => false);
}
