# Política de privacidad · PickPal

**Publicado el 20-sep-2026, revisado el 27-sep-2026 ampliado el 10-oct-2026 con «Mi lista» (§2.6) y el 21-oct-2026 con la lista de espera (§2.7).** El contenido vivo es [`/privacidad`](../src/app/privacidad/page.tsx); este documento es la versión larga de trabajo y tiene que moverse con ella. El NIF y la dirección postal se han retirado a propósito (ver §1). Las secciones marcadas con _Revisar_ requieren decisión consciente.

> **Revisión del 27-sep-2026.** La página publicada no nombraba al responsable ni daba las bases legales (§3) ni las transferencias (§5): solo estaban aquí, y el art. 13 pide que las vea el usuario. Ahora las tres cosas están en `/privacidad`. En la misma pasada se corrigieron el régimen de Gemini (§4.1: desde el EEE, Google aplica sus reglas de datos de pago, así que no entrena con los datos), la edad mínima (§10: 18, no 14) y el papel de PickPal frente a los datos de terceros (§7: responsable, no encargado).

> **Bloqueo resuelto (20-sep-2026):** `pickpal@jorgemolinafuster.com` ya entrega, vía Cloudflare Email Routing sobre el apex `jorgemolinafuster.com` (3 MX de Cloudflare + `v=spf1 include:_spf.mx.cloudflare.net ~all`, reenvío a buzón personal). Comprobado con un envío real desde fuera del dominio. El subdominio `pickpal.jorgemolinafuster.com` sigue siendo un CNAME a Vercel y **no puede** recibir correo; no intentes ponerle MX.

Última actualización: `2 de enero de 2027`

> Cuando se publique la app, este contenido debe servirse en `/privacy` (p. ej. `src/app/(legal)/privacy/page.tsx`) y enlazarse desde el footer y desde la pantalla de registro.

---

## 1. Responsable del tratamiento

- **Titular:** Jorge Molina Fuster
- **Email de contacto:** [pickpal@jorgemolinafuster.com](mailto:pickpal@jorgemolinafuster.com)
- **Delegado de protección de datos (DPO):** _No aplica_ (no se cumplen los supuestos del art. 37 RGPD para PickPal mientras sea operación a pequeña escala).

> **El NIF y la dirección postal no figuran a propósito.** El art. 13 del RGPD pide la identidad del responsable y unos datos de contacto, **no su número fiscal**. Quien exigía esos dos campos era el art. 10 de la LSSI, que hoy no aplica a PickPal; el razonamiento completo y el disparador que obliga a revisarlo están en [`legal.md`](legal.md) §1.

---

## 2. Datos que tratamos

### 2.1 Datos del usuario registrado

