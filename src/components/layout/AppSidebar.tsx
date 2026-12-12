import type { ReactNode } from "react";
import Link from "next/link";
import { SafeNotificationBell } from "@/components/layout/SafeNotificationBell";
import { SidebarToggle } from "@/components/layout/SidebarToggle";
import { SidebarUserInfo } from "@/components/layout/SidebarUserInfo";
import { Logo } from "@/components/ui/Logo";
import { LogoMark } from "@/components/ui/LogoMark";

/**
 * El menú lateral de escritorio (xl+: hasta 1280 no cabe junto al panel de
 * ideas, docs/design-system.md). Se contrae con el botón de al lado de la
 * campana: pasa de 240 a 68 px y quedan el símbolo, la campana, el botón y
 * los iconos de las secciones, que llegan como `children` (SidebarLink).
 */
export function AppSidebar({ children }: { children: ReactNode }) {
  return (
    <aside className="sticky top-0 z-30 hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-background text-foreground ease-in-out motion-safe:transition-[width] motion-safe:duration-200 xl:flex sidebar-collapsed:w-17">
      <div className="flex items-center gap-1 border-b border-border px-5 py-5 sidebar-expanded:overflow-hidden sidebar-collapsed:flex-col sidebar-collapsed:gap-2 sidebar-collapsed:px-0 sidebar-collapsed:py-4">
        <Link href="/seres-queridos" aria-label="PickPal" className="mr-auto flex text-foreground sidebar-collapsed:mr-0 sidebar-collapsed:mb-1">
          <Logo className="whitespace-nowrap sidebar-collapsed:hidden" />
          <LogoMark className="hidden size-7 sidebar-collapsed:block" />
        </Link>
        <SafeNotificationBell />
        <SidebarToggle />
      </div>
      <nav
        aria-label="Principal"
        className="flex flex-1 flex-col gap-1 overflow-y-auto p-3 sidebar-collapsed:items-center sidebar-collapsed:overflow-visible"
      >
        {children}
      </nav>
      <div className="border-t border-border p-4 sidebar-collapsed:flex sidebar-collapsed:justify-center sidebar-collapsed:px-0">
        <SidebarUserInfo />
      </div>
    </aside>
  );
}
