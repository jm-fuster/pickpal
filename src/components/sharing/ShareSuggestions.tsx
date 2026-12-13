"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Badge, badgeTouchTarget } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  invitationText,
  pickSuggestions,
  type InviteSubject,
  type ShareContact,
} from "@/lib/shareSuggestions";

/**
 * Con quién compartes ya algo, al compartir una ficha o una lista. Tocar una
 * rellena el email; compartir sigue siendo el botón, porque una ficha lleva
 * alergias y el último paso tiene que ser a propósito.
 *
 * Se monta al abrir el diálogo, así que pide las sugerencias cada vez que se
 * abre. Si fallan, no sale nada.
 */
export function ShareSuggestions({
  exclude,
  selected,
  onPick,
}: {
  /** Emails que ya tienen acceso. */
  exclude: Array<string | null | undefined>;
  selected: string;
  onPick: (email: string) => void;
}) {
  const [contacts, setContacts] = useState<ShareContact[]>([]);

  useEffect(() => {
    let alive = true;
    fetch("/api/share-contacts")
      .then((res) => (res.ok ? res.json() : { contacts: [] }))
      .then((data: { contacts?: ShareContact[] }) => {
        if (alive) setContacts(data.contacts ?? []);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const suggestions = pickSuggestions(contacts, exclude);
  if (suggestions.length === 0) return null;
  const current = selected.trim().toLowerCase();

  return (
    <div role="group" aria-label="Con quién compartes ya" className="flex flex-wrap gap-2 pointer-coarse:gap-y-3">
      {suggestions.map((s) => {
        const on = current === s.email;
        return (
          <Badge
            key={s.email}
            variant="outline"
            className={cn(
              "cursor-pointer gap-1.5 pl-0.5 press hover:bg-muted active:bg-muted",
              on && "bg-muted ring-1 ring-primary",
              badgeTouchTarget,
            )}
            title={s.email}
            render={<button type="button" aria-pressed={on} onClick={() => onPick(s.email)} />}
          >
            <span
              aria-hidden
              className="grid size-4 shrink-0 place-items-center rounded-full bg-secondary text-[0.625rem] font-semibold text-secondary-foreground"
            >
              {s.initial}
            </span>
            <span className="min-w-0 truncate">{s.label}</span>
            <span className="sr-only">, {s.email}</span>
          </Badge>
        );
      })}
    </div>
  );
}

/**
 * El email no tiene cuenta: en vez de un error, un texto para mandárselo tú.
 * En el móvil abre el menú de compartir del sistema; en el ordenador lo copia.
 * PickPal no envía nada ni guarda ese email.
 */
export function InviteWithoutAccount({ subject, email }: { subject: InviteSubject; email: string }) {
  // Solo en táctil: en el ordenador, Chrome también tiene `navigator.share`,
  // pero ahí lo útil es copiarlo y pegarlo donde se quiera.
  const [canShare] = useState(
    () =>
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      window.matchMedia("(pointer: coarse)").matches,
  );

  // «Copiada» sale en el propio botón, donde se ha tocado, y no en un aviso.
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const send = async () => {
    const text = invitationText(subject, email, `${window.location.origin}/`);
    if (canShare) {
      try {
        await navigator.share({ text });
      } catch {
        // Cerrar el menú de compartir también lanza: no es un error.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1900);
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 p-3">
      <p className="text-sm text-muted-foreground">No tiene PickPal todavía.</p>
      <Button type="button" variant="outline" size="sm" onClick={send}>
        <span className="inline-grid">
          <span
            className={cn(
              "col-start-1 row-start-1 transition-[opacity,translate] duration-(--dur-swap) ease-(--ease-paper)",
              copied && "opacity-0 motion-safe:-translate-y-1.5",
            )}
          >
            {canShare ? "Enviar invitación" : "Copiar invitación"}
          </span>
          <span
            aria-hidden
            className={cn(
              "col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5 transition-[opacity,translate] duration-(--dur-swap) ease-(--ease-paper)",
              !copied && "opacity-0 motion-safe:translate-y-1.5",
            )}
          >
            <Check className={cn(copied && "motion-safe:animate-draw [stroke-dasharray:23]")} />
            Copiada
          </span>
        </span>
        <span role="status" className="sr-only">
          {copied ? "Invitación copiada" : ""}
        </span>
      </Button>
    </div>
  );
}
