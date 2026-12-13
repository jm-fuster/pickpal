"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { BUDGET_CHIPS, budgetChipFor, type BudgetChipMax } from "@/lib/budgetChips";
import { userErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

/**
 * «Presupuesto» en el generador (13-dic-2026): cuatro chips que guardan el
 * tope en la ocasión elegida, que es de donde lo lee la generación. Solo
 * salen si el presupuesto de la ocasión cabe en uno (`budgetChipFor`); si se
 * puso otro en la ficha, no salen y se cambia allí.
 *
 * Radios de verdad, como «Relación» en el alta: se recorren con las flechas.
 * Ver docs/design-system.md · «Presupuesto al generar».
 */
export function BudgetChips({
  event,
}: {
  event: { _id: Id<"importantDates">; budgetMin?: number; budgetMax?: number };
}) {
  const update = useMutation(api.importantDates.update);
  // El chip pulsado se marca ya; la consulta lo confirma al volver la mutación.
  const [pending, setPending] = useState<{ id: Id<"importantDates">; max: BudgetChipMax } | null>(null);

  const current = budgetChipFor(event.budgetMin, event.budgetMax);
  if (current === undefined && pending?.id !== event._id) return null;
  const checked = pending?.id === event._id ? pending.max : current;

  const choose = async (max: BudgetChipMax) => {
    if (max === checked) return;
    setPending({ id: event._id, max });
    try {
      await update({ id: event._id, budgetMin: null, budgetMax: max });
    } catch (err) {
      toast.error(userErrorMessage(err, "No se pudo guardar el presupuesto"));
    } finally {
      setPending(null);
    }
  };

  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Presupuesto</legend>
      <div className="flex flex-wrap gap-2">
        {BUDGET_CHIPS.map((chip) => (
          <label
            key={chip.label}
            className={cn(
              "inline-flex h-9 cursor-pointer items-center rounded-full border border-border bg-card px-3.5 text-sm transition-colors not-has-checked:hover:bg-muted pointer-coarse:h-11 pointer-coarse:px-4 pointer-coarse:text-[15px]",
              "has-checked:border-foreground has-checked:bg-foreground has-checked:text-background",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
            )}
          >
            <input
              type="radio"
              name={`budget-${event._id}`}
              className="sr-only"
              checked={checked === chip.max}
              onChange={() => void choose(chip.max)}
            />
            {chip.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
