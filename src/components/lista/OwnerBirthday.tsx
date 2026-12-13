"use client";

import { FormError } from "@/components/layout/FormError";
import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { PencilLine } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { formatDayMonth } from "@/lib/dates";
import { userErrorMessage } from "@/lib/errors";

const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

type Birthday = { month: number; day: number } | null;

/**
 * Tu cumpleaños, para quien lee tu lista: lo ve en tu lista dentro de su ficha
 * y puede añadirlo como fecha con un toque. Solo día y mes; el año no hace
 * falta para regalar y es un dato que no tiene por qué saber nadie.
 *
 * Con `editing` lo abre quien lo usa (el «⋯» de «Mi lista», desde el
 * 2-nov-2026) y, cerrado, no pinta nada: la fecha sale en el propio menú. Sin
 * él, es la línea de siempre con su lápiz.
 */
export function OwnerBirthday({
  listId,
  forName,
  editing: controlledEditing,
  onEditingChange,
}: {
  listId?: Id<"managedLists">;
  forName?: string;
  editing?: boolean;
  onEditingChange?: (editing: boolean) => void;
} = {}) {
  const { isLoaded, isSignedIn } = useAuth();
  const args = listId ? { listId } : {};
  const birthday = useQuery(api.lists.myBirthday, isLoaded && isSignedIn ? args : "skip");
  const setBirthday = useMutation(api.lists.setBirthday);
  const [ownEditing, setOwnEditing] = useState(false);
  const controlled = controlledEditing !== undefined;
  const editing = controlled ? controlledEditing : ownEditing;
  const setEditing = (value: boolean) => (controlled ? onEditingChange?.(value) : setOwnEditing(value));

  if (birthday === undefined) return null;

  if (editing) {
    return (
      <BirthdayEditor
        initial={birthday}
        forName={forName}
        onSave={async (value) => {
          await setBirthday({ ...args, birthday: value });
          setEditing(false);
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  if (controlled) return null;

  if (!birthday) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="w-fit text-left text-sm text-muted-foreground underline-offset-4 press hover:text-foreground hover:underline"
      >
        {forName ? `Añadir el cumpleaños de ${forName}` : "Añadir tu cumpleaños para quien te regala"}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      <p className="min-w-0 flex-1 text-muted-foreground">
        <span className="text-foreground">{forName ? "Su cumpleaños:" : "Tu cumpleaños:"}</span> {formatDayMonth(birthday.month, birthday.day)}
      </p>
      <Button variant="ghost" size="icon-sm" aria-label={forName ? `Editar el cumpleaños de ${forName}` : "Editar tu cumpleaños"} title="Editar" onClick={() => setEditing(true)}>
        <PencilLine className="size-3.5" aria-hidden />
      </Button>
    </div>
  );
}

/** El día y el mes, en dos desplegables. Nace con lo guardado cada vez que se abre. */
function BirthdayEditor({
  initial,
  forName,
  onSave,
  onCancel,
}: {
  initial: Birthday;
  forName?: string;
  onSave: (value: Birthday) => Promise<void>;
  onCancel: () => void;
}) {
  const [month, setMonth] = useState<number | null>(initial?.month ?? null);
  const [day, setDay] = useState<number | null>(initial?.day ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (value: Birthday) => {
    setError(null);
    setSaving(true);
    try {
      await onSave(value);
    } catch (err) {
      setError(userErrorMessage(err, "No se pudo guardar tu cumpleaños"));
    } finally {
      setSaving(false);
    }
  };

  const maxDay = month ? DAYS_IN_MONTH[month - 1] : 31;
  const validDay = day !== null && day <= maxDay ? day : null;
  return (
    <div className="space-y-3 rounded-xl border border-dashed border-border/70 bg-background/40 p-4">
      <p className="text-sm font-medium">{forName ? `El cumpleaños de ${forName}, para quien le regala` : "Tu cumpleaños, para quien te regala"}</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="cumple-dia" className="text-xs text-muted-foreground">Día</Label>
          <Select value={validDay ? String(validDay) : ""} onValueChange={(v) => setDay(v ? Number(v) : null)}>
            <SelectTrigger id="cumple-dia" size="sm" className="w-20">
              <span>{validDay ?? "—"}</span>
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: maxDay }, (_, i) => (
                <SelectItem key={i + 1} value={String(i + 1)}>{i + 1}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cumple-mes" className="text-xs text-muted-foreground">Mes</Label>
          <Select value={month ? String(month) : ""} onValueChange={(v) => setMonth(v ? Number(v) : null)}>
            <SelectTrigger id="cumple-mes" size="sm" className="w-36">
              <span>{month ? MONTHS[month - 1] : "—"}</span>
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map((m, i) => (
                <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <FormError message={error} />
      <div className="flex flex-wrap justify-end gap-2">
        {initial && (
          <Button variant="ghost" size="sm" onClick={() => save(null)} disabled={saving}>
            Quitarlo
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button
          size="sm"
          disabled={!month || !validDay} pending={saving}
          onClick={() => month && validDay && save({ month, day: validDay })}
        >
          Guardar
        </Button>
      </div>
    </div>
  );
}
