# Notificaciones por correo

Documento vivo. Captura cómo funciona el envío automático de emails de recordatorio de fechas importantes y todas sus implicaciones operativas. Cuando una decisión cambie, se actualiza este archivo en el mismo commit que toca el código.

---

## Qué hace

Un cron diario de Convex revisa los `userSettings` de todos los usuarios. Para cada usuario que tenga las notificaciones por correo activadas, busca las `importantDates` de sus fichas y de las que le han compartido cuya próxima ocurrencia coincida con **alguna** de las antelaciones marcadas por el usuario (`emailNotifyDaysBefore`, array — opciones: 0 / 2 / 7 / 14 días) y le envía **un único email agrupado** con esos eventos. Cada disparo concreto se identifica por destinatario y `(importantDateId, occurrenceYear, leadDays)` y se registra en una tabla aparte para no duplicar.

La activación y la antelación son configurables desde `/settings`.

---

## Modelo mental

| Concepto | Significado |
|---|---|
| `userSettings.notifyDaysBefore` | **Ventana visual** de la app (campanita y dashboard). "Muéstrame todo lo que ocurra en los próximos 30 días". |
| `userSettings.emailNotifyDaysBefore` | **Gatillos** del email (array). "Avísame cuando falten 14, 7, 2 días o el mismo día". Opciones permitidas: `[0, 2, 7, 14]`. Default `[14]`. Cada antelación marcada produce un email independiente cuando se alcanza. |
| `userSettings.emailNotificationsEnabled` | Toggle on/off. **Desactivado por defecto** — opt-in explícito (ver "Defaults para nuevos usuarios"). |
| `userSettings.email` | Copia local del email del usuario (vino del JWT de Clerk al guardar ajustes). El cron lo lee de aquí, sin volver a pedírselo a Clerk. |
| `emailNotifications` (tabla) | Registro de envíos para deduplicar. Una fila = un aviso enviado a un destinatario: una ocurrencia con una antelación. |

**Por qué dos campos de "días"** y no uno solo: la ventana de la campanita es ancha por diseño (muestra muchos eventos por adelantado, scroll cómodo). El email es push y solo dispara una vez por evento. Si compartieran valor, un usuario con `notifyDaysBefore = 60` recibiría correos 60 días antes, lo cual es ruido.

---

## Flujo end-to-end

```
[cron diario 08:00 UTC]
        │
        ▼
internal.emails.runDailyEmailNotifications  (action)
        │
        ├─► internal.notifications.notificationTargetsPage  (query, por páginas de 200)
        │     └─ userSettings con emailNotificationsEnabled=true, su email y antelaciones
        │
        ├─► internal.notifications.findEventsForUser  (query, una por usuario)
        │     ├─ toma sus fichas y las compartidas (peopleWithAccess)
        │     ├─ calcula daysUntil de cada importantDate
        │     ├─ filtra eventos cuyo daysUntil ∈ emailNotifyDaysBefore
        │     └─ descarta los ya presentes en emailNotifications(user, date, year, lead)
        │
        ├─► internal.emails.sendBatchedReminderEmail  (action, una por usuario)
        │     └─ POST https://api.resend.com/emails
        │
        └─► internal.notifications.markEmailsSent  (mutation, si el envío OK)
              └─ inserta filas en emailNotifications
```

**Una consulta por usuario (4-nov-2026).** Hasta esa fecha todo el cálculo iba en una sola query para todos los usuarios, y Convex pone un tope de lecturas por consulta: con unos 300 usuarios con avisos y una docena de fichas cada uno se pasaba, la query fallaba entera y no salía ningún correo, ningún día. Ahora la lista de destinatarios va por páginas y lo de cada uno en su propia query (`forEachUserToNotify`), así que el tope es por usuario. Si la de uno falla, se apunta en el log y se sigue con los demás. Test en `convex/notifications.test.ts` («con muchos usuarios»), con un tope bajo que hace de producción.

Si el envío a un usuario falla (Resend devuelve 4xx/5xx, red caída, etc.), el orquestador **no** marca ese envío como hecho y continúa con el siguiente usuario. Como la ocurrencia sigue sin estar marcada, el cron del día siguiente lo vuelve a intentar — pero ese día ya `daysUntil` no coincidirá con esa antelación concreta y el filtro no matcheará, así que se pierde ese aviso (los demás disparos de la misma fecha siguen funcionando). Asumido conscientemente: simplificar > reintentar (una recuperación robusta requeriría una tabla de "pendientes").

---

## Lo nuevo en las listas que te comparten (8-dic-2026)

Si alguien te comparte su lista y apunta cosas nuevas, te llega como mucho un aviso al día: «Marta ha apuntado 3 cosas nuevas en su lista». Va con el mismo cron que los recordatorios ([`convex/listUpdates.ts`](../convex/listUpdates.ts)).

- **Quién lo recibe:**
  - quien tiene encendidos los correos de Ajustes y además el interruptor «Cuando alguien apunta algo en su lista» (`userSettings.listUpdatesEmail`; sin valor cuenta como encendido);
  - no las listas ocultas porque bloqueaste a su dueño;
  - no tu propia lista.
- **Qué cuenta como nuevo:**
  - lo apuntado después de `listShares.notifiedUpTo`;
  - si ese campo aún no existe, lo apuntado después de concederse el acceso;
  - y siempre que siga en la lista cuando sale el correo.
  - Tras enviarlo, `markListUpdatesSent` mueve la marca hasta lo contado.
- **Solo la cifra**, nunca los títulos, como las demás cifras de las listas en el correo. Una lista que alguien lleva para otra persona dice «en una lista que lleva», sin decir para quién.
- **Un solo correo al día:**
  - si ese día sale un recordatorio, las líneas van al final de él, separadas;
  - si no, sale un correo propio (`buildListUpdatesEmail`), con un botón a la lista cuando es una sola;
  - los dos llevan texto plano y la baja con un clic.
