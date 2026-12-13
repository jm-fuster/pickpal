"use client"

import * as React from "react"
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

function Sheet({ ...props }: SheetPrimitive.Root.Props) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({ className, ...props }: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/10 transition-opacity duration-[240ms] ease-(--ease-swap) data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs",
        className
      )}
      {...props}
    />
  )
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: "top" | "right" | "bottom" | "left"
  showCloseButton?: boolean
}) {
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        data-side={side}
        className={cn(
          "fixed z-50 flex flex-col gap-4 bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition-[translate,opacity] duration-[340ms] ease-(--ease-paper) data-ending-style:duration-[220ms] data-ending-style:ease-(--ease-swap) motion-reduce:data-ending-style:opacity-0 motion-reduce:data-starting-style:opacity-0 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:motion-safe:translate-y-full data-[side=bottom]:data-starting-style:motion-safe:translate-y-full data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:data-ending-style:motion-safe:-translate-x-full data-[side=left]:data-starting-style:motion-safe:-translate-x-full data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:data-ending-style:motion-safe:translate-x-full data-[side=right]:data-starting-style:motion-safe:translate-x-full data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=top]:data-ending-style:motion-safe:-translate-y-full data-[side=top]:data-starting-style:motion-safe:-translate-y-full data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm",
          className
        )}
        {...props}
      >
        {side === "bottom" && <SheetGrab />}
        {children}
        {side === "bottom" && <SheetPrimitive.Close data-sheet-closer hidden tabIndex={-1} aria-hidden />}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="sheet-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-3 right-3"
                size="icon-sm"
              />
            }
          >
            <XIcon
            />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Popup>
    </SheetPortal>
  )
}

const EASE_PAPER = "cubic-bezier(0.22, 1, 0.36, 1)"
const EASE_SWAP = "cubic-bezier(0.4, 0, 0.2, 1)"

/**
 * La franja de arriba de una hoja inferior, la del asa: tirando de ella hacia
 * abajo la hoja sigue al dedo y, al soltar, se cierra (más de un 30 % de su
 * alto, o un gesto rápido) o vuelve a su sitio. Solo la franja, para no pelear
 * con el scroll del contenido. docs/design-system.md · Hoja inferior.
 */
function SheetGrab() {
  const drag = React.useRef<{ y: number; dy: number; at: number } | null>(null)
  // La franja es hija directa de la hoja.
  const sheetOf = (grab: HTMLElement) => grab.parentElement

  const end = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = sheetOf(e.currentTarget)
    const d = drag.current
    drag.current = null
    if (!el || !d) return
    el.style.transition = ""
    el.style.translate = ""
    if (d.dy < 1) return
    const speed = d.dy / Math.max(1, performance.now() - d.at)
    const close = d.dy > el.offsetHeight * 0.3 || (speed > 0.5 && d.dy > 24)
    // Sale, o vuelve, desde donde la soltó el dedo.
    el.animate([{ translate: `0 ${d.dy}px` }, { translate: close ? "0 100%" : "0 0" }], {
      duration: close ? 200 : 240,
      easing: close ? EASE_SWAP : EASE_PAPER,
      fill: close ? "forwards" : "none",
    })
    if (close) el.querySelector<HTMLButtonElement>("[data-sheet-closer]")?.click()
  }

  return (
    <div
      data-slot="sheet-grab"
      className="absolute inset-x-0 top-0 h-8 cursor-grab touch-none active:cursor-grabbing"
      onPointerDown={(e) => {
        const el = sheetOf(e.currentTarget)
        if (!el) return
        drag.current = { y: e.clientY, dy: 0, at: performance.now() }
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {}
        el.style.transition = "none"
      }}
      onPointerMove={(e) => {
        const d = drag.current
        const el = sheetOf(e.currentTarget)
        if (!d || !el) return
        d.dy = Math.max(0, e.clientY - d.y)
        el.style.translate = `0 ${d.dy}px`
      }}
      onPointerUp={end}
      onPointerCancel={end}
    />
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1 p-4", className)}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  )
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        "font-heading text-base font-medium text-foreground",
        className
      )}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
