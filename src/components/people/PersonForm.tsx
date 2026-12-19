"use client";

import { FormError } from "@/components/layout/FormError";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarDays } from "lucide-react";
import { userErrorMessage } from "@/lib/errors";
import { personFormSchema, type PersonFormValues, RELATIONSHIPS } from "@/lib/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { DatePickerDialog, MONTHS, formatDate } from "./DatePickerDialog";

/** Un número escrito en un campo, o nada si está vacío. */
const numberOrUndefined = (raw: string) => (raw.trim() === "" ? undefined : Number(raw));

/**
 * El alta de una persona (13-dic-2026, maqueta HTML aprobada por Jorge): el
 * nombre, la relación y, si lo sabes, su cumpleaños. Antes eran diez campos en
 * dos tarjetas y el cumpleaños había que añadirlo a mano como una ocasión más;
 * quien se lo saltaba dejaba a la persona sin avisos. Lo demás se rellena en
 * la ficha, que se abre con «Gustos» en edición.
 *
 * Ver docs/design-system.md · «Alta de una persona».
 */
export function PersonForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (values: PersonFormValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    formState: { errors },
  } = useForm<PersonFormValues>({
    resolver: zodResolver(personFormSchema),
    defaultValues: { name: "", relationship: "friend", birthDay: undefined, birthMonth: undefined, birthYear: undefined },
  });

  const day = useWatch({ control, name: "birthDay" });
  const month = useWatch({ control, name: "birthMonth" });
  const year = useWatch({ control, name: "birthYear" });
  const hasBirthday = day !== undefined || month !== undefined || year !== undefined;
  const birthdayError = errors.birthDay?.message ?? errors.birthMonth?.message ?? errors.birthYear?.message;

  // Revalidar solo los campos del cumpleaños: los errores cruzados (día sin
  // mes) se recalculan sin tocar el del nombre.
  const setBirth = (patch: Partial<Pick<PersonFormValues, "birthDay" | "birthMonth" | "birthYear">>) => {
    const validate = errors.birthDay !== undefined || errors.birthMonth !== undefined;
    for (const [key, value] of Object.entries(patch)) {
      setValue(key as keyof typeof patch, value, { shouldValidate: validate });
    }
  };

  const clearBirthday = () => setBirth({ birthDay: undefined, birthMonth: undefined, birthYear: undefined });

  const submit = async (values: PersonFormValues) => {
    setSubmitting(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setError("root", { message: userErrorMessage(err, "No se pudo guardar") });
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="w-full max-w-md space-y-6">
      <Card className="border-border/60 shadow-sm">
        <CardContent className="space-y-6 p-5">
          <div className="space-y-2">
            <Label htmlFor="name">Nombre</Label>
            <Input
              id="name"
              autoFocus
              autoComplete="off"
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? "name-error" : undefined}
              {...register("name")}
            />
            {errors.name ? (
              <p id="name-error" className="text-sm text-destructive">{errors.name.message}</p>
            ) : null}
          </div>

          {/* Cinco opciones caben a la vista: un toque en vez de abrir un
              desplegable. Radios nativos con forma de píldora, la elegida en
              `bg-foreground` como las de «Cuándo avisarte» en Ajustes. */}
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Relación</legend>
            <div className="flex flex-wrap gap-2">
              {RELATIONSHIPS.map((r) => (
                <label
                  key={r.value}
                  className={cn(
                    "inline-flex h-9 cursor-pointer items-center rounded-full border border-border px-3.5 text-sm press not-has-checked:hover:bg-muted pointer-coarse:h-11 pointer-coarse:px-4 pointer-coarse:text-[15px]",
                    "has-checked:border-foreground has-checked:bg-foreground has-checked:text-background",
                    "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                  )}
                >
                  <input type="radio" value={r.value} className="sr-only" {...register("relationship")} />
                  {r.label}
                </label>
              ))}
            </div>
          </fieldset>

          {/* Se guarda como la ocasión «Cumpleaños», anual. En el ordenador,
              día, mes y año en línea, como el resto de fechas, y «Quitar» en
              la fila de la etiqueta; en el móvil, el botón que abre la rueda,
              con «Quitar» dentro, a la derecha (19-dic-2026).
              Un grupo, no un fieldset: la leyenda se dibuja en el borde del
              fieldset, y un «Quitar» en `absolute top-0` caía debajo de ella,
              montado sobre el borde del campo. */}
          <div
            role="group"
            aria-labelledby="birthday-label"
            aria-describedby={birthdayError ? "birthday-error" : undefined}
          >
            <div data-slot="birthday-header" className="mb-2 flex min-h-5 items-center justify-between gap-3">
              <p id="birthday-label" className="text-sm font-medium">
                Cumpleaños <span className="font-normal text-subtle-foreground">· opcional</span>
              </p>
              {hasBirthday && (
                <button
                  type="button"
                  onClick={clearBirthday}
                  className="hidden text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline md:inline"
                >
                  Quitar
                </button>
              )}
            </div>

            <div className="hidden grid-cols-3 gap-3 md:grid">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                placeholder="Día"
                aria-label="Día"
                aria-invalid={errors.birthDay ? true : undefined}
                value={day ?? ""}
                onChange={(e) => setBirth({ birthDay: numberOrUndefined(e.target.value) })}
              />
              <Select
                value={month ? String(month) : ""}
                onValueChange={(v) => { if (v) setBirth({ birthMonth: Number(v) }); }}
              >
                <SelectTrigger
                  aria-label="Mes"
                  aria-invalid={errors.birthMonth ? true : undefined}
                  className={cn("w-full", !month && "text-subtle-foreground")}
                >
                  <span>{month ? MONTHS[month - 1] : "Mes"}</span>
                </SelectTrigger>
                <SelectContent>
                  {MONTHS.map((m, i) => (
                    <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                inputMode="numeric"
                min={1900}
                max={2100}
                placeholder="Año (opc.)"
                aria-label="Año, opcional"
                aria-invalid={errors.birthYear ? true : undefined}
                value={year ?? ""}
                onChange={(e) => setBirth({ birthYear: numberOrUndefined(e.target.value) })}
              />
            </div>

            {/* «Quitar» no puede ir dentro del botón de la rueda (un botón no
                anida otro): los dos comparten caja y «Quitar» se superpone a
                la derecha, a toda la altura del campo, que es su área táctil.
                Sin `touch-target`, que en táctil lo pasa a `relative`. */}
            <div data-slot="birthday-field" className="relative md:hidden">
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className={cn(
                  "flex h-9 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-left text-sm press press-soft hover:bg-muted/50 active:bg-muted/50 pointer-coarse:h-11",
                  !(day && month) && "text-subtle-foreground",
                  hasBirthday && "pr-20",
                )}
              >
                <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="truncate">{day && month ? formatDate(day, month, year) : "Elegir el día"}</span>
              </button>
              {hasBirthday && (
                <button
                  type="button"
                  onClick={clearBirthday}
                  className="absolute inset-y-0 right-0 flex items-center rounded-r-md px-3 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Quitar
                </button>
              )}
            </div>
            <DatePickerDialog
              open={pickerOpen}
              day={day ?? 1}
              month={month ?? 1}
              year={year}
              onChange={(d, m, y) => setBirth({ birthDay: d, birthMonth: m, birthYear: y })}
              onClose={() => setPickerOpen(false)}
            />

            {birthdayError ? (
              <p id="birthday-error" className="mt-2 text-sm text-destructive">{birthdayError}</p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <FormError message={errors.root?.message} />
      <div className="flex flex-col gap-2 sm:flex-row sm:gap-3">
        <Button type="submit" size="lg" pending={submitting}>
          Crear persona
        </Button>
        <Button type="button" size="lg" variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