- **El enlace** lleva a la lista dentro de la ficha a la que la asociaste. Si no la asociaste a ninguna, lleva a «Seres queridos».

Tests en [`convex/listUpdates.test.ts`](../convex/listUpdates.test.ts).

## Regalos a medias (21-dic-2026)

Cuando regalas algo con más gente («Me apunto»), te llega una notificación al móvil si otra persona cambia algo. Solo al móvil, sin correo: es algo del momento y un correo por cada cambio sería demasiado. Código en `convex/giftPush.ts`.

| Qué pasa | Texto (título: «Regalo para Marta») |
|---|---|
| Se apunta | «Ana se ha apuntado · Entre 2» |
| Lo compra | «Ana ya lo ha comprado» |
| Dice que aún no | «Ana dice que aún no está comprado» |
| Se quita, deja la ficha o cierra la cuenta | «Ana ya no participa · Lo regalas tú» («· Entre 2» si quedáis más, «· Falta comprarlo» si lo había comprado) |

- **A quién:** a los demás que regalan esa idea y conservan la ficha. Nunca a quien lo hace ni al resto de la ficha. Quien regala algo a solas no recibe nada.
- **Nunca dice qué regalo es.** Al tocarla se abre la ficha en esa ocasión.
- **Dos minutos de espera** (`GIFT_PUSH_DELAY_MS`). Al enviarla se comprueba que siga siendo verdad, así que un toque por error que se deshace enseguida no avisa a nadie.
- **Interruptor** «Regalos a medias» en Ajustes → Avisos (`userSettings.giftUpdates`; sin valor, encendido).
- **Tope:** 30 avisos al día por persona que los provoca (`gift_push`). Al llegar, la acción funciona igual y deja de avisar.
- Quien cierra la cuenta sale como «Alguien»: su nombre no se guarda en lo programado.

## Avisos en el móvil (8-dic-2026)

Web Push con claves VAPID, sin servicios de terceros más allá del de cada navegador.

- **Ajustes → Avisos** (rehecho el 8-dic-2026 y el 12-dic-2026): «¿De qué?» (`dateReminders` «Cumpleaños y fechas», con las antelaciones debajo, `listUpdatesEmail` «Listas compartidas» y, desde el 21-dic-2026, `giftUpdates` «Regalos a medias», solo por el móvil) y «¿Por dónde?», dos tarjetas (`src/components/layout/ChannelTiles.tsx`): «Este móvil» (`PushChannelTile`, por navegador; apagada con el motivo si el navegador no puede) y «Correo». Lo que se elige en «¿De qué?» llega por todas las vías encendidas; si no hay ninguna, Ajustes lo dice.
- `pushSubscriptions` guarda endpoint + claves por usuario (tope 10; se va la más antigua). Un endpoint que pasa a otra cuenta se reasigna.
- El cron diario incluye a quien tenga correo encendido **o** algún móvil suscrito (`notificationTargetsPage`). Manda un solo aviso por persona y día (`convex/pushMessage.ts`); si llega a algún móvil o sale el correo, la fecha queda marcada.
- El botón «Probar» que había junto al interruptor se quitó el 12-dic-2026 (`push.requestTest` y `pushSend.sendTestPush` ya no existen): sobraba.
- **Activar falla en el navegador, no en Convex.** El permiso, el service worker y la suscripción al servicio de push ocurren en el navegador; si algo de eso falla, `push.subscribe` no llega a llamarse y el log de Convex no ve nada. Por eso, desde el 12-dic-2026, `PushChannelTile` manda el fallo a `push.reportSubscribeFailure`, que solo escribe una línea `[push] No se pudo activar (paso) en Navegador · Sistema: error` en el log (paso: `register`, `subscribe`, `keys` o `save`; sin quién, sin versión ni user agent; 20 al día, `push_failure_log`). Buscarla con `npx convex logs --prod --history 10000 | grep "No se pudo activar"`. Cerrar la pregunta de permiso no es un fallo y no se registra; «Bloquear» tampoco, pero avisa de que se cambia en los ajustes.
- Ajustes registra `public/sw.js` al abrirse y la activación espera a `serviceWorker.ready` aunque ya estuviera registrado: `pushManager.subscribe` falla con un worker que aún se instala. Si había una suscripción vieja (otra clave VAPID, caducada) y la nueva falla, se da de baja y se reintenta una vez.
- **Brave** trae el push apagado: `subscribe` da `AbortError: Registration failed - push service error` hasta activar «Usar los servicios de Google para la mensajería push» en Privacidad. El toast lo dice.
- **Chrome en Android con el mismo `push service error`** (12-dic-2026, un Xiaomi con HyperOS, con el permiso ya concedido tras negarlo la primera vez): Chrome no logra registrarse en el servicio de avisos de Google. Es del móvil, no de PickPal: suele ser el ahorro de batería o el inicio automático frenando a Servicios de Google Play o a Chrome, o una VPN, un bloqueador o un DNS privado que corta el servicio de Google. El toast pide quitar el ahorro de batería (`failureMessage` en `src/lib/push.ts`). Si no basta: actualizar Chrome y Google Play, reiniciar, y en Chrome «Borrar y restablecer» el sitio y reinstalar la app.
- Lo nuevo en las listas va también al móvil, en el mismo aviso del día que las fechas. Se da por enviado si sale el correo o llega a algún móvil.
- 404/410 del servicio de push → se borra la suscripción. TTL de un día.
- `public/sw.js` solo maneja `push` y `notificationclick` (abre rutas propias, nunca otro dominio). Sin caché offline.
- iOS solo recibe push con la app instalada en la pantalla de inicio; si el navegador no lo soporta, el interruptor no aparece.

## Fichas compartidas (16-oct-2026)

