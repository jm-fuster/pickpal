# Dudas y decisiones pendientes

Preguntas abiertas del proyecto, y el registro de las que se cerraron.

> Repasado contra el código el 20-sep-2026. Cinco de las siete que figuraban como
> abiertas ya las había respondido la implementación — entre ellas «cero tests»,
> cuando hay 176 — y se han movido abajo con lo que se hizo de verdad.

---

## Abiertas

_Ninguna ahora mismo._

---

## Decididas, no pendientes

- **Internacionalización: no, por ahora.** La app es solo en español, sin capa de
  i18n, y está pensada para España (euros, tiendas españolas, prompts en
  español). No es un descuido: añadir i18n obligaría a traducir también los
  prompts y el catálogo de intereses, y a decidir mercado por mercado qué tiendas
  tienen sentido. Si algún día se abre, el sitio por donde empezar es
  `src/lib/stores.ts` y `src/lib/interests.ts`.

---

## Resueltas

- [x] **Listas que lleva un adulto para otra persona (opción A).** Construida
  el 12-oct-2026 sobre [`docs/encargo-listas-ninos.md`](encargo-listas-ninos.md),
  con las respuestas recomendadas a las decisiones 2 a 9. Lo que se construyó
  de verdad:

  - **Datos**: tabla `managedLists` (nombre de pila y ficha opcional de quien
    la lleva) y `managedListId` opcional en `listItems`, `listShares`,
    `listClaims` y `listAbout`. Se quitaron los índices que leían todo lo de un
    dueño (`by_owner`, `by_owner_and_reader`): toda lectura pasa por índices
    con la lista (`by_owner_and_list`, `by_owner_list_reader`), para que no
    pueda mezclar la lista de Marta con la de Lucía por descuido. Quitar el
    filtro de lista en `ownerItems` o en `deleteClaimsBetween` hace fallar 14
    tests cada vez.
  - **Funciones**: `myManagedLists`, `managedList`, `createManagedList` (tope
    5, cubo `create_managed_list` 10 al día), `renameManagedList`,
    `linkManagedListPerson`, `deleteManagedList` y `managedItems` (la
    excepción a «el dueño no ve las marcas»: estado libre o cogido, nunca
    quién). Todas las funciones del dueño aceptan `listId`; quien la lleva
    puede marcar en ella. `/api/lista/share` acepta `?lista=` y `listId`.
  - **Interfaz**: `OwnerListView` (la vista de la dueña, ahora compartida por
    `/mi-lista` y `/mi-lista/llevas/[listId]`), `ManagedListsCard`,
    `ImportListView` con su ruta por lista, el selector «En qué lista» del
    botón de la tienda y los textos de quien lee.
  - **Decisiones de implementación que el encargo no fijaba**: los cubos
    diarios son por usuario y se comparten entre todas sus listas; un bloqueo
    oculta las listas futuras de ese dueño, no las que ya leías y no has
    dejado; si quien lleva la lista quita algo que había marcado él, su marca
    se borra sin copia; el correo de recordatorio de quien la lleva no trae
    cifras de sus listas a cargo, porque no es lector de ellas; el correo de
    invitación de una lista a cargo es «{Nombre} te ha compartido una lista en
    PickPal», sin el nombre de la persona.
  - **Decisión 8, cerrada el 12-oct-2026**: releída la sección de edad de los
    términos de la Gemini API; no pide cambios en la edad mínima ni en el
    generador, siempre que PickPal no se presente como una app para niños
    (`privacy.md` §4.1).

