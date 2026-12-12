import Link from "next/link";
import { preconnect } from "react-dom";
import { BookHeart, CalendarDays, Users, Settings } from "lucide-react";
import { UserButton } from "@clerk/nextjs";
import { SafeNotificationBell } from "@/components/layout/SafeNotificationBell";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { SidebarLink } from "@/components/layout/SidebarLink";
import { BottomNav } from "@/components/layout/BottomNav";
import { Logo } from "@/components/ui/Logo";
import { UserInitializer } from "@/components/layout/UserInitializer";
import { SessionGuard } from "@/components/layout/SessionGuard";
import { ConvexClientProvider } from "../ConvexClientProvider";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Convex solo hace falta dentro de la app: la landing, las páginas legales y
  // el login no lo cargan ni abren su WebSocket. Aquí sí se abre nada más
  // ejecutarse el JS, así que el DNS y el TLS conviene tenerlos hechos ya.
  if (process.env.NEXT_PUBLIC_CONVEX_URL) {
    preconnect(process.env.NEXT_PUBLIC_CONVEX_URL);
  }

  return (
    <ConvexClientProvider>
      <AppShell>{children}</AppShell>
    </ConvexClientProvider>
  );
}

function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1">
      <SessionGuard />
      <UserInitializer />
      {/* Skip link — primer elemento enfocable, visible solo al recibir foco */}
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-md"
      >
        Saltar al contenido
      </a>
      <AppSidebar>
        <SidebarLink href="/agenda" icon={<CalendarDays className="size-4 shrink-0" aria-hidden />} label="Agenda" />
        <SidebarLink href="/seres-queridos" icon={<Users className="size-4 shrink-0" aria-hidden />} label="Seres queridos" />
        <SidebarLink href="/mi-lista" icon={<BookHeart className="size-4 shrink-0" aria-hidden />} label="Mi lista" />
        <SidebarLink href="/settings" icon={<Settings className="size-4 shrink-0" aria-hidden />} label="Ajustes" />
      </AppSidebar>

      {/* Mobile header + content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* En táctil la campana mide 44: el relleno baja a 6 px para que la
            barra siga en 56. Las secciones van en el menú de abajo (BottomNav). */}
        <header className="xl:hidden flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-3 pointer-coarse:py-1.5">
          <Link href="/agenda" className="flex">
            <Logo />
          </Link>
          <div className="flex items-center gap-3">
            <SafeNotificationBell />
            <UserButton />
          </div>
        </header>
        <div
          id="contenido"
          tabIndex={-1}
          className="flex flex-1 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] outline-none xl:pb-0"
        >
          {children}
        </div>
        <BottomNav />
      </div>
    </div>
  );
}