Quien tiene una ficha compartida como invitado (`personShares`) recibe los avisos de sus fechas igual que los de sus propias fichas: con su interruptor, sus antelaciones y en el mismo correo del día. La dueña sigue recibiendo los suyos con sus ajustes, y lo que haga uno no cambia lo que recibe el otro. Hasta esta fecha el invitado veía esas fechas en la agenda y en la campana, pero nunca le llegaban por correo.

- **De qué fichas avisa:** `findEventsForUser` pide a `personShares.peopleWithAccess` las fichas de cada destinatario: las suyas (`people.by_user`) y las compartidas (`personShares.by_user`), cada una comprobada con `personHasAccess`, el mismo punto único que usa la app. Una fila de `personShares` que apunte a una ficha borrada no cuenta, y ninguna ficha entra dos veces.
- **Dedupe por destinatario:** antes era global, por `(importantDateId, occurrenceYear, leadDays)`; con dos destinatarios para la misma fecha, el aviso de la dueña habría tapado el del invitado. Ahora el índice es `by_user_date_year_lead`, con `clerkUserId` delante, y la búsqueda usa `first()` en vez de `unique()` para que una fila repetida no tumbe el cron de todos. `markEmailsSent` siempre ha guardado `clerkUserId`, así que las filas anteriores sirven sin migración.
- **Cómo deja de recibirlos:** apagando su interruptor, silenciando esa ficha (ver «Silenciar a una persona») o desligándose de ella (`personShares.leave`). Sin su fila en `personShares`, la ficha deja de entrar en su correo.
- **El correo es el mismo:** no dice quién creó la ficha ni que es compartida. El botón de un solo evento lleva a `/seres-queridos/{personId}/gifts`, que el invitado puede abrir porque tiene acceso.
- **Las cifras de «Mi lista»** cuentan solo las listas que guardó en esa ficha quien recibe el correo, nunca las que asoció la dueña: compartir una ficha no da acceso a sus listas ([`security.md`](security.md) §2).

Tests en [`convex/notifications.test.ts`](../convex/notifications.test.ts): quién lo recibe, con qué antelaciones, que va en un solo correo junto a las fichas propias y que el aviso de la dueña no tapa el del invitado.

---

## Silenciar a una persona (1-ene-2027)

Al ocultar una ficha de «Seres queridos» se puede elegir silenciar también sus avisos (`hiddenPeople.muted`, [`convex/hiddenPeople.ts`](../convex/hiddenPeople.ts)). Ocultarla sin silenciar no cambia ningún aviso. Es de cada usuario: que un invitado la silencie no toca los de la dueña.

Con la ficha silenciada no sale nada sobre esa persona:

| Aviso | Dónde se mira |
|---|---|
| Recordatorios de sus fechas, correo y móvil | `notifications.findEventsForUser` |
| Novedades de la lista guardada en su ficha, correo y móvil | `listUpdates.listUpdatesFor` |
| Regalos a medias, móvil | `giftPush.messagesFor`, al enviar |
| «¿Qué le regalaste?» y «Ya ha nacido», encima de la lista | `giftAsks.pending`, `birthOffers.pending` |
| «… te ha compartido la ficha de …», encima de la lista | `personShares.incoming` |

- **Al volver a mostrarla o activar sus avisos** vuelve todo desde ese momento. Un recordatorio cuyo día ya pasó no se recupera. Lo nuevo en su lista sí: no se dio por avisado, así que sale en el siguiente correo, como al encender de nuevo «Listas compartidas».
- **Al borrar la ficha silenciada o desligarse de ella**, lo que se apuntó en su lista mientras estaba callada se da por avisado (`deleteHiddenForPerson`, `deleteHiddenForLeave`). La lista sigue compartida y avisa de lo que se apunte desde entonces.
- **Una lista que no está guardada en ninguna ficha** sigue avisando: no se sabe de quién es.

Tests en [`convex/hiddenPeople.test.ts`](../convex/hiddenPeople.test.ts).

## Defaults para nuevos usuarios

Al entrar por primera vez a la app (cualquier ruta autenticada), el componente `UserInitializer` llama a `settings.ensureDefaults`. Esta mutación crea la fila de `userSettings` si no existe, con:

| Campo | Valor por defecto | Condición |
|---|---|---|
| `emailNotificationsEnabled` | `false` | Siempre. Opt-in: el usuario lo activa en `/settings`. |
| `emailNotifyDaysBefore` | `[14]` | Siempre. Array — el usuario puede marcar varias antelaciones (0/2/7/14) en `/settings`. |
| `notifyDaysBefore` | `30` | Siempre (ventana visual de campanita) |
| `email` | Del JWT de Clerk | Si está disponible |

`ensureDefaults` es idempotente: si la fila ya existe, no hace nada. Los usuarios que ya han guardado ajustes manualmente no se ven afectados.

### Por qué el toggle nace apagado (opt-in)

Hasta julio de 2026 el default era `true` (activado si Clerk daba email). Era un **opt-out**: quien nunca pasaba por `/settings` recibía correos sin haberlos pedido, mientras `/privacidad` prometía que los avisos solo salen "si activas las notificaciones" y `docs/privacy.md` §3 declaraba **consentimiento** (RGPD art. 6.1.a) como base legal. Tres piezas que no podían ser ciertas a la vez.

La constante es `DEFAULT_EMAIL_NOTIFICATIONS_ENABLED` en [`convex/settings.ts`](../convex/settings.ts). **No volver a `true`** sin cambiar antes la base legal declarada y las dos páginas legales: el default es la diferencia entre tener consentimiento y no tenerlo.

Los usuarios creados con el default viejo se corrigieron con `migrations:resetEmailNotificationsToOptIn` ([`convex/migrations.ts`](../convex/migrations.ts)), que pone el flag en `false` en todos los docs que lo tuvieran en `true`. No se puede distinguir "activado por el default" de "activado a mano" (no guardamos esa señal), así que resetea a todos: volver a pedir el opt-in es recuperable, seguir enviando sin consentimiento no. Correr **una sola vez** — repetirla después de que alguien reactive sus avisos se los volvería a apagar.

