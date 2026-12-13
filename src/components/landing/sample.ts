// Marta, la persona de ejemplo de la landing. Todas las réplicas y las ideas
// de ejemplo salen de aquí, para que la historia cuadre de una sección a otra.
// Los textos copian los de la app (precios, orígenes, reacciones, correo).

import type { GiftType } from "@/lib/giftCatalog";

// El avatar es el de la app (DiceBear, estilo «dylan»: rizos largos, fondo
// naranja), copiado en local para que la landing no pida nada a DiceBear. El
// crédito a Natalia Spivak (CC BY 4.0) va en /terminos, como en la app, y en
// los metadatos del propio SVG.
export const PERSON = {
  name: "Marta", avatar: "/landing/marta.svg", relationship: "Familia",
  interests: ["Cerámica", "Café de especialidad", "Plantas"],
  notes: "Está montando un rincón para el café en casa.",
  care: [
    { label: "Zapato", value: "38" }, { label: "Ropa", value: "M" },
    { label: "Alergias", value: "Frutos secos" }, { label: "No le gusta", value: "Perfumes fuertes" },
  ],
} as const;

export const OCCASION = { label: "Cumpleaños", budget: "30 – 60 €", panelBudget: "30–60€" } as const;

// Las fotos de ejemplo de la app (public/list-photos, las de listItemPhoto):
// en la app una sugerencia trae su foto de Pexels; aquí se sirve una de casa,
// para que la landing siga sin pedir nada a terceros.
const photo = (name: string) => `/list-photos/${name}.webp`;

export type TileSpec =
  | { kind: "list"; title: string; price: string }
  | { kind: "own"; title: string; price: string }
  | { kind: "suggested"; title: string; price: string; photo: string };

/**
 * Orden real: lo de su lista primero, luego las ideas. Lo de su lista saca la
 * foto de su título, como en la app (listItemPhoto); lo tuyo, sin foto, la
 * libreta.
 */
export const TILES: TileSpec[] = [
  { kind: "list", title: "Regadera de cobre pequeña", price: "unos 30 €" },
  { kind: "own", title: "Clase de torno para dos", price: "unos 60 €" },
  { kind: "suggested", title: "Maceta de barro esmaltado", price: "20–35 €", photo: photo("maceta") },
];

export type ExampleIdea = {
  title: string; min: number; max: number; photo: string;
  type: Exclude<GiftType, "sorprendeme">;
};

const MOLINILLO: ExampleIdea = { title: "Molinillo de café manual", min: 35, max: 55, photo: photo("molinillo"), type: "fisica" };
const MACETA: ExampleIdea = { title: "Maceta de barro esmaltado", min: 20, max: 35, photo: photo("maceta"), type: "fisica" };
const CAFETERA: ExampleIdea = { title: "Cafetera italiana para dos tazas", min: 25, max: 40, photo: photo("cafetera"), type: "fisica" };
const TORNO: ExampleIdea = { title: "Tarde de torno en un taller de cerámica", min: 40, max: 60, photo: photo("arcilla"), type: "experiencia" };
const CATA: ExampleIdea = { title: "Cata de cafés en un tostadero", min: 25, max: 45, photo: photo("cafe"), type: "experiencia" };
const BONSAI: ExampleIdea = { title: "Taller de bonsáis para principiantes", min: 30, max: 50, photo: photo("bonsai"), type: "experiencia" };
// «Paseo» y no «Mañana»: la landing no escribe «mañana» en ningún sentido,
// para que ningún texto se lea como una cuenta atrás.
const VIVERO: ExampleIdea = { title: "Paseo por un vivero y desayuno fuera", min: 10, max: 25, photo: photo("planta"), type: "tiempo-juntos" };
const CENA: ExampleIdea = { title: "Cena en casa con sobremesa de café", min: 15, max: 30, photo: photo("mantel"), type: "tiempo-juntos" };
const BARRO: ExampleIdea = { title: "Tarde de barro en casa", min: 10, max: 20, photo: photo("jarron"), type: "tiempo-juntos" };

/** «Todas» (sorprendeme) es la tanda mezclada: dos de cada tipo, alternadas. */
export const IDEAS: Record<GiftType, ExampleIdea[]> = {
  fisica: [MOLINILLO, MACETA, CAFETERA],
  experiencia: [TORNO, CATA, BONSAI],
  "tiempo-juntos": [VIVERO, CENA, BARRO],
  sorprendeme: [MOLINILLO, TORNO, VIVERO, MACETA, CATA, CENA],
};

/**
 * Una idea de la tanda del año siguiente, abierta en su hoja: ahí es donde la
 * app enseña el porqué. El prompt le manda a la IA explicar en una frase por
 * qué encaja y le pasa los regalos con su reacción «para no repetir y afinar»
 * (src/app/api/recommendations), así que una frase como esta es de las que
 * salen; no siempre cita el historial.
 */
export const NEXT_YEAR_IDEA = {
  title: "Juego de dos tazas de cerámica hecha a mano",
  description: "La maceta de barro le encantó y la vela no: más cerámica, y esta vez para su rincón del café.",
  tags: ["Cerámica", "Café de especialidad"], min: 30, max: 45, photo: photo("taza"),
} as const;

export const HISTORY = {
  given: { title: "Maceta de barro esmaltado", meta: "Cumpleaños · Le encantó" },
  earlier: { title: "Vela aromática", meta: "Navidad · No gustó" },
} as const;

export const LIST = {
  about: "Todo lo que sea para el rincón del café me hace ilusión.",
  top: [
    { title: "Regadera de cobre pequeña", price: "30 €", reader: "claim" as const },
    { title: "Hervidor de cuello de cisne", price: "65 €", reader: "free" as const },
    { title: "Báscula para café con temporizador", price: "45 €", reader: "taken" as const },
  ],
  rest: [{ title: "Delantal de lona para el taller", price: "25 €", reader: "free" as const }],
  /** 30 y 45 caben en 30–60; 65 y 25, no (fitsBudget, src/lib/price.ts). El filtro las cuenta todas, cogidas también. */
  fitCount: 2,
};

export const EMAIL = {
  subject: "PickPal · Cumpleaños de Marta en 14 días",
  when: "en 14 días",
  cta: "Ideas para Marta",
  // El pie real enlaza «ajustes» y «date de baja con un clic» (convex/emails.ts).
  footer: ["Si no quieres seguir recibiendo estos recordatorios, desactívalos en tus ", "ajustes", " de PickPal o ", "date de baja con un clic", "."],
} as const;

/** El aviso en el móvil del día 14 (buildPushMessage, convex/pushMessage.ts). */
export const PUSH = { title: "Cumpleaños de Marta", body: "En 14 días · Toca para ver ideas" } as const;
