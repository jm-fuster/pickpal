"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Una sección del menú lateral: icono y nombre. Con el menú contraído queda el
 * icono en un cuadrado de 44; el nombre sigue ahí para el lector de pantalla
 * (`sr-only`) y se ve al pasar el ratón o con el foco, en una etiqueta a la
 * derecha.
 *
 * El icono llega ya pintado (`<Users … />`), no como componente: el layout es
 * un componente de servidor y no puede pasarle una función a uno de cliente.
 */
export function SidebarLink({
  href,
  icon,
  label,
}: {
  href: string;
  icon: ReactNode;
  label: string;
}) {
  const pathname = usePathname();
  const isActive = pathname === href || pathname.startsWith(href + "/");
  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-2 rounded-lg px-3 py-2 text-sm press sidebar-expanded:overflow-hidden",
        "sidebar-collapsed:size-11 sidebar-collapsed:justify-center sidebar-collapsed:px-0 sidebar-collapsed:py-0",
        isActive
          ? "bg-muted font-medium text-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground active:bg-muted",
      )}
    >
      {icon}
      <span className="truncate whitespace-nowrap sidebar-collapsed:sr-only">{label}</span>
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 hidden -translate-y-1/2 rounded-md bg-foreground px-2 py-1 text-xs font-medium whitespace-nowrap text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 sidebar-collapsed:block"
      >
        {label}
      </span>
    </Link>
  );
}
