"use client";

import { useSyncExternalStore } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { SIDEBAR_KEY } from "@/components/layout/sidebarScript";

const EVENT = "pp-sidebar";
const isCollapsed = () => document.documentElement.dataset.sidebar === "collapsed";
const subscribe = (onChange: () => void) => {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
};

/**
 * Contrae o expande el menú lateral. El estado vive en `data-sidebar` de
 * <html> (lo pone SIDEBAR_SCRIPT antes de pintar, así que no parpadea) y en
 * localStorage. Todo lo que cambia al contraer se pinta con las variantes
 * `sidebar-collapsed:` / `sidebar-expanded:` de globals.css; aquí solo se
 * necesita el estado para el nombre del botón.
 */
export function SidebarToggle() {
  const collapsed = useSyncExternalStore(subscribe, isCollapsed, () => false);
  const toggle = () => {
    const next = !isCollapsed();
    const root = document.documentElement;
    if (next) root.dataset.sidebar = "collapsed";
    else delete root.dataset.sidebar;
    try {
      localStorage.setItem(SIDEBAR_KEY, next ? "collapsed" : "expanded");
    } catch {
      // Sin almacenamiento (modo privado estricto): vale para esta visita.
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={collapsed ? "Expandir menú" : "Contraer menú"}
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-foreground press hover:bg-muted active:bg-muted"
    >
      {/* Los dos iconos, y la variante elige: sin depender de la hidratación. */}
      <PanelLeftClose className="size-4 sidebar-collapsed:hidden" aria-hidden />
      <PanelLeftOpen className="hidden size-4 sidebar-collapsed:block" aria-hidden />
    </button>
  );
}
