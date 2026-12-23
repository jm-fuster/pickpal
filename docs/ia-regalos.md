# IA y recomendaciones de regalos

## Flujo completo

```
Usuario → selecciona un evento del perfil (Select)
  → click "Generar 9 ideas" (una tanda mezclada; el tipo filtra después)
    → POST /api/recommendations { personId, occasionLabel, giftType: "sorprendeme" }
    → Busca persona en Convex (intereses, marcas favoritas, notas, tallas, alergias, dislikes)
    → Busca la importantDate cuyo label == occasionLabel (presupuesto)
    → Busca historial de regalos anteriores (para no repetir)
    → Llama a Gemini 2.5 Flash vía AI SDK con generateObject
    → Persiste las 9 ideas en Convex (tabla recommendations, upsert)
    → Devuelve 9 recomendaciones validadas por Zod
    → Cada tarjeta muestra título, badges de intereses, descripción, precio y chips de tienda
    → Si se accede con ?occasion=LABEL, el selector de ocasión se pre-selecciona automáticamente
```

---

## Selección de evento (ocasión)

La pantalla muestra un `<Select>` con los eventos (`importantDates`) guardados en el perfil de esa persona. Solo se puede elegir entre ellos — no hay campo de texto libre.

- El presupuesto de la fecha seleccionada se aplica automáticamente al prompt (ver sección siguiente).
- El `<Select>` muestra el presupuesto junto al label cuando la fecha lo tiene definido: `Cumpleaños · 50–100€`.
- Si la persona no tiene ningún evento, la opción aparece deshabilitada: "Sin eventos guardados".
- El botón "Generar" queda deshabilitado hasta que se elige un evento.
- Al cambiar de evento, las ideas en pantalla se limpian (`ideas = null`) para que no queden ideas de una ocasión mezcladas con otra.

---

## Presupuesto por ocasión

El presupuesto (`budgetMin` / `budgetMax`) se asocia a cada **fecha importante** (`importantDates`), no a la persona. Esto permite gastar distinto en el cumpleaños y en el Día de la Madre de la misma persona.

- Almacenado en **céntimos** de euro en Convex (`budgetMin`, `budgetMax` en `importantDates`).
- Convertido a euros en los formularios (`value * 100` al guardar, `value / 100` al cargar).
- Al generar recomendaciones, `/api/recommendations` busca la `importantDate` cuyo `label` coincide con `occasionLabel` mediante `api.importantDates.getByPersonAndLabel`. Si la fecha no tiene presupuesto, se pasa `undefined` y el prompt dice "sin límite definido".
- La tabla `people` ya no tiene presupuesto. El que guardaban algunas fichas de antes de mayo de 2026 (en euros, no en céntimos, y sin forma de verlo ni editarlo) se borró el 8-dic-2026 (migración de un solo uso en cfc34e9, retirada después junto con el campo del schema); todas sus fechas tenían presupuesto propio.

---

## Tipos de regalo: una tanda mezclada y un filtro

**Desde el 3-nov-2026 el tipo no se elige antes de generar.** Antes había cuatro fichas («Producto físico», «Experiencia», «Tiempo juntos», «Sorpréndeme») encima del botón, con «Producto físico» marcado de entrada. Era pedir justo lo que el usuario viene a resolver, casi nadie llegaba a ver experiencias, cada tipo era su propia tanda y cambiar de tipo costaba otra generación del día; en móvil, además, las cuatro fichas empujaban la primera idea fuera de la pantalla. Ahora cada ocasión tiene **una sola tanda mezclada** y el tipo es un filtro sobre ella. Se probó antes en el Playground del Figma (`Playground · One mixed batch`).

- **Clave**: la tanda se guarda con `giftType: "sorprendeme"` (`MIXED_GIFT_TYPE` en `src/lib/giftCatalog.ts`), que ya era la mezcla. Las tandas de los otros tres tipos se quedan en Convex, pero el panel ya no las pide. La API sigue aceptando los cuatro valores para que una pestaña abierta con el cliente anterior no falle.
- **Prompt**: por defecto unas 6 ideas para comprar, 2 experiencias y 1 plan, con la mezcla ajustada a la relación y al presupuesto, ordenadas de la que mejor encaja a la que menos y sin agrupar por tipo.
- **Tipo de cada idea**: el schema mezclado (`giftRecommendationsSchemaMixed`) pide un `giftType` por idea: `fisica`, `experiencia` o `tiempo-juntos` (`IDEA_KINDS`). Se guarda en `recommendations.ideas[].giftType` (opcional, validado contra `ALLOWED_IDEA_KINDS`) y, al guardar una idea, va a `savedIdeas.giftType`, así que la ficha sabe si enseñar tiendas. Las tandas anteriores no lo traen: `ideaKindOf` lo deduce (en una tanda de un tipo, ese tipo; en «Sorpréndeme», con tiendas se compra y sin ellas cuenta como experiencia).
- **Filtro**: «Todas · 9», «Para comprar · 6», «Experiencias · 2», «Planes · 1», solo con los tipos que haya y solo si hay más de uno. Filtrar no gasta generación. Si el tipo elegido se queda sin ideas al descartar, vuelve a «Todas».
- **La tarjeta mira el tipo de la idea, no el de la tanda.** Hasta este cambio, en «Sorpréndeme» `isPhysical` miraba la tanda y los productos salían con «Buscar» en Google y sin tiendas, aunque el prompt pedía `suggestedStores`.

| Tipo de la idea | Filtro | Botones de la tarjeta |
|---|---|---|
| `fisica` | Para comprar | En la hoja de la idea: todas sus tiendas de dos en dos y «Comparar precios en idealo» (solo idealo si no encaja ninguna). La tesela no lleva tiendas desde el 12-dic-2026 |
| `experiencia` | Experiencias | «Buscar» en Google |
| `tiempo-juntos` | Planes | «Ideas» en Google |

**Sin ciudad en la búsqueda (3-nov-2026).** La ficha no guarda dónde vive la persona, y los ejemplos del prompt para experiencias llevaban ciudad («cata de vinos Madrid», «taller cerámica Barcelona»), así que la IA metía una en `amazonQuery` y alguien de Valencia acababa buscando en Madrid. Ahora experiencias, planes y «Sorpréndeme» llevan la regla de no poner ciudad ni lugar, salvo que las notas digan dónde vive o dónde quiere hacerlo: Google ya ordena los resultados por la ubicación de quien busca. Si algún día hace falta precisión (alguien que regala a otra ciudad sin decirlo en las notas), lo que falta es un campo, no un ejemplo.

La landing (`IdeasSwitcher`) enseña el mismo filtro, sin recuentos, con tres ejemplos por opción y «Todas» marcado de entrada.

---

## Estado de carga (skeletons)

Mientras la petición a Gemini está en curso (`loading === true`):
- El botón muestra "Generando…" y queda deshabilitado.
- Se muestran 9 tarjetas placeholder con `animate-pulse` y fondo `bg-muted/40` para indicar actividad.
- Al llegar la respuesta, las tarjetas reales aparecen con animación escalonada (`animationDelay: index * 60ms`).

---

## Caché de ideas

Las ideas generadas se persisten en Convex (`tabla recommendations`) indexadas por `(clerkUserId, personId, occasionLabel, giftType)`. Esto permite:

- Mostrar las últimas ideas al volver a la pantalla sin consumir cuota.
- El botón cambia a "Regenerar" (con icono `RefreshCw`) cuando existen ideas cacheadas para la ocasión seleccionada (el tipo ya es siempre la tanda mezclada).
- Un aviso informa al usuario de que regenerar consume cuota diaria.
- Las ideas locales (state React) tienen prioridad sobre las cacheadas: `showIdeas = ideas ?? cached?.ideas`.

---

## Límite de uso (rate limit)

10 generaciones por usuario por día (UTC). El flujo es **reserva atómica + refund**:

1. `api.recommendationUsage.reserve` (mutation): incrementa el contador **antes** de llamar a Gemini. Si la cuota está agotada lanza `ConvexError` y la API devuelve `429`. Al ser una transacción Convex, dos peticiones concurrentes en el límite no pueden superar las 10/día. `reserve`/`refund` exigen el secreto server-only `CONVEX_SERVER_SECRET` para no ser invocables desde el navegador (ver `docs/security.md` §4).
2. Gemini se llama solo si la reserva tuvo éxito.
3. Si la generación falla (saturación, timeout, o el JSON de Gemini no valida contra el schema), la API llama a `api.recommendationUsage.refund` para devolver la unidad: como las ideas se persisten solo tras una generación correcta, un fallo nunca cuesta cuota. `refund` recibe el `day` UTC que devolvió `reserve`, así que devuelve la unidad al bucket correcto aunque el fallo cruce la medianoche.
4. Tras el éxito, `api.recommendations.upsert` persiste las ideas. No hay consumo posterior al guardado, así que no existe el caso "ideas guardadas pero el usuario ve un error de cuota".

