import * as z from "./zod";
import es from "zod/v4/locales/es.js";
import { isHttpUrl, normalizeLinkInput } from "./links";
import { parsePriceInput } from "./price";
import { RELATIONSHIPS } from "./options";

export { REACTIONS, RELATIONSHIPS } from "./options";

// Mensajes de validación por defecto en español (campos sin mensaje propio:
// `.max()`, `.url()`, `.min()`, etc.). Sin esto Zod emite textos en inglés.
// Se importa solo `es`: `z.locales.es()` mete en el bundle del cliente los
// cuarenta idiomas de zod (~160 KB sin comprimir). Ver ./zod.ts.
z.config(es());

export const giftHistorySchema = z.object({
  giftName: z.string().trim().min(1, "El nombre es obligatorio").max(120),
  occasionLabel: z.string().trim().min(1, "La ocasión es obligatoria").max(40),
  year: z.number().int().min(1900).max(2100).optional(),
  reaction: z.enum(["loved", "ok", "bad"] as [string, ...string[]]),
  notes: z.string().max(500).optional(),
  // Lo que costó, en euros como se escribe; se guarda en céntimos.
  price: z
    .string()
    .max(20)
    .optional()
    .refine((v) => parsePriceInput(v) !== "invalid", "Escribe un importe, como 40 o 39,99"),
});

export type GiftHistoryFormValues = z.infer<typeof giftHistorySchema>;

export const importantDateSchema = z
  .object({
    label: z.string().trim().min(1, "Etiqueta obligatoria").max(40),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31),
    year: z
      .number()
      .int()
      .min(1900)
      .max(2100)
      .optional()
      .or(z.literal(undefined)),
    recurring: z.boolean().optional(),
    budgetMinEuros: z
      .number({ error: "Debe ser un número" })
      .min(0)
      .max(100000)
      .optional(),
    budgetMaxEuros: z
      .number({ error: "Debe ser un número" })
      .min(0)
      .max(100000)
      .optional(),
  })
  .refine(
    (v) => v.recurring !== false || v.year !== undefined,
    { message: "Indica el año de la ocasión", path: ["year"] },
  )
  .refine(
    (v) => {
      const daysInMonth = new Date(v.year ?? 2024, v.month, 0).getDate();
      return v.day <= daysInMonth;
    },
    { message: "Día no válido para ese mes", path: ["day"] },
  )
  .refine(
    (v) =>
      v.budgetMinEuros === undefined ||
      v.budgetMaxEuros === undefined ||
      v.budgetMinEuros <= v.budgetMaxEuros,
    {
      message: "El mínimo debe ser menor o igual al máximo",
      path: ["budgetMaxEuros"],
    },
  );

export type ImportantDateFormValues = z.infer<typeof importantDateSchema>;

/**
 * El alta de una persona (13-dic-2026): nombre, relación y, si lo sabes, su
 * cumpleaños. Lo demás (gustos, marcas, notas, tallas) se rellena en la ficha,
 * que se abre con «Gustos» en edición. El cumpleaños va en campos propios y se
 * guarda con la etiqueta «Cumpleaños», la que reconoce la franja de edad
 * (`ownBirthday`, src/lib/ageBand.ts).
 */
export const personFormSchema = z
  .object({
    name: z.string().trim().min(1, "El nombre es obligatorio").max(80),
    relationship: z.enum(
      RELATIONSHIPS.map((r) => r.value) as [string, ...string[]],
    ),
    birthDay: z.number().int().min(1).max(31).optional(),
    birthMonth: z.number().int().min(1).max(12).optional(),
    birthYear: z.number().int().min(1900).max(2100).optional(),
  })
  .refine((v) => v.birthDay !== undefined || (v.birthMonth === undefined && v.birthYear === undefined), {
    message: "Falta el día",
    path: ["birthDay"],
  })
  .refine((v) => v.birthMonth !== undefined || (v.birthDay === undefined && v.birthYear === undefined), {
    message: "Falta el mes",
    path: ["birthMonth"],
  })
  .refine(
    (v) =>
      v.birthDay === undefined ||
      v.birthMonth === undefined ||
      v.birthDay <= new Date(v.birthYear ?? 2024, v.birthMonth, 0).getDate(),
    { message: "Día no válido para ese mes", path: ["birthDay"] },
  );

export type PersonFormValues = z.infer<typeof personFormSchema>;

// «Mi lista» (docs/encargo-lista.md). Espejo de `validateListItemInput` en
// convex/validators.ts. El título comparte tope con `giftName` porque «Ya se lo
// he regalado» lo copia tal cual al historial.
export const listItemSchema = z.object({
  title: z.string().trim().min(1, "Escribe qué es").max(120),
  url: z
    .string()
    .trim()
    .max(2048)
    .optional()
    .refine((v) => {
      const link = normalizeLinkInput(v);
      return link === undefined || isHttpUrl(link);
    }, "Tiene que ser una dirección web, como https://…"),
  note: z.string().max(500).optional(),
  // En euros, como se escribe; se guarda en céntimos (src/lib/price.ts).
  price: z
    .string()
    .max(20)
    .optional()
    .refine((v) => parsePriceInput(v) !== "invalid", "Escribe un importe, como 40 o 39,99"),
});

export type ListItemFormValues = z.infer<typeof listItemSchema>;
