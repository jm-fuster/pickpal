"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { userErrorMessage } from "@/lib/errors";
import { InviteWithoutAccount, ShareSuggestions } from "@/components/sharing/ShareSuggestions";
import { MAX_LIST_READERS, READERS_COUNTER_FROM } from "@/lib/listLimits";

/**
 * «Quién la ve» en /mi-lista. La lista de lectores es reactiva
 * (`api.lists.myReaders`): si alguien deja tu lista, desaparece al momento.
 * Los emails viven en Clerk y se piden a `/api/lista/share` cada vez que
 * cambia quién la ve.
 *
 * El texto fijo de arriba no es decoración: las marcas que el dueño no ve son
 * lo contrario de lo que nadie espera, y sin el aviso parecería un fallo
 * (decisión 7 de docs/encargo-lista.md).
 */
export function ListReaders({ listId, forName }: { listId?: Id<"managedLists">; forName?: string } = {}) {
  const { isLoaded, isSignedIn } = useAuth();
  const readers = useQuery(api.lists.myReaders, isLoaded && isSignedIn ? (listId ? { listId } : {}) : "skip");
  const apiUrl = listId ? `/api/lista/share?lista=${encodeURIComponent(listId)}` : "/api/lista/share";
  const revoke = useMutation(api.lists.revoke);

  const [emails, setEmails] = useState<Record<string, string | null>>({});
  const [email, setEmail] = useState("");
  // El último email que no tenía cuenta: mientras no se cambie, se ofrece la invitación.
  const [noAccount, setNoAccount] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<{ shareId: Id<"listShares">; label: string } | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [open, setOpen] = useState(false);

  const readersKey = readers?.map((r) => r.shareId).join(",") ?? "";

  useEffect(() => {
    if (!readersKey) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(apiUrl);
        if (!res.ok) return;
        const data: { readers: Array<{ shareId: string; email: string | null }> } = await res.json();
        if (!cancelled) {
          setEmails(Object.fromEntries(data.readers.map((r) => [r.shareId, r.email])));
        }
      } catch {
        // Los emails son una comodidad: sin ellos la lista sigue funcionando.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [readersKey, apiUrl]);

  const handleInvite = async () => {
    // Intro dos veces gastaba dos consultas del cupo de invitar.
    if (inviting) return;
    setInviting(true);
    try {
      const res = await fetch("/api/lista/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(listId ? { email, listId } : { email }),
      });
      const data = await res.json();
      if (res.status === 404 && data.code === "no_account") {
        setNoAccount(email);
        return;
      }
      if (!res.ok) {
        toast.error(data.error ?? "No se pudo compartir tu lista.");
        return;
      }
      toast.success(data.emailed ? "Lista compartida. Le avisamos por correo." : "Lista compartida");
      setEmail("");
    } catch {
      toast.error("No se pudo compartir tu lista.");
    } finally {
      setInviting(false);
    }
  };

  const handleRevoke = async () => {
    if (!removing) return;
    setRevoking(true);
    try {
      await revoke({ shareId: removing.shareId });
      toast.success("Ya no ve tu lista");
      setRemoving(null);
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudo quitar el acceso"));
    } finally {
      setRevoking(false);
    }
  };

  const readerCount = readers?.length ?? 0;
  const full = readerCount >= MAX_LIST_READERS;

  return (
    <>
      <Button size="sm" className="shrink-0 rounded-full hover:bg-primary/80" onClick={() => setOpen(true)}>
        {readerCount > 0 ? `Compartir · ${readerCount}` : "Compartir"}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" className="mx-auto max-h-[85dvh] w-full max-w-lg gap-4 overflow-y-auto rounded-t-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2">
          <SheetTitle className="font-heading text-xl font-semibold">
            {readerCount === 0 ? "Compartir" : readerCount === 1 ? "La ve 1 persona" : `La ven ${readerCount} personas`}
          </SheetTitle>
          {readerCount >= READERS_COUNTER_FROM && (
            <span className="ml-auto text-xs text-muted-foreground">
              {readerCount} de {MAX_LIST_READERS}
            </span>
          )}
        </div>
        <SheetDescription className="text-sm text-muted-foreground">
          {forName
            ? `Pueden marcar lo que regalan a ${forName}. Tú ves qué está cogido, no quién.`
            : "Pueden marcar lo que te regalan. Tú no lo ves."}
        </SheetDescription>

        {readers === undefined ? (
          <div aria-hidden className="h-10 rounded-lg border border-dashed border-border/60 motion-safe:animate-pulse" />
        ) : readers.length === 0 ? null : (
          <ul className="space-y-1.5 text-sm">
            {readers.map((r) => {
              const label = emails[r.shareId] ?? "Cuenta de PickPal";
              return (
                <li key={r.shareId} className="flex items-center justify-between gap-2">
                  <span className="truncate">{label}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="shrink-0 text-destructive hover:text-destructive"
                    onClick={() => setRemoving({ shareId: r.shareId, label })}
                  >
                    Quitar
                  </Button>
                </li>
              );
            })}
          </ul>
        )}

        {full ? (
          <p className="border-t border-border/50 pt-4 text-sm text-muted-foreground">
            Tu lista ya la ven {MAX_LIST_READERS} personas, el máximo. Quita a alguien para invitar a otra.
          </p>
        ) : (
          <div className="space-y-2 border-t border-border/50 pt-4">
            <Label htmlFor="lista-share-email">Email</Label>
            <div className="flex gap-2">
              <Input
                id="lista-share-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setNoAccount(null);
                }}
                placeholder="pareja@email.com"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && email) handleInvite();
                }}
              />
              <Button onClick={handleInvite} disabled={inviting || !email} className="hover:bg-primary/80">
                {inviting ? "Compartiendo…" : "Compartir"}
              </Button>
            </div>
            {noAccount !== null && noAccount === email ? (
              <InviteWithoutAccount
                subject={forName ? { kind: "managed", forName } : { kind: "list" }}
                email={noAccount}
              />
            ) : readers !== undefined && (readers.length === 0 || Object.keys(emails).length > 0) ? (
              // Tras cargar los emails de quien ya la ve, para no sugerirlo.
              <ShareSuggestions
                exclude={Object.values(emails)}
                selected={email}
                onPick={(picked) => {
                  setEmail(picked);
                  setNoAccount(null);
                }}
              />
            ) : null}
          </div>
        )}
      </SheetContent>
      </Sheet>

      <Dialog open={removing !== null} onOpenChange={(open) => { if (!open) setRemoving(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Quitarle el acceso?</DialogTitle>
            <DialogDescription>
              {removing?.label} dejará de ver {forName ? `la lista de ${forName}` : "tu lista"}. Si cambias de idea, tendrás que
              volver a invitarle.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={revoking}>Cancelar</Button>} />
            <Button variant="destructive" onClick={handleRevoke} disabled={revoking}>
              {revoking ? "Quitando…" : "Quitar acceso"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