- [x] **«Mi lista», fase 3.** Construida el 12-oct-2026 sobre el anexo de fase 3
  de [`docs/encargo-lista.md`](encargo-lista.md). Lo que se construyó de verdad:

  - **Foto**: `generatePhotoUploadUrl` (cubo `list_photo_upload`, 30 al día),
    `setItemPhoto` y `removeItemPhoto`. El servidor comprueba tipo y tamaño con
    los metadatos del almacenamiento; la limpieza de la ubicación la hace el
    navegador al redibujar la foto (`src/lib/photoPrep.ts`). Una subida
    rechazada no se puede borrar dentro de la misma mutation (el error deshace
    también el borrado), así que un cron diario, `lists.sweepOrphanPhotos`
    (03:30), borra los archivos sin elemento subidos hace entre uno y tres días.
    Supone que «Mi lista» es lo único que guarda archivos en Convex.
  - **Orden**: `moveItem` intercambia la posición con la vecina del mismo
    grupo; la clave es `position ?? -_creationTime`, así que lo nunca movido
    sigue del más nuevo al más antiguo.
  - **Cumpleaños**: `setBirthday` / `myBirthday` en `listAbout` (la nota pasa
    a ser opcional); `forPerson` devuelve `birthday`, y la ficha ofrece
    «Añadir a su ficha» con `importantDates.create` (que exige etiqueta única).
    Si la ficha ya tiene un «Cumpleaños» con otra fecha, entra como «Cumpleaños
    (de su lista)» (`freeEventLabel`, con número si también está cogida) en vez
    de fallar; se arregló el 12-oct-2026.
  - **Bloqueo**: `listBlocks`, `leaveAndBlock`, `myBlocks`, `unblock` y
    `listShares.hidden`. Las invitaciones de alguien bloqueado se guardan
    ocultas y devuelven `emailed` como si el correo hubiera salido (y lo apuntan
    en `listInviteEmails` con `suppressed`), para que el dueño no note nada; un
    test compara todo lo que ve el dueño con y sin bloqueo.
  - **Ocasión de la marca**: `setClaimOccasion`; `forPerson` y `myGifts`
    devuelven la etiqueta, y «Ya se lo he regalado» la propone.
  - **Compartir desde Android**: `share_target` en `src/app/manifest.ts` y la
    ruta `src/app/compartir/route.ts` (POST, 303 a `/mi-lista/apuntar` con el
    fragmento). La CSP admite imágenes de `*.convex.cloud`.
  - **Listas para niños**: solo el encargo,
    [`docs/encargo-listas-ninos.md`](encargo-listas-ninos.md), con nueve
    decisiones pendientes.
  - **Sin comprobar en un navegador real**: la subida de fotos (HEIC del iPhone
    depende del navegador) y el destino de «Compartir», que necesita la app
    instalada en un Android.

- [x] **«Mi lista», fase 2.** Construida el 12-oct-2026 sobre el anexo de fase 2
  de [`docs/encargo-lista.md`](encargo-lista.md) (cambios en las decisiones 2 y
  18). Lo que se construyó de verdad:

  - **Backend** (`convex/lists.ts`): `priceCents` en `addItem` y en `updateItem`
    con tres estados (sin mandar, `null`, número); tabla `listAbout` con
    `setAbout` y `myAbout`; `forPerson` devuelve `about`, `priceCents` y
    `addedAt`; `myGifts` para el lector; `countMarkedByReader` para la segunda
    cifra del correo. `validateListItemPrice` en `convex/validators.ts`.
  - **Navegador**: `src/lib/price.ts` (leer «39,99», «unos 40 €» y elegir el
    presupuesto con que comparar; una sola función de lectura de precios, que
    usa también el marcador), `src/lib/listSeen.ts` + `useNewSince` («Nuevo»),
    `src/lib/bookmarklet.ts` (el marcador como cadena fija, probado contra
    documentos falsos porque no hay jsdom) y `src/lib/importers/fileImport.ts`
    (CSV con «;», cabeceras en español, UTF-8, UTF-16 y Windows-1252; las
    columnas de estado se vacían, como en lo pegado).
  - **Interfaz**: precio en el formulario y en las filas, `AboutNote`, frase del
    presupuesto y «Nuevo» en `PersonListSection`, `MyGiftsCard` en `/seres-queridos`,
    `/mi-lista/apuntar` y «Subir un archivo» en `/mi-lista/traer`.
  - **Decisiones que el anexo no fijaba:** la frase del presupuesto solo sale si
    al menos una cosa encaja (sin juzgar lo que no); «Nuevo» guarda la
    referencia en el navegador al abrir la ficha y la olvida al salir, así que
    las etiquetas duran la visita; la nota de la dueña solo se ve en «Mi lista»
    cuando la lista tiene algo; «Apuntar desde la tienda» solo se enseña desde
    `md`; un CSV con cabecera reconocida se reordena a título, enlace y nota, y
    el resto de columnas (precio incluido) se descarta.
  - **Sin sesión (arreglado el 12-oct-2026):** el fragmento ya no se pierde al
    iniciar sesión. El proxy manda a `/sign-in` de la propia app (`signInUrl`),
    el navegador conserva el fragmento hasta allí, `StashPendingShare` lo guarda
    30 minutos en `sessionStorage` (`src/lib/pendingShare.ts`) y
    `/mi-lista/apuntar` lo recoge al volver y lo borra. Solo vale en la misma
    pestaña: si la cuenta se confirma desde el enlace de un correo en otra, la
    página se abre sin datos y sigue diciendo «entra y vuelve a pulsarlo».
    `/compartir` pasó a ser pública (ver `security.md` §6) porque el POST de
    Android lleva los datos en el cuerpo y un POST mandado a iniciar sesión
    los perdía.