---

## Archivos

| Archivo | Rol |
|---|---|
| [`convex/schema.ts`](../convex/schema.ts) | Campos nuevos en `userSettings` y tabla `emailNotifications` con sus índices. |
| [`convex/settings.ts`](../convex/settings.ts) | `getMine` devuelve los nuevos campos + email del JWT. `setMine` valida y los persiste. `ensureDefaults` inicializa la fila al primer acceso. Si se activa el toggle sin email en JWT, lanza error. |
| [`src/components/layout/UserInitializer.tsx`](../src/components/layout/UserInitializer.tsx) | Componente cliente (renderizado en el app layout). Llama a `ensureDefaults` al montar, una vez por sesión autenticada. |
| [`convex/notifications.ts`](../convex/notifications.ts) | Cálculo de próxima ocurrencia (recurrente / no recurrente), matching contra antelación, dedup por destinatario vs. `emailNotifications`. Exporta el tipo `EventToNotify` (incluye `personId` para el CTA y `personAvatarUrl` para el avatar en la tarjeta). |
| [`convex/personShares.ts`](../convex/personShares.ts) | `peopleWithAccess`: las fichas de un usuario y las que le han compartido, cada una por `personHasAccess`. El cron la usa para saber de qué fichas avisar a cada destinatario. |
| [`convex/emails.ts`](../convex/emails.ts) | Llama a Resend (vía `fetch`, sin SDK) y orquesta el cron diario. Construye HTML inline en español con diseño visual propio (ver sección "Plantilla de email"). |
| [`convex/unsubscribe.ts`](../convex/unsubscribe.ts) | Firma HMAC del enlace de baja (`unsubscribeUrl`, `isValidUnsubscribeRequest`) y `disableEmailReminders`, que apaga los recordatorios. |
| [`convex/http.ts`](../convex/http.ts) | `GET /baja` (página con un botón, no cambia nada) y `POST /baja` (la baja), en el dominio `.convex.site` del deployment. |
| [`convex/crons.ts`](../convex/crons.ts) | `crons.cron("0 8 * * *", ...)` — diario a las 08:00 UTC. |
| [`src/app/(app)/settings/page.tsx`](../src/app/%28app%29/settings/page.tsx) | UI: toggle + grid de checkboxes con las antelaciones (0/2/7/14) + email destino visible. |

---

## Plantilla de email

El HTML se genera en `convex/emails.ts` (`buildHtml()`). No usa React Email ni ninguna librería externa — es una cadena de template literal con tabla HTML para compatibilidad con clientes de correo.

### Estructura visual

La plantilla es **oscura por diseño** (verde profundo + coral), en los dos modos del cliente — el email no tiene tema claro.

```
┌─────────────────────────────────────────┐
│  Página #141e17                         │
│  Header #2D4033                         │
│  [logo 36px] PickPal (#FBF7EE)          │
│              "Recordatorio de ocasión"  │
├─────────────────────────────────────────┤
│  Body #1E2D24                           │
│  "Tienes una ocasión próxima:" (#a8c0a0)│
│  ┌─ card por evento (#2D4033) ───────┐  │
│  │  [avatar 44px]  Nombre (#FBF7EE)  │  │
│  │                 Etiqueta · dd/mm  │  │
│  │                 "en X días" coral │  │
│  │                 [N cosas en su    │  │
│  │                  lista…] (enlace) │  │
│  └───────────────────────────────────┘  │
│  [ 🎁 Ideas para {nombre} ] (#F1704B)   │
├─────────────────────────────────────────┤
│  Footer #1E2D24 · opt-out (#5a7a5e)     │
└─────────────────────────────────────────┘
```

### Paleta

Hex fijos porque los clientes de correo no soportan CSS variables ni `oklch`. Es una paleta **propia del email** (verdes oscuros + el coral del logo), no una traducción 1:1 de los tokens de la app — contrastada con el código el 28-ago-2026.

| Hex | Uso |
|---|---|
| `#141e17` | Fondo de página |
| `#1E2D24` | Fondo de body y footer |
| `#2D4033` | Header y cards |
| `#3D5040` | Borde del avatar y fondo del círculo de inicial |
| `#FBF7EE` | Texto principal (nombre, wordmark) |
| `#a8c0a0` | Texto secundario (intro, etiqueta · fecha, subtítulo) |
| `#F1704B` | Countdown "en X días" y fondo del CTA (el coral del logo) |
| `#5a7a5e` | Footer y su enlace |

### Logo en cabecera

`logo-mark-email.png` servido desde `APP_BASE_URL` (Next.js public folder). Se renderiza a 36 × 36 px como `background-image` de un `<div role="img">` — no como `<img>`, ver «Modo oscuro» abajo. Los clientes que bloqueen imágenes remotas muestran solo el texto "PickPal".

### Avatar de la persona

Cada tarjeta incluye el avatar circular de la persona (44 × 44 px):
- Si `personAvatarUrl` está disponible: `<div role="img">` con la foto como `background-image`, `border-radius:50%` y borde de 2 px `#3D5040`.
- Si no hay URL: tabla de 44 × 44 con fondo `#3D5040` y la inicial del nombre en `#FBF7EE` centrada.

El campo `personAvatarUrl` se propaga desde `person.avatarUrl` en `convex/notifications.ts` (`findEventsForUser`) y se declara como `v.optional(v.string())` en el validator de `sendBatchedReminderEmail`.

### Línea de «Mi lista» (10-oct-2026)

