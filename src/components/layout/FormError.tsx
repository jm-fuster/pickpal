import { cn } from "@/lib/utils";

/**
 * El fallo al guardar un formulario, encima de sus botones: se dice donde se
 * ha tocado y se queda hasta el siguiente intento, en vez de un aviso abajo
 * que se va solo. `role="alert"` lo anuncia al aparecer.
 * docs/design-system.md · Errores en el sitio.
 */
export function FormError({ message, className }: { message?: string | null; className?: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className={cn(
        "text-sm text-destructive motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-200",
        className,
      )}
    >
      {message}
    </p>
  );
}
