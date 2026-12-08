import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Campo de importe en euros con el «€» dentro, como el precio de «Mi lista». */
export function PriceInput({ className, ...props }: ComponentProps<typeof Input>) {
  return (
    <div className={cn("relative max-w-40", className)}>
      <Input inputMode="decimal" autoComplete="off" placeholder="40" className="pr-7" {...props} />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
      >
        €
      </span>
    </div>
  );
}