- [x] **«Mi lista», fase 1: pegar una lista, lo que más ilusión, «Ya lo
  tengo».** Construida el 11-oct-2026 sobre el anexo de fase 1 de
  [`docs/encargo-lista.md`](encargo-lista.md), que también recoge los cambios
  en las decisiones 2, 14 y 23. Lo que se construyó de verdad:

  - **Backend** (`convex/lists.ts`): `importItems` (todas las filas validadas
    antes de insertar, error con el número de fila, tope antes que cuota, una
    unidad de `import_list` por importación, inserción en orden inverso),
    `setFavorite` (tope de 5, nunca toca `editedAt`) y `removeItem` con
    `reason: "got"` guardado solo en la copia de la marca. `myItems` y
    `forPerson` devuelven `favorite`; los elementos quitados que ve el lector
    llevan `reason`. Dos campos opcionales en el schema y dos claves nuevas en
    la exportación (`loQueMasIlusionTeHaria`, `yaLoTiene`).
  - **Orden de las filas importadas, comprobado en el deployment de
    desarrollo** con una mutation temporal ya borrada: 30 inserciones en una
    misma transacción reciben `_creationTime` distintos y crecientes
    (fracciones de milisegundo) y vuelven en el orden de inserción. Por eso no
    hace falta un campo de orden; `convex-test` no servía para probarlo
    porque fabrica tiempos crecientes por construcción.
  - **Análisis en el navegador** (`src/lib/importers/pastedList.ts`,
    `importPreview.ts`) y limpieza de enlaces (`src/lib/links.ts`:
    `prepareListLink`, `unwrapLink`, `canonicalizeLink`,
    `suggestTitleFromUrl`). Los títulos se recortan a 120 unidades UTF-16 (lo
    que cuenta el servidor) sin partir un emoji. Un test diferencial comprueba
    que añadir palabras de estado («Received», «3 received», «Reservado», un
    enlace de deshacer reserva) no cambia el resultado en ningún formato.
  - **Interfaz**: página `/mi-lista/traer`, menú `Popover` en la fila de la
    dueña, «Deshacer» de 6 s al quitar (el borrado se manda al cerrarse el
    aviso, al salir de la página o en `pagehide`), grupos «Lo que más ilusión…»
    en las dos vistas, «Ya lo tiene» en la copia del lector, topes a la vista y
    enlaces limpios en el formulario.
  - **Decisiones de implementación que el anexo no fijaba:** el título de una
    fila de la vista previa se entrega al salir del campo y no a cada pulsación
    (recortar a cada tecla se comía los espacios); el aviso «Está repetido en
    lo que has pegado» distingue las repetidas dentro de lo pegado de las que
    ya estaban en la lista; pasar algo a «Lo que más ilusión» o sacarlo lo
    confirma un toast, como mover una idea guardada, y no hay contador «N de 5».
  - **Pendiente:** la ayuda específica para traer una lista de wishlist.com
    espera a una prueba con una lista real que tenga algo reservado, para ver
    cómo sale el texto de su «Share → more…». Mientras, el importador genérico
    ya reconoce y descarta sus enlaces internos.