La respuesta de la API incluye `remaining` (generaciones que quedan hoy).

---

## Reacciones 👍 / 👎

Cada tarjeta tiene dos botones en la esquina superior derecha: pulgar arriba y pulgar abajo.

### 👎 Pulgar abajo — descartar

1. La tarjeta desaparece inmediatamente (optimistic update en estado local).
2. Aparece un **toast permanente** con el mensaje "Descartada — la IA evitará ideas parecidas" y un botón "Deshacer".
3. La idea **no se elimina de Convex todavía** — queda en una cola de pendientes (`pendingDiscards` ref).

#### Cuándo se hace efectivo el descarte en Convex

| Acción del usuario | Resultado |
|---|---|
| Cierra el toast manualmente | `removeIdea` se llama en `onDismiss` |
| Navega fuera de la pantalla | El `useEffect` de cleanup llama `removeIdea` por cada pendiente |
| Cierra o recarga la pestaña | Lo mismo, desde `pagehide` (desde el 4-nov-2026; antes se perdían) |
| Regenera | Los pendientes se confirman antes de la nueva tirada |
| Pulsa "Deshacer" | La idea vuelve a su posición; `removeIdea` **no** se llama |

**Descartar una idea ya guardada también la des-guarda, si está guardada en esta ocasión.** Si la idea tenía 👍 y su evento es el elegido en el selector, al confirmarse el descarte se llama además a `api.savedIdeas.remove` — descartar = "no la quiero", así que no debe quedar en "Ideas guardadas" de la ficha. Se difiere junto a `removeIdea` (mismo `onDismiss` / cleanup / flush al regenerar), de modo que "Deshacer" la restaura sin necesidad de re-guardarla: hasta que el toast se cierra, nada se ha borrado. El `_id` a borrar se resuelve desde refs espejo de `savedIdeas.getByPerson` y de los eventos (`discardSavedIdea` en `GiftsPanel`), comparando por `importantDateId` y no por `occasionLabel`, que es una foto del nombre al guardar y no sigue a la idea cuando se mueve. **Una idea guardada en otra ocasión no se toca** desde el generador (decisión 14 de [`encargo-ocasiones.md`](encargo-ocasiones.md)): el descarte solo la quita de la tanda. **Una idea apuntada a mano (`source: "own"`) con el mismo título tampoco** (desde el 4-nov-2026): tiene su nota, su enlace y su foto, y descartar la sugerencia se los llevaba sin avisar. La tarjeta la enseña guardada, pero «Se quita desde su ficha».

#### Qué aprende la siguiente tanda: `discardedTitles`

Descartar es «esta no», no «no le gusta el tema». `removeIdea` quita la idea de la tanda y apunta su título en `discardedTitles` (sin repetirlo y con tope de 200 por tanda). Solo apunta títulos que estaban en la tanda: el título acaba en el prompt, y así no entra texto que la IA no haya propuesto.

Al generar, `recommendations.getDiscardedTitles` junta los descartes de **todas las tandas de esa persona** (cualquier ocasión y tipo): lo que no quiso para Navidad tampoco lo quiere para el cumpleaños. Va primero la tanda que se regenera y, dentro de cada una, lo más reciente; las demás siguen el orden del índice. Entran como mucho 40. Solo cuentan las tandas de quien genera: las tandas son privadas de cada usuario aunque la ficha esté compartida ([`encargo-compartir.md`](encargo-compartir.md)), así que los descartes de un invitado no se mezclan con los del dueño. El prompt los lista con la orden de no repetirlos ni proponer variantes casi iguales, y avisa de que descartar no dice nada de sus intereses.

**Hasta el 3-nov-2026 se vetaban categorías (`dislikedCategories`).** Cada descarte añadía las categorías de la idea a «Tipos de regalos que NO encajan con esta persona». Pero el prompt pide que `category` sean los intereses del perfil, así que descartar unos auriculares con `["Música"]` prohibía la música en la siguiente tanda, y unos pocos descartes vaciaban el perfil. Además, el veto valía solo para esa ocasión y ese tipo, y `discardedTitles` se guardaba pero nadie lo leía, así que la misma idea podía volver. Ahora `dislikedCategories` no se escribe ni se lee; sigue en el schema porque hay documentos que lo tienen, y quitarlo pide migración. `removeIdea` sigue aceptando `ideaCategories` y lo ignora, para que una pestaña abierta con el cliente anterior no falle al descartar.

Las ideas guardadas no entran en el prompt (la política de privacidad dice que no se envían); si una tanda nueva repite una guardada, la tarjeta lo marca con «Ya guardada».

#### Por qué el descarte usa título (no índice)

`removeIdea` filtra por `ideaTitle`, no por posición en el array. Esto evita que descartes múltiples rápidos desajusten los índices entre estado local y Convex.

### 👍 Pulgar arriba — guardar idea

1. Llama a `api.savedIdeas.save` (rate limit: 50 guardados/día).
2. El icono pasa a `fill="currentColor"` como confirmación visual.
3. Toast: "Idea guardada en la ficha de [nombre]".

Desde el 3-nov-2026 el marcador (antes pulgar) se puede soltar en la misma pantalla: volver a tocarlo quita la idea de la ficha con un toast «Quitada de la ficha de [nombre]» y «Deshacer». `api.savedIdeas.remove` no se llama hasta que el toast se cierra (o al salir del generador, o al regenerar), así que «Deshacer» no tiene que volver a guardarla. Solo vale para la guardada en la ocasión elegida: la de otra ocasión se queda puesta (decisión 14 de `docs/encargo-ocasiones.md`).

La idea se persiste en la tabla `savedIdeas` vinculada a la persona y al evento elegido en «¿Para qué ocasión?» (`importantDateId`; el servidor comprueba que el evento es de esa persona).

El estado relleno del pulgar **sobrevive a recargas**: se deriva de `savedTitles` (set local de la sesión) **unido** a las ideas que ya persisten en `savedIdeas.getByPerson` (`isSaved` en `GiftsPanel`). La clave de "guardada" espeja la dedupe del servidor: **misma persona y mismo título, sea cual sea la ocasión**. Si la idea está guardada en otra ocasión, la tarjeta lo dice bajo el título, «Ya guardada en Navidad» (o «Ya guardada» si está en «Sin ocasión»), y el pulgar no la duplica ni la mueve. Por eso `savedTitles` ya no se vacía al cambiar de ocasión.

#### Tabla `savedIdeas`

Almacena ideas que el usuario quiere recordar para cuando llegue el momento de comprar:

```
savedIdeas: {
  clerkUserId, personId, occasionLabel, importantDateId?,
  title, description, priceMinEuros, priceMaxEuros,
  category, amazonQuery, suggestedStores?, giftType?, imageKey?
}
index: by_person, by_user, by_important_date
```

`importantDateId` es el evento de la ficha donde está la idea; vacío, «Sin ocasión». `occasionLabel` es una foto del nombre del evento al guardar: ninguna pantalla lo lee. Ver [`encargo-ocasiones.md`](encargo-ocasiones.md).

#### En la ficha: ideas por ocasión y conversión a historial

Desde la ficha de la persona (sección "Ideas guardadas", componente `SavedIdeasCard`) el usuario puede:

1. Ver las ideas agrupadas por ocasión: solo las ocasiones con ideas, por cercanía de la fecha, los eventos únicos ya pasados con «Ya pasó» y «Sin ocasión» al final. Cada idea lleva título, precio, categorías y tiendas.
2. Abrir el menú **⋯** de una idea para **moverla a otra ocasión** (los eventos que vienen y «Sin ocasión», nunca el actual ni un único ya pasado) o **quitarla**.
3. Pulsar **"Lo regalé"** → se abre un diálogo con `giftName` y la ocasión pre-rellenados (el nombre actual del evento; si está en «Sin ocasión», se pregunta proponiendo la fecha más cercana); el usuario elige reacción (+ año y notas opcionales).
4. Al confirmar: se crea una entrada en `giftHistory` y se borra la idea de `savedIdeas`.