Recogidos a través de [Clerk](https://clerk.com) cuando el usuario se registra:

- Email
- Nombre (si lo proporciona)
- Identificador único de usuario
- Datos de sesión (IP, user-agent, timestamps de login) — gestionados por Clerk

### 2.2 Datos introducidos por el usuario sobre terceros

El usuario introduce información sobre personas de su entorno (amigos, familia, etc.):

- Nombre
- Tipo de relación
- Intereses
- Notas libres
- Rango de presupuesto
- Fechas señaladas (cumpleaños, aniversarios)
- Ideas de regalo guardadas: las que sugirió la IA y, desde el 14-oct-2026, las que apunta el usuario a mano en la ficha («Apuntar una idea»: título, enlace, precio aproximado, nota y una foto que el usuario pega o sube). Las apuntadas a mano no van a Gemini (§4.1); el enlace se guarda sin abrirlo, como en «Mi lista». La foto sigue las reglas de las de «Mi lista» (reducida y recodificada en el navegador, sin EXIF; JPG, PNG o WebP de hasta 1,5 MB) y se borra con la idea, con la ficha y con la cuenta. Se preparó un aviso (`2026-10-ideas-propias`) y se retiró sin enviar el 20-nov-2026 (§11)

**Importante:** estos datos **no son del usuario, son de terceros**. Ver sección 7.

**La ficha del bebé (21-nov-2026).** Cuando pasa un nacimiento apuntado en una ficha, la app ofrece crearle una al bebé con su nombre, la relación y su cumpleaños con año (`convex/birthOffers.ts`). No es un dato nuevo ni una finalidad nueva: es una ficha más, con los mismos campos y la misma base que las que se crean a mano, y ya se podían crear fichas de niños. Lo que cambia es que habrá más fichas de menores; por eso la oferta no recoge nada más (ni foto, ni notas, ni gustos) y la ficha sale vacía de todo lo demás. Al evento del nacimiento se le añade un campo de estado (`birthOffer`: «Ahora no» o ficha creada), que no es un dato de nadie y sale en la exportación con el resto del evento. Ver §10 sobre la franja de edad que, con ese año, recibe Gemini desde el 8-dic-2026.

### 2.3 Datos de uso

- Contadores de cuota diaria de recomendaciones (anti-abuso)
- Logs de errores en servidor (sin contenido personal)

### 2.4 Cookies

- **Clerk** instala cookies técnicas de sesión (1ª parte). No requieren consentimiento bajo LSSI art. 22.2.
- **Cloudflare Turnstile** (subencargado de Clerk) se carga en las pantallas de acceso como verificación anti-bot — está en el `script-src`/`frame-src` de la CSP. Ve la IP del visitante. Es medida de seguridad necesaria para prestar el servicio, no seguimiento, pero se menciona en `/privacidad` para no afirmar que Clerk es el único tercero presente en el login.
- **No usamos cookies analíticas, publicitarias ni de terceros.** La analítica de uso se hace con **Vercel Web Analytics**, sin cookies y con métricas agregadas.
- **Que no use cookies no la saca del art. 22.2 LSSI.** Según las Directrices 2/2023 del CEPD, también cuenta un script que lee información del dispositivo y la envía, y el de Vercel manda cada visita. Lo que la hace defendible sin banner es el criterio de la [guía de cookies de la AEPD](https://www.aepd.es/sites/default/files/2020-07/guia-cookies.pdf) (2023) para la medición propia, agregada y con fines estadísticos: bajo riesgo si se informa y se deja negarse. Se informa en `/privacidad` («Cookies»). Para negarse hay dos vías desde el 27-sep-2026: el interruptor «Contar mis visitas» de esa misma sección ([`AnalyticsOptOut`](../src/components/analytics-opt-out.tsx)) y las señales Global Privacy Control y Do Not Track del navegador. En cualquiera de los dos casos, `beforeSend` en [`src/components/analytics.tsx`](../src/components/analytics.tsx) descarta la visita. Antes, este punto decía que la analítica «no almacena ni accede a información en el dispositivo» y que por eso no necesitaba nada; era la conclusión equivocada.
- **El interruptor guarda su estado en `localStorage`** (clave `pickpal-analytics-opt-out`), solo en ese navegador. Guardarlo no requiere consentimiento: es estrictamente necesario para un servicio que el usuario pide expresamente, que es que no se le cuente.
- **«Nuevo» en las listas recibidas** (desde el 12-oct-2026) guarda en `localStorage` la fecha de alta de lo último visto de cada lista (claves `pickpal:lista-vista:…`). Es parte de la función que el usuario usa al abrir la lista y no sale del navegador, así que tampoco requiere consentimiento; se cuenta en `/privacidad` («Tu lista» y «Cookies»).
- Si en el futuro se añade analítica basada en cookies (Plausible con cookies, GA, etc.) o publicidad, habrá que añadir banner de consentimiento y actualizar este documento.

### 2.5 Compartir fichas entre usuarios de PickPal

Desde el 20-sep-2026, un usuario puede compartir la ficha de un ser querido
con **otro usuario de PickPal** (`convex/personShares.ts`). Es un flujo
distinto del de la sección 7: allí el tercero no usa PickPal; aquí quien
recibe el acceso es una cuenta autenticada que va a ver y editar datos dentro
de la propia app, no un tercero pasivo.

- **Qué se comparte:** la ficha entera —incluidas las alergias/restricciones,
  dato de salud (art. 9 RGPD)— más su historial de regalos e ideas guardadas
  (con autoría de quien añadió cada entrada). **No** se comparten las tandas
  de recomendaciones generadas por la IA: cada usuario genera y ve las suyas,
  vía el índice `by_user_person_occasion_type` de `recommendations`. Tampoco
  salen en la exportación de otro, y se borran al desligarse de la ficha o al
  cerrar la cuenta, aunque la ficha pase a otra persona.
- **Disclosure antes de compartir:** la pantalla de invitar enumera qué se va
  a compartir, con mención explícita a las alergias, antes de confirmar — no
  basta con que esté en esta página (ver `AiNotesNotice` para el mismo
  principio aplicado a las notas).
- **La relación, de cada uno (12-dic-2026):** qué es la persona para quien
  recibe la ficha («Familia», «Amigo/a»…) se guarda en su fila de
  `personShares` y no la ven los demás; al compartir se copia la del dueño,
  salvo «Pareja». Es la que va a Gemini cuando ese invitado pide ideas. Para
  la tarjeta «Lucía te ha compartido 4 fichas» se copia también el nombre de
  pila de quien comparte, del JWT de Clerk, como en las listas (§2.6). Se
  borran con la fila: al desligarse, al borrar la ficha o al cerrar la cuenta
  del invitado. Si quien la creó cierra la suya, la ficha pasa a otro invitado
  y su nombre se borra de las filas que quedan.
- **Quién regala cada idea (12 y 21-dic-2026):** al marcar una idea con «Lo
  regalo yo» o «Me apunto» se guarda quién (`ideaGivers`: cuenta y nombre de
  pila del JWT). Lo ve cualquiera que tenga la ficha, junto con lo que pondría
  si se apunta. Si está comprado, quién lo compró y entre cuántos se paga lo
  ven solo quienes lo regalan. Las filas se borran al quitar la marca, al
  borrar la idea, al irse de la ficha y al cerrar la cuenta. En la exportación
  sale lo de uno, nunca el nombre de los demás.
- **Avisos de regalos a medias (21-dic-2026):** si varias personas regalan la
  misma idea, cada una recibe en el móvil que otra se apunta, la compra, dice
  que aún no está comprada o se quita: nombre de pila de quien lo hace y de la
  persona de la ficha, nunca el regalo. Son datos que ya ven en la app. Se
  apaga en Ajustes.
- **Quién puede qué:** solo quien creó la ficha puede compartirla o borrarla
  para todos. Quien recibe el acceso puede desligarse cuando quiera
  (`personShares.leave`) sin que la ficha desaparezca para el resto.
- **Al cerrar la cuenta de quien creó la ficha:** no se borra si tiene
  invitados — la propiedad pasa al invitado más antiguo (`personShares.
  transferToOldestInviteeOrNull`), para no borrarle sus datos por una
  decisión que no tomó él. Ver §6.
- **Base legal:** ejecución de contrato — es una funcionalidad que el usuario
  activa explícitamente, no un tratamiento por defecto.
- **Ocultar de Seres queridos (desde el 1-ene-2027):** de cada ficha, tuya o
  compartida, se guarda si la has ocultado y si has silenciado sus avisos
  (`hiddenPeople`). Es una preferencia tuya: no la ve nadie más, sale en tu
  exportación y se borra al volver a mostrarla, al desligarte, con la ficha y
  con la cuenta.
- **Avisos por correo (desde el 16-oct-2026):** quien recibe el acceso recibe
  también los avisos de las fechas de esa ficha si tiene activados los suyos,
  con sus antelaciones y en el mismo correo del día que los de sus fichas
  (`personShares.peopleWithAccess`, ver
  [`email-notifications.md`](email-notifications.md) · «Fichas compartidas»).
  Son datos que ya ve en la app; lo nuevo es que llegan a su buzón por Resend.
  La base es su consentimiento, el mismo interruptor de Ajustes (§3). Se
  publicó como aclaración, sin el aviso de §11: no hay dato, proveedor ni
  finalidad nuevos, y quién ve qué no cambia.

### 2.6 «Mi lista»

Desde el 10-oct-2026 cada usuario tiene una lista de lo que le haría ilusión
recibir y puede compartirla con otros usuarios de PickPal
(`convex/lists.ts`; el diseño completo está en
[`encargo-lista.md`](encargo-lista.md)). A diferencia de §2.5, aquí los datos
son **del propio usuario**, no de un tercero.

- **Qué se guarda:** por elemento, un título, un enlace y una nota opcionales,
  y si es de «Lo que más ilusión te haría» (`listItems.favorite`, hasta cinco,
  desde el 11-oct-2026); a quién se le ha dado acceso, con el nombre de pila y el email
  del dueño copiados de su JWT al compartir (`listShares`); y las marcas de
  «Lo regalo yo» de cada lector (`listClaims`), con lo que solo ve él: para
  qué fecha es, cuánto cuesta y, desde el 21-dic-2026, cuándo dijo que ya lo
  había comprado (`boughtAt`) y entre cuántos se paga (`parts`, solo el número,
  nunca con quién).
- **Quién ve qué:** el lector ve los elementos y el nombre y email del dueño,
  pero no quién más la lee ni quién ha marcado cada cosa. El dueño ve sus
  elementos y a quién la ha compartido, nunca las marcas. El acceso se
  comprueba contra el permiso del dueño, nunca contra el acceso a la ficha en
  la que el lector la guarda (ver `security.md` §11).
- **Las marcas no salen en la exportación del dueño.** Una marca dice algo del
  dueño (qué le van a regalar), pero es un dato de quien la hace y entregársela
  al dueño frustraría la sorpresa de un tercero. Se apoya en el art. 15.4 RGPD:
  el derecho a obtener copia no puede perjudicar los derechos de otros. Cada
  marca sí sale en la exportación de quien la hizo.
- **Enlaces:** el servidor nunca abre las URLs que apunta el usuario; solo las
  guarda. No hay vista previa ni petición a la tienda: el logo se resuelve en el
  navegador contra una tabla fija de dominios.
- **Gemini no recibe la lista.** `buildPrompt` no la lee. Lo que sí puede
  llegarle es el título de un elemento que un lector pasó a su historial con
  «Ya se lo he regalado»: desde ese momento es una entrada del historial de su
  ficha, y `buildPrompt` envía hasta 10 entradas (§4.1). `/privacidad` lo
  cuenta así desde el 11-oct-2026; antes decía que de la lista solo salía una
  cifra.
- **Correo de aviso:** si quien recibe el aviso ha guardado la lista en la
  ficha de esa persona, la tarjeta lleva cuántos elementos no ha marcado nadie
  y, desde el 12-oct-2026, cuántos de los que ha marcado él le quedan por comprar. Solo las dos
  cifras, nunca títulos (§4).
- **Listas a cargo (12-oct-2026, `docs/encargo-listas-ninos.md`, opción A):** un
  usuario lleva hasta 5 listas para quien no tiene cuenta (`managedLists`:
  nombre de pila y, si quiere, la ficha de su libreta donde la ve; nada de
  edad). Sus elementos, accesos, marcas, nota y cumpleaños (sin año) llevan
  `managedListId`. Son datos de un tercero, con base en el interés legítimo
  ponderado a favor del interesado (§3, §7). Quien la lleva ve qué está
  cogido, nunca quién (la única excepción a «el dueño no ve las marcas», y solo
  en estas listas); los lectores lo leen en la propia lista. No van a Gemini, con el mismo matiz que la lista propia: un título que un lector pasa a su historial puede ir en su prompt.
  El correo de invitación no lleva el nombre de esa persona («… te ha
  compartido una lista en PickPal»). Se borran enteras al borrarlas o con la
  cuenta de quien las lleva, y salen en su exportación sin marcas ajenas
  (`listasQueLlevas`). Un tutor que pida el borrado escribe al contacto; se
  localizan por la cuenta de quien la lleva y el nombre.
- **Fase 3 (12-oct-2026):** foto por elemento, subida por el dueño al
  almacenamiento de Convex (`listItems.photoStorageId`); se reduce y se vuelve
  a codificar en el navegador antes de subirla (`src/lib/photoPrep.ts`), lo que
  quita los metadatos del archivo, ubicación GPS incluida; el servidor solo
  comprueba tipo y tamaño. Se borra al quitarla, al borrar el elemento y con la
  cuenta, y sale en la exportación como enlace. Cumpleaños del dueño, solo día y
  mes (`listAbout`), visible para sus lectores. Bloqueos (`listBlocks`): el
  lector guarda a quién no quiere leer, con el nombre y el email del dueño
  copiados; las invitaciones siguientes de ese dueño se aceptan sin mostrarse
  ni avisar, para que el bloqueo no se note. Los bloqueos son del lector: salen
  en su exportación y se borran con su cuenta y con la del dueño. La ocasión de
  una marca (`listClaims.importantDateId`) es del lector, como la marca.
  Compartir desde Android llega por POST a `/compartir`, que solo redirige con
  los datos en el fragmento: no guarda ni registra nada.
- **Fase 2 (12-oct-2026):** precio aproximado por elemento
  (`listItems.priceCents`, en euros); una nota del dueño para sus lectores
  (`listAbout`, una fila por dueño, que se borra con la cuenta y sale en su
  exportación); «Lo que vas a regalar», que reúne para el lector sus propias
  marcas; y «Nuevo», que se guarda solo en el `localStorage` del lector (la
  fecha de alta de lo último que vio, con una clave que lleva un resumen de su
  id, no el id). La comparación del precio con el presupuesto de la ficha se
  hace en el navegador del lector. El botón «Apuntar en PickPal» lee la página
  de la tienda en el navegador del usuario y pasa los datos en el fragmento de
  la URL, que no llega al servidor ni a la analítica (`beforeSend` lo quita);
  PickPal sigue sin abrir ningún enlace.
- **Correo de invitación (desde el 10-oct-2026):** al conceder un acceso nuevo,
  el lector recibe un correo con el nombre y el email del dueño y un enlace a
  la app; nada de la lista. Como mucho uno cada 30 días por pareja de dueño y
  lector, registrado en `listInviteEmails` (que se borra con la cuenta y sale
  en la exportación). No depende del interruptor de avisos de Ajustes: ese
  interruptor es el consentimiento para los recordatorios de las fechas
  propias, y este correo es parte del servicio de listas que el dueño activa
  al compartir, así que va con la misma base que el resto de la lista.
- **Al borrar un elemento ya marcado,** quien lo marcó conserva una copia
  (título, enlace y nota) hasta que quita su marca. Si ya lo había dado por
  regalado, la marca desaparece. Si el dueño lo quitó con «Ya lo tengo», la
  copia guarda también ese motivo (`listClaims.snapshot.reason`) y quien lo
  marcó ve «Ya lo tiene»: la información va solo del dueño al lector, y el
  dueño recibe lo mismo haya marcas o no.
- **«Pegar una lista» (desde el 11-oct-2026):** el texto pegado se analiza en
  el navegador (`src/lib/importers/`), sin red ni IA, y nunca se pinta tal
  cual. Al servidor solo llegan las filas que el usuario deja marcadas, con
  título y, si los había, un enlace limpio y una nota (de una columna de hoja
  de cálculo), y `lists.importItems` las valida
  otra vez. Ningún estado de reserva de la otra app se lee ni se guarda. No
  hay proveedor nuevo: PickPal no accede a ningún otro servicio.
- **Base legal:** ejecución de contrato — es una funcionalidad que el usuario
  activa explícitamente, igual que compartir fichas.

### 2.7 Lista de espera

El registro de producción está en el modo **lista de espera** de Clerk (comprobado el 21-oct-2026: `user_settings.sign_up.mode = "waitlist"` en el `/v1/environment` público de Clerk). Se cambia en el panel de Clerk, no en este repo. Quien no tiene cuenta se apunta en [`/lista-de-espera`](../src/app/(auth)/lista-de-espera/page.tsx), que solo monta `<Waitlist />`.

- **Datos:** el email. Clerk guarda la entrada (`WaitlistEntry`: email, fechas de alta y de cambio, estado `pending`, `invited`, `completed` o `rejected`, y la invitación asociada). No hay webhooks de Clerk ni nada en Convex, así que la app no lo lee ni lo guarda.
- **Correos:** los manda Clerk, no Resend. «Waitlist confirmation» al apuntarse e «Waitlist invitation» al aprobarlo, según las plantillas activas en el panel (Emails › Waitlist). `/privacidad` no nombra plantillas: dice que Clerk usa el email «solo para escribirte sobre tu plaza».
- **Base legal:** medidas precontractuales a petición del interesado (art. 6.1.b): se apunta para poder abrir una cuenta.
- **Conservación:** mientras exista la lista. La API de Clerk solo borra entradas `pending` (`DELETE /waitlist_entries/{id}`), y por eso `/privacidad` ofrece borrarla a quien quiera salir **antes de tener acceso**, y no después.
- **Información (art. 13):** se recoge en `/lista-de-espera`, cuyo pie enlaza a `/privacidad` (layout de `(auth)`).
- **Aviso a los usuarios (§11):** no se ha preparado. El cambio no toca los datos de ninguna cuenta: afecta a quien aún no tiene, y a esa persona solo se le puede informar en la propia página.

### 2.8 Acceso para otras apps (claves de API y MCP)

Desde el 19-dic-2026 el usuario puede crear en Ajustes claves para que una
herramienta suya (un script, un asistente de IA por MCP) lea o escriba en «Mi
lista» y en las listas que lleva. Detalle técnico en
[`api.md`](api.md) y [`security.md`](security.md) §13.

- **Datos nuevos:** por clave, el nombre que le pone el usuario, el hash de la
  clave (no la clave), el principio de la clave, los permisos, las listas, la
  caducidad y la fecha del último uso (como mucho una escritura por minuto).
  Más un contador diario de llamadas en `rateLimitBuckets`.
- **Qué sale por la clave:** solo los elementos de las listas que el usuario
  marcó, lo mismo que él ve en la app. Nada de las fichas de seres queridos
  (tampoco datos de salud como alergias), de quién lee la lista ni de lo que
  han marcado otros.
- **Qué entra por la clave:** lo que la herramienta apunta y, desde el
  2-ene-2027, la foto de cada cosa (por MCP). Esas fotos no pasan por el
  navegador, así que la ubicación y los demás metadatos los quita el servidor
  antes de ponerlas (`convex/photoMetadata.ts`) y el archivo original se borra
  en ese momento, igual que si la foto se rechaza. Si se sube y no se llega a
  poner, se borra solo en unos días.
  `/privacidad` («Tu lista») lo dice.
- **Destinatario:** la herramienta que el usuario conecta y su proveedor, si
  es un asistente de IA. No es un encargado de PickPal: PickPal no le manda
  nada por su cuenta, lo pide el usuario con su clave, igual que cuando
  descarga sus datos. Por eso no entra en §4.
- **Listas a cargo:** si el usuario da una clave sobre la lista de un niño, lo
  que esa lista contiene y el nombre de pila del niño (`forName`, que sale en
  `list_lists` / `GET /me` para distinguir las listas) llegan a la
  herramienta que él elige. Nada más del niño: no hay ficha que leer, y la
  nota y el cumpleaños de la lista no tienen ruta. `/privacidad` («Listas que
  llevas para otra persona») lo dice y pide decidirlo en su nombre.
- **Base legal:** ejecución de contrato; es una función que el usuario activa
  y configura él mismo.
- **Conservación:** hasta que el usuario la revoca o borra la cuenta. Una
  clave caducada sigue en Ajustes (sin valer) hasta que la quita.
- **Derechos:** sale en la exportación como `clavesDeApi` y se borra con la
  cuenta.
- **En `/privacidad` y `/terminos` desde el 22-dic-2026:** «Qué datos
  guardamos» recoge las claves; «Tu lista» y «Listas que llevas para otra
  persona» dicen que también las ve la app a la que se dé una clave que las
  cubra; una sección nueva, «Acceso para otras apps», explica qué se puede
  dar, que la herramienta no es un encargado de PickPal y cómo se revoca.
  `/terminos` hace una excepción a «No automatizar el uso del servicio» para
  estas claves.
- **No se trata como cambio sustancial (§11)** (22-dic-2026): solo afecta a
  quien crea una clave, y quien la crea lee antes en Ajustes y en
  `/privacidad` qué sale y adónde.

---

## 3. Finalidades y bases legales

| Finalidad | Datos | Base legal (RGPD art. 6) |
|---|---|---|
| Permitir el uso de la app (cuenta, login) | Datos de Clerk | Ejecución de contrato (b) |
| Lista de espera para abrir una cuenta | Email de quien se apunta (lo guarda Clerk) | Medidas precontractuales a petición del interesado (b). Ver §2.7 |
| Almacenar la libreta personal del usuario | Datos del propio usuario | Ejecución de contrato (b) |
| Almacenar y usar los datos de sus seres queridos (libreta, recomendaciones con IA, avisos, compartir) | Datos sobre terceros, fechas | Interés legítimo (f) — del usuario, en organizar fechas y regalos, y de PickPal, en prestarle el servicio. La (b) no les cubre: el tercero no es parte del contrato. Ver §7. |
| Generar recomendaciones de regalo con IA | Ficha de la persona seleccionada | Ejecución de contrato (b) frente al usuario; (f) frente al tercero, como la fila anterior |
| Enviar avisos de fechas próximas | Email + fechas + nombre del ser querido | Consentimiento (a) — opt-in explícito: el toggle nace **apagado** (`DEFAULT_EMAIL_NOTIFICATIONS_ENABLED = false`) y solo se activa desde `/settings`. Se retira apagándolo allí, y cada correo enlaza a esa pantalla (art. 13.2.c). Ver [`email-notifications.md`](email-notifications.md) · "Por qué el toggle nace apagado". |
| Compartir la ficha de un ser querido con otro usuario | Ficha completa (incl. alergias), historial e ideas guardadas | Ejecución de contrato (b) — el usuario activa la función explícitamente, con disclosure previa (ver §2.5) |
| «Mi lista»: guardarla, compartirla, avisar por correo al lector y marcar en listas ajenas | Elementos de la lista, nombre y email del dueño, email del lector, marcas | Ejecución de contrato (b) — el usuario activa la función explícitamente (ver §2.6) |
| Listas que un usuario lleva para otra persona sin cuenta (casi siempre un menor) | Nombre de pila, elementos, nota y cumpleaños sin año de esa persona; lectores; marcas | Interés legítimo (f), ponderado a favor del interesado «en particular cuando sea un niño» (art. 6.1.f y considerando 38). No es consentimiento del menor: no usa el servicio (arts. 8 RGPD y 7 LOPDGDD no aplican). Ver §2.6 |
| Prevenir abuso (rate limit, logs) | Identificador de usuario, contadores | Interés legítimo (f) |
| Analítica de uso agregada (Vercel Web Analytics, sin cookies) | Páginas vistas | Interés legítimo (f) |

Desde el 27-sep-2026 estas bases están resumidas en `/privacidad` («Para qué los usamos y con qué base legal»), que es donde las pide el art. 13.1.c y d. Antes solo vivían en esta tabla.

---

## 4. Encargados del tratamiento

Compartimos datos con los siguientes proveedores que actúan como encargados:

| Proveedor | Para qué | Ubicación | Garantías |
|---|---|---|---|
| [Clerk](https://clerk.com) | Autenticación, gestión de cuentas y lista de espera (§2.7) | EE. UU. | DPA incorporado a sus términos, sin firma aparte. Transfiere por el EU-US DPF (está adherida) y deja las SCCs de respaldo |
| [Convex](https://convex.dev) | Base de datos y backend | EE. UU. (el deployment de producción está en la región por defecto; el de desarrollo, en `eu-west-1`) | DPA incorporado a sus términos, con las SCCs incorporadas por referencia |
| [Google (Gemini API)](https://ai.google.dev) | Generación de recomendaciones | EE. UU. | DPA de Google como encargado («Data Processing Addendum for Products Where Google is a Data Processor»), que Google aplica a quien usa la API desde el EEE (§4.1). Google LLC está adherida al EU-US DPF |
| [Vercel](https://vercel.com) | Hosting de la web y analítica de uso *cookieless* (Vercel Web Analytics) | EE. UU. | Adherida al EU-US DPF, así que la transferencia está cubierta |
| [Resend](https://resend.com) | Envío de los correos de aviso | EE. UU. | DPA vinculante al aceptar sus términos, con las SCCs incorporadas; además, adherida al EU-US DPF. Recibe el email del usuario, el **nombre del ser querido** (de sus fichas y de las que le han compartido, §2.5), el evento, la fecha y la URL del avatar (ver 4.3) y, si el usuario guardó en esa ficha la lista que le compartió esa persona, cuántos elementos no ha marcado nadie y cuántos ha marcado él (§2.6). Desde el 21-dic-2026, también cuántos regalos elegidos para esa ocasión le faltan por comprar, nunca cuáles ni con quién. Para el aviso de lista compartida, el email del lector y el nombre y el email del dueño (§2.6) |
| [Pexels](https://www.pexels.com) | Fotos de stock que ilustran las ideas de regalo | EE. UU. | Solo recibe búsquedas genéricas en inglés (server-side) y la IP del navegador al cargar las fotos (ver 4.2) |
| [Brandfetch](https://brandfetch.com) | Resolver la web oficial de las marcas favoritas + servir sus logos | EE. UU. | Solo recibe el **nombre de la marca** (server-side) y la IP del navegador al cargar el logo (ver 4.2) |
| [DiceBear](https://www.dicebear.com) | Avatares ilustrados de los seres queridos | UE | Recibe los rasgos elegidos para el dibujo (en el query string) y la IP del navegador (ver 4.2) |

**Comprobado el 27-sep-2026** en el DPA publicado por cada proveedor: Clerk, Convex y Resend lo incorporan a sus términos sin firma aparte, y Google aplica el suyo a quien usa la Gemini API desde el EEE. Hay que volver a comprobarlo si cambia algún proveedor.

### 4.1 Datos enviados a Google Gemini

Cuando el usuario pide recomendaciones, `buildPrompt` ([`src/app/api/recommendations/route.ts`](../src/app/api/recommendations/route.ts)) envía a Gemini **toda la ficha** de la persona seleccionada:

| Campo | ¿Se envía? |
|---|---|
| Nombre | **Solo el nombre de pila** (`name.trim().split(/\s+/)[0]`) — los apellidos nunca salen |
| Relación (etiqueta legible), intereses, marcas favoritas | Sí |
| Notas | Sí, **texto libre íntegro** |
| Tallas (zapato, ropa), alergias / restricciones, cosas que no le gustan | Sí |
| Presupuesto (min/max), ocasión | Sí |
| Historial de regalos (hasta 10: nombre, ocasión, año, reacción) | Sí, incluidas las entradas que vienen de una lista compartida (§2.6) — las `notes` de cada entrada del historial **no** |
| Ideas descartadas (`discardedTitles`: solo el título, hasta 40, de las que la IA propuso para esa persona y el usuario rechazó) | Sí. Hasta el 3-nov-2026 se enviaban sus categorías (`dislikedCategories`), que ya no se usan |
| Fecha de nacimiento / edad | La fecha y la edad exacta, **nunca**. **Desde el 8-dic-2026**, si la persona es **menor** y su cumpleaños en la ficha tiene año, una **franja de edad** en la fecha de la ocasión: «menos de 1 año», «de 1 a 2», «de 3 a 5», «de 6 a 8», «de 9 a 12» o «de 13 a 17» (`src/lib/ageBand.ts`, con la fecha de inicio en `AGE_BAND_FROM`). Solo cuenta un evento «Cumpleaños» o «Cumple» de la propia persona que se repite cada año; «Cumpleaños de Leo» en la ficha de Ana no. De un adulto, o sin año, no se envía nada. Hasta esa fecha, solo la etiqueta de la ocasión |
| Ideas guardadas, sugeridas o apuntadas a mano | **No** |

Mantener esta tabla sincronizada con `buildPrompt` y con el párrafo de Gemini en [`/privacidad`](../src/app/privacidad/page.tsx). El texto publicado decía "solo su nombre de pila y la ocasión", lo que dejaba fuera notas y alergias — precisamente los dos campos que más importa contar, porque son texto libre y datos de salud que salen de PickPal.

Nótese que **`alergias / restricciones` puede contener datos de salud** (art. 9 RGPD) y se envía. El campo existe porque una alergia alimentaria es lo que evita un regalo inservible; los términos piden anotar solo lo imprescindible, no un historial médico, y el aviso in-app junto a notas advierte del destino.

**Régimen de Google, verificado el 27-sep-2026** contra los [términos adicionales de la Gemini API](https://ai.google.dev/gemini-api/terms) (en vigor desde el 23-mar-2026):

- **Sin entrenamiento.** La sección *How Google Uses Your Data* aplica las reglas de datos de pago a quien usa la API desde el EEE, sea cual sea la capa. Google no usa las entradas ni las salidas para mejorar sus productos y las trata como encargado según su DPA. Este documento y `/privacidad` afirmaban lo contrario («Google puede entrenar con ellos») porque se escribieron sobre la cláusula genérica de la capa gratuita, sin leer esta excepción.
- **Conservación:** Google registra las entradas y salidas **55 días**, solo para detectar abusos de su política de uso ([usage policies](https://ai.google.dev/gemini-api/docs/usage-policies)). Personal autorizado de Google solo las revisa si sus sistemas marcan un posible abuso.
- **Edad:** la sección *Age Requirements* prohíbe usar la API en apps dirigidas a menores de 18 o que probablemente usen. Por eso la edad mínima es 18 (§10).
- **Edad, releída el 12-oct-2026 con las listas a cargo delante** (decisión 8 de [`encargo-listas-ninos.md`](encargo-listas-ninos.md); misma versión de los términos, en vigor desde el 23-mar-2026 y con fecha de actualización del 28-abr-2026). La sección dice dos cosas: quien usa la API tiene que tener 18 años, y la API no se puede usar en un servicio dirigido a menores de 18 o que probablemente usen. No dice nada de datos sobre menores que no usan el servicio. Las listas a cargo no cambian a quién va dirigido PickPal: el niño no tiene cuenta ni entra, y la lista no va a Gemini. Por eso la edad mínima y el generador de ideas se quedan como están. Lo que sí acercaría a PickPal a «probablemente usen» es presentarla como una app para niños o invitarles a mirarla; la portada, los textos y cualquier comunicación tienen que seguir hablando a los adultos que regalan.

Aunque Google no entrena con ellas, las notas salen de PickPal. Por eso se avisa al usuario de no escribir en ellas nada que no quiera compartir con Google, en tres sitios:

1. **En la app**, junto a los dos campos de notas (alta y ficha): componente [`AiNotesNotice`](../src/components/people/AiNotesNotice.tsx). Es el aviso que de verdad se lee, porque está donde se escribe.
2. En `/privacidad` (párrafo de Google) y en `/terminos` (sección de IA).
3. En la sección 7 de este documento.

Durante un tiempo este párrafo afirmaba que el aviso existía "en la app" cuando no existía en ninguna pantalla. Si se toca el flujo de notas, comprobar que el componente sigue montado en **ambos** sitios.

> **Todo lo que `/privacidad` dice de Google descansa en estas secciones de sus términos.** Si Google publica una versión nueva, o si se cambia de proveedor de IA, releerlas antes que nada y actualizar en el mismo commit esta sección, `/privacidad`, `/terminos` y el comentario de `AiNotesNotice`.

### 4.1 bis Clave de IA propia (22-dic-2026)

Opcional. Si el usuario pone su clave de API en Ajustes, la ficha de §4.1 va al proveedor que elija (Anthropic, OpenAI o Google) **con su cuenta**: ese tratamiento lo rigen las condiciones entre el usuario y su proveedor, no las de PickPal, y `/privacidad` le pide que las revise (algunos planes gratuitos permiten al proveedor usar lo que recibe). PickPal guarda la clave cifrada (no la puede leer quien tenga solo la base de datos), sus cuatro últimos caracteres, el proveedor y el modelo, los topes y el gasto estimado del mes (`aiKeys`, `aiSpend`). Base: ejecución del servicio que el usuario pide. Conservación: la clave, los topes y el total, hasta que quita la clave o borra la cuenta. Del gasto por mes se guarda solo el último en que generó: la primera tanda de un mes nuevo borra las filas de los anteriores (`reserveOwnKeySpend`), y `aiKeys.remove` las borra todas. Sale en la exportación sin la clave.

**Solo fichas propias.** En una ficha compartida (§2.5) la clave del invitado no se usa: la ficha es del dueño, y elegir a qué proveedor va le toca a él. Ahí se genera con Gemini y la clave de PickPal, como antes. Lo comprueba `recommendationUsage.reserve` con la fila de la ficha.

Al revés no hay filtro: `people.update` deja editar la ficha, notas incluidas, a todos los que tienen acceso, así que cuando el dueño genera con su clave, lo que hayan escrito los invitados va también a su proveedor. `/privacidad` lo dice en las dos direcciones (lo que escribes en una ficha que te comparten puede ir al proveedor de su dueño).

### 4.2 Imágenes de terceros (Pexels, Brandfetch y DiceBear)

**Créditos.** El estilo «dylan» de DiceBear es una adaptación de una obra de Natalia Spivak con licencia CC BY 4.0, que exige atribución: está en `/terminos` («Créditos») desde el 27-sep-2026, con autora, obra, licencia y enlaces. Antes solo figuraba en el README, que no ve quien usa la app. Las pautas de la API de Pexels piden un enlace visible a Pexels y dar crédito al fotógrafo cuando sea posible. El enlace está en esos mismos créditos y, desde el 27-sep-2026, también bajo la rejilla de ideas cuando alguna trae foto («Fotos de Pexels»). Va fuera de las cards porque el crédito en la cabecera visual se descartó por diseño (ver `design-system.md` · Cards). El nombre del fotógrafo no se muestra, porque las pautas lo piden «cuando sea posible»; se sigue guardando con cada foto por si se reintroduce.

Las fotos de las ideas, los logos de marca y los avatares se cargan por *hotlink* directo desde los CDNs de Pexels, Brandfetch y DiceBear: el navegador del usuario se conecta a esos dominios, que ven su **dirección IP**, user-agent y el dominio de origen (solo el origen, no la ruta, por la `Referrer-Policy` del sitio — `strict-origin-when-cross-origin`). Los tres dominios están en el `img-src` de la CSP.

En el lado servidor:

- A **Pexels** se le envía únicamente la búsqueda genérica en inglés que genera la IA por cada idea (p. ej. "wireless headphones") — **nunca** nombres, intereses en bruto ni ningún dato del perfil. Ojo: esa cadena es *output del modelo*, no una allowlist; la garantía de "genérica en inglés" se apoya en la instrucción del prompt, así que un payload dentro de `notes` podría en teoría influirla. Impacto bajo, pero la garantía es blanda.
- A **Brandfetch** se le envía solo el **nombre de la marca** que el usuario anotó en `favoriteBrands` (p. ej. "Nike"). Nunca datos del ser querido. Tras resolver el dominio, el servidor sondea `https://{dominio}/products.json` para decidir si enlazar a la búsqueda interna de la tienda (ver `security.md` §8: petición saliente a un tercero derivada de datos externos, sin reflejar la respuesta).
- A **DiceBear** no se le envía el nombre ni ningún campo de la ficha. La semilla es un literal fijo (`SEED = "pickpal"` en [`AvatarPicker.tsx`](../src/components/people/AvatarPicker.tsx)), no una semilla aleatoria como decía antes este documento. Lo que sí viaja en el query string son los **rasgos elegidos** para el dibujo: `skinColor`, `hair`, `hairColor`, `mood`, `backgroundColor`, `facialHairProbability`. Se eligen para parecerse a la persona real, así que el tono de piel es un dato que podría considerarse revelador de origen étnico (art. 9 RGPD) — por eso `/privacidad` ya no afirma que el avatar "no lleva asociado ningún dato de la persona".

### 4.3 Avatares dentro de los correos

Los correos de aviso incrustan el avatar como `background-image` ([`convex/emails.ts`](../convex/emails.ts)), así que el **gestor de correo del destinatario** (o el proxy de imágenes de Gmail) también hace la petición a DiceBear. Disclosado en `/privacidad`.

> Alternativa evaluada y descartada por ahora: proxear las imágenes a través del propio servidor (ocultaría la IP del usuario a cambio de tráfico, latencia y complejidad en el hosting). Pendiente de reevaluar: el disparador que se anotó era que la app dejase de estar restringida a un grupo pequeño, y eso ya ha ocurrido.

---

## 5. Transferencias internacionales

Los cinco encargados que reciben datos personales desde PickPal (Clerk, Convex, Google, Vercel y Resend) son empresas de EE. UU. Cada uno tiene al menos una garantía válida, comprobada en su DPA el 27-sep-2026; el detalle por proveedor está en la tabla de §4.

- **Adhesión al EU-US Data Privacy Framework** (decisión de adecuación de la Comisión de 10-jul-2023): Clerk, Google, Vercel y Resend.
- **Cláusulas contractuales tipo** de la Comisión (Decisión 2021/914) incorporadas a su DPA: Clerk (como respaldo), Convex y Resend.

`/privacidad` lo resume en «Transferencias fuera de la Unión Europea» (art. 13.1.f) y ofrece una copia de las cláusulas a quien la pida. Pexels, Brandfetch y DiceBear no reciben datos personales desde el servidor: solo ven la IP del navegador al cargar imágenes (§4.2). DiceBear opera en la UE.

---

## 6. Conservación

| Dato | Plazo |
|---|---|
| Cuenta de usuario y datos asociados | Mientras la cuenta esté activa. Al eliminar la cuenta, el purgado es **inmediato y transaccional** (`api.account.deleteMyAccount` recorre las 24 tablas del esquema y después se borra el usuario en Clerk) — no hay periodo de gracia ni papelera. **Excepción:** una ficha que hubieras compartido con otro usuario no se borra si tiene invitados — la propiedad pasa al más antiguo, ver §2.5. **Segunda excepción:** las entradas de historial y las ideas guardadas que el usuario añadió a fichas ajenas se quedan en ellas, porque son parte de una ficha que sigue siendo de otros (`deleteMyAccount` solo borra las `savedIdeas` cuya persona ya no existe). No llevan nombre ni email, solo el `clerkUserId` de una cuenta que ya no existe en Clerk. `/privacidad`, `/terminos` y el texto de Ajustes lo dicen desde el 27-sep-2026; antes prometían borrar «todos tus datos». **«Mi lista» no tiene excepción** (§2.6): se borra entera, con sus accesos, sus marcas y las copias de elementos borrados, y no pasa a nadie. Lo único que sobrevive son las entradas que un lector apuntó en el historial de su propia ficha a partir de la lista. Las copias de seguridad de los proveedores se reciclan según sus propios plazos. |
| Entrada de la lista de espera | En Clerk, mientras exista la lista. A quien pida salir antes de tener acceso se le borra (la API solo borra entradas pendientes, §2.7). |
| Logs de seguridad (errores, rate limit) | Los contadores de rate limit viven en `rateLimitBuckets` / `recommendationUsage` con clave por día UTC y se borran con la cuenta. Los logs de ejecución los retiene el proveedor (Convex / Vercel) según su plan. |
| Datos enviados a Gemini | No los conservamos tras la respuesta. Google los registra 55 días, solo para detectar abusos, y no entrena con ellos (§4.1). |

El plazo está publicado en `/privacidad` ("Cuánto lo conservamos") — art. 13.2.a RGPD. El flujo de borrado ya está implementado (ver `security.md` §7).

---

## 7. Datos sobre terceros (importante)

PickPal permite al usuario guardar información sobre personas de su entorno que **no han prestado consentimiento directamente** (su pareja, familia, amigos).

- **Quién responde de qué.** Para el usuario, apuntar los gustos y las fechas de su entorno suele ser una actividad personal o doméstica, y eso queda fuera del RGPD (art. 2.2.c). PickPal, que pone los medios, sí está sujeto (considerando 18). Como no hay un responsable por encima para el que pueda actuar de encargado, **PickPal se trata a sí mismo como responsable** de estos datos, con base en el interés legítimo (art. 6.1.f, ver §3). Esta sección decía antes que PickPal era «encargado» del usuario, y por eso mismo no se sostenía.
- Por los términos de uso, al usuario le toca tener una relación personal legítima con esa persona y no introducir datos sensibles innecesarios.
- Cualquier tercero puede solicitar el borrado o información sobre los datos que se guardan sobre él escribiendo a [pickpal@jorgemolinafuster.com](mailto:pickpal@jorgemolinafuster.com). Daremos curso a la petición localizando los registros que le mencionen y eliminándolos en un plazo máximo de un mes (art. 12.3). Desde el 27-sep-2026, `/privacidad` se lo dice directamente al tercero («Si alguien te ha añadido a PickPal…»). Antes solo le hablaba al usuario.
- **Información a los terceros (art. 14).** Estas personas no dan sus datos a PickPal, y PickPal no tiene forma de contactarlas: no guarda su email ni su teléfono. Eso encaja en la excepción de esfuerzo desproporcionado del art. 14.5.b, cuya medida de acompañamiento es hacer pública la información. `/privacidad` es pública (`isPublicRoute` en [`src/proxy.ts`](../src/proxy.ts)) y tiene un párrafo dirigido a ellas.
- **Datos sensibles** (salud, ideología, orientación sexual, etc., art. 9 RGPD): el usuario **no debe** introducirlos en notas. Si se detecta su uso sistemático, podemos suspender la cuenta.

---

## 8. Derechos del usuario

Como interesado, tienes derecho a:

- **Acceso** a tus datos
- **Rectificación**
- **Supresión** ("derecho al olvido")
- **Oposición** al tratamiento
- **Limitación** del tratamiento
- **Portabilidad** (recibir tus datos en formato estructurado)

Puedes ejercerlos:

1. **Desde la app**: edición, borrado y **portabilidad** están disponibles en la propia interfaz. Ajustes → «Descargar mis datos» devuelve un JSON con las veintiuna tablas que guardan algo del usuario, incluidas `personShares` (con quién compartes y quién te comparte a ti), `hiddenPeople` (qué fichas has ocultado) y las siete de «Mi lista» (también cuándo se avisó por correo, la nota y el cumpleaños del dueño y a quién has bloqueado), salvo las marcas que otros han hecho en la tuya (§2.6) — el mismo recorrido que hace el borrado de cuenta, para que no puedan desincronizarse (`convex/exportData.ts`, con un test que lo comprueba).
2. **Por email** a [pickpal@jorgemolinafuster.com](mailto:pickpal@jorgemolinafuster.com), indicando qué derecho quieres ejercer.

Si consideras que tus derechos no se han atendido correctamente, puedes presentar una reclamación ante la **Agencia Española de Protección de Datos** (https://www.aepd.es).

---

## 9. Seguridad

Las medidas técnicas y organizativas se documentan en [`security.md`](security.md). En resumen: cifrado en tránsito (HTTPS), autenticación obligatoria, control de propiedad por usuario, validación server-side, rate limiting y headers de seguridad HTTP.

---

## 10. Menores

PickPal es solo para mayores de 18 años. Si detectamos la cuenta de un menor, se elimina. Desde el 12-oct-2026 un adulto puede llevar la lista de un niño (§2.6, «Listas a cargo»); el niño no tiene cuenta ni usa el servicio, así que la edad mínima no cambia. `/privacidad` lo dice en «Menores».

**Franja de edad hacia Gemini (decisión de Jorge del 21-nov-2026, en vigor el 8-dic-2026).** Sin la edad, las ideas para la ficha de un bebé o un niño salían de adulto. Medido ese día con una ficha «Leo» sin gustos y su primer cumpleaños: sin franja, una cata de cervezas, una cartera de piel y unos auriculares con cancelación de ruido; con «de 1 a 2 años», un triángulo Pikler, bloques grandes y libros sensoriales. Se manda lo mínimo que lo arregla: una franja, solo de menores y solo si el usuario apuntó el año (§4.1). La base es la misma que la del resto de la ficha, ponderada a favor del menor: la franja sirve para que lo que se le regale sea adecuado y seguro para su edad. No cambia a quién va dirigido PickPal: el menor no tiene cuenta ni entra, y la relectura del 12-oct-2026 de los términos de la Gemini API (§4.1) no dice nada de datos sobre menores que no usan el servicio. Es un dato nuevo hacia un encargado, así que es un cambio sustancial (§11): aviso `2026-12-franja-edad`.

Hasta el 27-sep-2026 el mínimo era 14 (RGPD art. 8 + LOPDGDD art. 7). Se subió porque los términos de la Gemini API prohíben usarla en apps dirigidas a menores de 18 o que probablemente usen (§4.1), y eso no lo arregla el consentimiento de los tutores.

---

## 11. Cambios en esta política

Publicaremos cualquier cambio sustancial en esta misma página y notificaremos por email a los usuarios registrados con al menos 15 días de antelación.

**Cómo se cumple (desde el 12-oct-2026):** `convex/policyNotice.ts`. Es una `internalAction`, así que solo se lanza a mano con `npx convex run`; nada la expone al navegador.

- **Qué es un cambio sustancial** lo decide quien mantiene PickPal; como regla, lo es un dato nuevo, un proveedor nuevo, una finalidad nueva o quién puede ver qué. Cada uno se escribe como un aviso en `NOTICES` (uno por cambio: se añade otro, no se edita uno ya enviado) con sus frases, que han de entenderse sin haber leído la política. Hoy `NOTICES` tiene uno: `2026-12-franja-edad` (la franja de edad de los menores hacia Gemini, §10), publicado en `/privacidad` y `/terminos` el 21-nov-2026 con entrada en vigor el 8-dic-2026. El código no envía la franja antes del 8-dic (`AGE_BAND_FROM`).
- **La antelación la guarda el código:** `assertEffectiveDate` rechaza una fecha de entrada en vigor que no llegue a 15 días desde ahora (medida a las 00:00 UTC de ese día), con `dryRun: false` o sin él.
- **Orden:** (1) publicar el texto en `/privacidad` y en este documento con la fecha de entrada en vigor; (2) `npx convex run --prod policyNotice:send '{"noticeId":"<id>","effectiveDate":"AAAA-MM-DD"}'` — por defecto solo cuenta (`users`, `withoutEmail`, `remaining`) y no manda nada; (3) con la cuenta revisada, el mismo comando con `"dryRun":false`, que manda hasta 50 por lanzamiento (`"max"`, tope 200) a un ritmo de uno cada 0,6 s; (4) repetirlo hasta que `remaining` sea 0. Un fallo de Resend no apunta el envío y se reintenta en el siguiente lanzamiento.
- **Sin repetir:** cada envío correcto añade el identificador a `userSettings.policyNoticesSent`, que se borra con la cuenta y sale en la exportación como el resto de los ajustes.
- **A quién llega:** a cada fila de `userSettings` con email, que se sella cada vez que alguien entra en la app. **Quien no tiene email guardado no puede recibirlo** (se cuenta en `withoutEmail`): una cuenta que nunca entró desde que existe ese sellado no está en la cifra. No depende del interruptor de recordatorios de Ajustes: ese es el consentimiento para los avisos de fechas; este correo es información que la propia política promete (base: cumplir esa promesa y el deber de informar, RGPD arts. 12–14), y el pie del correo lo dice.
- **En la página desde el 20-nov-2026:** `/privacidad` tiene el apartado «Cambios en esta política» con la misma promesa: un cambio importante (dato nuevo, proveedor nuevo, finalidad nueva o quién puede ver qué) se publica en la página y se avisa al correo de la cuenta con al menos 15 días de antelación; los retoques que no cambian nada de eso solo mueven la fecha de «Última actualización». Una cuenta que no ha entrado nunca en la app no tiene fila en `userSettings` y no lo recibiría, pero tampoco tiene datos a los que el cambio pueda afectar.
- **Avisos retirados (20-nov-2026):** `2026-10-mi-lista` («Mi lista» con fotos, cumpleaños y nota, listas para otra persona, bloqueos y el matiz de Gemini) y `2026-10-ideas-propias` (ideas apuntadas a mano con foto) no se llegaron a enviar. Sus cambios se publicaron en `/privacidad` el 12 y el 14-oct-2026, cuando la página aún no prometía el aviso previo, y un correo que anunciara una entrada en vigor futura habría sido falso. Se quitaron de `NOTICES` y sus identificadores no se reutilizan.
