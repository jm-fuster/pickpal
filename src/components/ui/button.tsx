import type { MouseEvent, ReactNode } from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { type VariantProps } from "class-variance-authority"
import { Check, LoaderCircle } from "lucide-react"

import { buttonVariants } from "@/components/ui/button-variants"
import { cn } from "@/lib/utils"

type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    /**
     * La acción está en curso. El botón conserva su ancho y su color, no
     * admite otro clic y, si la espera pasa de 180 ms, cambia la etiqueta por
     * un aro: un guardado rápido no parpadea. Sustituye a «Guardando…» y a
     * `disabled={saving}`. docs/design-system.md · Esperas en el botón.
     */
    pending?: boolean
    /** La acción ha salido bien: un check se escribe donde estaba el aro. */
    done?: boolean
  }

function Button({
  className,
  variant = "default",
  size = "default",
  pending,
  done,
  children,
  onClick,
  ...props
}: ButtonProps) {
  // Sin estas dos props el botón es el de siempre, sin envoltorio.
  const tracked = pending !== undefined || done !== undefined
  const busy = Boolean(pending || done)
  let content: ReactNode = children
  if (tracked) {
    content = (
      <>
        <span
          className={cn(
            // `gap-[inherit]`: el icono y el texto guardan la separación del botón.
            "inline-flex min-w-0 items-center justify-center gap-[inherit] transition-opacity duration-(--dur-micro) ease-(--ease-swap)",
            pending && "opacity-0 delay-[180ms]",
            done && "opacity-0",
          )}
        >
          {children}
        </span>
        {busy && (
          <span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
            {done ? (
              <Check className="motion-safe:animate-draw [stroke-dasharray:23]" />
            ) : (
              <span className="animate-in fade-in fill-mode-both delay-[180ms] duration-(--dur-micro)">
                <LoaderCircle className="animate-spin" />
              </span>
            )}
          </span>
        )}
        {done && (
          <span role="status" className="sr-only">
            Hecho
          </span>
        )}
      </>
    )
  }
  return (
    <ButtonPrimitive
      data-slot="button"
      data-busy={busy || undefined}
      aria-busy={pending || undefined}
      className={cn(buttonVariants({ variant, size, className }), tracked && "relative", pending && "cursor-progress")}
      // Mientras espera no se apaga: sigue con su color, pero un segundo clic
      // (o un Intro) no hace nada ni envía el formulario.
      onClick={busy ? (e: MouseEvent<HTMLButtonElement>) => e.preventDefault() : onClick}
      {...props}
    >
      {content}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