Quitar un evento con ideas pide confirmación y sus ideas pasan a «Sin ocasión».

---

## Implementación (`/api/recommendations/route.ts`)

```typescript
// 1. Datos de contexto en paralelo. Si Convex lanza (personId malformado
//    o de otro usuario), la API devuelve 404 — nunca un 500 genérico.
const [person, matchingDate, history, discardedTitles] = await Promise.all([
  fetchQuery(api.people.getById, { id: personId }, { token }),
  fetchQuery(api.importantDates.getByPersonAndLabel, { personId, label: occasionLabel }, { token }),
  fetchQuery(api.giftHistory.getByPerson, { personId }, { token }),
  fetchQuery(api.recommendations.getDiscardedTitles, { personId, occasionLabel, giftType }, { token }),
]);

// 2. Reservar cuota atómicamente (lanza ConvexError si agotada → 429).
//    `secret` (CONVEX_SERVER_SECRET) marca la llamada como server-side.
const { remaining, day } = await fetchMutation(
  api.recommendationUsage.reserve, { secret: serverSecret }, { token });

// 3. Llamar a Gemini — si la generación falla (saturación/timeout/schema),
//    se llama a api.recommendationUsage.refund({ day, secret }) en el catch
const { object } = await generateObject({
  model: google("gemini-2.5-flash"),
  schema: giftRecommendationsSchema,   // definido en src/lib/gifts.ts
  prompt,
});

// 4. Persistir ideas (la cuota ya quedó reservada en el paso 2)
await fetchMutation(api.recommendations.upsert,
  { personId, occasionLabel, giftType, ideas: object.ideas }, { token });
```

`generateObject` valida la respuesta contra el schema Zod automáticamente.

---

## Diseño del prompt (`buildPrompt`)

Vive en [`src/lib/giftPrompt.ts`](../src/lib/giftPrompt.ts) desde el 21-nov-2026 (antes, dentro de `route.ts`).

```
Genera EXACTAMENTE 9 ideas de regalo para la siguiente ocasión y persona.

Ocasión: {occasionLabel}

Persona (su ficha):
- Nombre: {nombre de pila}
[Edad aproximada: {franja} — solo menores con cumpleaños con año, desde el 8-dic-2026]
- Relación: {relationship}
- Intereses: {interests} | sin definir
[Marcas favoritas: {favoriteBrands} — solo si están definidas]
- Notas: {notes} | ninguna
- Presupuesto: entre Xmin€ y Xmax€ | sin límite definido
[Talla de zapato / ropa / alergias / dislikes — solo si están definidos]
[Historial de regalos anteriores — hasta 10 entradas, con reacción]
[Ideas ya descartadas — hasta 40 títulos: no repetirlas; sus intereses siguen valiendo]

Reglas:
[La ocasión manda: decidir para quién y para qué es el regalo — ver abajo]
[según giftType: física / experiencia / tiempo-juntos / sorprendeme]
[Regla de marcas favoritas — solo si hay marcas definidas]
- Los precios deben respetar el presupuesto indicado cuando sea posible.
- "description" en español, UNA frase breve (≤ ~140 car.) — debe caber entera en la card (3 líneas) sin truncarse con "…".
- "category" array JSON de 1-3 intereses concretos del perfil (ej: ["Senderismo","Fotografía"]). La card muestra como máx. 3 chips en total (marca + categorías).
- Responde en español.
```

### La ocasión manda (21-nov-2026)

La ocasión es texto libre (máx. 40 caracteres: «Nacimiento de Leo», «Boda», «Casa nueva»), no un tipo. Hasta el 21-nov-2026 iba como `- Ocasión:` dentro del bloque Persona y sin ninguna regla, mientras que intereses, marcas y tallas tenían reglas que pedían usarlos. Resultado: en un evento «Nacimiento» en la ficha de la futura madre salían ideas para ella, no para el bebé.

Ahora la ocasión va en su propio bloque, delante de la ficha, y la primera regla pide **decidir para quién y para qué es el regalo** antes que nada:

- Si la etiqueta nombra a otra persona («Cumpleaños de Leo» en la ficha de Ana), el regalo es para esa persona. Como no se sabe su edad ni sus gustos, ni se le aplican los de la ficha ni se propone nada que exija ser adulto (alcohol, navajas).
- Cumpleaños, santo, aniversario, Navidad, Reyes, Día de la Madre o del Padre, San Valentín o una fecha sin más contexto: el regalo es para la persona de la ficha y sus gustos mandan, como siempre.
- Nacimiento o llegada de un bebé: la mayoría para el bebé; una o dos para que la familia se cuide esa etapa.
- Bautizo, comunión o fiesta de un niño: para el niño. Boda o pedida: para la pareja. Mudanza o casa nueva: para el hogar. Jubilación, graduación, oposiciones, trabajo nuevo o viaje: que celebre ese momento.
- Cualquier otra: la etiqueta es el motivo del regalo y orienta todas las ideas.

Cuando la ocasión manda, los intereses **solo matizan el estilo** (vajilla infantil de cerámica para alguien a quien le gusta la cerámica), **las tallas y las marcas solo valen para lo que sea para la persona de la ficha**, `category` describe el regalo («Ropa de bebé», «Menaje») y `description` deja claro para quién es. No se manda nada nuevo a Gemini: la etiqueta ya iba en el prompt.

**Medido el 21-nov-2026** con `gemini-3.5-flash`, la tanda mezclada y la misma ficha (Ana, familia; cerámica, senderismo y novela negra; Patagonia; tallas M y 38; 30–60 €):

| Ocasión | Antes | Después |
|---|---|---|
| Nacimiento de Leo | 1 de 9 para el bebé o la familia (un masaje para la madre); riñonera Patagonia, bastones, novela negra | 9 de 9 y 8 de 9 en dos tiradas: arrullo, móvil de cuna, pijamas, sesión de fotos, pack posparto, comida para congelar |
| Boda | 0 de 9 para la pareja; una camiseta de su talla | 9 de 9 para la pareja y su casa |
| Casa nueva | 4 de 9 para el hogar | 7 de 9 |
| Cumpleaños (control) | sus gustos, sus marcas, su talla | igual |
| Cumpleaños de Leo | — | regalos para cualquier edad; sin la regla de «no sabes su edad» salían una cata de cervezas y una navaja |

Es una tirada por ocasión (dos en el nacimiento), así que sirve para ver la dirección, no para dar un porcentaje. **Lo que no resuelve**: que el bebé tenga su propia ficha. Para sus cumpleaños siguientes, lo correcto es crearle una; ofrecerlo después de un nacimiento queda como idea en la tarea de ClickUp.

### Franja de edad (desde el 8-dic-2026)

Gemini no recibía ninguna edad, así que para la ficha de un bebé o un niño sin gustos apuntados salían regalos de adulto. Medido el 21-nov-2026 con una ficha «Leo», sin intereses, y su primer cumpleaños: sin franja, una cata de cervezas, una cartera masculina de piel y unos auriculares con cancelación de ruido; con «de 1 a 2 años», un triángulo Pikler, un correpasillos, bloques grandes, libros sensoriales y matronatación.

[`src/lib/ageBand.ts`](../src/lib/ageBand.ts) calcula la franja y `buildPrompt` la recibe como último argumento:

- **De dónde sale**: del cumpleaños de la propia ficha, un evento «Cumpleaños» o «Cumple» (o «Cumpleaños de» su nombre de pila) que se repite cada año y **tiene año**. «Cumpleaños de Leo» en la ficha de Ana no cuenta: es de otra persona.
- **Cuándo**: la edad que tendrá en la fecha de la ocasión elegida (la próxima, si se repite), no la de hoy. En la Navidad de 2026 Leo tiene 9 meses («menos de 1 año»); en su cumpleaños de 2027, «de 1 a 2 años».
- **Qué**: solo menores y solo una franja: menos de 1 año, 1–2, 3–5, 6–8, 9–12, 13–17. Nunca la edad exacta, el año ni la fecha. A partir de 18, o sin año, nada.
- **En el prompt**: una línea «Edad aproximada» en la ficha y una regla para que lo que sea para esa persona resulte adecuado y seguro para su edad.
- **Desde cuándo**: `AGE_BAND_FROM = "2026-12-08"`. Es un dato nuevo hacia Google, así que es un cambio sustancial de la política: publicado en `/privacidad` y `/terminos` el 21-nov-2026 con esa fecha de entrada en vigor (`privacy.md` §10 y §11). Antes de esa fecha el código no la manda.

