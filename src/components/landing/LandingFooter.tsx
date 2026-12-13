import Link from "next/link";
import { Logo } from "@/components/ui/Logo";

// Contorno sólido al enfocar: el anillo por defecto (ring/50) se queda en
// 1,83:1 en oscuro, y un contorno sobrevive a los colores forzados.
// min-h-11: en el móvil un enlace de 16 px de alto no se acierta con el dedo.
const LINK =
  "inline-flex min-h-11 items-center rounded-sm transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function LandingFooter() {
  return (
    <footer className="border-t border-border/60">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-1 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:px-6 lg:px-8">
        <Logo size="sm" />
        <nav aria-label="Legal" className="flex gap-4">
          <Link href="/privacidad" className={LINK}>
            Privacidad
          </Link>
          <Link href="/terminos" className={LINK}>
            Términos
          </Link>
        </nav>
      </div>
    </footer>
  );
}
