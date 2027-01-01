<div align="center">

<!-- logo-mark-email.svg es la variante crema del mismo símbolo; la marrón oscura
     desaparece sobre el fondo oscuro de GitHub, así que solo vale en claro. -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/logo-mark-email.svg">
  <img src="public/logo-mark.svg" alt="" width="76" height="76">
</picture>

# PickPal

**¿Quién cumple años el mes que viene?**

Guarda lo que sabes de cada persona, activa los avisos
y deja que la IA piense contigo cuando llegue el momento.

[![CI](https://github.com/jm-fuster/PickPal/actions/workflows/ci.yml/badge.svg)](https://github.com/jm-fuster/PickPal/actions/workflows/ci.yml)
[![Licencia: todos los derechos reservados](https://img.shields.io/badge/licencia-todos%20los%20derechos%20reservados-0C2912)](LICENSE)

**[Abrir la app](https://pickpal.jorgemolinafuster.com)**

[Read in English](README.md)

</div>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/landing-dark.png">
  <img src="docs/screenshots/landing-light.png" alt="La portada de PickPal: el titular «¿Quién cumple años el mes que viene?» junto a la ficha de ejemplo de Marta, con su cumpleaños en 7 días y tres ideas pensadas" width="900">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/people-dark.png">
  <img src="docs/screenshots/people-light.png" alt="La pantalla de entrada: cuatro personas ordenadas por su próxima fecha, cada una con el botón de ideas o el número de ideas guardadas, bajo el resumen plegado de lo que vas a regalar" width="900">
</picture>

## Qué es

Una libreta de la gente que te importa, con una función de IA encima. En ese orden.
Apuntas lo que sabes de alguien: qué le gusta, qué talla usa, a qué es alérgico, qué le
regalaste el año pasado y qué cara puso. Cuando se acerca una de sus fechas, PickPal te
avisa y puede convertir todo eso en ideas de regalo para esa persona, esa ocasión y ese
presupuesto.

Es un proyecto personal y lo uso de verdad.

## Qué hace

**Una sola lista con tu gente, por lo que llega antes.** `/seres-queridos` es la pantalla
de entrada: todas las personas que has añadido, ordenadas por su próxima fecha, con el
estilo de urgencia cuando algo queda a siete días o menos. El final de cada fila dice cómo
vas con esa fecha: *Decidido* si ya has marcado un regalo, *Comprado* si ya lo tienes, el
número de ideas que tienes guardadas para ella (que abre a la persona en esa ocasión) o, mientras la fecha quede a
cuatro meses o menos, el botón de ideas. Quien no tiene fechas lleva *Añadir ocasión*. En
pantallas anchas la lista va en tres columnas; al abrir a una persona se queda en una, con
su página al lado. En las estrechas, la fila navega. Los avisos van encima de la lista (una
lista que te han compartido, fichas que te han compartido, *¿Qué le regalaste?* cuando la
fecha ya pasó) y se pliegan en una línea cuando hay dos o más. No hay campana: los avisos
llegan por correo o al móvil, con la antelación que elijas en ajustes.

**Cada persona es una página de libreta.** Para añadir a alguien se piden tres cosas:
nombre, relación y, si quieres, el cumpleaños. Lo demás se rellena en su página: hasta 20
intereses, hasta 10 marcas favoritas, notas libres, tallas de calzado y de ropa, alergias,
lo que no le gusta, y un avatar generado en vez de una foto subida. El campo de intereses
autocompleta contra un catálogo local (`src/lib/interests.ts`), sin conexión a propósito:
las sugerencias no gastan cuota del modelo y nada de la persona sale del dispositivo para
darlas. Se edita en el sitio y se guarda solo; `/seres-queridos/[personId]/edit` existe
solo como redirección a la página de detalle.

<img src="docs/screenshots/person-light.png" alt="La página de una persona abierta junto a la lista: las ocasiones de Marta con Navidad elegida, su propia lista con el botón para marcar lo que regalas tú, y el historial de regalos" width="900">

**Una ocasión cada vez.** La página de una persona se ordena por ocasiones: chips en el
móvil y un carril dentro de la tarjeta en el ordenador, con las que vienen primero. Cada
ocasión lleva nombre, día y mes, año opcional, si se repite o no, y un presupuesto opcional
en un deslizador de 0 a 500 €. Debajo está lo que tienes pensado para ella: ideas tuyas,
sugerencias que guardaste y cosas que elegiste de la lista de esa persona, cada una con la
etiqueta de dónde viene. Cualquiera se puede marcar **Lo regalo yo** y, cuando
ya lo tienes, **Comprado**; todo lo marcado se suma en *Lo que vas a regalar*, en la pantalla de entrada. El historial guarda qué
regalaste, en qué ocasión, en qué año, cómo sentó y las notas que quieras poner. Ese
historial vuelve a entrar en la siguiente generación.

**Ideas con el modelo atado corto.** Eliges la ocasión y pulsas **Generar 9 ideas**. La
petición le pide nueve a Gemini 4 Helium y acepta entre seis y nueve
(`giftRecommendationsSchemaMixed`, `src/lib/gifts.ts`); después descarta los títulos
repetidos. La tanda viene mezclada (cosas para comprar, experiencias, planes juntos) y una
fila de filtros la acota después. Cada idea es una tesela con foto, título y precio; al
tocarla se abre una hoja con la descripción, las etiquetas y las tiendas. Se guarda con el
marcador o se descarta con la X. Los títulos descartados se recuerdan por ocasión, así que
la siguiente tanda no los trae de vuelta. Si el presupuesto de la ocasión cabe en uno de
cuatro escalones (*Hasta 20 €*, *Hasta 50 €*, *Hasta 100 €*, *Sin límite*), se puede
cambiar ahí mismo antes de generar. Una idea guardada pasa al historial con **Ya se lo he
regalado**. Las tandas se cachean, así que volver a abrir una que ya generaste no cuesta
cuota.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/gifts-dark.png">
  <img src="docs/screenshots/gifts-light.png" alt="Nueve ideas generadas, cada una con foto, título y un rango de precio dentro del presupuesto" width="900">
</picture>

**Enlaces a tiendas.** Las ideas de producto físico buscan en las tiendas que hayas
elegido en ajustes, acotadas a las que el modelo sugirió para esa idea y con vuelta a
todas tus favoritas si ninguna coincide, de once posibles: Amazon, El Corte Inglés,
AliExpress, Temu, Miravia, Decathlon, IKEA, PcComponentes, MediaMarkt, Zalando y Druni
(`STORE_IDS`, `src/lib/stores.ts`). Debajo, un enlace compara precios en idealo. Las
experiencias y los planes llevan un único enlace de búsqueda.

**Compartir una ficha.** Quien creó una ficha puede compartirla por correo con otra
persona que también tenga cuenta (un hermano que regala a la misma madre, por ejemplo), de
una en una o varias a la vez. La otra persona ve y edita la página entera, alergias
incluidas, y elige su propia relación con esa persona. Al escribir se sugiere a la gente
con la que ya compartes; si el correo no tiene cuenta, PickPal te da un texto de invitación
para que lo mandes tú y no envía nada por su cuenta. El encargo está en
[`docs/encargo-compartir.md`](docs/encargo-compartir.md).

**Regalar entre varios.** Con **Dividir** repartes el precio de un regalo entre hasta 20
personas, usen PickPal o no, y ves lo que pones tú. En una ficha compartida, todos veis quién
regala cada idea y quién la ha comprado, y con **Me apunto** entras en un regalo que ya
había marcado otra persona: el precio se reparte entre uno más. A lo que alguien pide en su
propia lista no te puedes apuntar, porque quienes la leen no saben quién más está.

**Mi lista, la otra mitad de la libreta.** En `/mi-lista` apuntas lo que te gustaría
recibir y lo compartes con quien te hace regalos. Lo encuentran dentro de la ficha que ya
tienen de ti y marcan lo que van a regalar; tú nunca ves las marcas, y nadie sabe quién más
la lee. Una lista puede empezar en otro sitio: pegas texto de otra app, de una nota o de un
mensaje, subes un `.csv`, usas un marcador en la página de una tienda o compartes a PickPal
desde un móvil Android. Todo se lee en el navegador: PickPal nunca abre los enlaces. Cada
cosa lleva un precio aproximado, una nota y una foto opcional (recodificada en el navegador
para quitarle la ubicación), se puede ordenar a mano, y hasta cinco se marcan con un
corazón como las que más ilusión te harían. También puedes llevar la lista de alguien sin
cuenta, como un niño; ves lo que está cogido, nunca quién lo cogió. Quien lee puede dejar
de recibir las listas de alguien sin que esa persona se entere. Los encargos están en
[`docs/encargo-lista.md`](docs/encargo-lista.md) y
[`docs/encargo-listas-ninos.md`](docs/encargo-listas-ninos.md).

**Avisos, por correo o en el móvil.** El correo es opcional y viene apagado, porque la
base legal declarada es el consentimiento. La antelación es un selector múltiple de 0, 2, 7
y 14 días, con `[14]` por defecto, y cada usuario recibe un único correo agrupado por
ejecución en vez de uno por fecha. Si ya has elegido regalo, el aviso dice si te falta
comprarlo. Los mismos avisos pueden llegar como Web Push a un móvil con la app instalada.
Hay otros dos interruptores: el de las listas compartidas, cuando alguien apunta algo nuevo
en una que lees, y el de los regalos a medias, solo en el móvil, cuando alguien se apunta,
lo compra o se quita. Ese aviso nunca dice qué regalo es.

**Ajustes** reúne el tema, de qué se te avisa y por dónde, las tiendas favoritas, los
enlaces legales y el borrado de cuenta: escribes `ELIMINAR`, se purgan los datos de Convex
y después se borra el usuario de Clerk.

## Cómo se fabrica una idea

`POST /api/recommendations` es la parte de este repo que merece la pena leer primero.

```
POST /api/recommendations
 │
 ├─ src/proxy.ts ─────────── denegar por defecto + comprobación CSRF Sec-Fetch-Site
 ├─ auth() ───────────────── sesión de Clerk y, con ella, un JWT para Convex
 ├─ comprobación de env ──── 503 si falta GOOGLE_GENERATIVE_AI_API_KEY
 │                           o CONVEX_SERVER_SECRET
 ├─ zod ──────────────────── valida el cuerpo de la petición
 │
 ├─ 5 × fetchQuery ───────── persona · fecha y presupuesto · sus otras fechas ·
 │  (en paralelo)            historial · títulos ya descartados
 │
 ├─ reservar cuota ─┐ ────── atómico, y antes de llamar al modelo
 │                  │
 ├─ generateObject ─┤ ────── gemini-4-helium (si falla, 3.5-flash-lite y 3.6-flash), salida tipada con Zod
 ├─ quitar repes ───┤
 ├─ enriquecer ─────┤ ────── foto de Pexels (4 s) · tienda vía Brandfetch (4 s / 2,5 s)
 │  (best effort)   │        las dos opcionales, las dos pueden fallar en silencio
 │                  │
 ├─ upsert ─────────┤ ────── Convex revalida cada campo en el servidor
 │                  │
 └─ 200 JSON        └─────── cualquier excepción de arriba devuelve la cuota reservada
```

Tres cosas de ese diagrama son el motivo de todo lo demás:

- **La cuota se reserva antes de llamar al modelo y se devuelve si algo revienta**, porque
  a esa altura no se ha persistido nada. Esto sustituyó a un comprobar-y-consumir que
  podía tener una condición de carrera.
- **El backend no se fía de la ruta.** `api.recommendations.upsert` revalida todos los
  campos que ha producido el modelo, de manera que una ruta comprometida sigue sin poder
  escribir basura en la base de datos.
- **Los fallos del proveedor se traducen, no se reenvían.** Se clasifican en 503,
  429-diario, 429-por-minuto o 500, con un texto en español que el usuario pueda leer, y
  el cuerpo de la respuesta del proveedor no llega nunca al navegador.

### La autorización, tres veces

1. **`src/proxy.ts`.** Next 16 renombró `middleware.ts` a `proxy.ts`, y `npm run build` lo
   imprime como `ƒ Proxy (Middleware)`. Ejecuta `clerkMiddleware` con un matcher que
   deniega por defecto: solo `/`, `/sign-in(.*)`, `/sign-up(.*)`, `/lista-de-espera`,
   `/privacidad`, `/terminos` y `/compartir` (el destino de «Compartir» de Android, que
   solo redirige) son públicas, y todo lo demás pasa por `auth.protect()`. Así una ruta nueva
   se queda privada por descuido en lugar de quedarse pública por descuido. Además
   responde 403 a las peticiones no-GET a `/api` cuya cabecera `Sec-Fetch-Site` diga que
   vienen de otro origen.
2. **`auth()` en los route handlers**, con `ConvexProviderWithClerk` en el navegador.
3. **`requireUser(ctx)` en cada función de Convex**, seguido de la comprobación de
   propiedad por documento contra `clerkUserId`.

El navegador llega a Convex con el propio token de sesión de Clerk, que lleva
`aud: "convex"` y los claims `email`, `name` y `given_name` (la integración de Convex en
Clerk, configurada en **Sessions → Claims**); las rutas de la API sacan uno de una plantilla
JWT llamada `convex` con los mismos claims. Los firma el mismo emisor, que
`convex/auth.config.ts` valida contra `CLERK_JWT_ISSUER_DOMAIN` con `applicationID: "convex"`. `requireUser`
devuelve `identity.subject`, desnormalizado como `clerkUserId` en ocho de las nueve tablas
—`importantDates` es la excepción, porque cuelga de la persona a la que pertenece—.
`SessionGuard` es una redirección de cortesía para una sesión que ha desaparecido, y no una
frontera de seguridad.

### Límites de uso

Dos sistemas independientes. Los cuatro primeros cubos:

| Cubo | Límite | Dónde |
| --- | --- | --- |
| Generaciones de IA | 10 por usuario y día UTC | `recommendationUsage` |
| `create_person` | 50 al día | `rateLimitBuckets` |
| `create_date` | 100 al día | `rateLimitBuckets` |
| `save_idea` | 50 al día | `rateLimitBuckets` |

En la misma tabla están los demás: los seis de «Mi lista» (`create_list_item`,
`import_list`, `invite_list`, `create_managed_list`, `list_photo_upload` y
`claim_list_item`) y los de compartir una ficha, el historial de regalos y los intentos de
generación. Las cifras están en [`docs/security.md`](docs/security.md) §4.

El contador de generaciones es fail-closed, y sus mutations `reserve` y `refund` están
protegidas por el `CONVEX_SERVER_SECRET` compartido, así que un cliente autenticado desde
el navegador no puede llamar a `refund` y resetearse la cuota.

### Datos y trabajos

Veinticuatro tablas en Convex: `people`, `importantDates`, `userSettings`,
`emailNotifications`, `pushSubscriptions`, `recommendationUsage`, `rateLimitBuckets`,
`recommendations`, `savedIdeas`, `ideaGivers`, `giftHistory`, `giftAskDismissals`, `personShares`,
`hiddenPeople`, `apiKeys`, `aiKeys`, `aiSpend`, y las siete de «Mi lista»: `listItems`,
`listAbout`, `listShares`, `listClaims`, `listBlocks`,
`listInviteEmails` y `managedLists`. El mapa de para qué sirve cada una está en
[`docs/estructura.md`](docs/estructura.md).

Dos crons. `"send daily birthday email reminders"`, `0 8 * * *`, ejecuta
`internal.emails.runDailyEmailNotifications`. Recorre los usuarios uno a uno, manda a cada uno el HTML
agrupado por la API REST de Resend sin usar su SDK, y escribe filas de deduplicación por
fecha, año de la ocurrencia y antelación, para que un reinicio no envíe dos veces el mismo
aviso. `"delete list photos that no item uses"`, `30 3 * * *`, ejecuta
`internal.lists.sweepOrphanPhotos` y borra las fotos subidas que no acabaron en ninguna
cosa de una lista.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript 6 · Tailwind CSS 4 ·
[Convex](https://convex.dev) 1.52 · [Clerk](https://clerk.com) 7 ·
[AI SDK](https://sdk.vercel.ai) 7 con Google Gemini 4 Helium · Zod 4 · react-hook-form ·
primitivas de [Base UI](https://base-ui.com) siguiendo las convenciones de shadcn ·
next-themes · Resend · Web Push · Vitest.

No hay capa de i18n: la interfaz es solo en español, las rutas son palabras en español y
al modelo se le habla en español.

## Ejecutarlo en local

Node 22 o superior, declarado una sola vez en `.nvmrc` y espejado por `engines` en
`package.json`. CI lee ese mismo archivo en vez de fijar su propia versión.

Primero las cuentas, y después deja que `npx convex dev` enlace el proyecto antes de poner
nada del lado de Convex: `npx convex env set` saca `CONVEX_DEPLOYMENT` de `.env.local` y
sin él sale con «No CONVEX_DEPLOYMENT set». O sea: enlazar, poner las dos variables de
Convex, y volver a lanzar `npx convex dev`.

1. Crea una aplicación gratis en [Clerk](https://clerk.com) y copia la publishable key y
   la secret key.
2. En Clerk, ve a **Configure → JWT Templates** y crea una desde el preset **Convex**, y
   copia su Issuer. Después activa la integración de **Convex** y, en **Sessions → Claims**,
   añade al token de sesión los mismos datos del usuario: `"email":
   "{{user.primary_email_address}}"`, `"name": "{{user.full_name}}"` y `"given_name":
   "{{user.first_name}}"` (y `email` también a la plantilla). Convex los lee del token
   (`identity.email` en `convex/settings.ts`, el nombre del dueño en `convex/lists.ts`): sin
   `email`, el cron de avisos no tiene a quién escribir y se queda callado.
3. Crea un proyecto gratis en [Convex](https://convex.dev).
4. Saca una API key de [Google AI Studio](https://aistudio.google.com). La cuota se cuenta
   **por proyecto** y no por key, así que usa un proyecto tuyo.

Después:

```bash
git clone https://github.com/jm-fuster/PickPal.git
cd PickPal
npm install
cp .env.example .env.local        # rellénalo: ver Configuración, más abajo
```

Enlaza el proyecto de Convex. Este primer push falla con «Environment variable
CLERK_JWT_ISSUER_DOMAIN is used in auth config file but its value was not set»: es lo
esperado, y lo arreglan los dos comandos de después.

```bash
npx convex dev --once     # escribe CONVEX_DEPLOYMENT y NEXT_PUBLIC_CONVEX_URL en .env.local
```

Genera el secreto compartido y guarda el valor, porque va en dos sitios:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Pon esa cadena de 64 caracteres en `CONVEX_SERVER_SECRET` dentro de `.env.local`, y dale
el mismo valor a Convex:

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://tu-issuer.clerk.accounts.dev
npx convex env set CONVEX_SERVER_SECRET pega-aqui-el-mismo-valor
```

Y ahora dos terminales, las dos abiertas:

```bash
npx convex dev    # sigue vigilando y subiendo convex/ mientras trabajas
```

```bash
npm run dev       # http://localhost:3000
```

**Qué funciona con solo Clerk y Convex configurados:** las personas, las fechas,
las ideas guardadas, Mi lista y el borrado de cuenta. `POST /api/recommendations` responde
503 hasta que estén las claves de IA, y ni los correos ni los avisos al móvil se envían,
sin avisar. Es el modo de
fallo previsto y no una instalación rota.

## Configuración

Las variables viven en tres sitios distintos, y mezclarlos es la forma habitual de perder
una tarde.

**Next.js** — `.env.local` en local, ajustes del proyecto en Vercel:

| Variable | Obligatoria | Notas |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | sí | Clerk → API keys (`pk_test_…`) |
| `CLERK_SECRET_KEY` | sí | Clerk → API keys (`sk_test_…`) |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | sí | `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | sí | `/sign-up` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | sí | `/seres-queridos` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | sí | `/seres-queridos` |
| `NEXT_PUBLIC_CONVEX_URL` | sí | la escribe `npx convex dev` |
| `CONVEX_DEPLOYMENT` | sí | la escribe `npx convex dev` |
| `CONVEX_SERVER_SECRET` | sí | **El mismo valor tiene que estar también en Convex.** Si falta aquí, `/api/recommendations` responde 503; si está pero no coincide con el de Convex, responde 429 `No autorizado.` |
| `GOOGLE_GENERATIVE_AI_API_KEY` | sí | aistudio.google.com |
| `PEXELS_API_KEY` | no | fotos en las tarjetas de ideas; si falta, degrada sin ruido |
| `BRANDFETCH_CLIENT_ID` | no | enlaces a la tienda de la marca; igual |

**El deployment de Convex** — `npx convex env set NOMBRE valor`, con `--prod` para
producción:

| Variable | Obligatoria | Notas |
| --- | --- | --- |
| `CLERK_JWT_ISSUER_DOMAIN` | sí | el Issuer de la plantilla JWT `convex` |
| `CONVEX_SERVER_SECRET` | sí | el mismo valor que en Next.js |
| `RESEND_API_KEY` | para email | `convex/emails.ts` lanza si falta |
| `EMAIL_FROM` | no | cae a un `PickPal <…>` por defecto |
| `EMAIL_UNSUBSCRIBE_SECRET` | para email | firma el enlace de baja de cada aviso; 32 caracteres como mínimo |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | para push | si falta alguna de las tres, los avisos al móvil se saltan |

**Solo en Vercel** — `CONVEX_DEPLOY_KEY`. Se genera en el dashboard de Convex, no desde el
CLI.

<details>
<summary><strong>Desplegar en Vercel y Convex</strong></summary>

1. Importa el repositorio en Vercel.
2. Mete en **Settings → Environment Variables** las variables de la tabla de Next.js,
   todas menos `CONVEX_DEPLOYMENT` y `NEXT_PUBLIC_CONVEX_URL`, que son solo locales: la
   URL la pone el propio build a partir de `CONVEX_DEPLOY_KEY`.
3. Cambia el build command a `npx convex deploy --cmd 'npm run build'` y añade
   `CONVEX_DEPLOY_KEY`.
4. Añade el dominio que te asigne Vercel en **Clerk → Domains**, y apunta
   `CLERK_JWT_ISSUER_DOMAIN` a tu instancia de producción de Clerk.
5. **Antes del primer build**, pon las variables del lado de Convex contra producción
   desde tu máquina: `npx convex env set CLERK_JWT_ISSUER_DOMAIN <issuer de prod> --prod`
   y `npx convex env set CONVEX_SERVER_SECRET <el mismo valor que le diste a Vercel> --prod`.
   Hasta que existan, cada build muere en `npx convex deploy` con la misma comprobación de
   auth config que en local. Si ya has hecho push, ponlas y vuelve a desplegar.

`CONVEX_DEPLOY_KEY` decide a qué deployment de Convex apunta el build **y** sobrescribe
`NEXT_PUBLIC_CONVEX_URL` durante el build, así que cambiar solo la URL no te mueve de
deployment.

Cada push a `main` redespliega. `vercel.json` se salta los builds de Vercel en las ramas
`dependabot/*`, porque CI ya las cubre.

</details>

## El sistema de diseño

La parte a la que más cariño tengo y la que no se ve desde fuera: el sistema de diseño se
comprueba contra el código en lugar de describirse y ya está.

`npm run token-map` ejecuta `scripts/token-map.mjs`, que cruza un volcado de las variables
de Figma guardado en el repo (`design/figma-tokens.snapshot.json`) con las custom
properties reales de `src/app/globals.css`, escribe la tabla de correspondencias en
[`docs/token-map.md`](docs/token-map.md) y sale con código distinto de cero **solo** cuando
aparece una divergencia, una entrada obsoleta del registro o un conflicto que no esté
declarado en `design/token-divergences.json`. Una
comprobación que está siempre en rojo enseña a ignorarla, así que todo lo que decidimos
tolerar tiene que estar escrito con su motivo al lado. Ahora mismo: 75 variables
espejadas y cero divergencias sin declarar.

Otras dos cosas que salieron de hacerlo bien:

- Cada token de color de [`docs/design-system.md`](docs/design-system.md) lleva su ratio
  de contraste medido, no una opinión.
- `--primary` se partió en `--primary` y `--brand`, y `--secondary` en `--secondary` y
  `--brand-secondary`, porque un solo token estaba intentando cumplir dos requisitos de
  WCAG que se contradecían.

Sobre accesibilidad, la versión honesta: el enlace de salto existe
(`src/app/(app)/layout.tsx`, `href="#contenido"`), el archivo de Figma cumple AA y el
código ya lo ha alcanzado, entre `aria-live` y `role="status"` hay unas veinte regiones vivas
y no en todos los sitios donde podría, y el linter todavía
marca dos `<img>` crudos de los avatares generados.

## Puertas de calidad

```bash
npm test        # 993 tests en 67 archivos
npm run lint
npm run build
```

CI (`.github/workflows/ci.yml`) corre en cada push a `main` y en cada pull request, sobre
Node 22: `npm ci`, `npx tsc --noEmit`, `npx tsc -p convex/tsconfig.json --noEmit`,
`npm test`, `npm run lint` y `npm run build`. Ese segundo typecheck está porque Convex
tiene su propio tsconfig: sin él, los errores de tipos que solo existen en Convex pasan CI
y revientan el deploy de Vercel. El lint y el build están por lo mismo: una versión mayor
de las herramientas puede romper los dos sin que `tsc` ni los tests lo noten. Un segundo
job hace auto-merge en squash de los bumps patch y minor de Dependabot cuando el primero
está en verde.

## Documentación

| Archivo | Qué es |
| --- | --- |
| [`docs/security.md`](docs/security.md) | El modelo de confianza, doce patrones obligatorios, un checklist de PR según la ruta que toques, una sección explícita de «esto todavía no está y por qué», y un post-mortem de Dependabot |
| [`docs/ia-regalos.md`](docs/ia-regalos.md) | La tubería de IA y sus tres capas de defensa. Desactualizado en las rutas y en el número de tiendas: fíate del código |
| [`docs/email-notifications.md`](docs/email-notifications.md) | El cron diario de punta a punta, y por qué el interruptor sale apagado |
| [`docs/tech-stack.md`](docs/tech-stack.md) | Por qué Convex y no Prisma, Clerk y no NextAuth, Resend sin su SDK. La entradilla aún dice «Next.js 14+» |
| [`docs/figma-tokens.md`](docs/figma-tokens.md) | El reglamento del archivo de Figma: modelo de cuatro capas, reglas de alias, y que ninguna variable nace sin descripción |
| [`docs/token-map.md`](docs/token-map.md) | Lo genera `npm run token-map` |
| [`docs/design-system.md`](docs/design-system.md) | Un registro de decisiones: 3.300 líneas, sin índice, y con un diario de trabajo fechado en su segunda mitad. Bueno para el porqué, malo para consultar un token |

[`AGENTS.md`](AGENTS.md) y [`CLAUDE.md`](CLAUDE.md) son el reglamento de este proyecto para
quien contribuye. Son cortos, y están para señalar los tres documentos que hay que leer
antes de tocar seguridad, tokens o el sistema de diseño.

Algunos archivos de `docs/` son anteriores a las rutas actuales y sobreviven solo como
historia. Las rutas de este README salieron de `npm run build`.

## Contribuir

Los issues y los PR son bienvenidos. Si es algo grande, abre antes una issue para acordar
la forma. Mira [`CONTRIBUTING.md`](CONTRIBUTING.md), aunque ahora mismo está
desactualizado en varios puntos que este README corrige. Abre con un resumen en inglés;
el resto, como todo lo que hay bajo `docs/`, está en español.

¿Has encontrado un fallo de seguridad? No abras una issue: en
[`SECURITY.md`](SECURITY.md) está dónde mandarlo, en inglés y en español.

## Créditos

El código es © Jorge Molina Fuster, con todos los derechos reservados. Parte de lo que viaja con él no es mío:

- **Los avatares.** El estilo *dylan* de DiceBear, que es un remix de un archivo de Figma
  Community de **Natalia Spivak**, usado bajo
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). PickPal lo pinta para cada
  persona, así que el crédito va aquí y en los créditos de la propia app, en `/terminos`.
- **Los logos de tiendas** de `public/stores/` son marcas de sus dueños y se usan para
  identificarlas.
- **Las fotos** de las tarjetas de ideas vienen de Pexels, enlazado bajo la rejilla de ideas y
  en los créditos de `/terminos`.
- **La tipografía** es Geist en la interfaz y Fraunces en los títulos.

## Licencia

© Jorge Molina Fuster. Todos los derechos reservados. Ver [LICENSE](LICENSE).