### Marcas favoritas (`favoriteBrands`)

Campo opcional por persona (`people.favoriteBrands: string[]`, máx. 10 marcas × 40 chars, texto libre). Se edita como chips en `PersonForm` y en la ficha (`BrandTagInput`, sin catálogo de sugerencias — el vocabulario de marcas es abierto).

Cuando la persona tiene marcas, el prompt añade dos cosas:

1. La línea `- Marcas favoritas: LEGO, Nike` en el bloque Persona.
2. Una regla que pide a Gemini priorizar productos de esas marcas **cuando encajen de forma natural** e incluir el nombre de la marca en `amazonQuery` (mejora directa de los resultados de búsqueda en tienda). Guardarraíles: máximo 3-4 de las 9 ideas con marca (variedad) y **nunca usar una marca como `category`** — las categorías siguen siendo intereses, y así el feedback 👎 (`dislikedCategories`) no acumula nombres de marca.

Por qué campo propio y no un chip en intereses: el prompt instruye a que `category` referencie los intereses, así que un interés "Nike" acabaría como badge/categoría y contaminaría la semántica del descarte. Las **tiendas** del destinatario no tienen campo: se expresan como marca en texto libre ("Decathlon") y el sistema de `suggestedStores` ya muestra esa tienda cuando la idea encaja.

**Cierre del círculo en la card**: cuando una idea menciona de verdad una marca favorita (en su título o `amazonQuery`), `GiftRecommendationCard` muestra en la hoja de la idea un badge `Tags` con el nombre de la marca junto a las categorías. La detección es `matchFavoriteBrands` en [`src/lib/brands.ts`](../src/lib/brands.ts) (pura, testeada): match normalizado sin acentos/mayúsculas y con límite de palabra para no casar marcas cortas dentro de otra palabra. Es una heurística sobre el texto que ya devolvió la IA — no se le pide al modelo que marque nada. Así el usuario *ve* que el campo funcionó, no solo confía en ello.

**Botón de marca accionable** (regalos físicos): además del badge, por cada marca matcheada se muestra un botón a ancho completo, *encima* de los chips de tienda. Motivo: el badge solo decoraba; el botón de compra seguía apuntando a un marketplace (Amazon) que **a menudo no vende la marca** — el caso típico son marcas DTC de distribución propia (p. ej. Brandy Melville), que solo venden en su web. El botón tiene dos niveles:

- **Tienda oficial resuelta (Brandfetch)**: al generar, `/api/recommendations` resuelve cada marca matcheada a su tienda con una llamada a Brandfetch Search (`GET /v2/search/{marca}?c={clientId}`), que devuelve dominio + logo en una sola petición. Se adjunta a la idea como `matchedBrandStores` (igual que la foto de Pexels: enriquecimiento server-side tras la generación, validado por prefijo antes de persistir). La card muestra el **logo de la marca** y enlaza **a la tienda** (no a un buscador). El destino exacto depende de si se pudo confirmar la ruta de búsqueda de la tienda:
  - **Búsqueda del producto dentro de la tienda** (`generateBrandProductSearchUrl` → `https://{dominio}/search?q={producto}`) cuando la resolución detectó que la tienda admite `/search?q=`. La detección sondea `/products.json` (huella de Shopify, donde esa ruta es universal); el flag se guarda como `supportsSearch`. La mayoría de marcas DTC de moda (incl. Brandy Melville) son Shopify.
  - **Home de la marca** (`generateBrandStoreUrl` → `https://{dominio}`) si no se pudo confirmar la ruta. **Nunca** se inventa una ruta de búsqueda: adivinarla y fallar dejaría un 404, peor que la home. (También se descartó una búsqueda Google con `site:`: dejaba al usuario en Google, no en la tienda.)
- **Fallback (Capa 0)**: si no hay `BRANDFETCH_CLIENT_ID`, la marca no se resuelve, o el campo no existe (ideas viejas), el botón cae a `generateBrandSearchUrl` — búsqueda en Google `"{producto} {marca}"` con el icono `Tags`. Misma vía determinista que el botón a Google de los no físicos.

`BRANDFETCH_CLIENT_ID` es **opcional** (degrada al fallback, como `PEXELS_API_KEY`) y server-only. **Sin caché**: el volumen está acotado por la cuota de 10 generaciones/día; una tabla de caché global queda como mejora si crece (ver `docs/security.md` §8). Los chips de tienda se mantienen debajo (algunas marcas sí están en Amazon). Helpers y validación en [`src/lib/brands.ts`](../src/lib/brands.ts) / [`convex/validators.ts`](../convex/validators.ts).

---

## Pre-selección de ocasión por query param

La página `/seres-queridos/[personId]/gifts` acepta `?occasion=LABEL` en la URL. Si está presente, el selector de ocasión se inicializa con ese valor sin que el usuario tenga que buscarlo.

**Puntos de entrada que usan este param:**
- `UpcomingDateCard` (la agenda; el componente vive en `src/components/dashboard/`,
  carpeta que conservó el nombre viejo de la ruta): el botón "Ver regalos" incluye
  `?occasion={date.label}`.
- `NotificationBell` (popover): cada fila incluye `?occasion={date.label}`.
- Email de recordatorio (CTA único): el enlace apunta a `/seres-queridos/{personId}/gifts?occasion={label}`.

**Implementación:** `useSearchParams()` en el cliente lee el param en el montaje; si coincide con algún evento del perfil, se llama `setOccasion` con ese valor. Si el label no existe en la lista de eventos (evento eliminado tras envío del email), el selector queda vacío y el usuario elige manualmente.

---

## Multi-tienda

Para regalos físicos cada tarjeta muestra un chip por cada tienda relevante. El click abre una búsqueda en esa tienda con la query que generó la IA. La lista de tiendas que se ven en cada tarjeta resulta del cruce entre tres señales:

1. Las **tiendas soportadas** (4 hardcoded por la app).
2. Las **favoritas del usuario** (configuradas en `/settings`).
3. Las **sugeridas por la IA** para esa idea concreta (`suggestedStores`).

### Por qué multi-tienda

Antes solo había Amazon. Ampliar a 11 tiendas amplía el rango calidad-precio y cubre más categorías sin coste técnico: Gemini no consulta catálogos reales — devuelve una query de búsqueda genérica de 3-6 palabras y la app construye URLs deterministas por tienda. Cero alucinaciones de URL, cero claves API, fácil añadir tiendas.

### Tiendas soportadas

Definidas en [`src/lib/stores.ts`](../src/lib/stores.ts). Lista cerrada con allowlist en cliente (`STORE_IDS`) y servidor (`ALLOWED_STORES` en [`convex/validators.ts`](../convex/validators.ts)).

| Store ID | Etiqueta | Plantilla de URL | Encaje típico |
|---|---|---|---|
| `amazon` | Amazon | `https://www.amazon.es/s?k={query}` | Generalista. Tech, libros, marcas internacionales, envío rápido |
| `elcorteingles` | El Corte Inglés | `https://www.elcorteingles.es/search/?s={query}` | Gourmet, vinos, moda media-alta, hogar, regalos premium nacionales |
| `aliexpress` | AliExpress | `https://es.aliexpress.com/w/wholesale-{query}.html` | Gadgets baratos, accesorios sin marca, espera larga |
| `temu` | Temu | `https://www.temu.com/search_result.html?search_key={query}` | Marketplace ultra-low-cost: hogar, gadgets, papelería, accesorios |
| `miravia` | Miravia | `https://www.miravia.es/search?q={query}` | Marketplace asiático/europeo curado, moda y belleza |
| `decathlon` | Decathlon | `https://www.decathlon.es/es/search?Ntt={query}` | Deporte y outdoor: running, ciclismo, montaña, fitness, camping |
| `ikea` | IKEA | `https://www.ikea.com/es/es/search/?q={query}` | Hogar, muebles, decoración, textil hogar, organización, iluminación |
| `pccomponentes` | PcComponentes | `https://www.pccomponentes.com/search/?query={query}` | Tech especializada: componentes PC, periféricos, gaming, monitores |
| `mediamarkt` | MediaMarkt | `https://www.mediamarkt.es/es/search.html?query={query}` | Electrónica mainstream: TV, audio, electrodomésticos, móviles, gaming consolas |
| `zalando` | Zalando | `https://www.zalando.es/catalogo/?q={query}` | Moda y calzado: ropa, zapatos, deportivas, complementos de marca. Hasta el 3-nov-2026 era `/catalog/`, que da «La página no existe» |
| `druni` | Druni | `https://www.druni.es/catalogsearch/result/?q={query}` | Perfumería y cosmética: perfumes, maquillaje, skincare, sets de belleza |

