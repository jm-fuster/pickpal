"use client";

import { useLayoutEffect, useRef } from "react";

// La marca de lo elegido (la raya de una pestaña, el relleno de un chip) viaja
// de un sitio a otro en vez de apagarse aquí y encenderse allí, como ya hace
// la raya del menú de abajo. docs/design-system.md · Animaciones.
//
// El contenedor lleva `relative` y la marca, `absolute top-0 left-0` (o
// `bottom-0` para una raya) con su transición puesta con `motion-safe:`. Hasta
// que la marca está colocada, el contenedor no lleva `data-ink`, y el elegido
// pinta su propio fondo: sin JS, o antes de hidratar, se ve igual que antes.

type Options = {
  /** El elegido dentro del contenedor, p. ej. `[aria-selected="true"]`. */
  active: string;
  /** `bar` solo mide el ancho (la raya); `fill` cubre el elegido entero. */
  shape: "bar" | "fill";
};

export function useIndicator<T extends HTMLElement, M extends HTMLElement = HTMLSpanElement>(
  { active, shape }: Options,
  /** Lo que cambia cuando cambia el elegido o su tamaño. */
  dep: unknown,
) {
  const ref = useRef<T>(null);
  const mark = useRef<M>(null);
  const placed = useRef(false);

  useLayoutEffect(() => {
    const root = ref.current;
    const el = mark.current;
    if (!root || !el) return;

    const place = (animate: boolean) => {
      const target = root.querySelector<HTMLElement>(active);
      // Oculto (otra anchura de pantalla) o sin elegido: fuera la marca.
      if (!target || target.offsetParent === null) {
        delete root.dataset.ink;
        el.style.opacity = "0";
        placed.current = false;
        return;
      }
      const jump = !animate || !placed.current;
      if (jump) el.style.transition = "none";
      el.style.opacity = "1";
      el.style.width = `${target.offsetWidth}px`;
      if (shape === "fill") el.style.height = `${target.offsetHeight}px`;
      el.style.transform =
        shape === "fill"
          ? `translate(${target.offsetLeft}px, ${target.offsetTop}px)`
          : `translateX(${target.offsetLeft}px)`;
      if (jump) {
        void el.offsetWidth;
        el.style.transition = "";
      }
      placed.current = true;
      root.dataset.ink = "on";
    };

    place(true);
    // Si el contenedor cambia de tamaño (gira el móvil, llega la fuente), la
    // marca se recoloca sin deslizarse. El primer aviso del observador llega
    // nada más observar y cortaría el viaje que acaba de empezar.
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      place(false);
    });
    ro.observe(root);
    for (const child of root.children) if (child !== el) ro.observe(child);
    return () => ro.disconnect();
  }, [active, shape, dep]);

  return { ref, mark };
}

const EASE_PAPER = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * El contenido que cambia al elegir otra pestaña u otra ocasión entra con un
 * fundido y 4 px desde abajo, en vez de saltar. Solo al cambiar `dep`: al
 * cargar no se mueve nada.
 */
export function useSwapIn<T extends HTMLElement>(dep: unknown) {
  const ref = useRef<T>(null);
  const last = useRef(dep);
  useLayoutEffect(() => {
    if (last.current === dep) return;
    last.current = dep;
    const el = ref.current;
    if (!el || el.offsetParent === null) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.animate(
      reduce
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: "translateY(4px)" },
            { opacity: 1, transform: "none" },
          ],
      { duration: 200, easing: EASE_PAPER },
    );
  }, [dep]);
  return ref;
}
