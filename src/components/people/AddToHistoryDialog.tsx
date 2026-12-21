"use client";

import { FormError } from "@/components/layout/FormError";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { REACTIONS } from "@/lib/options";
import { userErrorMessage } from "@/lib/errors";
import { parsePriceInput, priceInputValue } from "@/lib/price";
import { PriceInput } from "@/components/people/PriceInput";

export type HistoryValues = {
  occasionLabel: string;
  reaction: "loved" | "ok" | "bad";
  year?: number;
  notes?: string;
  priceCents?: number;
};

const MAX_OCCASION = 40;

/**
 * Pasar al historial de regalos algo que ya se ha regalado. Lo usan las ideas
 * guardadas («Lo regalé») y los elementos marcados de una lista ajena («Ya se
 * lo he regalado», decisión 16 de docs/encargo-lista.md).
 *
 * Una idea guardada trae su ocasión y no se pregunta. Un elemento de lista no
 * tiene: se propone `defaultOccasion` (la fecha de la ficha más cercana a hoy)
 * y se puede cambiar.
 *
 * El estado se siembra al montar; quien lo usa le pone `key` por elemento
 * para que cada apertura empiece en blanco.
 */
export function AddToHistoryDialog({
  gift,
  fixedOccasion,
  defaultOccasion = "",
  defaultPriceCents,
  priceFrom,
  onClose,
  onConfirm,
}: {
  /** `null` = cerrado. */
  gift: { title: string } | null;
  /** Ocasión que ya trae el regalo (ideas guardadas). Si existe, no se pregunta. */
  fixedOccasion?: string;
  defaultOccasion?: string;
  /** Lo que ibas a gastar, si era un precio y no una horquilla: sale relleno. */
  defaultPriceCents?: number | null;
  /** De quiénes es ese precio, si lo regaláis varios: «Ana y tú». */
  priceFrom?: string;
  onClose: () => void;
  onConfirm: (values: HistoryValues) => Promise<void>;
}) {
  const [occasion, setOccasion] = useState(fixedOccasion ?? defaultOccasion);
  const [reaction, setReaction] = useState("");
  const [year, setYear] = useState("");
  const [notes, setNotes] = useState("");
  const [price, setPrice] = useState(priceInputValue(defaultPriceCents));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const occasionLabel = (fixedOccasion ?? occasion).trim();

  const handleConfirm = async () => {
    if (!reaction || !occasionLabel) return;
    // El <input type=number> no impide teclear años fuera de [1900, 2100]; sin
    // este guard el server los rechaza con un toast genérico. Validamos antes
    // para dar un mensaje preciso.
    const parsedYear = year ? parseInt(year, 10) : undefined;
    if (
      parsedYear !== undefined &&
      (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2100)
    ) {
      setError("El año debe estar entre 1900 y 2100.");
      return;
    }
    const priceCents = parsePriceInput(price);
    if (priceCents === "invalid") {
      setError("Escribe el precio como 40 o 39,99.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onConfirm({
        occasionLabel,
        reaction: reaction as HistoryValues["reaction"],
        year: parsedYear,
        notes: notes || undefined,
        priceCents: priceCents ?? undefined,
      });
      onClose();
    } catch (err) {
      setError(userErrorMessage(err, "No se pudo guardar en el historial"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={gift !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Añadir al historial de regalos</DialogTitle>
          <DialogDescription>
            {gift?.title}
            {fixedOccasion ? `, para ${fixedOccasion}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {fixedOccasion === undefined && (
            <div className="space-y-2">
              <Label htmlFor="history-occasion">Ocasión</Label>
              <Input
                id="history-occasion"
                maxLength={MAX_OCCASION}
                placeholder="Cumpleaños, Navidad…"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
              />
            </div>
          )}
          <div className="space-y-2">
            <Label>Reacción</Label>
            <Select value={reaction} onValueChange={(v) => setReaction(v ?? "")}>
              <SelectTrigger aria-label="Reacción">
                <SelectValue placeholder="¿Cómo le sentó?" />
              </SelectTrigger>
              <SelectContent>
                {REACTIONS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="history-year">Año (opcional)</Label>
            <Input
              id="history-year"
              type="number"
              min={1900}
              max={2100}
              placeholder={String(new Date().getFullYear())}
              value={year}
              onChange={(e) => setYear(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="history-price">Precio{priceFrom ? `, entre ${priceFrom}` : ""} (opcional)</Label>
            <PriceInput id="history-price" value={price} onChange={(e) => setPrice(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="history-notes">Notas (opcional)</Label>
            <Textarea
              id="history-notes"
              rows={2}
              placeholder="Le encantó, pero la talla era pequeña…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>
        <FormError message={error} />
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={saving}>Cancelar</Button>} />
          <Button
            onClick={handleConfirm}
            disabled={!reaction || !occasionLabel} pending={saving}
          >
            Añadir al historial
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