Las URLs se construyen con `encodeURIComponent` sobre la query, así que cualquier carácter especial queda escapado correctamente. Los enlaces siempre llevan `target="_blank" rel="noopener noreferrer"`.

Cada chip muestra el logo oficial de la tienda (PNG 64px o SVG según disponibilidad) almacenado en `public/stores/{storeId}.{ext}`. `STORE_ICONS` en `src/lib/stores.ts` mapea cada `StoreId` a su path público. Los iconos se renderizan como `<img>` con fondo blanco (`bg-white p-px`) para garantizar visibilidad en modo oscuro.

### Filtro de precio en la URL

Algunas tiendas aceptan filtro de precio en la query string, otras no. La lista actual está en `STORES_WITH_PRICE_FILTER` (`src/lib/stores.ts`):

| Tienda | Filtro precio | Sintaxis |
|---|---|---|
| `amazon` | ✅ | `&low-price={n}&high-price={m}` |
| `aliexpress` | ✅ | `?minPrice={n}&maxPrice={m}` |
| `elcorteingles` | ❌ | Filtros van en path, no en query string |
| `temu` | ❌ | Filtros JS-driven, parámetros de precio en URL inestables |
| `miravia` | ❌ | Filtros JS-driven, URL params no honran |
| `decathlon` | ❌ | Filtros JS-driven, parámetros desconocidos redirigen a home |
| `ikea` | ❌ | Filtros JS-driven |
| `pccomponentes` | ❌ | Sintaxis no documentada con fiabilidad |
| `mediamarkt` | ❌ | Filtros JS-driven, URL params no honran |
| `zalando` | ❌ | Filtros van en path (ej. `/catalog/?price=`) y son inestables |
| `druni` | ❌ | Magento default, filtros van por path layered nav |

En las tiendas que NO soportan filtro fiable, el chip enlaza a la búsqueda sin filtrar — preferible a un filtro silencioso que la tienda ignore.

**Padding de la franja**: `padPriceRange(min, max)` ensancha `[min × 0.8, max × 1.3]` antes de pasarla al filtro. Motivo: la IA estima precios y suele subestimarlos un poco; un filtro estricto sobre una estimación deja la página vacía con frecuencia. Ejemplos: `[30, 50] → [24, 65]`, `[10, 15] → [8, 20]`, `[30, 30] → [24, 39]`.

El padding solo afecta a la URL del filtro. La etiqueta de precio en la card sigue mostrando los valores originales que devolvió Gemini.

### Orden por valoración (`byRating`)

PickPal no sabe precios ni abre las tiendas, así que «la mejor calidad-precio» se aproxima con lo que cada tienda ya sabe hacer: buscar dentro del presupuesto y ordenar de mejor a peor valorado. Desde el 3-nov-2026, los enlaces de las ideas (la tarjeta del generador y las ideas guardadas de la ficha) piden `generateStoreSearchUrl(..., { byRating: true })`, que añade el orden de `STORE_RATING_SORT`:

| Tienda | Orden | Por qué sí o no |
|---|---|---|
| `amazon` | `&s=review-rank` | Pesa también el número de reseñas. Convive con el filtro de precio |
| `elcorteingles` | `&sorting=ratingDesc` | Sobrevive a la redirección `/search/` → `/search-nwx/` |
| `pccomponentes` | `&sort=top_rated` | Arriba, productos con miles de opiniones |
| `mediamarkt` | `&sort=customerrating+desc` | Arriba, productos con miles de reseñas |
| `decathlon`, `ikea` | — | Aceptan `sort=rating` / `sort=RATING`, pero hacen la media sin más: suben productos con 2-17 reseñas (o un recambio de 2,99 €) por encima del más vendido con miles |
| `aliexpress`, `zalando`, `miravia` | — | No tienen orden por valoración. AliExpress tiene un filtro de 4 estrellas, pero con el de precio deja dos resultados |
| `druni`, `temu` | — | Sin comprobar: Druni devuelve 406 a la búsqueda cargada directamente y Temu pide iniciar sesión |

Cada orden se comprobó cargando la URL y mirando que el selector de la tienda quedara en esa opción. La lista de otra persona («Otras tiendas») no lo pide: busca el producto exacto que pidió, y ahí manda la relevancia de la tienda.

Notas:

- El campo de la idea se llama `amazonQuery` por motivos legacy (antes solo existía Amazon). Su contenido ya es una query genérica de 3-6 palabras válida para cualquier tienda. Renombrarlo a `searchQuery` requiere migración Convex y queda fuera de alcance.
- Las experiencias y los planes llevan un único botón a Google (no tiene sentido buscar "cena romántica" en AliExpress). Se decide por el tipo de cada idea (`ideaKindOf`), no por el de la tanda: en la mezcla, los productos sí llevan tiendas.
- Sin afiliación. Futuro: parámetros de afiliado por tienda para monetización (Amazon Associates, AliExpress Affiliate, etc.).

### Setting `favoriteStores` (preferencia del usuario)

Cada usuario elige en `/settings` qué tiendas quiere ver en sus tarjetas.

- **Storage**: `userSettings.favoriteStores: string[]` (opcional en el schema). Si nunca se ha tocado, `getMine` devuelve `DEFAULT_FAVORITE_STORES` (todas las soportadas, hoy 11).
- **UI**: una casilla por tienda en `/settings`, en grid `grid-cols-1 sm:grid-cols-2`. Validación cliente "selecciona al menos una tienda" antes de llamar la mutation.
- **Mutation**: `setMine` en [`convex/settings.ts`](../convex/settings.ts) llama `sanitizeStores` (allowlist contra `ALLOWED_STORES`) y rechaza el array vacío con error.
- **Lectura**: tanto `getMine` como el cliente vuelven a pasar el array por `sanitizeFavoriteStores` para mantener orden canónico y filtrar valores caducados (por si se elimina una tienda en el futuro — p.ej. Etsy quedó como valor legacy filtrado tras retirarla).

### Tiendas sugeridas por idea (`suggestedStores`)

Para evitar mostrar chips a tiendas que claramente no tienen el producto (miel artesanal de un pueblo en AliExpress), la IA marca por idea en qué tiendas tiene sentido buscar.

- **Schema**: campo opcional en `giftRecommendationSchema` con `z.array(z.enum(STORE_IDS)).min(1).max(4)`. Opcional por compatibilidad con ideas cacheadas pre-v2 que no lo tienen.
- **Persistencia**: `recommendations.ideas[].suggestedStores: v.optional(v.array(v.string()))` en el schema Convex.
- **Reglas que el prompt impone a Gemini** (ver `buildPrompt` en [`src/app/api/recommendations/route.ts`](../src/app/api/recommendations/route.ts)):
  - **Incluir siempre al menos una generalista** (`amazon` o `elcorteingles`) salvo en casos claramente nicho (artesanal, gourmet hiper-local, hecho a medida).
  - **Generalistas** (`amazon`, `elcorteingles`): Amazon en la mayoría de tech/libros/marcas internacionales; ECI cuando marca/calidad importan o es producto muy "español".
  - **Marketplaces baratos** (`aliexpress`, `temu`, `miravia`): solo cuando la idea funciona con producto barato + espera larga aceptable; excluir gourmet español, moda media-alta, calidad relevante. `temu` y `aliexpress` se solapan; añade ambos cuando la idea es ultra-low-cost y la espera no importa.
  - **Especialistas** — la IA tiene que añadir la tienda especialista junto a la generalista cuando claramente encaja:
    - `decathlon` → solo si la idea es claramente deportiva/outdoor.
    - `ikea` → hogar, muebles, decoración, textil; útil para mudanzas o pareja que estrena piso.
    - `pccomponentes` → tech serio (PCs, periféricos gaming, monitores, smart home).
    - `mediamarkt` → electrónica mainstream (TV, audio, electrodomésticos, gaming consolas, móviles, fotografía). Complementaria a Amazon. No para componentes PC sueltos.
    - `zalando` → moda y calzado de marca (no deportivo técnico, eso va a Decathlon).
    - `druni` → perfumería y cosmética (perfumes, maquillaje, skincare, sets de belleza).
  - Solo se pide para `fisica` y para los items físicos dentro de `sorprendeme`. Para `experiencia` y `tiempo-juntos` el prompt instruye explícitamente a omitir el campo.

