"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"

import { cn } from "@/lib/utils"

function Switch({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer group/switch relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-all outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[size=default]:h-5 data-[size=default]:w-8 pointer-coarse:data-[size=default]:h-8 pointer-coarse:data-[size=default]:w-[52px] pointer-coarse:after:-inset-x-1 data-[size=sm]:h-[14px] data-[size=sm]:w-[24px] dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:bg-primary data-unchecked:bg-input data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      {/* En táctil (12-dic-2026) la pista mide 52 × 32 y el disco 28, como los
          interruptores de iOS y Android: a 32 × 20 no se veía dónde tocar. El
          disco se desplaza 22 px (50 de pista útil − 28), de ahí el −6px.
          El ::after sigue llevando la zona de toque a 48 de alto. */}
      {/* El disco es el mismo crema en los cuatro estados, así que lleva un solo
          token. Antes usaba tres (--background en claro, --primary-foreground en
          oscuro+encendido, --foreground en oscuro+apagado) que resolvían casi al
          mismo valor: uno era el fondo de la página y otro el texto del cuerpo,
          ninguno un relleno. En Figma lo espeja color/icon/on-brand-solid, el
          mismo crema. */}
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-full bg-primary-foreground ring-0 transition-transform duration-(--dur-swap) ease-(--ease-paper) group-data-[size=default]/switch:size-4 pointer-coarse:group-data-[size=default]/switch:size-7 group-data-[size=sm]/switch:size-3 group-data-[size=default]/switch:data-checked:translate-x-[calc(100%-2px)] pointer-coarse:group-data-[size=default]/switch:data-checked:translate-x-[calc(100%-6px)] group-data-[size=sm]/switch:data-checked:translate-x-[calc(100%-2px)] group-data-[size=default]/switch:data-unchecked:translate-x-0 group-data-[size=sm]/switch:data-unchecked:translate-x-0"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
