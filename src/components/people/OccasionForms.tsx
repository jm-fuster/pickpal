"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type { ImportantDate } from "@/components/people/ideaParts";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import { babyNameFromLabel } from "../../../convex/birth";
import { Button } from "@/components/ui/button";
import { userErrorMessage } from "@/lib/errors";

const BirthProfileSheet = dynamic(() =>
  import("@/components/people/BirthProfileSheet").then((m) => m.BirthProfileSheet),
);

/**
 * Crear, editar y el aviso del bebé: lo que vivía en la tarjeta «Eventos» de
 * «Sobre {nombre}» hasta el 12-dic-2026. Las ocasiones se crean y se editan
 * ahora donde se usan, en la pestaña «Regalos» (`OccasionPanel`).
 *
 * El formulario (react-hook-form, slider, selector de fecha) va en su propio
 * chunk, que la página pide en cuanto monta.
 */
export const loadImportantDateForm = () => import("@/components/people/ImportantDateForm");
export const ImportantDateForm = dynamic(() => loadImportantDateForm().then((m) => m.ImportantDateForm));
export const EditImportantDateInline = dynamic(() => loadImportantDateForm().then((m) => m.EditImportantDateInline));

/**
 * Bajo un nacimiento que ya ha pasado, en la ficha de su madre o su padre
 * (opción B de `Playground · Baby profile offer`, 21-nov-2026). Es el sitio
 * fijo: sigue aquí aunque se diga «Ahora no» en la agenda; «Ahora no» aquí la
 * quita para siempre. Desde el 12-dic-2026 va arriba de la pestaña «Regalos»,
 * no bajo la fila del evento. Ver docs/design-system.md · «Ficha del bebé».
 */
export function BirthProfileOffer({
  date,
  person,
}: {
  date: ImportantDate;
  person: { name: string; relationship: string };
}) {
  const answer = useMutation(api.birthOffers.answer);
  const [creating, setCreating] = useState(false);
  const babyName = babyNameFromLabel(date.label);
  return (
    <div className="space-y-2.5 rounded-xl bg-[color-mix(in_oklab,var(--secondary)_8%,var(--card))] p-3 ring-1 ring-secondary/40">
      <p className="text-sm font-medium">
        {babyName ? `${babyName} ya ha nacido.` : "El bebé ya ha nacido."} ¿Le haces su propia ficha?
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="hover:bg-primary/80" onClick={() => setCreating(true)}>
          Hacerle su ficha
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            answer({ importantDateId: date._id, answer: "dismissed" }).catch((err) =>
              toast.error(userErrorMessage(err)),
            )
          }
        >
          Ahora no
        </Button>
      </div>
      {creating && (
        <BirthProfileSheet
          subject={{
            importantDateId: date._id,
            label: date.label,
            month: date.month,
            day: date.day,
            year: date.year!,
            personName: person.name,
            relationship: person.relationship,
            babyName,
          }}
          open
          onOpenChange={setCreating}
        />
      )}
    </div>
  );
}
