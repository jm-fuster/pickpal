"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
} from "@/components/ui/select";
import { PersonPickerAvatar, type PickablePerson } from "@/components/lista/PersonPickerAvatar";
import { RELATIONSHIPS } from "@/lib/options";
import { userErrorMessage } from "@/lib/errors";
import { suggestedPerson } from "@/lib/suggestedPerson";

// Valor del selector que no es una ficha: pasa al alta, en el mismo diálogo.
const CREATE = "__crear";

/**
 * «Mover a otra ficha…» desde el «⋯» de la lista recibida (12-dic-2026). El
 * menú se queda en dos filas aunque la libreta tenga muchas fichas: elegir
 * vive aquí, con el mismo selector que la tarjeta de lista recién llegada (la
 * que se llama igual arriba, «Crear ficha de…» al final). La ficha en la que
 * está ahora no sale. Sin más fichas, abre directamente el alta.
 *
 * Lo que habías marcado para una fecha de la ficha anterior se queda sin
 * ocasión: `occasionOf` solo la da si la fecha es de la ficha nueva.
 */
export function MoveListDialog({
  open,
  onOpenChange,
  shareId,
  listName,
  forName,
  ownerName,
  personId,
  people,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shareId: Id<"listShares">;
  /** De quién es la lista, como la nombra el título: «Marta». */
  listName: string;
  /** Para quién es, si es una lista a cargo: entonces la ficha es la suya. */
  forName: string | null;
  ownerName: string | null;
  /** La ficha en la que está ahora. */
  personId: Id<"people">;
  people: PickablePerson[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Se monta al abrir: cada vez empieza sin nada elegido. */}
        {open && (
          <MoveListForm
            shareId={shareId}
            listName={listName}
            forName={forName}
            ownerName={ownerName}
            personId={personId}
            people={people}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function MoveListForm({
  shareId,
  listName,
  forName,
  ownerName,
  personId,
  people,
  onDone,
}: {
  shareId: Id<"listShares">;
  listName: string;
  forName: string | null;
  ownerName: string | null;
  personId: Id<"people">;
  people: PickablePerson[];
  onDone: () => void;
}) {
  const associate = useMutation(api.lists.associate);
  const createPerson = useMutation(api.people.create);

  const others = people.filter((p) => p._id !== personId);
  const suggested = suggestedPerson(others, forName ?? ownerName);
  const rest = others.filter((p) => p._id !== suggested?._id);
  const newFor = forName ?? ownerName;
  const createLabel = newFor ? `Crear ficha de ${newFor}` : "Crear ficha nueva";

  const [chosen, setChosen] = useState<Id<"people"> | null>(null);
  const [creating, setCreating] = useState(others.length === 0);
  const [newName, setNewName] = useState(newFor ?? "");
  const [newRelationship, setNewRelationship] = useState("");
  const [busy, setBusy] = useState(false);
  const chosenPerson = others.find((p) => p._id === chosen);

  const withBusy = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    try {
      await action();
      onDone();
    } catch (err) {
      toast.error(userErrorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const handleMove = () =>
    withBusy(async () => {
      if (!chosenPerson) return;
      await associate({ shareId, personId: chosenPerson._id });
      toast.success(`Lista movida a la ficha de ${chosenPerson.name}`);
    }, "No se pudo mover la lista");

  const handleCreate = () =>
    withBusy(async () => {
      const name = newName.trim();
      const newId = await createPerson({ name, relationship: newRelationship, interests: [] });
      await associate({ shareId, personId: newId });
      toast.success(`Ficha de ${name} creada, con su lista`);
    }, "No se pudo crear la ficha");

  return (
    <>
      <DialogHeader>
        <DialogTitle>Mover la lista de {listName}</DialogTitle>
      </DialogHeader>

      {creating ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`mover-nombre-${shareId}`}>Nombre</Label>
            <Input
              id={`mover-nombre-${shareId}`}
              value={newName}
              maxLength={80}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`mover-relacion-${shareId}`}>Relación</Label>
            <Select value={newRelationship} onValueChange={(v) => setNewRelationship(v ?? "")}>
              <SelectTrigger id={`mover-relacion-${shareId}`} className="w-full">
                <span className={!newRelationship ? "text-subtle-foreground" : ""}>
                  {RELATIONSHIPS.find((r) => r.value === newRelationship)?.label ?? "Relación…"}
                </span>
              </SelectTrigger>
              <SelectContent>
                {RELATIONSHIPS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : (
        <Select
          value={chosen ?? ""}
          onValueChange={(v) => {
            if (v === CREATE) setCreating(true);
            else setChosen((v as Id<"people">) || null);
          }}
        >
          <SelectTrigger aria-label="Elige su ficha" className="w-full">
            {chosenPerson ? (
              <span className="flex min-w-0 items-center gap-2">
                <PersonPickerAvatar person={chosenPerson} />
                <span className="truncate">{chosenPerson.name}</span>
              </span>
            ) : (
              <span className="text-subtle-foreground">Elige su ficha…</span>
            )}
          </SelectTrigger>
          <SelectContent>
            {suggested && (
              <>
                <SelectItem value={suggested._id} className="py-1.5">
                  <PersonPickerAvatar person={suggested} />
                  <span className="truncate">{suggested.name}</span>
                  <span className="ml-auto pl-2 text-xs text-muted-foreground">Mismo nombre</span>
                </SelectItem>
                <SelectSeparator />
              </>
            )}
            {rest.map((p) => (
              <SelectItem key={p._id} value={p._id} className="py-1.5">
                <PersonPickerAvatar person={p} />
                <span className="truncate">{p.name}</span>
              </SelectItem>
            ))}
            <SelectSeparator />
            <SelectItem value={CREATE} className="py-1.5 text-brand">
              <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <Plus className="size-3.5" />
              </span>
              {createLabel}
            </SelectItem>
          </SelectContent>
        </Select>
      )}

      <DialogFooter>
        {creating && others.length > 0 ? (
          <Button variant="outline" onClick={() => setCreating(false)} disabled={busy}>
            Atrás
          </Button>
        ) : (
          <DialogClose render={<Button variant="outline" disabled={busy}>Cancelar</Button>} />
        )}
        {creating ? (
          <Button onClick={handleCreate} disabled={busy || !newName.trim() || !newRelationship}>
            Crear y mover
          </Button>
        ) : (
          <Button onClick={handleMove} disabled={busy || !chosenPerson}>
            Mover
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
