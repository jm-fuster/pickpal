"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookHeart, CalendarDays, Settings, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/agenda", label: "Agenda", icon: CalendarDays },
  { href: "/seres-queridos", label: "Seres queridos", icon: Users },
  { href: "/mi-lista", label: "Mi lista", icon: BookHeart },
  { href: "/settings", label: "Ajustes", icon: Settings },
];

/**
 * Menú de abajo, fijo, por debajo de xl (8-dic-2026; maqueta HTML, Jorge eligió
 * la «B · Raya arriba»). Sustituye al menú lateral que se abría con ☰: las
 * cuatro secciones a un toque y siempre a mano del pulgar. La activa lleva una
 * raya de 3 px arriba en `bg-brand`, que se desliza de una pestaña a otra,, además del color y el peso, para no
 * depender solo del color. Las hojas inferiores (z-50) la tapan mientras están
 * abiertas. Lleva su propio `view-transition-name`: sin él, la página que
 * entra al cambiar de sección (PageTransition) se pinta encima y la tapa.
 * Ver docs/design-system.md · «Menú de abajo en móvil».
 */
export function BottomNav() {
  const pathname = usePathname();
  const activeIndex = TABS.findIndex(({ href }) => pathname === href || pathname.startsWith(href + "/"));
  return (
    <nav
      aria-label="Principal"
      data-bottom-nav
      style={{ viewTransitionName: "bottom-nav" }}
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] xl:hidden"
    >
      {/* La raya de la activa es una sola y se desliza de pestaña en pestaña. */}
      {activeIndex !== -1 && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 flex w-1/4 justify-center motion-safe:transition-transform motion-safe:duration-(--dur-move) motion-safe:ease-(--ease-paper)"
          style={{ transform: `translateX(${activeIndex * 100}%)` }}
        >
          <span className="h-0.75 w-6 rounded-b-full bg-brand" />
        </span>
      )}
      {TABS.map(({ href, label, icon: Icon }, i) => {
        const active = i === activeIndex;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-16 flex-col items-center justify-center gap-1 text-[11px] whitespace-nowrap transition-colors duration-(--dur-swap) focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
              active
                ? "font-semibold text-brand"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon
              className={cn(
                "size-5 motion-safe:transition-transform motion-safe:duration-(--dur-move) motion-safe:ease-(--ease-paper)",
                active && "-translate-y-0.5",
              )}
              aria-hidden
            />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