Si el destinatario guardó en la ficha de esa persona la lista que ella le compartió, la tarjeta añade debajo de la cuenta atrás «{nombre} tiene N cosas en su lista que nadie ha marcado todavía» (en singular con N = 1), enlazada a `/seres-queridos/{personId}#lista`, en `#FBF7EE` y subrayada a 12 px. Solo la cifra, nunca títulos: el correo pasa por Resend (decisión 18 de [`encargo-lista.md`](encargo-lista.md)). La cuenta la hace `lists.countUnclaimedForReader` dentro de `findEventsNeedingEmail`, solo para los eventos que van a enviarse, y viaja en `listUnclaimed`, opcional y ausente si es 0. El HTML lo pinta `listLineHtml`, con sus tests en `convex/emails.test.ts`. Desde el 16-oct-2026 el invitado de una ficha también recibe el aviso (ver «Fichas compartidas»), y su línea cuenta solo las listas que ese invitado guardó en esa ficha.

**Segunda línea (12-oct-2026):** si quien recibe el correo marcó cosas de esa lista con «Lo regalo yo» y le faltan por comprar, debajo va «Te quedan N cosas de su lista por comprar» («Te queda 1 cosa…» con N = 1), con el mismo enlace. Desde el 21-dic-2026 cuenta solo lo marcado **sin ocasión**: lo que es para esa ocasión va en «Cómo va el regalo», y con regalo elegido tampoco sale la línea de lo que nadie ha marcado. Antes contaba todo lo marcado («Tienes N cosas de su lista marcadas para regalarle»); con todo comprado, no sale. La cifra sale de `lists.ownMarksOnPerson` y viaja en `listMine`, también opcional y ausente si es 0. `listLineHtml` pinta las dos líneas por separado y devuelve vacío si ninguna llega. Las dos cifras cuentan también las listas que alguien lleva para otra persona sin cuenta, si quien recibe el correo las guardó en esa ficha. **Quien lleva la lista también las recibe** (12-oct-2026): si asoció una lista a cargo a una ficha suya (`managedLists.personId`), su recordatorio de esa ficha suma `lists.countUnclaimedForManager` (cosas sin ninguna marca) y lo que marcó ella misma a las cifras de lector. Quien lleva la lista no sale en `listShares`, por eso se cuenta aparte. Las marcas de los lectores no cuentan como suyas.


### Aviso de lista compartida (10-oct-2026)

Un correo distinto del recordatorio, que no pasa por el cron. Cuando alguien concede acceso a su lista (`lists.invite` o `lists.shareBack`), `grantAccess` programa `internal.emails.sendListInviteEmail` con `ctx.scheduler.runAfter(0, …)`: sale solo si la transacción que concede el acceso se confirma.

- **Plantilla:** la misma carcasa oscura que el recordatorio (`emailShell`), con el subtítulo «Lista compartida». Lleva una tarjeta con «{nombre} te ha compartido su lista», el email del dueño debajo (el nombre lo pone cada uno en Clerk; el email está verificado), una frase que explica para qué sirve y el botón «Ver su lista» a `/seres-queridos`, donde está la tarjeta para guardarla. No lleva nada de la lista. La construye `buildListInviteEmail`, con tests en `convex/lists.test.ts`.
- **Variante de lista a cargo (12-oct-2026):** cuando la lista la lleva alguien para otra persona sin cuenta (`managedLists`), el título pasa a «{nombre} te ha compartido una lista en PickPal», el asunto a «{nombre} te ha compartido una lista en PickPal» (sin el «PickPal ·» delante), el botón a «Ver la lista» y la explicación a «Entra para ver de quién es y guardarla en su ficha. Podrás marcar lo que vas a regalar, para que nadie regale lo mismo dos veces.». El pie dice «una lista» en lugar de «su lista».
- **Destinatario:** `userSettings.email` del lector, que se sella cada vez que entra en la app. Si no hay, no se intenta.
- **Sin interruptor:** no depende de `emailNotificationsEnabled`. Ese interruptor es el consentimiento para los recordatorios de fechas propias; este correo es parte del servicio de listas (ver `privacy.md` §2.6).
- **Tope:** uno cada 30 días por pareja de dueño y lector, en la tabla `listInviteEmails`. Volver a invitar a quien ya tiene acceso no manda nada. El plazo se apunta al programar: si Resend falla, el error queda en los logs de Convex (`[emails] Falló el aviso de lista compartida`) y no se reintenta.

### Modo oscuro en clientes de correo (resuelto 28-ago-2026)

Gmail en móvil "ayuda" invirtiendo los colores de los emails cuando el sistema está en oscuro, y **aplica filtros a los `<img>` ignorando `filter:none` y el meta `color-scheme`**. Como esta plantilla ya es oscura, la inversión la destrozaba: logo, icono de regalo y avatar salían alterados.

La defensa aplicada, de más a menos peso:
1. **Toda imagen va como `background-image`** de un `<div>`/`<span>` (logo, icono del CTA, avatar) — los filtros de Gmail atacan elementos `<img>`, no fondos.
2. `<meta name="color-scheme" content="light">` + `supported-color-schemes` para que los clientes que sí lo respetan no re-tematicen.

**Verificado el 28-ago-2026** con `emails:sendTestEmail` en la app de Gmail en móvil con el modo oscuro del sistema activo: logo, icono y avatar intactos. Si algún cliente vuelve a distorsionar, el siguiente escalón es servir las imágenes con el fondo oscuro horneado en el propio PNG.

### Cómo va el regalo (21-dic-2026)

El correo y la notificación del móvil dicen cómo vas con el regalo de **esa ocasión**, sin decir nunca cuál es ni con quién lo haces: la notificación se ve en la pantalla bloqueada y el correo pasa por Resend.

| Cómo va | Texto | Botón y enlace |
|---|---|---|
| Sin elegir | En el móvil, «Toca para ver ideas»; en el correo, nada | «Ideas para {nombre}», a las ideas |
| Falta comprar | «Te falta comprar el regalo» («… comprar 2 regalos») | «Ver el regalo», a la ficha en esa ocasión |
| Comprado | «Ya tienes el regalo» | «Ver su ficha», solo con borde |

