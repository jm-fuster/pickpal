import { jsonSchema, type Schema } from "ai";
import { z } from "zod";

/**
 * El schema de las ideas está afinado para Gemini (ver `src/lib/gifts.ts`).
 * Anthropic y OpenAI son más estrictos con lo que aceptan en el JSON Schema de
 * su salida estructurada: Anthropic rechaza `minItems` mayor que 1, `maxItems`
 * y los límites de longitud y de número, y los dos piden
 * `additionalProperties: false` en cada objeto.
 *
 * Así que a esos proveedores se les manda una versión «portátil» del schema,
 * sin esos límites, y la respuesta se valida después con el schema de zod
 * completo: los límites siguen valiendo, solo dejan de ser una pista para el
 * modelo. Una respuesta que no cumpla falla igual que hoy con Gemini
 * (`NoObjectGeneratedError`).
 */

const DROPPED_KEYWORDS = new Set([
  "$schema",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "maxItems",
  "format",
  "pattern",
]);

export function toPortableJsonSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toPortableJsonSchema);
  if (node === null || typeof node !== "object") return node;

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (DROPPED_KEYWORDS.has(key)) continue;
    if (key === "minItems") {
      // Anthropic solo acepta 0 o 1.
      if (typeof value === "number" && value > 0) out.minItems = 1;
      continue;
    }
    if (key === "properties" && value !== null && typeof value === "object") {
      // Aquí las claves son nombres de campo, no palabras clave: no se filtran.
      out.properties = Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([name, sub]) => [
          name,
          toPortableJsonSchema(sub),
        ]),
      );
      continue;
    }
    out[key] = toPortableJsonSchema(value);
  }
  if (out.type === "object") out.additionalProperties = false;
  return out;
}

export function portableSchema<T extends z.ZodType>(schema: T): Schema<z.infer<T>> {
  const raw = z.toJSONSchema(schema, { io: "output", unrepresentable: "any" });
  return jsonSchema<z.infer<T>>(
    toPortableJsonSchema(raw) as Parameters<typeof jsonSchema>[0],
    {
      validate: (value) => {
        const result = schema.safeParse(value);
        return result.success
          ? { success: true, value: result.data }
          : { success: false, error: result.error };
      },
    },
  );
}
