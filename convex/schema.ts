import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// Foto de stock (Pexels) adjuntada server-side a una idea. Opcional en todos
// los documentos: sin foto, la card usa la cabecera de icono (imageKey).
const ideaImageValidator = v.object({
  url: v.string(),
  photographer: v.optional(v.string()),
  photographerUrl: v.optional(v.string()),
});

export default defineSchema({
  people: defineTable({
    clerkUserId: v.string(),
    name: v.string(),
    relationship: v.string(),
    interests: v.array(v.string()),
    favoriteBrands: v.optional(v.array(v.string())),
    notes: v.optional(v.string()),
    // Sin presupuesto: vive en cada fecha (`importantDates`). El de la ficha
    // se dejó de usar en mayo de 2026 y se borró el 8-dic-2026.
    shoeSize: v.optional(v.string()),
    clothingSize: v.optional(v.string()),
    allergies: v.optional(v.string()),
    dislikes: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
  }).index("by_user", ["clerkUserId"]),

  importantDates: defineTable({
    personId: v.id("people"),
    label: v.string(),
    month: v.number(),
    day: v.number(),
    year: v.optional(v.number()),
    recurring: v.optional(v.boolean()),
    budgetMin: v.optional(v.number()),
    budgetMax: v.optional(v.number()),
    // Solo en un nacimiento (`isBirthEvent`, convex/birth.ts): qué se hizo con
    // la oferta de hacerle su ficha al bebé. Lo escribe solo `birthOffers.ts`;
    // `update` no lo acepta. Sin valor, aún no se ha respondido.
    birthOffer: v.optional(
      v.union(v.literal("hidden"), v.literal("dismissed"), v.literal("created")),
    ),
  }).index("by_person", ["personId"]),

  userSettings: defineTable({
    clerkUserId: v.string(),
    notifyDaysBefore: v.number(),
    emailNotificationsEnabled: v.optional(v.boolean()),
    // Backward-compat: docs anteriores a la migración a multi-trigger guardan
    // un único número. Nuevos docs guardan un array. Los lectores normalizan.
    emailNotifyDaysBefore: v.optional(
      v.union(v.number(), v.array(v.number())),
    ),
    email: v.optional(v.string()),
    favoriteStores: v.optional(v.array(v.string())),
    // Avisos de cambios en la política de privacidad que ya se le han mandado
    // (`convex/policyNotice.ts`): solo los identificadores, para no repetir un
    // envío si se reanuda. Se borra con la cuenta, como el resto de la fila.
    policyNoticesSent: v.optional(v.array(v.string())),
    // «Cuando alguien apunta algo en su lista» (convex/listUpdates.ts). Sin
    // valor = encendido; solo sale si además están encendidos los correos.
    listUpdatesEmail: v.optional(v.boolean()),
    // «Tus fechas» en Ajustes → Avisos (8-dic-2026). Sin valor = encendido.
    // Los canales son aparte: correo (emailNotificationsEnabled) y móvil
    // (pushSubscriptions). `listUpdatesEmail` es ya «Novedades en listas
    // compartidas», por cualquiera de los dos.
    dateReminders: v.optional(v.boolean()),
    // «Regalos a medias» (convex/giftPush.ts): solo en el móvil. Sin valor =
    // encendido.
    giftUpdates: v.optional(v.boolean()),
  }).index("by_user", ["clerkUserId"]),

  emailNotifications: defineTable({
    clerkUserId: v.string(),
    importantDateId: v.id("importantDates"),
    occurrenceYear: v.number(),
    // Antelación con la que se envió este aviso (0/2/7/14). Optional para
    // documentos previos a la migración multi-trigger; los nuevos siempre lo
    // tienen. La dedupe se hace por destinatario y (dateId, year, leadDays):
    // la dueña de una ficha y cada invitado reciben el suyo.
    leadDays: v.optional(v.number()),
    sentAt: v.number(),
  })
    .index("by_date_year", ["importantDateId", "occurrenceYear"])
    .index("by_user_date_year_lead", [
      "clerkUserId",
      "importantDateId",
      "occurrenceYear",
      "leadDays",
    ])
    .index("by_user", ["clerkUserId"]),

  recommendationUsage: defineTable({
    clerkUserId: v.string(),
    day: v.string(), // "YYYY-MM-DD" en UTC
    count: v.number(),
  }).index("by_user_day", ["clerkUserId", "day"]),

  // Clave de IA propia (19-dic-2026, `convex/aiKeys.ts`). Una por usuario. La
  // clave va cifrada en el servidor de Next (AES-256-GCM, con la clave
  // `AI_KEY_ENCRYPTION_KEY`, que Convex no tiene) y aquí solo se guarda el
  // texto cifrado: ni Convex ni el navegador ven nunca la clave en claro.
  // `ciphertext` solo sale por `recommendationUsage.reserve`, que exige el
  // secreto de servidor. Importes en millonésimas de dólar (enteros).
  aiKeys: defineTable({
    clerkUserId: v.string(),
    provider: v.union(v.literal("anthropic"), v.literal("openai"), v.literal("google")),
    model: v.string(),
    ciphertext: v.string(),
    // Los cuatro últimos caracteres, para que se reconozca en Ajustes.
    last4: v.string(),
    updatedAt: v.number(),
    // Topes opcionales. Sin valor, sin tope.
    monthlyLimitMicros: v.optional(v.number()),
    totalLimitMicros: v.optional(v.number()),
    // Gasto estimado desde `totalSince` (al guardar la clave o al ponerlo a cero).
    totalSpentMicros: v.number(),
    totalSince: v.number(),
  }).index("by_user", ["clerkUserId"]),

  // Gasto estimado con clave propia por mes natural UTC ("YYYY-MM"). Solo se
  // guarda el mes en curso: la primera tanda de un mes nuevo borra los
  // anteriores, y quitar la clave (`aiKeys.remove`) los borra todos.
  aiSpend: defineTable({
    clerkUserId: v.string(),
    month: v.string(),
    spentMicros: v.number(),
    generations: v.number(),
  }).index("by_user_month", ["clerkUserId", "month"]),

  rateLimitBuckets: defineTable({
    clerkUserId: v.string(),
    day: v.string(), // "YYYY-MM-DD" en UTC
    bucket: v.string(), // p.ej. "create_person", "create_date"
    count: v.number(),
  }).index("by_user_day_bucket", ["clerkUserId", "day", "bucket"]),

  recommendations: defineTable({
    clerkUserId: v.string(),
    personId: v.id("people"),
    occasionLabel: v.string(),
    giftType: v.string(),
    ideas: v.array(
      v.object({
        title: v.string(),
        description: v.string(),
        priceMinEuros: v.number(),
        priceMaxEuros: v.number(),
        category: v.union(v.string(), v.array(v.string())),
        amazonQuery: v.string(),
        suggestedStores: v.optional(v.array(v.string())),
        // Clave del catálogo visual de la card (allowlist en validators.ts).
        // Opcional: las ideas generadas antes de este campo no lo tienen.
        imageKey: v.optional(v.string()),
        image: v.optional(ideaImageValidator),
        // Tienda oficial de cada marca favorita matcheada, resuelta vía
        // Brandfetch (dominio + logo). Opcional: ideas previas a este campo o
        // sin marca resuelta no lo tienen. Validado en validateRecommendationIdeas.
        matchedBrandStores: v.optional(
          v.array(
            v.object({
              brand: v.string(),
              domain: v.string(),
              logoUrl: v.optional(v.string()),
              supportsSearch: v.optional(v.boolean()),
            }),
          ),
        ),
        // Qué es la idea en una tanda mezclada: fisica, experiencia o
        // tiempo-juntos (ALLOWED_IDEA_KINDS). Opcional: las tandas anteriores
        // al 3-nov-2026 no lo traen y el cliente lo deduce (ideaKindOf).
        giftType: v.optional(v.string()),
      }),
    ),
    // Lo que quien regala descartó de esta tanda; va al prompt para no repetirlo.
    discardedTitles: v.optional(v.array(v.string())),
    // Obsoleto desde el 3-nov-2026: nadie lo escribe ni lo lee. Vetaba las
    // categorías de cada idea descartada, que son intereses de la persona. Sigue
    // en el schema porque hay documentos que lo tienen; quitarlo pide migración.
    dislikedCategories: v.optional(v.array(v.string())),
  })
    .index("by_user_person_occasion_type", [
      "clerkUserId",
      "personId",
      "occasionLabel",
      "giftType",
    ])
    .index("by_person", ["personId"]),

  savedIdeas: defineTable({
    clerkUserId: v.string(),
    personId: v.id("people"),
    // Foto del nombre del evento en el momento de guardar. Ninguna pantalla lo
    // lee desde que la idea apunta al evento por `importantDateId`, y mover la
    // idea no lo actualiza (docs/encargo-ocasiones.md, decisión 4).
    occasionLabel: v.string(),
    // Evento de la ficha en el que está la idea. Vacío = «Sin ocasión»: ideas
    // movidas ahí a mano, ideas cuyo evento se borró y las viejas que la
    // migración no pudo emparejar por nombre.
    importantDateId: v.optional(v.id("importantDates")),
    title: v.string(),
    description: v.string(),
    priceMinEuros: v.number(),
    priceMaxEuros: v.number(),
    category: v.union(v.string(), v.array(v.string())),
    amazonQuery: v.string(),
    suggestedStores: v.optional(v.array(v.string())),
    // Tipo de regalo (fisica/experiencia/tiempo-juntos/sorprendeme). Opcional:
    // los documentos guardados antes de este campo no lo tienen y se tratan
    // como físicos (fallback) en la UI.
    giftType: v.optional(v.string()),
    // Clave del catálogo visual (allowlist en validators.ts). Opcional: las
    // ideas guardadas antes de este campo caen al fallback por tipo de regalo.
    imageKey: v.optional(v.string()),
    image: v.optional(ideaImageValidator),
    // Snapshot de la tienda oficial de cada marca matcheada al guardar (mismo
    // shape que en `recommendations`). Opcional: ideas guardadas antes de este
    // campo, o sin marca resuelta, caen al botón de búsqueda de marca (Capa 0).
    // Validado en validateSavedIdeaInput.
    matchedBrandStores: v.optional(
      v.array(
        v.object({
          brand: v.string(),
          domain: v.string(),
          logoUrl: v.optional(v.string()),
          supportsSearch: v.optional(v.boolean()),
        }),
      ),
    ),
    // «Apuntar una idea»: la escribió quien tiene la ficha, no la IA. Sin el
    // campo, es una sugerencia guardada. Una idea propia guarda su nota en
    // `description`, sin categoría ni búsqueda, y el precio aproximado en
    // `priceMinEuros` = `priceMaxEuros` (0 = sin precio). Validada en
    // validateOwnIdeaInput.
    source: v.optional(v.literal("own")),
    // Solo en las ideas propias: el enlace que pegó, http(s) y nunca abierto
    // por el servidor, como los de «Mi lista».
    url: v.optional(v.string()),
    // Solo en las ideas propias: la foto que pegó o subió quien la apuntó
    // (nunca descargada de la tienda), con las mismas reglas que las de «Mi
    // lista». Se borra con la idea, con la ficha y con la cuenta.
    photoStorageId: v.optional(v.id("_storage")),
    // «Ya lo he comprado»: cuándo y quién de los que la regalan. Los escribe
    // solo `savedIdeas.setBought`, lo ven solo ellos (con el nombre, nunca el
    // id) y se borran cuando ya no la regala nadie o se sale quien la compró.
    boughtAt: v.optional(v.number()),
    boughtByClerkUserId: v.optional(v.string()),
    // Entre cuántos se paga: de 2 a 20 y nunca menos que los que la regalan;
    // vacío, sin dividir. Puede haber más partes que filas en `ideaGivers`:
    // alguno puede no usar PickPal.
    parts: v.optional(v.number()),
  })
    .index("by_person", ["personId"])
    .index("by_user", ["clerkUserId"])
    // Para que borrar un evento encuentre sus ideas sin recorrer la ficha.
    .index("by_important_date", ["importantDateId"])
    // Para que el barrido de fotos huérfanas no borre la de una idea.
    .index("by_photo", ["photoStorageId"]),

  // Quién regala cada idea de una ficha («Lo regalo yo» y «Me apunto»,
  // convex/ideaMarks.ts). El nombre de pila sale del JWT al apuntarse, porque
  // Convex no guarda nombres; el id no sale nunca del servidor. Se borran con
  // la idea, al irse de la ficha y con la cuenta.
  ideaGivers: defineTable({
    ideaId: v.id("savedIdeas"),
    personId: v.id("people"),
    clerkUserId: v.string(),
    name: v.optional(v.string()),
  })
    .index("by_idea", ["ideaId"])
    .index("by_user_person", ["clerkUserId", "personId"]),

  giftHistory: defineTable({
    // Quién lo registró, no necesariamente quién es dueño de la persona:
    // compartir una ficha permite que cualquiera con acceso añada entradas.
    clerkUserId: v.string(),
    personId: v.id("people"),
    giftName: v.string(),
    occasionLabel: v.string(),
    year: v.optional(v.number()),
    reaction: v.union(
      v.literal("loved"),
      v.literal("ok"),
      v.literal("bad"),
    ),
    notes: v.optional(v.string()),
    // Lo que costó, en céntimos (como los presupuestos de `importantDates`).
    // Opcional: casi nunca se sabe al apuntar un regalo viejo.
    priceCents: v.optional(v.number()),
  }).index("by_person", ["personId"]),

  // Avisos en el móvil (Web Push, convex/push.ts): una fila por navegador o
  // app instalada en la que se encendió «En este móvil». `endpoint` es la
  // dirección del servicio de notificaciones del navegador (Google, Apple,
  // Mozilla); `p256dh` y `auth`, las claves con que se cifra cada aviso. Se
  // borra al apagarlo, cuando el servicio dice que ya no existe y con la cuenta.
  pushSubscriptions: defineTable({
    clerkUserId: v.string(),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
  })
    .index("by_user", ["clerkUserId"])
    .index("by_endpoint", ["endpoint"]),

  // «Ahora no» a la pregunta de la agenda «¿Qué le regalaste?»
  // (`convex/giftAsks.ts`): una fila por persona que la descartó, evento y año
  // de la ocurrencia. Por usuario, porque en una ficha compartida cada uno
  // puede haberle regalado algo. Se borra con el evento, con la ficha y con
  // la cuenta.
  giftAskDismissals: defineTable({
    clerkUserId: v.string(),
    importantDateId: v.id("importantDates"),
    year: v.number(),
  })
    .index("by_important_date_and_user", ["importantDateId", "clerkUserId"])
    .index("by_user", ["clerkUserId"]),

  // Tabla de enlace que convierte la propiedad de `people` en muchos-a-muchos.
  // El dueño sigue siendo `people.clerkUserId`; esta tabla solo guarda a quién
  // más se le ha dado acceso. `role` es literal por ahora (un único nivel de
  // permiso: acceso completo salvo borrar la ficha para todos), pero queda
  // como columna propia por si algún día hace falta diferenciar niveles.
  personShares: defineTable({
    personId: v.id("people"),
    clerkUserId: v.string(),
    role: v.literal("invitee"),
    // Qué es la persona de la ficha para este invitado (12-dic-2026): pisa
    // `people.relationship` solo para él, en la app y en el prompt de la IA.
    // Vacío = fila anterior a este campo, que sigue con la del dueño. "" =
    // sin elegir (al compartir no se copia «Pareja»). Lo valida
    // `validatePersonInput`, como el de la ficha.
    relationship: v.optional(v.string()),
    // Acaba de llegar y el invitado aún no ha dicho qué es para él: sale en
    // «X te ha compartido N fichas» de Seres queridos hasta que pulsa «Listo».
    pending: v.optional(v.boolean()),
    // Nombre de pila de quien compartió, copiado de su JWT al invitar (como
    // `listShares.ownerName`): Convex no guarda nombres y la tarjeta lo dice.
    ownerName: v.optional(v.string()),
  })
    .index("by_person", ["personId"])
    .index("by_person_and_user", ["personId", "clerkUserId"])
    .index("by_user", ["clerkUserId"]),

  // «Ocultar de Seres queridos» (convex/hiddenPeople.ts): una fila por persona que
  // ocultó esa ficha de sus «Seres queridos». Por usuario, porque en una ficha
  // compartida cada uno decide la suya. `muted`: tampoco quiere avisos sobre
  // ella. Se borra al volver a mostrarla, al desligarse, con la ficha y con la
  // cuenta.
  hiddenPeople: defineTable({
    clerkUserId: v.string(),
    personId: v.id("people"),
    muted: v.boolean(),
  })
    .index("by_user_and_person", ["clerkUserId", "personId"])
    .index("by_person", ["personId"]),

  // Listas a cargo (docs/encargo-listas-ninos.md, opción A): las que un adulto
  // lleva para alguien sin cuenta, como un hijo. Una por persona, sin campo de
  // ocasión, como mucho 5 por adulto (`lists.createManagedList`) y una sola
  // persona la lleva. Sus elementos, accesos, marcas y nota cuelgan del adulto
  // (`ownerClerkUserId`) con `managedListId` puesto, y se borran con su
  // cuenta, sin transferirse a nadie.
  managedLists: defineTable({
    managerClerkUserId: v.string(),
    // Nombre de pila de para quién es, recortado, de 1 a 40 caracteres
    // (`normalizeManagedListName`). Es el único dato de esa persona que guarda
    // la lista: ni edad ni fecha de nacimiento.
    forName: v.string(),
    // La ficha de la libreta de quien la lleva donde la ve, si la tiene. Solo
    // sirve para enseñarla allí y para sus fechas: nunca da acceso a nadie, y
    // se valida con `personHasAccess` al leer, como `listShares.personId`.
    personId: v.optional(v.id("people")),
  }).index("by_manager", ["managerClerkUserId"]),

  // «Mi lista» (docs/encargo-lista.md): lo que un usuario apunta que le haría
  // ilusión recibir. La lista propia no tiene fila en ninguna tabla: es la de
  // su dueño con `managedListId` vacío. Las listas a cargo lo llevan puesto,
  // así que **toda lectura por dueño lleva también la lista**
  // (`by_owner_and_list`, con `.eq("managedListId", undefined)` para la
  // propia). Si una se olvida, lo de Lucía sale en la lista de Marta o al revés.
  listItems: defineTable({
    ownerClerkUserId: v.string(),
    // Vacío = la lista propia del dueño. Puesto = una lista que lleva para
    // otra persona (`managedLists`); el dueño es entonces quien la lleva.
    managedListId: v.optional(v.id("managedLists")),
    title: v.string(),
    url: v.optional(v.string()),
    note: v.optional(v.string()),
    // Solo existe si el dueño lo editó alguna vez. Quien lo había marcado ve
    // un aviso si es posterior a su `listClaims.ackAt` (decisión 15).
    editedAt: v.optional(v.number()),
    // «Lo que más ilusión te haría»: como mucho 5 por lista, con el tope en
    // `lists.setFavorite`. Vacío = no lo es. Cambiarlo no pone `editedAt`: no
    // es una edición del elemento, y quien lo había marcado no tiene por qué
    // ver «lo ha cambiado».
    favorite: v.optional(v.boolean()),
    // «Unos 40 €»: precio aproximado en céntimos de euro, entero entre 1 y
    // 1.000.000 (`validateListItemPrice`). Vacío = sin precio. Lo escribe el
    // dueño a mano; el servidor nunca lo saca del enlace (decisión 3).
    priceCents: v.optional(v.number()),
    // Foto que sube el dueño (nunca copiada de la tienda: el servidor no abre
    // enlaces). `lists.setItemPhoto` comprueba tipo y tamaño en los metadatos
    // de `_storage` y que ninguna otra fila use ya ese archivo; quitar la foto,
    // borrar el elemento o la cuenta borran el archivo. La copia que guarda
    // una marca al borrar el elemento nunca lleva foto.
    photoStorageId: v.optional(v.id("_storage")),
    // Orden a mano («Subir»/«Bajar»). El orden efectivo es `position ??
    // -_creationTime`, ascendente: lo nuevo, sin `position`, sale arriba, y
    // `lists.moveItem` intercambia ese valor con el vecino del mismo grupo.
    // Mover no pone `editedAt`.
    position: v.optional(v.number()),
  })
    // Sin índice solo por dueño: mezclaría la lista propia con las que lleva.
    // Para recorrerlas todas (borrar la cuenta) vale el prefijo del dueño.
    .index("by_owner_and_list", ["ownerClerkUserId", "managedListId"])
    // Para que dos elementos no compartan archivo: si no, quitar la foto de
    // uno borraría la del otro.
    .index("by_photo", ["photoStorageId"]),

  // «Una nota para quien te regala»: un texto del dueño para todos sus
  // lectores (tallas, «nada de plástico»…), y desde la fase 3 también su
  // cumpleaños (en una lista a cargo, el de para quién es). Como mucho una
  // fila por lista, que `lists.setAbout` y
  // `lists.setBirthday` reescriben; se borra cuando no queda ni nota ni
  // cumpleaños. Se lee con el mismo permiso que la lista (`listShares`), nunca
  // por la ficha.
  listAbout: defineTable({
    ownerClerkUserId: v.string(),
    // Como en `listItems`: vacío = la lista propia. Una fila por lista.
    managedListId: v.optional(v.id("managedLists")),
    // Opcional desde que la fila puede guardar solo el cumpleaños.
    note: v.optional(v.string()),
    // Día y mes, sin año: lo que hace falta para acordarse, no la edad. El 29
    // de febrero vale (`validateBirthday`).
    birthdayMonth: v.optional(v.number()),
    birthdayDay: v.optional(v.number()),
  }).index("by_owner_and_list", ["ownerClerkUserId", "managedListId"]),

  // Quién puede leer cada lista. El acceso se comprueba siempre contra esta
  // tabla, nunca contra el acceso a la ficha asociada (decisión 12).
  listShares: defineTable({
    ownerClerkUserId: v.string(),
    // Qué lista se comparte: vacío = la propia del dueño. Un lector puede
    // tener una fila por cada lista del mismo dueño.
    managedListId: v.optional(v.id("managedLists")),
    readerClerkUserId: v.string(),
    // Copiados del JWT del dueño al conceder el acceso: Convex no guarda
    // nombres de usuario y la tarjeta de lista recibida los necesita.
    ownerName: v.optional(v.string()),
    ownerEmail: v.optional(v.string()),
    // Ficha del lector a la que la ha asociado. Si deja de tener acceso a
    // ella, se trata como sin asociar al leer (decisión 11).
    personId: v.optional(v.id("people")),
    // El lector bloqueó a este dueño (`listBlocks`) antes de que le volviera a
    // compartir la lista. La fila existe para que al dueño todo le salga igual
    // que sin bloqueo (cuenta para el tope de 20, sale en `myReaders`), pero
    // al lector no le llega por ningún sitio. `lists.unblock` la destapa.
    hidden: v.optional(v.boolean()),
    // Hasta dónde se le ha avisado por correo de lo nuevo (el `_creationTime`
    // del último elemento contado; convex/listUpdates.ts). Sin valor, desde
    // que se concedió el acceso: lo que ya había entonces no es nuevo.
    notifiedUpTo: v.optional(v.number()),
  })
    // Un permiso es de una lista: (dueño, lista, lector). Con el prefijo
    // (dueño, lista) salen los lectores de una lista, y con el del dueño, los
    // de todas (borrar la cuenta).
    .index("by_owner_list_reader", ["ownerClerkUserId", "managedListId", "readerClerkUserId"])
    .index("by_reader", ["readerClerkUserId"])
    .index("by_person", ["personId"]),

  // Dueños de los que un lector no quiere recibir más listas. Es por dueño, no
  // por lista: bloquear a Marta deja fuera también las listas que lleva, las
  // de ahora y las que empiece después. El dueño no lo sabe nunca: ni un error, ni un contador, ni una línea en su exportación.
  // Nombre y email se copian de la fila de `listShares` al bloquear, para que
  // el lector sepa a quién tiene bloqueado cuando esa fila ya no existe.
  listBlocks: defineTable({
    readerClerkUserId: v.string(),
    ownerClerkUserId: v.string(),
    ownerName: v.optional(v.string()),
    ownerEmail: v.optional(v.string()),
  })
    .index("by_reader", ["readerClerkUserId"])
    .index("by_reader_and_owner", ["readerClerkUserId", "ownerClerkUserId"])
    .index("by_owner", ["ownerClerkUserId"]),

  // Marcas de «Lo regalo yo». Nunca se devuelven al dueño de su lista propia,
  // ni en la app ni en su exportación (decisiones 7 y 21). La única excepción
  // es una lista a cargo: quien la lleva ve «Cogido» o libre, nunca quién
  // (`lists.managedItems`), y puede marcar él mismo; entonces
  // `readerClerkUserId` es él.
  listClaims: defineTable({
    ownerClerkUserId: v.string(),
    // La lista del elemento marcado: vacío = la propia del dueño.
    managedListId: v.optional(v.id("managedLists")),
    readerClerkUserId: v.string(),
    // Vacío cuando el dueño borró el elemento marcado: quien lo marcó lo
    // sigue viendo desde `snapshot` hasta que quita la marca (decisión 14).
    itemId: v.optional(v.id("listItems")),
    status: v.union(v.literal("marked"), v.literal("given")),
    ackAt: v.number(),
    snapshot: v.optional(
      v.object({
        title: v.string(),
        url: v.optional(v.string()),
        note: v.optional(v.string()),
        // «Ya lo tengo»: el dueño lo quitó porque ya lo tiene, y quien lo
        // había marcado ve «Ya lo tiene» en vez de «Ya no está en su lista».
        // Solo vive en esta copia: al dueño no se le dice si había marca.
        reason: v.optional(v.literal("got")),
      }),
    ),
    // «Lo regalo yo · para…»: la fecha de la ficha del lector para la que lo
    // guarda. Solo la escribe y la lee quien marcó; se resuelve al leer, y si
    // la fecha se borró o el lector ya no ve la ficha, sale como sin ocasión.
    importantDateId: v.optional(v.id("importantDates")),
    // Lo que cuesta de verdad, en céntimos (`validateListItemPrice`):
    // pisa el precio que puso el dueño solo para quien marcó, en su hoja y en
    // el total de «Lo que vas a regalar». Vacío, el del elemento.
    priceCents: v.optional(v.number()),
    // «Ya lo he comprado» (`lists.setClaimBought`): cuándo. Va aparte de
    // `status` a propósito: lo comprado sigue siendo una marca sin regalar. Ni
    // el dueño ni los demás lectores lo ven.
    boughtAt: v.optional(v.number()),
    // Entre cuántos se paga, contándote (`lists.setClaimParts`): de 2 a 20;
    // vacío, sin dividir. El precio, propio o del dueño, sigue siendo el del
    // regalo entero. Solo lo ve quien marcó.
    parts: v.optional(v.number()),
  })
    .index("by_item", ["itemId"])
    .index("by_reader", ["readerClerkUserId"])
    // Las marcas de un lector en una lista (dejarla, quitarle el acceso), y con
    // el prefijo (dueño, lista), todas las de una lista (borrarla).
    .index("by_owner_list_reader", ["ownerClerkUserId", "managedListId", "readerClerkUserId"]),

  // Cuándo se avisó por última vez por correo a un lector de que un dueño le
  // compartió su lista. Es por pareja, no por lista: compartirle una segunda
  // lista dentro de los 30 días no vuelve a escribir. Va aparte de `listShares` porque esa fila se borra al
  // dejar la lista o perder el acceso, y el tope de un aviso cada 30 días por
  // pareja tiene que sobrevivir a eso: si no, invitar, que pulsen «No me
  // interesa» y volver a invitar sería una forma de mandar correos sin límite.
  listInviteEmails: defineTable({
    ownerClerkUserId: v.string(),
    readerClerkUserId: v.string(),
    sentAt: v.number(),
    // El lector tenía bloqueado al dueño y el último correo no salió, aunque
    // el plazo se apunta igual para que el dueño no note nada. Entonces
    // `deliveredAt` guarda cuándo salió de verdad el anterior, si salió. Solo
    // los mira la exportación del lector, para no decirle que le avisaron
    // cuando no.
    suppressed: v.optional(v.boolean()),
    deliveredAt: v.optional(v.number()),
  })
    .index("by_owner_and_reader", ["ownerClerkUserId", "readerClerkUserId"])
    .index("by_reader", ["readerClerkUserId"]),

  // Claves de API (convex/apiKeys.ts, docs/security.md §13). Cada una dice qué
  // puede hacer (`scopes`) y sobre qué listas (`ownList`, `managedListIds`), y
  // caduca siempre. La clave en claro solo existe en la respuesta de
  // `apiKeys.create`: aquí se guarda su SHA-256, que no sirve para llamar a la
  // API. Revocar borra la fila. Los permisos se vuelven a comprobar en cada
  // llamada contra la cuenta (una lista a cargo que ya no llevas no vale,
  // aunque siga en `managedListIds`).
  apiKeys: defineTable({
    clerkUserId: v.string(),
    name: v.string(),
    tokenHash: v.string(),
    // Los primeros caracteres de la clave, para reconocerla en Ajustes.
    prefix: v.string(),
    scopes: v.array(
      v.union(v.literal("list:read"), v.literal("list:write"), v.literal("list:delete")),
    ),
    ownList: v.boolean(),
    managedListIds: v.array(v.id("managedLists")),
    expiresAt: v.number(),
    // Se apunta como mucho una vez por minuto, para que dos llamadas seguidas
    // no choquen escribiendo la misma fila.
    lastUsedAt: v.optional(v.number()),
  })
    .index("by_token_hash", ["tokenHash"])
    .index("by_user", ["clerkUserId"]),
});