- [x] **Ideas guardadas agrupadas por ocasión.** Construida el 10-oct-2026 sobre
  [`docs/encargo-ocasiones.md`](encargo-ocasiones.md), que es la
  especificación, y dibujada antes en Figma (página `Saved ideas by occasion`,
  bajo `◆ PROPOSALS`). Lo que se construyó de verdad:

  - `savedIdeas.importantDateId` (opcional; vacío = «Sin ocasión») con el
    índice `by_important_date`. `occasionLabel` sigue escribiéndose como foto
    del nombre al guardar y ninguna pantalla lo lee.
  - `savedIdeas.save` recibe el id del evento desde el generador y comprueba
    que es de la misma persona; sin id, para los clientes abiertos durante el
    despliegue, lo busca por nombre. La dedupe pasa a ser persona y título.
    `savedIdeas.move` es nueva, con el mismo acceso que quitar y la
    comprobación de misma persona (regla nueva en `docs/security.md` §2).
    `importantDates.remove` pasa las ideas del evento a «Sin ocasión», en
    tandas de 100 por el índice. La normalización de nombres de evento vive
    ahora en `convex/eventLabels.ts` y la comparten la unicidad de etiquetas y
    el emparejamiento.
  - Migración `migrations:linkSavedIdeasToEvents`, en dos despliegues como
    decía el encargo. **En producción vinculó las 37 ideas que había**: ninguna
    sin evento, ninguna ambigua y ninguna repetida por persona y título. En
    dev, 7 de 7. No hay que volver a ejecutarla.
  - En la ficha, `SavedIdeasCard` agrupa con `groupSavedIdeas` y el menú usa
    `moveDestinations` (los dos en `src/lib/savedIdeaGroups.ts`, con tests).
    Quitar un evento pide confirmación solo si tiene ideas. 14 tests de Convex
    en `convex/savedIdeaOccasions.test.ts` y 11 de la agrupación.
  - La exportación da `ocasion` (nombre actual del evento o «Sin ocasión») en
    vez del id, que no llevaba a ninguna parte porque las fechas se exportan
    sin `_id`.

  Decisiones de implementación que el encargo no fijaba:

  - **Los eventos únicos ya pasados no son destino** del menú de mover (Jorge,
    10-oct-2026, al ver la propuesta en Figma). Entre ellos, en la tarjeta, van
    del más reciente al más antiguo.
  - **Una idea que apunta a un evento que la ficha ya no tiene** cae en «Sin
    ocasión» en la pantalla. Solo puede pasar en una carrera con el borrado del
    evento, porque `remove` limpia el vínculo en la misma transacción.
  - **El conjunto local `savedTitles` del generador ya no se vacía** al cambiar
    de ocasión: con la dedupe por persona y título, una idea guardada en esta
    sesión sigue guardada en cualquier ocasión.
  - **El menú es el `Popover` del proyecto**, no un `dropdown-menu` nuevo, y es
    el mismo en móvil. «Quitar idea» entró en él.

