"use client";

import { useId, useState, type ReactElement } from "react";
import { toast } from "sonner";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { InviteWithoutAccount, ShareSuggestions } from "@/components/sharing/ShareSuggestions";
import { sameNameAsEmail } from "@/lib/shareSuggestions";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

/**
 * «Compartir fichas» (12-dic-2026): varias de tus fichas con una persona, de
 * una vez, para quien acaba de llegar a PickPal y no quiere crearse a toda la
 * familia. Solo salen las fichas tuyas: las que te comparten no las puedes
 * compartir tú. Las que se llaman como lo que va antes de la @ salen sin marcar
 * («Mismo nombre»): si no, tu hermano vería las ideas que guardas para él.
 *
 * La advertencia de las alergias va antes del botón, como en `ShareDialog`
 * (decisión 9 de docs/dudas.md), una vez para todas.
 */
export function BulkShareDialog({
  people,
  trigger,
}: {
  /** Solo las fichas de quien comparte. */
  people: Doc<"people">[];
  trigger: ReactElement;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<Set<Id<"people">>>(() => new Set(people.map((p) => p._id)));
  const [noAccount, setNoAccount] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const sameName = new Set(people.filter((p) => sameNameAsEmail(p.name, email)).map((p) => p._id));

  // Al cambiar el email se desmarcan las fichas que pasan a coincidir con él.
  // Las que ya coincidían no se tocan: si alguien vuelve a marcar una, manda.
  const changeEmail = (next: string) => {
    const before = new Set(people.filter((p) => sameNameAsEmail(p.name, email)).map((p) => p._id));
    const newlyMatching = people.filter((p) => !before.has(p._id) && sameNameAsEmail(p.name, next));
    if (newlyMatching.length > 0) {
      setSelected((prev) => {
        const out = new Set(prev);
        for (const p of newlyMatching) out.delete(p._id);
        return out;
      });
    }
    setEmail(next);
    setNoAccount(null);
  };

  const toggle = (personId: Id<"people">) =>
    setSelected((prev) => {
      const out = new Set(prev);
      if (out.has(personId)) out.delete(personId);
      else out.add(personId);
      return out;
    });

  const allSelected = people.every((p) => selected.has(p._id));
  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(people.map((p) => p._id)));

  const reset = (next: boolean) => {
    setOpen(next);
    // También al abrir: la lista sigue montada en escritorio, y una ficha que
    // se ocultó o se borró desde la última vez seguía marcada sin verse.
    setSelected(new Set(people.map((p) => p._id)));
    if (!next) {
      setEmail("");
      setNoAccount(null);
    }
  };

  // Solo las que se ven: nunca se comparte una ficha que no está en la lista.
  const chosen = people.filter((p) => selected.has(p._id));
  const count = chosen.length;

  const handleShare = async () => {
    setSending(true);
    try {
      const res = await fetch("/api/people/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, personIds: chosen.map((p) => p._id) }),
      });
      const data = await res.json();
      if (res.status === 404 && data.code === "no_account") {
        setNoAccount(email);
        return;
      }
      if (!res.ok) {
        toast.error(data.error ?? "No se pudo compartir.");
        return;
      }
      toast.success(count === 1 ? "Ficha compartida" : `${count} fichas compartidas`);
      reset(false);
    } catch {
      toast.error("No se pudo compartir.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger render={trigger} />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Compartir fichas</DialogTitle>
          {/* Para el lector de pantalla; a la vista ya lo dicen los campos. */}
          <DialogDescription className="sr-only">
            Elige con quién y qué fichas compartir.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={`${id}-email`}>Con</Label>
            <Input
              id={`${id}-email`}
              type="email"
              value={email}
              onChange={(e) => changeEmail(e.target.value)}
              placeholder="hermana@email.com"
              autoComplete="email"
            />
            {noAccount !== null && noAccount === email ? (
              <InviteWithoutAccount
                subject={
                  count === 1
                    ? { kind: "person", personName: chosen[0]?.name ?? "" }
                    : { kind: "people", count }
                }
                email={noAccount}
              />
            ) : (
              <ShareSuggestions exclude={[]} selected={email} onPick={changeEmail} />
            )}
          </div>

          <fieldset className="space-y-1">
            <div className="flex items-center justify-between">
              <legend className="text-sm font-medium">Fichas</legend>
              <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={toggleAll}>
                {allSelected ? "Ninguna" : "Todas"}
              </Button>
            </div>
            <ul className="max-h-[min(20rem,40dvh)] divide-y divide-border/60 overflow-y-auto">
              {people.map((p) => (
                <li key={p._id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5">
                    <input
                      type="checkbox"
                      checked={selected.has(p._id)}
                      onChange={() => toggle(p._id)}
                      className="size-4 shrink-0 rounded border-input accent-primary pointer-coarse:size-[22px]"
                    />
                    <Avatar className="size-8">
                      {p.avatarUrl ? <AvatarImage src={p.avatarUrl} alt="" /> : null}
                      <AvatarFallback className="text-xs">{initials(p.name)}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
                    {sameName.has(p._id) && (
                      // Igual que en el selector de la lista recibida.
                      <span className="shrink-0 text-xs text-muted-foreground">Mismo nombre</span>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>

          <p className="text-xs text-muted-foreground">
            Las verá y editará enteras, alergias incluidas.
          </p>
          <Button
            className="w-full"
            onClick={handleShare}
            disabled={sending || count === 0 || email.trim() === ""}
          >
            {sending
              ? "Compartiendo…"
              : count === 1
                ? "Compartir 1 ficha"
                : `Compartir ${count} fichas`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