### Lógica de renderizado

`pickEffectiveStores(favoriteStores, suggestedStores)` en [`src/lib/stores.ts`](../src/lib/stores.ts) decide qué chips mostrar. Es pura y testeada en `stores.test.ts`.

| Caso | `stores` devuelto | `noneFit` | UI |
|---|---|---|---|
| `suggestedStores` ausente (idea cacheada pre-v2 o tipo no físico) | Todas las favoritas | `false` | Chips |
| Hay intersección entre sugeridas y favoritas | Solo la intersección | `false` | Chips |
| Sugeridas vacías, solo inválidas o ninguna coincide con favoritas | Ninguna | `true` | Un solo botón «Comparar precios en idealo» a ancho completo (`generateCompareUrl`) |

**Hasta el 3-nov-2026, el último caso enseñaba todas las favoritas** con el texto «Búsqueda genérica. Esta idea encaja mejor en otras tiendas.», y un vacío contaba como «sin sugerencia». Eso mandaba a buscar, por ejemplo, un perfume en Decathlon: un enlace que no lleva a nada. Ahora la tarjeta ofrece idealo, el mismo comparador que «Otras tiendas» en la lista de otra persona. Al guardar se congela lo que se vio: una idea guardada sin tiendas (`suggestedStores: []`) enseña en la ficha el enlace «Comparar precios en idealo» (`IdeaStores`), y una sin el campo, las favoritas como antes.

**La IA todavía no recibe las tiendas del usuario**: elige entre las 11 y la tarjeta filtra después. Pasárselas haría que propusiera regalos que se venden donde el usuario compra, pero sería un dato nuevo para Google (ver [`privacy.md`](privacy.md) §4.1 y §11) y está sin decidir.

El orden de los chips es siempre el canónico de `ALL_STORES` (Amazon, AliExpress, Miravia, El Corte Inglés), sin importar el orden en que llegan los inputs.

### Cabecera visual por idea (`image` + `imageKey`)

Cada card lleva una cabecera visual con dos niveles, de mejor a peor:

1. **Foto de stock (Pexels)** — `image: { url, photographer?, photographerUrl? }`. Se busca server-side en `/api/recommendations` tras la generación, con una query EN INGLÉS de 2-4 palabras (`imageQuery`) que Gemini produce por idea. `attachStockImages` lanza las 9 búsquedas en paralelo con timeout de 4 s por foto y **nunca falla la generación**: sin `PEXELS_API_KEY`, sin resultados, con error o timeout, la idea sale sin `image`. `imageQuery` se elimina siempre antes de persistir.
2. **Icono por categoría (fallback)** — tinte plano + icono lucide elegido vía `imageKey`, un catálogo cerrado de 30 claves (`GIFT_IMAGE_KEYS` en [`src/lib/giftCatalog.ts`](../src/lib/giftCatalog.ts)). También cubre fotos que fallan al cargar en cliente (`onError` → estado `photoFailed`) e ideas persistidas antes de estos campos.

La foto ilustra la **categoría**, no el producto exacto — el matching semántico de un buscador de stock no es perfecto y no se verifica (hacerlo requeriría visión por IA, descartado por coste). Generación de imágenes con IA descartada también (~0,35 €/tirada + latencia) — ver decisión en `docs/design-system.md` · "Cards generadas por IA".

- **Schema**: en generación, `imageKey` (enum) e `imageQuery` son **obligatorios** (un enum opcional hace fallar a Gemini al omitirlo, mismo gotcha que `suggestedStores`); en el tipo de cara a la UI `imageKey`/`image` son opcionales y `imageQuery` no existe.
- **Persistencia**: `recommendations.ideas[].{imageKey,image}` y `savedIdeas.{imageKey,image}`, opcionales. Allowlists en [`convex/validators.ts`](../convex/validators.ts): `ALLOWED_IMAGE_KEYS` para la clave, prefijo `https://images.pexels.com/` para `image.url` y `https://www.pexels.com/` para `image.photographerUrl` (mismo patrón que el avatar DiceBear). CSP `img-src` incluye `images.pexels.com` ([`next.config.ts`](../next.config.ts)).
- **Prompt**: una regla pide la clave más específica disponible ("audio" antes que "tecnologia", "regalo-generico" como último recurso) y otra pide la query de foto genérica y visual, sin marcas. Coste en tokens: despreciable.
- **Renderizado**: la card pinta `image.url` (`object-cover`, `h-24`, `alt=""` decorativo) si existe; si no, `resolveGiftImage(imageKey, giftType)` en [`src/lib/giftImages.ts`](../src/lib/giftImages.ts) mapea clave → icono + tinte. Ideas sin nada caen al icono del tipo de regalo (`ShoppingBag`/`Ticket`/`Heart`/`Shuffle`).
- **Cuota Pexels**: free tier 200 req/hora · 20k/mes. Acotado por la cuota de generaciones: 10/usuario/día × 9 fotos. La atribución (fotógrafo + enlace) se persiste para poder mostrarla: las pautas de la API de Pexels piden un enlace visible a Pexels y dar crédito al fotógrafo cuando sea posible. Este punto decía antes que Pexels «la recomienda pero no la exige», y no era así. El enlace a Pexels va bajo la rejilla de ideas cuando alguna trae foto, y en «Créditos» de `/terminos`. El nombre del fotógrafo no se muestra: el overlay en la cabecera de la card se descartó por diseño.

### Defensa en profundidad

La salida de un LLM se trata como input no confiable. El flujo de validación tiene 3 capas:

```
Gemini  →  generateObject + Zod (giftRecommendationSchema)  →  fetchMutation(api.recommendations.upsert)  →  validateRecommendationIdeas  →  Convex DB
                          [/api/recommendations/route.ts]                                                     [convex/validators.ts]
```

1. **Zod** rechaza cualquier idea con campos fuera de tipo o tienda no listada (`z.enum(STORE_IDS)`).
2. **`validateRecommendationIdeas`** se ejecuta dentro de la mutation Convex y revalida tamaños, rangos numéricos, allowlists de tiendas y de claves visuales (`ALLOWED_IMAGE_KEYS`), no-duplicados, y exactamente 9 ideas. Cierra el agujero de "atacante autenticado llama a `api.recommendations.upsert` directamente saltándose la API route" (ver [`docs/security.md`](security.md) sección "Validar tamaños y rangos en el servidor").
3. **`encodeURIComponent`** al construir la URL impide cualquier inyección desde la query string al path/dominio.

Si en algún momento futuro Gemini empieza a devolver datos hostiles (prompt injection vía `notes`/`interests` del usuario), el daño máximo es: query de búsqueda rara que el propio usuario abriría en su navegador. Sin amplificación cross-user, sin escape a otros endpoints.

---

## Configuración de la API key de Google

La variable de entorno `GOOGLE_GENERATIVE_AI_API_KEY` debe configurarse en Vercel (y en `.env.local` para desarrollo).