- [x] **«Mi lista»: la lista compartida.** Construida el 10-oct-2026 sobre las
  23 decisiones de `docs/encargo-lista.md`, que es la especificación. Lo que se
  construyó de verdad:

  - Tres tablas en `convex/schema.ts`: `listItems` (por dueño), `listShares`
    (dueño, lector, nombre y email del dueño, ficha asociada) y `listClaims`
    (marcas, con copia del elemento si el dueño lo borra). Todo el backend en
    [`convex/lists.ts`](../convex/lists.ts), con 36 tests en
    `convex/lists.test.ts` que empiezan por que el dueño nunca vea las marcas.
  - Ruta `src/app/api/lista/share/route.ts` (GET: emails de quién la ve; POST:
    invitar por email), copiada del flujo de compartir fichas.
  - Página `/mi-lista` (entrada nueva en la navegación, icono `BookHeart`),
    tarjeta de lista recibida en `/agenda` y `/seres-queridos`
    (`IncomingListsCard`) y sección «La lista de {nombre}» en la ficha
    (`PersonListSection`), justo antes de «Ideas guardadas».
  - El diálogo de pasar al historial salió de la ficha a
    `src/components/people/AddToHistoryDialog.tsx`, que usan las ideas guardadas
    («Lo regalé», ocasión fija) y la lista («Ya se lo he regalado», ocasión
    propuesta con `closestOccasionLabel`).
  - Logo por dominio con `storeIdForUrl` y `STORE_DOMAINS` en
    `src/lib/stores.ts`; utilidades de enlace en `src/lib/links.ts`.
  - Línea de la lista en el email de recordatorio (`listLineHtml` en
    `convex/emails.ts`, con la cuenta en `lists.countUnclaimedForReader`).
  - Borrado de cuenta (`lists.deleteListDataForUser`) y exportación
    (`miLista`, `listasQueTeComparten`, `marcasEnListasDeOtros`), con el test
    de tablas de `exportData.test.ts` ampliado a `lists.ts`.
  - `/privacidad` (sección «Tu lista», Resend, conservación), `/terminos` (baja
    del servicio), `docs/privacy.md` §2.6 y `docs/security.md` §11.

  **Decisiones de implementación que el encargo no fijaba**, para no
  rediscutirlas a ciegas:

  - **El nombre que ve el lector sale del JWT del dueño** (`givenName`, o la
    primera palabra de `name`) y se copia en `listShares` al compartir, con su
    email. No se acepta del cliente. Como el nombre lo elige cada uno en Clerk,
    la tarjeta enseña también el email, que está verificado. Sin nombre en el
    JWT, la tarjeta usa el email. **Comprobado el 10-oct-2026:** la plantilla
    `convex` y el token de sesión (integración de Convex) llevan `given_name` y
    `name` en las dos instancias. Si alguno lo perdiera, las tarjetas saldrían con
    el email.
  - **Cupos:** `create_list_item` y `claim_list_item` a 100/día, `invite_list`
    a 20/día (también para compartir de vuelta) e `invite_lookup` compartido con
    las fichas. Topes de 100 elementos y 20 lectores comprobados antes que el
    cupo, como en `personShares.invite`.
  - **Una marca por elemento; la primera gana.** La segunda recibe «Ya lo regala
    otra persona».
  - **Guardar sin cambiar nada no es una edición:** no actualiza `editedAt` y no
    dispara el aviso de la decisión 15.
  - **«Ya se lo he regalado» sobre un elemento que el dueño ya borró** crea la
    entrada de historial y borra la marca, porque no queda nada que bloquear.
  - **La pregunta de compartir de vuelta solo vive en esa visita.** Una lista
    asociada deja de estar pendiente; si se pulsa «Ahora no» o se cambia de
    página, no se vuelve a preguntar.
  - **«Crear ficha de {nombre}» pide la relación sin valor por defecto.**
    Proponer «Pareja» habría acertado casi siempre, pero una madre guardada
    como pareja es peor que un clic más.
  - **Confirmación al quitar un acceso y al dejar una lista**, porque no se
    pueden deshacer sin una invitación nueva. «Descartar» no la pide: la
    lista ni siquiera se ha llegado a ver.
  - **La sección de la ficha se llama como la ficha** («La lista de Laura» con el
    nombre que tú le pusiste). Si dos listas se guardan en la misma ficha, cada
    una lleva el nombre de su dueño.
  - **Enlaces cortos de Amazon** (`amzn.eu`, `amzn.to`) cuentan como Amazon:
    es lo que genera su botón «Compartir».
  - **Correo de aviso al lector (añadido el mismo día, tras revisar la
    decisión 9).** El encargo decía «sin email», y el argumento estaba mal
    apoyado: Q14 descartaba escribir a gente sin cuenta, no a usuarios. Sin
    correo, quien abre la app dos veces al año no se enteraría nunca. Va a
    todas las cuentas, sin interruptor, con el nombre y el email del dueño y
    nada de la lista; como mucho uno cada 30 días por pareja de dueño y lector
    (tabla `listInviteEmails`), y la pantalla solo dice «Le avisamos por
    correo» si de verdad se programó (`invite` y `shareBack` devuelven
    `{ shareId, emailed }`).
  - **Sin verificar en el navegador con sesión:** las pantallas que exigen
    cuenta (`/mi-lista`, la tarjeta y la sección de la ficha) se probaron con
    tests, typecheck y lint, no con un inicio de sesión real.

