// Opciones cerradas de los selects de persona e historial. Viven aparte de
// schemas.ts para que las páginas que solo pintan etiquetas (agenda, tarjetas,
// lista de seres queridos) no arrastren zod al bundle del cliente. schemas.ts
// las reexporta, así que importarlas desde allí sigue funcionando.

export const REACTIONS = [
  { value: "loved", label: "Le encantó" },
  { value: "ok", label: "Le dio igual" },
  { value: "bad", label: "No gustó" },
] as const;

export const RELATIONSHIPS = [
  { value: "friend", label: "Amigo/a" },
  { value: "family", label: "Familia" },
  { value: "partner", label: "Pareja" },
  { value: "colleague", label: "Compañero/a" },
  { value: "other", label: "Otro" },
] as const;

/**
 * La etiqueta de una relación. "" es la de un invitado que aún no ha dicho qué
 * es para él la persona de una ficha compartida (convex/personShares.ts).
 */
export const relationshipLabel = (value: string): string =>
  value === "" ? "Sin relación" : (RELATIONSHIPS.find((r) => r.value === value)?.label ?? value);

/**
 * `?alta=1` en la dirección de una ficha: la acabas de crear y se abre con
 * «Gustos» en edición (src/app/(app)/seres-queridos/new/page.tsx). La ficha lo
 * lee una vez y lo quita de la barra.
 */
export const JUST_CREATED_PARAM = "alta";

/**
 * `?ocasion=<id>` en la dirección de una ficha: se abre con esa ocasión
 * elegida. Lo usa «3 ideas» en la fila de «Seres queridos» (PersonCard).
 */
export const OCCASION_PARAM = "ocasion";

/**
 * `?ocasion=nueva`: la ficha se abre con el formulario de ocasión desplegado.
 * Lo usa «Añadir ocasión» en la fila de quien no tiene fechas (PersonCard).
 */
export const NEW_OCCASION = "nueva";
