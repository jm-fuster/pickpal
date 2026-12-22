import { describe, expect, it } from "vitest";
import { z } from "zod";
import { portableSchema, toPortableJsonSchema } from "./aiSchema";
import { giftRecommendationsSchema, giftRecommendationsSchemaMixed } from "./gifts";

const walk = (node: unknown, visit: (n: Record<string, unknown>) => void) => {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, visit));
  if (node === null || typeof node !== "object") return;
  visit(node as Record<string, unknown>);
  Object.values(node as Record<string, unknown>).forEach((n) => walk(n, visit));
};

describe("schema portátil para Claude y OpenAI", () => {
  it("quita los límites que Anthropic rechaza y cierra cada objeto", () => {
    for (const schema of [giftRecommendationsSchema, giftRecommendationsSchemaMixed]) {
      const portable = toPortableJsonSchema(z.toJSONSchema(schema));
      walk(portable, (n) => {
        for (const k of ["minLength", "maxLength", "minimum", "maximum", "maxItems", "format", "$schema"]) {
          expect(n).not.toHaveProperty(k);
        }
        if (typeof n.minItems === "number") expect(n.minItems).toBeLessThanOrEqual(1);
        if (n.type === "object") expect(n.additionalProperties).toBe(false);
      });
    }
  });

  it("no confunde un campo con una palabra clave", () => {
    const portable = toPortableJsonSchema({
      type: "object",
      properties: { format: { type: "string", maxLength: 3 } },
    }) as { properties: Record<string, unknown> };
    expect(portable.properties).toEqual({ format: { type: "string" } });
  });

  it("los límites siguen valiendo: la respuesta se valida con zod", async () => {
    const schema = portableSchema(z.object({ ideas: z.array(z.string().max(3)).min(2) }));
    const ok = await schema.validate!({ ideas: ["uno", "dos"] });
    expect(ok.success).toBe(true);
    const tooFew = await schema.validate!({ ideas: ["uno"] });
    expect(tooFew.success).toBe(false);
    const tooLong = await schema.validate!({ ideas: ["cuatro", "dos"] });
    expect(tooLong.success).toBe(false);
  });
});