- [x] **Compartir personas entre usuarios.** Construido el 20-sep-2026 sobre
  las diez decisiones ya cerradas (ver `docs/encargo-compartir.md`, que era el
  encargo autosuficiente). Lo que se construyó de verdad:

  - Tabla de enlace `personShares(personId, clerkUserId, role)`
    ([`convex/personShares.ts`](../convex/personShares.ts)), con índices
    `by_person`, `by_person_and_user` y `by_user`. `role` es literal
    (`"invitee"`) por ahora — un único nivel de permiso — pero queda como
    columna propia por si algún día hace falta diferenciarlos.
  - Las 15 comprobaciones de propiedad (`x.clerkUserId !== clerkUserId`) se
    reescribieron para aceptar dueño **o** invitado, vía
    `assertPersonAccess`/`personHasAccess`. Dos quedaron deliberadamente sin
    ampliar: `people.remove` (borrar para todos) y `personShares.invite`
    (repartir la capacidad de compartir) — decisión 1: eso sigue siendo solo
    de quien creó la ficha.
  - `people.getAll` e `importantDates.getUpcoming` se ampliaron para incluir
    las fichas que otros han compartido contigo. No estaba en la lista
    original de "15 comprobaciones", pero sin esto un invitado no tenía forma
    de encontrar la ficha ni de ver sus fechas en la agenda salvo que le
    pasaran el id a mano — necesario para que el caso de uso (tres hermanos)
    funcione de verdad.
  - `account.deleteMyAccount` transfiere la propiedad al invitado más antiguo
    en vez de cascada-borrar cuando la persona tiene invitados (decisión 6), y
    desliga en bloque al usuario de toda ficha ajena que le hubieran
    compartido.
  - `AiNotesNotice` avisa de que, si se comparte la ficha, las notas también
    las ve quien tenga acceso (decisión 8).
  - Pantalla de compartir (`ShareDialog`, en la ficha de la persona) que
    enumera qué se comparte —con mención explícita a alergias, dato de salud—
    **antes** del formulario de invitar (decisión 9), y permite desligarse.
  - `/privacidad` y `docs/privacy.md` actualizados en el mismo cambio.
  - Tests nuevos en `convex/sharing.test.ts` y `convex/account.test.ts`: un
    invitado ve la ficha y la edita, un tercero no; el invitado no puede
    borrarla; desligarse funciona; la propiedad se transfiere al cerrar la
    cuenta del creador (con y sin invitados); las tandas generadas siguen
    siendo privadas; el historial y las ideas guardadas se comparten con
    autoría.

  **Decisiones de implementación que el encargo no fijaba**, para que quien
  siga no las rediscuta a ciegas:

  - **Invitar es por email, resuelto contra Clerk**, no por link de invitación
    ni por buscador de usuarios. `src/app/api/people/[personId]/share/route.ts`
    resuelve el email a un `clerkUserId` con `clerkClient().users.getUserList`
    y entonces llama a la mutation — Convex no tiene acceso al backend de
    Clerk. Si el email no corresponde a una cuenta de PickPal, se pide que esa
    persona se registre primero: no hay invitación "en frío" a alguien sin
    cuenta.
  - **El acceso se concede al instante**, sin paso de aceptación por parte del
    invitado. Aceptable para el caso de uso (ya has hablado con tu hermana
    antes de escribir su email); si se abriera a compartir con desconocidos,
    revisar.
  - **El dueño no puede revocar a un invitado**, solo el invitado puede
    desligarse. Añadir un `personShares.revoke` es barato con la tabla actual,
    pero no lo pedía el encargo y no había caso de uso claro que lo motivara.
  - **Tope de 20 invitados por ficha** y rate limit `invite_person` (20/día)
    — ninguno de los dos estaba en el encargo; se añadieron siguiendo el
    patrón ya establecido en `docs/security.md` §4 para cualquier mutation que
    crea filas.
  - **Editar la ficha compartida (nombre, notas, tallas…) es de cualquiera con
    acceso, no solo del dueño** — igual que el historial y las ideas
    guardadas: es lo que hace útil mantener una sola ficha entre varios en vez
    de que cada uno lleve la suya.
  - **Salvo la relación (12-dic-2026).** Es lo único de la ficha que es de
    cada uno: la pareja de Lucía es la cuñada de su hermano, y la IA pensaba
    sus ideas como si fuera la suya. Va en `personShares.relationship`; al
    compartir se copia la del dueño menos «Pareja», y quien recibe la confirma
    en «Lucía te ha compartido N fichas». A la vez llegó «Compartir fichas»
    en Seres queridos, para pasar varias de golpe a quien acaba de entrar.
    Invitar sigue siendo solo del dueño.

