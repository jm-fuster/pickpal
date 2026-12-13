"use client";

import { FormError } from "@/components/layout/FormError";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { userErrorMessage } from "@/lib/errors";
import { MAX_MANAGED_LISTS } from "@/lib/listLimits";

const things = (n: number) => (n === 1 ? "1 cosa" : `${n} cosas`);
const firstName = (name: string) => name.trim().split(/[\s@]+/)[0];

const ROW =
  "flex items-center justify-between gap-3 py-3 text-sm transition-colors hover:bg-muted/40";

function ListRow({ href, title, sub }: { href: string; title: string; sub: string }) {
  return (
    <li>
      <Link href={href} className={ROW}>
        <span className="min-w-0">
          <span className="block font-medium">{title}</span>
          <span className="text-xs text-muted-foreground">{sub}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}

/**
 * Bajo «Mi lista», las otras listas en dos grupos (8-dic-2026):
 *
 * - «Te las comparten»: las que lees. Llevan a su ficha, donde se marcan.
 * - «Listas que gestionas»: las de quien no tiene cuenta (casi siempre un niño)
 * que llevas tú, cada una con su página (docs/encargo-listas-ninos.md, opción
 * A). Solo el nombre de pila: ni edad ni fecha de nacimiento. Se crean desde
 * el «⋯» de «Mi lista» («Crear una lista para otra persona»); sin ninguna, la
 * sección no aparece.
 */
export function ManagedListsCard({
  creating,
  onCreatingChange,
}: {
  creating: boolean;
  onCreatingChange: (creating: boolean) => void;
}) {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  const lists = useQuery(api.lists.myManagedLists, isLoaded && isSignedIn ? {} : "skip");
  const shared = useQuery(api.lists.sharedSummary, isLoaded && isSignedIn ? {} : "skip");
  const createList = useMutation(api.lists.createManagedList);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (lists === undefined) return null;
  const full = lists.length >= MAX_MANAGED_LISTS;

  const handleCreate = async () => {
    // Intro dos veces (o la tecla repetida) creaba dos listas iguales, y cada
    // una gasta un hueco de los 5 y una del cupo del día.
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      const listId = await createList({ forName: name });
      router.push(`/mi-lista/llevas/${listId}`);
    } catch (err) {
      setError(userErrorMessage(err, "No se pudo crear la lista"));
      setSaving(false);
    }
  };

  return (
    <>
      {shared && shared.length > 0 && (
        <section aria-labelledby="listas-compartidas" className="space-y-2">
          <h2 id="listas-compartidas" className="font-heading text-base font-semibold">
            Te las comparten
          </h2>
          <ul className="divide-y divide-border/60 border-y border-border/60">
            {shared.map((l) => (
              <ListRow
                key={l.shareId}
                href={l.personId ? `/seres-queridos/${l.personId}#lista` : "/seres-queridos"}
                title={`Lista de ${l.forName ?? (l.ownerName ? firstName(l.ownerName) : "alguien")}`}
                sub={l.mineCount > 0 ? `${things(l.itemCount)} · ${l.mineCount === 1 ? "1 la regalas tú" : `${l.mineCount} las regalas tú`}` : things(l.itemCount)}
              />
            ))}
          </ul>
        </section>
      )}

      {lists.length > 0 && (
        <section aria-labelledby="listas-gestionas" className="space-y-2">
          <h2 id="listas-gestionas" className="font-heading text-base font-semibold">
            Listas que gestionas
          </h2>
          <ul className="divide-y divide-border/60 border-y border-border/60">
            {lists.map((l) => (
              <ListRow
                key={l.listId}
                href={`/mi-lista/llevas/${l.listId}`}
                title={`Lista de ${l.forName}`}
                sub={`${things(l.itemCount)} · la escribes tú`}
              />
            ))}
          </ul>
        </section>
      )}

      <Dialog open={creating} onOpenChange={(o) => !saving && onCreatingChange(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lista para otra persona</DialogTitle>
          </DialogHeader>
          {full ? (
            <p className="text-sm text-muted-foreground">
              Ya llevas {MAX_MANAGED_LISTS} listas, el máximo. Borra alguna para empezar otra.
            </p>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="lista-a-cargo-nombre">¿Para quién es?</Label>
              <Input
                id="lista-a-cargo-nombre"
                value={name}
                maxLength={40}
                autoFocus
                placeholder="Lucía"
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && name.trim()) void handleCreate();
                }}
              />
              <p className="text-xs text-muted-foreground">Para quien no tiene cuenta. Basta el nombre de pila.</p>
            </div>
          )}
          <FormError message={error} />
          <DialogFooter>
            <Button variant="outline" onClick={() => onCreatingChange(false)} disabled={saving}>
              Cancelar
            </Button>
            {!full && (
              <Button onClick={handleCreate} disabled={!name.trim()} pending={saving}>
                Crear la lista
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
