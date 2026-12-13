"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Una foto que no aparece de golpe: su hueco ya tiene el tono de fondo y la
 * imagen entra con un fundido cuando termina de cargar. `className` va en el
 * hueco (medidas, radio); la imagen lo llena. Si ya estaba en caché, sale
 * puesta, sin fundido. docs/design-system.md · Animaciones.
 */
export function FadeImg({ className, alt = "", ...props }: ComponentProps<"img">) {
  const show = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0) img.dataset.loaded = "true";
  };
  return (
    <span className={cn("block overflow-hidden bg-muted/40", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        loading="lazy"
        {...props}
        alt={alt}
        ref={show}
        onLoad={(e) => {
          e.currentTarget.dataset.loaded = "true";
          props.onLoad?.(e);
        }}
        className="size-full object-cover opacity-0 transition-opacity duration-300 ease-(--ease-swap) data-[loaded=true]:opacity-100"
      />
    </span>
  );
}
