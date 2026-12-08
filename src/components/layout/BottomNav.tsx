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
 * raya de 3 px arriba en `bg-brand`, además del color y el peso, para no
 * depender solo del color. Las hojas inferiores (z-50) la tapan mientras están
 * abiertas. Lleva su propio `view-transition-name`: sin él, la página que
 * entra al cambiar de sección (PageTransition) se pinta encima y la tapa.
 * Ver docs/design-system.md · «Menú de abajo en móvil».
 */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Principal"
      data-bottom-nav
      className="fixed inset-x-0 bottom-0 z-40 grid [view-transition-name:bottom-nav] grid-cols-4 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] xl:hidden"
    >
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
              active
                ? "font-semibold text-brand before:absolute before:top-0 before:left-1/2 before:h-0.75 before:w-6 before:-translate-x-1/2 before:rounded-b-full before:bg-brand"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