- [x] **Exportación de datos.** Hecha el 20-sep-2026. Era una obligación legal
  (RGPD art. 20) que `/privacidad` cumplía prometiendo enviarla a mano, con un
  mes de plazo y todo el trabajo recayendo en una persona. Ahora Ajustes →
  «Descargar mis datos» da un JSON al momento. `convex/exportData.ts` recorre
  las mismas tablas que `account.deleteMyAccount` (diez desde que existe
  `personShares`), con los datos anidados bajo cada ser querido, y un test
  compara los dos recorridos: añadir una tabla al borrado sin añadirla a la
  exportación hace fallar la suite.

- [x] **La ventana de la campana ya se puede cambiar.** `notifyDaysBefore` llevaba
  desde el principio en `userSettings`, validado de 1 a 365 en el servidor, y
  hasta el 20-sep-2026 **ninguna pantalla lo exponía**: solo se podía tocar por
  API. Se resolvió exponiéndolo, no quitándolo: el backend estaba entero y
  borrar el campo habría pedido una migración de schema para eliminar una
  capacidad que funcionaba. `/settings` ofrece cinco presets (7, 15, 30, 60 y 90
  días) en lugar de un campo numérico libre, así que no hay estado inválido
  posible aunque el servidor acepte todo el rango. (Distinto de la antelación del
  **email**, que es un selector múltiple de 0, 2, 7 y 14 días.)

- [x] **¿Se guardan las recomendaciones o se regeneran cada vez?** Se guardan. La
  tabla `recommendations` las cachea por `(usuario, persona, ocasión, tipo de
  regalo)` — índice `by_user_person_occasion_type` —, así que volver a abrir una
  tanda ya generada no gasta cuota. Regenerar es una acción explícita, y la propia
  UI avisa de que consume cuota.

- [x] **¿Avisos por email además del badge?** Sí, implementados y **apagados de
  fábrica**, porque la base legal declarada es el consentimiento. Cron diario a
  las 08:00 UTC, envío por la API REST de Resend, un único correo agrupado por
  usuario y deduplicación por `(fecha, año, antelación)`. Detalle en
  [`email-notifications.md`](email-notifications.md).

- [x] **¿Presupuesto por persona o por fecha?** Por fecha. `budgetMin` y
  `budgetMax` viven en `importantDates`, no en `people`, que es lo que permite
  gastar distinto en un cumpleaños que en un detalle de Navidad. Se guarda en
  céntimos.

- [x] **¿Testing automatizado?** Sí: 176 tests con Vitest en 13 archivos, y desde
  el 20-sep-2026 cubren también `convex/` con `convex-test` — propiedad entre
  usuarios, los cuatro cubos de límite, el secreto compartido de la cuota, el
  borrado en cascada y la revalidación de lo que devuelve el modelo. Los de
  `convex/` piden `environment: "edge-runtime"` con una directiva por archivo;
  el resto sigue en `node`. CI los corre en cada push y PR junto a dos
  typechecks (`tsc --noEmit` y el de `convex/tsconfig.json`, que tiene el suyo).

- [x] **Nombre de la app:** PickPal. Repo: `jm-fuster/PickPal`. Proyectos en Clerk
  y Convex también `pickpal`. _Renombrado desde «Giftly» el 2026-05-04 por
  colisión con apps existentes._

- [x] **Modo oscuro.** `next-themes` con estrategia de clase, claro por defecto.

- [x] **Landing page pública.** Tres pasos numerados y CTA dual (registro /
  login). Si ya tienes sesión, redirige a `/agenda`.

- [x] **Rate limiting en `/api/recommendations`.** 10 generaciones por usuario y
  día UTC en `recommendationUsage`, con reserva atómica antes de llamar al modelo
  y devolución si algo falla. Hay además tres cubos genéricos en
  `rateLimitBuckets`: 50 personas, 100 fechas y 50 ideas guardadas al día.

- [x] **Manejo del 29 de febrero.** En años no bisiestos cae al 28 (`src/lib/dates.ts`).

- [x] **Hosting / despliegue.** Vercel con auto-deploy desde `main`, más Convex.
  Dominio `pickpal.jorgemolinafuster.com`, que es también el dominio de envío
  verificado en Resend. Alias previos: `pickpal-app.vercel.app`,
  `giftly-blond.vercel.app`. El correo **entrante** va por otro lado: Cloudflare
  Email Routing sobre el apex `jorgemolinafuster.com`, porque el subdominio es un
  CNAME a Vercel y un CNAME excluye los MX.