- **No se dice «aún no has elegido regalo»**: sale también en fechas en las que no pensabas regalar nada y suena a reproche (decisión de Jorge).
- **Con todo comprado el aviso sale igual**: también sirve para acordarse de felicitar.
- La cifra es `giftsToBuy` (`giftsOnPerson` en `convex/notifications.ts`): 0, ya los tienes; ausente, no has elegido ninguno. Cuenta lo tuyo de sus listas y de las ideas de la ficha («Lo regalo yo» y «Me apunto»). Una idea a medias está comprada en cuanto la compra cualquiera de los que la regaláis. El tiempo juntos no se compra.
- Con varias fechas, cada tarjeta lleva su línea y la notificación suma: «Marta y Luis. Te falta comprar 1 regalo».
- El asunto del correo no cambia. Los textos y los enlaces salen de `convex/pushMessage.ts`, para el correo y para el móvil.

### Botón CTA

- **1 evento** → según cómo va el regalo (tabla de arriba); sin elegir, `🎁 Ideas para {personName}` → `…/seres-queridos/{personId}/gifts?occasion={label}`
- **N eventos** → `🎁 Ver próximas ocasiones` → `…/seres-queridos`

`white-space:nowrap` garantiza que el botón nunca parte en dos líneas en móvil.

La URL base está hardcodeada como constante `APP_BASE_URL = "https://pickpal.jorgemolinafuster.com"` en `emails.ts`. Si el dominio cambia, actualizar ahí. Alimenta tanto los links (CTA y footer) como las imágenes del email (logo e icono de regalo, servidos desde `/public`), así que un valor obsoleto rompe las dos cosas a la vez.

### Sender avatar (foto de perfil del emisor)

El avatar que aparece junto al remitente en clientes como Gmail **no** lo controla el HTML del email — lo decide el cliente (Gravatar, sus propios índices, o BIMI). Para configurarlo en Gmail es necesario verificar dominio en Resend y publicar un registro DNS BIMI con un logo SVG. Fuera del alcance actual.

### Footer

