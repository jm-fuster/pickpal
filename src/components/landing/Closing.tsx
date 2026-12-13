import Link from "next/link";
import { buttonVariants } from "@/components/ui/button-variants";
import { CTA, WAITLIST_NOTE } from "@/components/landing/Hero";
import { reveal } from "@/components/landing/motion";
import { sparklePath } from "@/components/landing/StepIllustrations";
import { cn } from "@/lib/utils";

// El cierre pide lo mínimo para empezar (una persona y una fecha) y contesta
// a la pregunta del H1. El h2 se queda por debajo del H1 en cada punto de corte.
//
// Va en la banda verde de la marca (13-dic-2026): la página acababa igual que
// empezaba, crema sobre crema, y lo último que se ve tiene que pesar. Encima,
// el destello ámbar del hero y de la hoja de «Hoy», que abre y cierra la
// historia; antes iban tres figuras de persona que podían ser de cualquier
// producto. En oscuro `primary` es un verde medio, hecho para botones: de
// banda pesaba demasiado, así que se mezcla con el fondo. El botón va
// invertido (crema con texto verde, 4,59:1 en oscuro), y su contorno de foco
// también, porque el de la capa base no se ve sobre verde.
export function Closing() {
  return (
    <section
      aria-labelledby="cierre-titulo"
      className="bg-primary text-primary-foreground dark:bg-[color-mix(in_oklab,var(--primary)_45%,var(--background))]"
    >
      <div className="mx-auto max-w-6xl px-4 py-20 text-center sm:px-6 lg:px-8 lg:py-28">
        <div {...reveal("settle")}>
          <svg viewBox="0 0 24 24" aria-hidden data-decor className="mx-auto size-8 fill-chart-3">
            <path d={sparklePath(12, 12, 11)} />
          </svg>
        </div>
        <h2
          id="cierre-titulo"
          className="mt-6 text-3xl leading-tight font-medium text-balance sm:text-4xl lg:text-5xl"
        >
          Empieza por quien cumpla antes.
        </h2>
        <p className="mx-auto mt-4 max-w-md text-base text-primary-foreground/80">
          Con su nombre y su fecha basta. Lo demás lo vas apuntando cuando te enteras.
        </p>
        <div className="mt-8">
          <Link
            href="/sign-up"
            className={cn(
              buttonVariants({ size: "lg" }),
              CTA,
              "bg-primary-foreground text-primary hover:bg-primary-foreground/90 active:bg-primary-foreground/80 focus-visible:outline-primary-foreground",
            )}
          >
            Empezar gratis
          </Link>
        </div>
        <p className="mt-3 text-sm text-primary-foreground/80">{WAITLIST_NOTE}</p>
      </div>
    </section>
  );
}