**Condiciones de datos.** Según los [términos adicionales](https://ai.google.dev/gemini-api/terms) (en vigor desde el 23-mar-2026), a quien usa la API desde el EEE Google le aplica sus reglas de datos de pago: no entrena con los datos, los trata como encargado y los registra 55 días solo para detectar abusos (ver [`privacy.md`](privacy.md) §4.1). Todo lo que `/privacidad` dice de Google depende de esas reglas, así que cuando Google publique una versión nueva de los términos hay que comprobar que siguen ahí.

1. Crear la API key en [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Los límites de cada modelo (RPM/RPD) se aplican **al proyecto entero**, así que el techo real lo marca el número de usuarios activos: el rate limit interno de 10 generaciones/usuario/día acota lo que gasta cada uno, no la suma. En la capa gratuita son **20 peticiones al día por modelo** (leído el 23-dic-2026 en el 429 de Helium y de 3.6 Flash), y las pruebas en local cuentan si la clave es del mismo proyecto. Por eso se prueban varios modelos: cada uno tiene su cuenta. El *thinking* va en `low` desde el 23-dic-2026 y `maxRetries` repite la llamada si falla la red o el proveedor; si un modelo falla, o su tanda no valida contra el schema, se prueba con el siguiente, y si fallan todos se devuelve la unidad. Lo que el schema deja pasar pero `upsert` rechazaría (tiendas repetidas, categorías en blanco, precios fuera de tope o al revés) lo arregla `repairGeneratedIdeas` antes de guardar. Ver [`route.ts`](../src/app/api/recommendations/route.ts).
3. **Proyecto de Google Cloud dedicado.** La [doc de Google](https://ai.google.dev/gemini-api/docs/rate-limits) dice literalmente que los rate limits "se aplican por proyecto, no por API key": crear una segunda key dentro del mismo proyecto **no** separa la cuota. Si el proyecto se comparte con otra app, esa app puede agotar el RPD del día y PickPal se queda sin generar. PickPal debe tener su propio proyecto.

### Qué ve el usuario cuando falla el proveedor

`classifyProviderError` ([`src/lib/errors.ts`](../src/lib/errors.ts), tests en `errors.test.ts`) traduce el fallo en status + mensaje. En todos los casos la cuota interna se devuelve con `refund` antes de responder, así que ningún fallo del proveedor le cuesta una generación al usuario.

| Fallo del proveedor | Status | Mensaje |
|---|---|---|
| `503` | 503 | "La IA está saturada ahora mismo… Inténtalo en unos minutos." |
| `429` con `quotaId` `…PerDay…` | 429 | "La cuota diaria de la IA se ha agotado… Vuelve a intentarlo **mañana**." |
| `429` con `quotaId` `…PerMinute…` | 429 | "Demasiadas peticiones seguidas… Espera **un minuto**." |
| `429` sin cuerpo reconocible | 429 | "…ha alcanzado su límite de uso… Inténtalo más tarde." (sin plazo) |
| Cualquier otro (timeout, schema, bloqueo de seguridad) | 500 | Mensaje genérico. |

La distinción del `429` importa porque agotar el **RPD** no se arregla reintentando: el reset es a medianoche del Pacífico, así que un "inténtalo de nuevo" genérico manda al usuario a golpear un endpoint que no puede funcionar. Google lo indica en el `quotaId` del cuerpo (`GenerateRequestsPerDayPerProjectPerModel-FreeTier` vs. `…PerMinute…`); si el cuerpo no llega o cambia de forma, se degrada a un mensaje que **no promete ningún plazo** — prometer el equivocado es peor. El `kind` de la clasificación va al log (`[recommendations] gemini (quotaDaily):`) para poder distinguirlos en Vercel sin releer el cuerpo.

Los números concretos de RPM/RPD del free tier **ya no aparecen en la doc de Google** (antes se listaban por modelo). Ahora remite al panel de la cuenta en [aistudio.google.com/rate-limit](https://aistudio.google.com/rate-limit) y añade que "los límites especificados no están garantizados y la capacidad real puede variar". Las 20 al día por modelo de más arriba salen del propio error 429 (23-dic-2026) y pueden cambiar: ante la duda, consultar el panel. Las fuentes de terceros que sí dan números se contradicen entre sí (250 vs. 1.500 RPD) — no fiarse.

> **Facturación.** Activarla en un proyecto elimina su cuota gratuita: *toda* petición pasa a cobrarse, sin franja gratis dentro de la capa de pago. Con los precios publicados para `gemini-3.5-flash` (1,50 $ por millón de tokens de entrada y 9 $ por millón de salida, *thinking* incluido), una tanda de 9 ideas debería costar unos pocos céntimos. El 12-dic-2026 se midió con el `usage` de `generateObject`: unos 2.200 tokens de entrada y 2.700–4.000 de salida por tanda con `gemini-3.6-flash` (precios de ese modelo en la página de Google; los de arriba son los que tenía `gemini-3.5-flash`). El *spending cap* tiene que ser mayor que cero: con 0 € las llamadas fallan con "límite alcanzado". Si la key de desarrollo está en el mismo proyecto, también se cobrará.

**Modelo actual:** `gemini-4-helium` con `thinkingLevel: "low"` y, si falla o no contesta en 12 s, `gemini-3.5-flash-lite` y después `gemini-3.6-flash`, desde el 23-dic-2026 ([`freeModels.ts`](../src/lib/server/freeModels.ts)). El cambio fue por la espera: 3.6 Flash tardaba 12–79 s por tanda en la capa gratuita, casi todo en cola antes del primer byte (también con cero razonamiento), y Helium, 4,5–6,6 s con ideas igual de buenas. Cada generación deja en el log el modelo y los segundos, para ver si se degrada.

**Antes:** `gemini-3.6-flash`, pedido por su nombre desde el 12-dic-2026. Del 20-sep al 12-dic se pedía `gemini-3.5-flash`, que Google retiró el 8-oct y desviaba sin avisar a `gemini-3.6-flash`; la medición del 21-nov de más arriba ya fue, por tanto, con 3.6. `gemini-4-hydrogen` (estable desde el 12-nov, también gratis) se midió el 12-dic y no se eligió por saturación y lentitud en la capa gratuita; `gemini-2.5-flash` y `gemini-2.0-flash` están retirados para API keys nuevas. Las mediciones están en el comentario de `freeModels.ts`.

## Clave propia (desde el 22-dic-2026)

Por defecto todo va como arriba: Gemini 4 Helium con la clave de PickPal y 10 tandas al día. En **Ajustes → Inteligencia artificial** un usuario puede poner su clave de API de Anthropic, OpenAI o Google; desde entonces genera con su cuenta en **sus propias fichas**, hasta 30 tandas al día, y puede ponerse un tope de gasto al mes y otro total (mínimo 1 US$). En las fichas que le comparten sigue la versión gratuita: la ficha es del dueño. El contador del día es uno solo, así que ahí el tope sigue siendo 10 contando las tandas con su clave (Ajustes lo dice). A partir de la 11.ª tanda del día las ideas salen sin foto de Pexels, que es de toda la app (200 búsquedas por hora). Con clave propia no hay reintentos automáticos (`maxRetries: 0`), para que cada intento cobrado quede apuntado. La seguridad (cifrado, qué ve el navegador, topes) está en [`security.md`](security.md) §4.

**Catálogo** ([`convex/aiModels.ts`](../convex/aiModels.ts)): dos modelos por proveedor, el primero es el recomendado. Precios de la tarifa estándar publicada, consultados el 22-dic-2026:

| Proveedor | Recomendado | Mejor | Opciones (`ownKeyProviderOptions`) |
|---|---|---|---|
| Google | `gemini-3.6-flash` (1,50/7,50 $) | `gemini-4-hydrogen` (1,50/7,50 $) | Hydrogen con `thinkingLevel: "medium"` |
| Anthropic | `claude-haiku-5-5` (0,10/0,50 $) | `claude-sonnet-5-5` (2/10 $) | `effort: "medium"` |
| OpenAI | `gpt-6-luna` (0,10/0,50 $) | `gpt-6.2-sol` (2/10 $) | `reasoningEffort: "low"`, sin modo estricto |

$ por millón de tokens de entrada / salida (el razonamiento se cobra como salida). Gemini 3.6 Flash cuesta 0,75/3,75 $ hasta el 1-ene-2027; se apunta ya el precio nuevo. Con ~4k de entrada y ~3,5k de salida, una tanda sale por unos 0,002 $ con Haiku o Luna, 0,04 $ con Sonnet o Sol y 0,03 $ con Gemini. Un modelo nuevo entra en el catálogo solo después de probarlo con el schema de las ideas; si un proveedor cambia un precio, se cambia ahí.

**El schema.** Gemini recibe el de zod tal cual. Claude y OpenAI reciben una versión sin los límites que rechazan (`minItems` > 1, `maxItems`, longitudes, mínimos y máximos) y con `additionalProperties: false` en cada objeto ([`src/lib/aiSchema.ts`](../src/lib/aiSchema.ts)); la respuesta se valida después con el schema de zod completo, así que los límites siguen valiendo. OpenAI va sin `strictJsonSchema`, que exige que todos los campos sean obligatorios (`suggestedStores` es opcional).

**Probado contra los proveedores (22-dic-2026).** Miguel generó tandas en la preview de Vercel del PR #88 con claves reales de Anthropic, OpenAI y Google, y salieron bien con todas. No se apuntaron tiempos ni cuántas validan de cada modelo. Si algún modelo empieza a fallar, medirlo como se hizo con Gemini (varias tandas con este schema, tiempo y cuántas validan) antes de cambiarlo.

**Errores.** Con clave propia `classifyProviderError` recibe el proveedor y distingue una clave rechazada (401/403: «cámbiala en Ajustes») de una cuenta sin saldo (`insufficient_quota`, «credit balance») y de una ráfaga. Los mensajes hablan del límite diario («no ha contado»), no de dinero: un JSON que no valida lo cobra el proveedor.

---

## Archivos clave

| Archivo | Rol |
|---|---|
| [`src/app/(app)/seres-queridos/[personId]/gifts/page.tsx`](../src/app/%28app%29/seres-queridos/%5BpersonId%5D/gifts/page.tsx) | Página principal: selector de evento, tipo, generación, descarte con toast+undo |
| [`src/components/gifts/GiftRecommendationCard.tsx`](../src/components/gifts/GiftRecommendationCard.tsx) | Tarjeta de idea: título, descripción, precio, categoría, chips de tienda, botones 👍/👎 |
| [`src/components/gifts/GiftsPanel.tsx`](../src/components/gifts/GiftsPanel.tsx) | Orquesta generación, caché, estado local de ideas, `handleSave` y `handleDiscard` |
| [`src/app/api/recommendations/route.ts`](../src/app/api/recommendations/route.ts) | API route: fetches Convex, llama a Gemini, inyecta `dislikedCategories`, persiste resultado |
| [`src/lib/giftPrompt.ts`](../src/lib/giftPrompt.ts) | `buildPrompt`: el texto que recibe Gemini. Fuera del route handler porque un `route.ts` de Next solo exporta métodos HTTP; así se testea (`giftPrompt.test.ts`) y se puede ejecutar contra Gemini sin la API |
| [`convex/recommendations.ts`](../convex/recommendations.ts) | `getByPersonOccasion`, `upsert`, `removeIdea` (actualiza `discardedTitles` + `dislikedCategories`) |
| [`convex/savedIdeas.ts`](../convex/savedIdeas.ts) | `save`, `remove`, `getByPerson` — ideas que el usuario quiere recordar (👍) |
| [`convex/recommendationUsage.ts`](../convex/recommendationUsage.ts) | Rate limit: `check` (query sin efecto) + `consume` (mutation, solo tras éxito) |
| [`src/lib/gifts.ts`](../src/lib/gifts.ts) | Tipo `GiftRecommendation`, schema Zod (incluye `suggestedStores`); reexporta el catálogo |
| [`src/lib/giftCatalog.ts`](../src/lib/giftCatalog.ts) | Constante `GIFT_TYPES`, tipo `GiftType` y claves `GIFT_IMAGE_KEYS`, sin zod para que el cliente no lo arrastre |
| [`src/lib/stores.ts`](../src/lib/stores.ts) | `STORE_IDS`, `STORE_LABELS`, `generateStoreSearchUrl`, `pickEffectiveStores`, `sanitizeFavoriteStores` |
| [`src/lib/stores.test.ts`](../src/lib/stores.test.ts) | Tests unitarios de URL building, sanitización y `pickEffectiveStores` |
| [`convex/settings.ts`](../convex/settings.ts) | `getMine` y `setMine` con `favoriteStores`; importa `ALLOWED_STORES` de `validators.ts` |
| [`convex/validators.ts`](../convex/validators.ts) | Allowlist `ALLOWED_STORES`, `validateRecommendationIdeas` y `validateSavedIdeaInput` |
| [`src/app/(app)/settings/page.tsx`](../src/app/%28app%29/settings/page.tsx) | UI de selector de tiendas favoritas (4 checkboxes) |

---

## Mejoras pendientes

- **Afiliación**: añadir parámetros de afiliado por tienda en `generateStoreSearchUrl` cuando haya cuentas (Amazon Associates, AliExpress Affiliate, etc.).
- **Recordatorios escalonados**: no relacionado con IA, pero la estructura de `importantDates` ya lo soporta.

---

## Verificación manual

### Flujo base
- [ ] Crear persona con intereses y **añadir una fecha con presupuesto definido**
- [ ] Añadir 1-2 marcas favoritas (en el alta o en la ficha) → al generar ideas físicas, algunas (no todas) mencionan la marca y su `amazonQuery` la incluye; ninguna marca aparece como badge de categoría
- [ ] Ir a `/seres-queridos/[personId]/gifts`, el `<Select>` muestra los eventos con presupuesto
- [ ] Seleccionar evento → botón "Generar" se activa
- [ ] Click en "Generar" → aparecen 9 skeletons con fondo visible mientras carga
- [ ] Aparecen 9 tarjetas con título, badge de categoría, precio y chips de tienda
- [ ] Volver a la pantalla sin regenerar → las ideas cacheadas aparecen y el botón dice "Regenerar"
- [ ] Pulsar 👎 en una tarjeta → desaparece, toast "Descartada — la IA evitará ideas parecidas" con "Deshacer"
- [ ] Pulsar "Deshacer" → la tarjeta vuelve a su posición
- [ ] Cerrar el toast manualmente → la idea se elimina de Convex (verificar en dashboard de Convex)
- [ ] Navegar fuera de la pantalla con toasts abiertos → las ideas pendientes se eliminan de Convex al desmontar
- [ ] Pulsar 👍 en una tarjeta → el icono pasa a relleno (filled), toast "Idea guardada en la ficha de [nombre]"
- [ ] Pulsar 👍 de nuevo en la misma idea (ya guardada) → no lanza error (rate limit no se toca al duplicar en mismo set)
- [ ] Recargar la página (o salir y volver) → las ideas con 👍 siguen rellenas (estado persistido, no solo local)
- [ ] Pulsar 👎 en una idea ya guardada con 👍 y cerrar el toast → desaparece de sugerencias **y** de "Ideas guardadas" de la ficha
- [ ] Pulsar 👎 en una idea guardada y luego "Deshacer" → vuelve y sigue guardada en la ficha (no se borró)
- [ ] Regenerar ideas → las nuevas tarjetas salen hollow (títulos nuevos). Si una coincide en título con una ya guardada, sale relleno (persistencia), y si está guardada en otra ocasión lo dice: «Ya guardada en …»
- [ ] Cambiar de ocasión con una idea guardada en la anterior → sale rellena y con «Ya guardada en …»; 👎 sobre ella no la quita de la ficha
- [ ] Ir a la ficha de la persona → aparece sección "Ideas guardadas" agrupada por ocasión, con las ideas marcadas con 👍, su badge de marca favorita y, en físicas, el botón a la tienda de la marca
- [ ] Menú ⋯ de una idea → «Mover a otra ocasión» ofrece los eventos que vienen y «Sin ocasión», sin el actual; mover la cambia de grupo
- [ ] Quitar un evento con ideas → pide confirmación con el número de ideas; al confirmar, pasan a «Sin ocasión»
- [ ] Pulsar "Lo regalé" en una idea guardada → se abre el diálogo con nombre y ocasión pre-rellenados (en «Sin ocasión», pregunta la ocasión)
- [ ] Confirmar conversión → la idea desaparece de "Ideas guardadas" y aparece en el historial de regalos

### Multi-tienda
- [ ] En `/settings` aparece la sección "Tiendas para recomendaciones" con 7 checkboxes (todas marcadas por defecto)
- [ ] Desmarcar todas y pulsar "Guardar" → toast de error "Selecciona al menos una tienda", no se guarda
- [ ] Marcar solo Amazon + ECI, guardar, recargar → la selección persiste
- [ ] Generar 9 ideas físicas → cada tarjeta muestra solo chips de Amazon/ECI (no AliExpress/Miravia)
- [ ] Generar 9 ideas con un mix temático (gourmet + tech + algo artesanal) y revisar que **no todas las tarjetas muestran las mismas tiendas** (la IA filtra por idea)
- [ ] Marcar solo AliExpress + Miravia y generar una idea de gourmet/vino → debería aparecer el hint "Búsqueda genérica — esta idea encaja mejor en otras tiendas" (la IA habrá sugerido `amazon`/`elcorteingles`, sin solapamiento)
- [ ] Click en cada chip abre la búsqueda real de esa tienda con la query correcta
- [ ] Cambiar el tipo a "experiencia" o "tiempo-juntos" → solo aparece el botón único a Google, sin chips de tienda
- [ ] Las ideas cacheadas pre-multi-tienda (sin `suggestedStores`) deberían mostrar todas las favoritas del usuario sin hint hasta que se regeneren