> Si no quieres seguir recibiendo estos recordatorios, desactívalos en tus [ajustes](https://pickpal.jorgemolinafuster.com/settings) de PickPal o date de baja con un clic.

"ajustes" enlaza a `/settings`. Texto en minúsculas deliberadamente — registro conversacional. «date de baja con un clic» lleva al enlace de baja (ver abajo) y solo sale si `EMAIL_UNSUBSCRIBE_SECRET` está configurada.

### Texto plano y baja con un clic (8-dic-2026)

Los correos llegaban a **Promociones** en Gmail. Dos cambios que cuentan para la clasificación, sin garantía: Gmail decide sobre todo por el contenido y por cómo trata cada destinatario los correos.

- **Todos los correos llevan versión en texto** (`text` en la llamada a Resend), escrita a mano junto a su HTML: `buildReminderText`, el `text` de `buildListInviteEmail` y el de `buildPolicyNoticeEmail`. `sendEmail` la exige.
- **Los recordatorios llevan `List-Unsubscribe` y `List-Unsubscribe-Post: List-Unsubscribe=One-Click`** (RFC 8058), que Gmail usa para su botón «Anular suscripción». El aviso de lista compartida y el de privacidad no: no son una suscripción.

El enlace es `https://<deployment>.convex.site/baja?u=<clerkUserId>&t=<firma>`. La firma es HMAC-SHA256 con `EMAIL_UNSUBSCRIBE_SECRET`. Abrirlo (GET) solo enseña un botón, porque los antivirus y las vistas previas abren los enlaces solos; la baja es el POST, que hace el botón o Gmail directamente. Apaga `emailNotificationsEnabled`, lo mismo que el interruptor de Ajustes, y se vuelve a encender desde ahí. Sin la clave, el correo sale sin cabeceras ni enlace de baja.

---

## Cálculo de próxima ocurrencia

Misma lógica que `importantDates.getUpcoming`, replicada en [`convex/notifications.ts`](../convex/notifications.ts):

- **No recurrente** (`recurring === false`): si tiene `year` y aún no ha pasado, `daysUntil` desde hoy. Si no hay `year` o ya pasó → la fecha no entra al cálculo.
- **Recurrente** (default): se prueba con el aniversario de este año. Si ya pasó, salta al del año siguiente. `occurrenceYear` es el año real de la ocurrencia (clave para deduplicar).

El cálculo se hace **siempre en UTC** (`Date.UTC(...)`) para que el cron, que corre en horario UTC, no se desfase por DST.

---

## Variables de entorno

Viven en el **deployment de Convex**, no en Next.js, porque solo las consume el backend.

```bash
npx convex env set RESEND_API_KEY re_xxxxxxxxxxxxx
npx convex env set EMAIL_FROM "PickPal <hola@pickpal.jorgemolinafuster.com>"   # opcional
```

Para el deployment de producción se añade `--prod` a cada comando. En PowerShell las comillas del valor de `EMAIL_FROM` son obligatorias: sin ellas, `<` y `>` se interpretan como redirección.

| Variable | Obligatoria | Default | Notas |
|---|---|---|---|
| `RESEND_API_KEY` | **sí** | — | API key de Resend. Sin ella, `sendBatchedReminderEmail` lanza error. |
| `EMAIL_UNSUBSCRIBE_SECRET` | no | — | Clave de la firma del enlace de baja (32 bytes aleatorios, distinta en dev y prod). Sin ella, los recordatorios salen sin baja con un clic. Cambiarla invalida los enlaces de los correos ya enviados. |
| `EMAIL_FROM` | no | `PickPal <hola@pickpal.jorgemolinafuster.com>` | Remitente, en formato `Nombre <dirección>`. El dominio debe estar verificado en Resend; la parte local no necesita buzón real. |

**Las respuestas van a otro sitio.** El subdominio del remitente es un CNAME a Vercel y no puede recibir correo, así que quien contestaba a un aviso escribía a un buzón que no existe. Desde el 27-sep-2026, `sendViaResend` manda `reply_to: pickpal@jorgemolinafuster.com`, la misma dirección de contacto que publican `/privacidad` y `/terminos`. Es una constante (`REPLY_TO` en `convex/emails.ts`), no una variable de entorno: es la vía para ejercer derechos RGPD y no debe poder divergir entre entornos.

### Dominio de envío

El dominio verificado en Resend es **`pickpal.jorgemolinafuster.com`**, el mismo que sirve la app (`APP_BASE_URL` en [`convex/emails.ts`](../convex/emails.ts)). El `.vercel.app` original queda como alias de Vercel.

Los registros DNS (SPF/DKIM) viven en la zona de `jorgemolinafuster.com` bajo `send.pickpal` y `resend._domainkey.pickpal`, mientras que el propio `pickpal` apunta a Vercel. Conviven sin problema porque son nombres distintos, pero **hay que tenerlo presente al tocar DNS**: borrar o reemplazar los registros de `pickpal` pensando solo en el hosting puede tumbar el envío de emails, y al revés.

Si el estado en Resend → Domains no es *Verified*, todo envío falla con 403 aunque las variables de entorno estén bien puestas.

---

## Requisitos en Clerk

El token con el que Convex identifica al usuario debe incluir el claim `email`, y hay dos: el **token de sesión** (el que usa el navegador desde el 10-oct-2026, integración de Convex activada) y la **plantilla JWT `convex`** (la que usan las rutas de la API). Sin el claim:

- `setMine` lanza `"No encontramos tu email..."` cuando se activa el toggle.
- El cron no puede determinar el destinatario del usuario.

Configuración en Clerk Dashboard → **Sessions → Claims** (token de sesión, con `"aud": "convex"`, `name` y `given_name`) y → **Configure → JWT Templates → convex**, con los mismos valores de usuario:

```json
{
  "email": "{{user.primary_email_address}}",
  "email_verified": "{{user.email_verified}}"
}
```

> Si más adelante se quiere exigir solo emails verificados, el filtro se haría en `setMine` leyendo `identity.emailVerified`.

---

## Cadencia y modelo de envíos

- **Una ejecución diaria** del cron a las **08:00 UTC** (10:00 verano / 09:00 invierno en España peninsular). Hora elegida para que el correo llegue en horario de mañana sin invadir madrugadas.
- **Un email por usuario** que tenga eventos disparando ese día, contando las fichas que le han compartido. Si un usuario tiene 3 cumples a 7 días vista, recibe 1 correo con los 3, no 3 correos.
- **Sin reintentos automáticos** (ver "Flujo end-to-end").
- **Recordatorios escalonados (multi-trigger)**: el usuario puede marcar varias antelaciones (0/2/7/14) en `/settings`. Cada antelación marcada genera un email independiente cuando se alcanza. La dedupe es por destinatario y `(importantDateId, occurrenceYear, leadDays)`, así que los avisos a 14 y a 7 días para la misma ocurrencia coexisten sin bloquearse.
- **Corregir el día de una fecha (4-nov-2026)**: la dedupe no mira el día, así que si alguien recibía el aviso a 14 días del 20 y corregía la fecha al 27, el 27 se quedaba sin el suyo. Ahora `importantDates.update` borra las filas de `emailNotifications` de esa fecha de este año en adelante cuando cambia el día, el mes, si se repite o (en una fecha única) el año. Cambiar solo el nombre o el presupuesto no las toca.
- **Un 29 de febrero en un año que no es bisiesto**: el aviso sale el día de la cuenta atrás (el 28) y la tarjeta del correo dice 28/02, no 29/02.

---

## Seguridad

Resumen — el detalle vive en [`docs/security.md`](security.md).

- Funciones de envío y query de eventos son **`internal*`** — nunca expuestas en `api.*`. Solo el cron las puede invocar.
- El email destino se lee del JWT de Clerk en `setMine`. **Nunca** se acepta como argumento del cliente; eso permitiría a un usuario malicioso enviar correos a cuentas ajenas con plantilla de PickPal.
- `emailNotifications` lleva `clerkUserId` en todas sus filas. Cualquier query futura sobre la tabla debe filtrar por usuario (`by_user`) — no exponer índices que crucen usuarios.
- De qué fichas avisa a cada destinatario lo decide `personHasAccess` (vía `peopleWithAccess`), no el `clerkUserId` de la ficha: dueña o invitado, nadie más.
- El cron corre 1 vez/día y la dedupe por destinatario y `(importantDateId, occurrenceYear, leadDays)` impide duplicados, así que no necesita rate limit. Si en algún momento se añade un endpoint manual "enviar email de prueba", aplicar `checkAndIncrement` con bucket `email_test` (sugerido: 5/día).
- `RESEND_API_KEY` es secret server-only; vive en el entorno de Convex, **no** en `NEXT_PUBLIC_*`.

---

## Privacidad

- El email del usuario se almacena en `userSettings.email` por dos razones: (1) evitar que el cron tenga que llamar a la API de Clerk en cada ejecución, (2) tener un valor estable aunque cambie el JWT.
- Si el usuario desactiva el toggle, el campo `email` **se conserva** (no se borra en `setMine`). Esto permite reactivar sin volver a forzar Save desde un cliente con JWT fresco. Si en el futuro hay tema de RGPD que exija borrarlo, hay que añadir lógica explícita.
- El cuerpo del email contiene nombres de personas y etiquetas de eventos del usuario — son datos del propio usuario y van a su email, no se filtran a terceros. En una ficha compartida los apuntaron la dueña o los invitados, y quien recibe el correo ya los ve en la app: el correo no le enseña nada que no vea allí. La única excepción es la línea de «Mi lista»: una cifra sobre la lista de otro usuario, que la ha compartido con el destinatario. Por eso es solo una cifra. Resend almacena los emails enviados durante un tiempo en su panel; revisar [política de Resend](https://resend.com/legal/privacy-policy) si la app crece.

---

## Costes y límites

- **Resend free tier**: 3.000 emails/mes, 100/día. Con un usuario y la mayoría de eventos siendo cumpleaños anuales, el consumo real es bajísimo (≤ N personas × 1 email/año por persona).
- **Cron de Convex**: incluido en el plan free. Una ejecución/día.
- **Crecimiento**: el límite duro lo marca Resend. Con 100 usuarios y 5 eventos/usuario, sigue cabiendo holgadamente. Si se acerca, paso lógico es plan de pago de Resend o cambiar a Postmark/SES.

---

## Operativa

### Probar manualmente sin esperar al cron

**Opción A — disparo real del cron** (requiere que haya eventos con `daysUntil === emailNotifyDaysBefore` hoy):

```bash
# dev
npx convex run emails:runDailyEmailNotifications

# prod
npx convex run emails:runDailyEmailNotifications --prod
```

**Opción B — `emails:sendTestEmail`** (envía datos de muestra a cualquier dirección, sin condición de días y sin tocar la base de datos):

```bash
npx convex run emails:sendTestEmail '{"to":"tu@email.com"}' --prod
```

Es la vía recomendada para comprobar la cadena completa —API key, remitente, dominio verificado, DNS— porque no depende de que hoy haya eventos dentro de la ventana de antelación. Devuelve un resumen con el remitente real usado, útil para confirmar que `EMAIL_FROM` está donde crees.

Sin argumentos extra manda **dos tarjetas** y el CTA apunta a `/seres-queridos`. Una tarjeta usa avatar con imagen y la otra la inicial, para ejercitar las dos ramas de `avatarHtml`; los `daysUntil` de muestra (0 y 5) cubren las redacciones "hoy" y "en N días". La primera tarjeta lleva además la línea de «Mi lista» (`listUnclaimed: 3`) y la segunda no, para ver las dos variantes.

Para revisar la variante de **un solo evento**, que es la que enlaza a la ficha de la persona, pásale un `personId` y un `dateId` reales del mismo deployment:

```bash
npx convex run emails:sendTestEmail '{"to":"tu@email.com","personId":"...","dateId":"..."}' --prod
```

Sin esos dos argumentos los ids internos son placeholders que nunca llegan a una URL, así que el CTA de `/seres-queridos` funciona igual. Ojo con mezclar deployments: ids de dev no existen en prod, y el CTA daría una pantalla de error (esperado, no es un bug).

No lleva rate limit porque es `internalAction` y no hay forma de invocarla desde el navegador. Si algún día se expone un botón "enviar prueba" en Ajustes, ahí sí aplica el bucket `email_test` que indica [`docs/security.md`](security.md).

### Logs

```bash
npx convex logs           # dev
npx convex logs --prod    # prod
```

El orquestador imprime al final un resumen `[emails] Cron diario: X usuario(s) notificados, Y fallo(s).` y un `console.error` por cada usuario que falló.

### Inspeccionar qué eventos disparan hoy

```bash
npx convex run notifications:findEventsNeedingEmail
```

Es una action que recorre lo mismo que el orquestador y devuelve la lista junta, **sin enviar** nada. Útil para depurar por qué no llega un correo (¿falta el toggle? ¿falta email en JWT? ¿la fecha no matchea la antelación? ¿ya estaba en `emailNotifications`?).

### Forzar un reenvío

Si por alguna razón hay que reenviar un aviso ya marcado como enviado, hay que borrar la fila correspondiente de `emailNotifications` desde el dashboard de Convex (Tables → emailNotifications → eliminar la fila de ese destinatario por `(clerkUserId, importantDateId, occurrenceYear, leadDays)`; cada destinatario tiene la suya, y borrar las de otros también se las reenviaría) y luego relanzar `emails:runDailyEmailNotifications`.

---

## Limitaciones conocidas y decisiones "ahora no"

- **Sin reintentos**: ver "Flujo end-to-end".
- **Sin email de prueba desde Ajustes**: existe `emails:sendTestEmail`, pero solo por CLI/dashboard. Exponerlo en la UI requiere el bucket de rate limit `email_test`. Ver "Opción B" en la sección de operativa.
- **Sin localización**: el correo va siempre en español, igual que el resto de la app.
- **Sin opciones por evento**: no se puede silenciar el recordatorio de un evento concreto. El de una persona sí, desde el 1-ene-2027, pero solo al ocultarla de la lista (ver «Silenciar a una persona»).
- **Sin verificación de email**: si el JWT trae `email_verified=false`, hoy no se rechaza. Aceptable mientras Clerk no permita registros sin verificar; revisar si cambia.
- **Sin BIMI**: el avatar del remitente en Gmail requiere un registro DNS BIMI con logo SVG. Ver "Sender avatar". Fuera del alcance actual.
- **Sin DMARC** (decidido el 2026-07-29; **la condición de revisarlo ya se ha cumplido**): SPF y DKIM sí están; falta la política que dice al receptor qué hacer cuando fallan. Su valor real es impedir que suplanten el dominio, y se dejó fuera mientras el dominio escribía a un puñado de direcciones conocidas: nadie tenía incentivo para suplantarlo, y el correo ya entregaba a bandeja, no a spam. La decisión decía «se retoma cuando el dominio pase a ser público», y eso ya ha pasado, así que toca ponerlo. No acumula deuda: es un registro DNS de un minuto:

  ```
  _dmarc.pickpal  TXT  "v=DMARC1; p=quarantine"
  ```

  Se puede ir directo a `p=quarantine` en vez de pasar por `p=none`: solo hay un remitente (Resend) y el DKIM alinea con el dominio del `From`, así que el riesgo de tumbar correo legítimo es mínimo. El escalón `p=none` tiene sentido cuando envías desde varios sitios y necesitas los informes `rua` para descubrir cuáles fallan.
