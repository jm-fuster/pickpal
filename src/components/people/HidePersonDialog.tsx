"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

/**
 * «Ocultar de la lista» (1-ene-2027), desde el «⋯» de la ficha. Pregunta una
 * sola cosa: si se silencian también los avisos. Nace apagado, porque quien
 * solo quiere ordenar la lista no debe perderse un cumpleaños sin saberlo.
 *
 * Ver docs/design-system.md · «Ocultar de la lista».
 */
export function HidePersonDialog({
  personName,
  isShared,
  open,
  onOpenChange,
  onHide,
}: {
  personName: string;
  /** Te la han compartido: se aclara que solo cambia tu lista. */
  isShared: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Resuelve a `true` si se ha ocultado; si falla, el diálogo sigue abierto. */
  onHide: (muted: boolean) => Promise<boolean>;
}) {
  const id = useId();
  const [muted, setMuted] = useState(false);
  const [hiding, setHiding] = useState(false);

  const handleHide = async () => {
    setHiding(true);
    const hidden = await onHide(muted);
    setHiding(false);
    if (hidden) onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      // Ya cerrado, no al cerrarse: si no, el interruptor se apagaba a la vista
      // y el texto decía lo contrario de lo que se acababa de elegir.
      onOpenChangeComplete={(next) => {
        if (!next) setMuted(false);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Ocultar a {personName}?</DialogTitle>
          <DialogDescription>
            Su ficha pasará a «Fichas ocultas», al final de la lista. No se borra nada y puedes volver a mostrarla
            cuando quieras.{isShared ? " Los demás la seguirán viendo igual." : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={`${id}-muted`} className="min-h-11 flex-1 flex-col items-start justify-center gap-1 py-1.5">
            Silenciar también sus avisos
            <span className="text-xs font-normal text-muted-foreground">
              {muted
                ? "No te avisaremos de sus fechas, su lista ni sus regalos."
                : "Sus avisos siguen como los tengas en Ajustes."}
            </span>
          </Label>
          <Switch id={`${id}-muted`} checked={muted} onCheckedChange={setMuted} disabled={hiding} />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={hiding}>Cancelar</Button>} />
          <Button onClick={handleHide} pending={hiding}>
            Ocultar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
