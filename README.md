<div align="center">

<!-- logo-mark-email.svg is the cream variant of the same mark; the dark brown one
     is near-invisible on GitHub's dark canvas, so it only serves light mode. -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/logo-mark-email.svg">
  <img src="public/logo-mark.svg" alt="" width="76" height="76">
</picture>

# PickPal

**Whose birthday is next month?**

Keep what you know about each person, decide when to be reminded,
and let a model think with you when the date comes around.

[![CI](https://github.com/jm-fuster/PickPal/actions/workflows/ci.yml/badge.svg)](https://github.com/jm-fuster/PickPal/actions/workflows/ci.yml)
[![License: All rights reserved](https://img.shields.io/badge/license-all%20rights%20reserved-0C2912)](LICENSE)

**[Open the app](https://pickpal.jorgemolinafuster.com)**

[Leer en español](README.es.md)

</div>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/landing-dark.png">
  <img src="docs/screenshots/landing-light.png" alt="PickPal's landing page: the headline '¿Quién cumple años el mes que viene?' (whose birthday is next month?) beside an example profile for Marta, whose birthday is in 7 days, with three gift ideas already in mind" width="900">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/people-dark.png">
  <img src="docs/screenshots/people-light.png" alt="The home screen: four people ordered by their next date, each with a gift-ideas button or the number of ideas saved, under a folded summary of what you are going to give" width="900">
</picture>

## What it is

A notebook for the people you care about, with an AI feature bolted on — in that
order. You write down what you know about someone: their interests, their sizes,
what they are allergic to, what you gave them last year and how it landed. When
one of their dates approaches, PickPal reminds you and can turn everything you
wrote down into gift ideas for that specific person, occasion and budget.

Built as a personal project, and used for real. **The interface is in Spanish
only** — there is no i18n layer, the routes are Spanish words, and the model is
prompted in Spanish. Everything below is the English description of a Spanish
product.

## What it does

**One list of your people, sorted by what comes first.** `/seres-queridos` is
the home screen: everyone you have added, ordered by their next date, with
urgency styling once something is inside seven days. The right end of a row says
where you stand on that date: *Decidido* once you have marked a gift for it,
*Comprado* once you have bought it, the number of ideas you saved for it (which opens the person on that occasion), or,
while the date is within four months, a gift-ideas button. Someone with no dates
gets *Añadir ocasión* instead. On wide screens the list runs three columns
across; open a person and it narrows to one column with their page beside it.
On narrow ones the row navigates. Notices sit above the list — a list someone
shared with you, profiles shared with you, *¿Qué le regalaste?* after a date has
passed — and fold into one line when there are two or more. There is no
notification bell: reminders go out by email or push, with the notice period you
choose in settings.

**A person is a notebook page.** Adding someone asks for three things: name,
relationship and, optionally, a birthday. The rest is filled in on their page:
up to 20 interests, up to 10 favourite brands, free notes, shoe and clothing
sizes, allergies, dislikes, and a generated avatar rather than an uploaded photo.
The interest field autocompletes against a local catalogue
(`src/lib/interests.ts`) — deliberately offline, so suggestions cost no model
quota and nothing about the person leaves the device to power them. Editing is
inline autosave; `/seres-queridos/[personId]/edit` exists only as a redirect back
to the detail page.

<img src="docs/screenshots/person-light.png" alt="A person page open beside the list: Marta's occasions with Christmas selected, her own list with a button to mark what you will give, and the gift history" width="900">

**One occasion at a time.** A person's page is organised by occasion: chips on a
phone, a rail inside the card on a desktop, upcoming ones first. Each occasion
carries a name, a day and month, an optional year, whether it repeats, and an
optional budget on a 0–500 € slider. Under it sits what you have in mind for it:
ideas you wrote yourself, suggestions you saved, and things you picked from that
person's own list, each labelled with where it came from. Any of them can be
marked **Lo regalo yo**, then **Comprado** once you have it, and everything you
have marked adds up in *Lo que vas a regalar* on the home screen. Gift history records what you gave, for which
occasion, in which year, how it was received, and any notes — and that history
is fed back into the next generation.

**Gift ideas on a short leash.** Pick the occasion and press **Generar 9 ideas**.
The request asks Gemini 4 Helium for nine and accepts between six and nine
(`giftRecommendationsSchemaMixed`, `src/lib/gifts.ts`), then drops duplicate
titles. The batch is mixed — things to buy, experiences, plans together — and a
row of filters narrows it afterwards. Each idea is a tile with a photo, a title
and a price; tapping it opens a sheet with the description, the tags and the
stores. Save it with the bookmark or dismiss it with the X. Dismissed titles are
remembered per occasion, so the next batch does not bring them back. When the
occasion's budget fits one of four steps (*Hasta 20 €*, *Hasta 50 €*, *Hasta
100 €*, *Sin límite*), you can change it right there before generating. A saved
idea becomes gift history through **Ya se lo he regalado**. Batches are cached,
so reopening a set you already generated costs no quota.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/gifts-dark.png">
  <img src="docs/screenshots/gifts-light.png" alt="Nine generated gift ideas, each with a photo, a title and a price range inside the budget" width="900">
</picture>

**Store links.** A physical-product idea deep-links into whichever of eleven
retailers you picked in settings — narrowed to the ones the model suggested for
that specific idea, falling back to all of your picks when none of them match:
Amazon, El Corte Inglés, AliExpress, Temu, Miravia, Decathlon, IKEA,
PcComponentes, MediaMarkt, Zalando and Druni (`STORE_IDS`, `src/lib/stores.ts`).
Below them, one link compares prices on idealo. Experiences and plans get a
single search link instead.

**Sharing a profile.** The owner of a profile can share it by email with someone
who also has an account — a sibling who buys for the same mother, say — one
profile at a time or several at once. The other person sees and edits the whole
page, allergies included, and chooses their own relationship to that person.
People you have already shared with are suggested as you type; if the address
has no account, PickPal offers an invitation text for you to send yourself and
sends nothing on its own. The spec is
[`docs/encargo-compartir.md`](docs/encargo-compartir.md).

**Giving something together.** **Dividir** splits the price of a gift between up
to 20 people, whether or not they use PickPal, and shows your share. On
a shared profile, everyone sees who is giving each idea and who has bought it, and
**Me apunto** joins a gift someone else has already marked: the price is split
with one more person. Things on someone's own list cannot be joined, because their
readers never learn who else is on it.

**My list, the other half of the notebook.** `/mi-lista` is where you write what
you would like to receive and share it with the people who give you presents.
They find it inside the profile they already keep of you and mark what they will
give; you never see the marks, and nobody learns who else reads. A list can start
from somewhere else — paste text from another app, a note or a message, upload a
`.csv`, use a bookmarklet on a store page, or share to PickPal from an Android
phone — and it is all parsed in the browser: PickPal never opens the links. Items
carry an approximate price, a note and an optional photo (re-encoded in the
browser to drop its location data), can be put in a manual order, and up to five
can be marked with a heart as the ones that would make you happiest. You can
also keep a list for someone with no account, such as a child; you see what is
taken, never by whom. A reader can stop receiving someone's lists without that
person ever finding out. The specs are
[`docs/encargo-lista.md`](docs/encargo-lista.md) and
[`docs/encargo-listas-ninos.md`](docs/encargo-listas-ninos.md).

**Reminders, by email or on your phone.** Email is opt-in and off by default,
because the declared legal basis is consent. Lead times are a multi-select of 0,
2, 7 and 14 days, defaulting to `[14]`, and a user gets one grouped email per run
rather than one per date. Once you have chosen a gift, the notice says whether you still
have to buy it. The same notices can arrive as Web Push on a phone that has the
app installed. Two more switches cover shared lists (someone added something new to
one you read) and joint gifts, push only: someone joined, bought it or dropped out.
That notice never says which gift it is.

**Settings** covers the theme, what you are reminded of and through which
channel, favourite stores, legal links, and account deletion — type `ELIMINAR`,
and it purges the Convex data before deleting the Clerk user.

## How a gift idea gets made

`POST /api/recommendations` is the part of this repo worth reading first.

```
POST /api/recommendations
 │
 ├─ src/proxy.ts ─────────── default-deny matcher + Sec-Fetch-Site CSRF check
 ├─ auth() ───────────────── Clerk session, then a JWT for Convex
 ├─ env check ────────────── 503 unless GOOGLE_GENERATIVE_AI_API_KEY and
 │                           CONVEX_SERVER_SECRET are both present
 ├─ zod parse ────────────── the request body
 │
 ├─ 5 × fetchQuery ───────── person · date and budget · their other dates ·
 │  (in parallel)            gift history · titles already dismissed
 │
 ├─ reserve quota ──┐ ────── atomic, and before the model is called
 │                  │
 ├─ generateObject ─┤ ────── gemini-4-helium (then 3.5-flash-lite, 3.6-flash), Zod-typed output
 ├─ dedupe titles ──┤
 ├─ enrich ─────────┤ ────── Pexels photo (4 s) · Brandfetch store (4 s / 2.5 s)
 │  (best effort)   │        both optional, both allowed to fail quietly
 │                  │
 ├─ upsert ─────────┤ ────── Convex re-validates every field server-side
 │                  │
 └─ 200 JSON        └─────── any throw above refunds the reserved unit
```

Three things in that diagram are the whole point:

- **The quota is reserved before the model call and refunded if anything throws**,
  because nothing has been persisted at that stage. This replaced a
  check-then-consume that could race.
- **The route is not trusted by the backend.** `api.recommendations.upsert`
  re-validates every field the model produced, so a compromised route handler
  still cannot write nonsense into the database.
- **Model failures are translated rather than forwarded.** Provider errors are
  classified into 503, 429-daily, 429-minute or 500 with user-safe Spanish copy,
  and the provider's response body never reaches the browser.

### Authorisation, three times over

1. **`src/proxy.ts`** — Next 16 renamed `middleware.ts` to `proxy.ts`, and
   `npm run build` prints it as `ƒ Proxy (Middleware)`. It runs `clerkMiddleware`
   with a default-deny matcher: only `/`, `/sign-in(.*)`, `/sign-up(.*)`,
   `/lista-de-espera`, `/privacidad`, `/terminos` and `/compartir` (Android's
   share target, which only redirects) are public, and anything else hits
   `auth.protect()`. A new route is therefore private by accident rather than
   public by accident. It also 403s non-GET `/api` requests whose
   `Sec-Fetch-Site` header says they came from another origin.
2. **`auth()` in the route handlers**, with `ConvexProviderWithClerk` in the browser.
3. **`requireUser(ctx)` in every Convex function**, followed by a per-document
   `clerkUserId` ownership check.

The browser reaches Convex with Clerk's own session token, which carries
`aud: "convex"` plus the `email`, `name` and `given_name` claims (Clerk's Convex
integration, configured under **Sessions → Claims**); the API route handlers mint
one from a JWT template named `convex` with the same claims. Both are signed by
the same issuer, which `convex/auth.config.ts` validates against
`CLERK_JWT_ISSUER_DOMAIN` with `applicationID: "convex"`. `requireUser` returns `identity.subject`, denormalised
as `clerkUserId` on every table that has an owner (`ownerClerkUserId` and
`readerClerkUserId` on the list tables) — `importantDates` is the exception,
since it is scoped through the person it belongs to. `SessionGuard` is a UX
redirect for a session that vanished, and is not a security boundary.

### Rate limiting

Two independent systems. The first four buckets:

| Bucket | Limit | Where |
| --- | --- | --- |
| AI generations | 10 per user per UTC day | `recommendationUsage` |
| `create_person` | 50 per day | `rateLimitBuckets` |
| `create_date` | 100 per day | `rateLimitBuckets` |
| `save_idea` | 50 per day | `rateLimitBuckets` |

The same table holds the rest: the six of «Mi lista» (`create_list_item`,
`import_list`, `invite_list`, `create_managed_list`, `list_photo_upload` and
`claim_list_item`), plus buckets for sharing a profile, gift history and
generation attempts. The figures are in [`docs/security.md`](docs/security.md) §4.

The generation counter is fail-closed and its `reserve`/`refund` mutations are
guarded by the shared `CONVEX_SERVER_SECRET`, so an authenticated browser client
cannot call `refund` and reset its own quota.

### Data and jobs

Twenty-four Convex tables: `people`, `importantDates`, `userSettings`,
`emailNotifications`, `pushSubscriptions`, `recommendationUsage`,
`rateLimitBuckets`, `recommendations`, `savedIdeas`, `ideaGivers`, `giftHistory`,
`giftAskDismissals`, `personShares`, `hiddenPeople`, `apiKeys`, `aiKeys`, `aiSpend`,
and the seven of
«Mi lista»: `listItems`, `listAbout`, `listShares`, `listClaims`, `listBlocks`,
`listInviteEmails` and `managedLists`. The map of what each one is for lives in
[`docs/estructura.md`](docs/estructura.md).

Two crons. `"send daily birthday email reminders"`, `0 8 * * *`, runs
`internal.emails.runDailyEmailNotifications`: it walks the users one at a time,
sends each of them batched HTML through the Resend REST API without the SDK, and
writes dedupe rows keyed by date, occurrence year and lead time, so a restart
cannot send the same reminder twice. `"delete list photos that no item uses"`,
`30 3 * * *`, runs `internal.lists.sweepOrphanPhotos` and removes uploaded photos
that never ended up on a list item.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript 6 · Tailwind CSS 4 ·
[Convex](https://convex.dev) 1.52 · [Clerk](https://clerk.com) 7 ·
[AI SDK](https://sdk.vercel.ai) 7 with Google Gemini 4 Helium · Zod 4 ·
react-hook-form · [Base UI](https://base-ui.com) primitives following shadcn
conventions · next-themes · Resend · Web Push · Vitest.

## Running it locally

Node 22 or newer, declared once in `.nvmrc` and mirrored by `engines` in
`package.json`. CI reads that same file rather than pinning a version of its own.

Do the accounts first, then let `npx convex dev` link the project before you set
anything on the Convex side — `npx convex env set` reads `CONVEX_DEPLOYMENT` out of
`.env.local` and exits with `No CONVEX_DEPLOYMENT set` without it. So the sequence
is: link, set the two Convex variables, run `npx convex dev` again.

1. Create a free [Clerk](https://clerk.com) application and copy the publishable
   and secret keys.
2. In Clerk, go to **Configure → JWT Templates** and create one from the
   **Convex** preset, then copy its Issuer URL. Then activate the **Convex**
   integration and, under **Sessions → Claims**, add the same user claims to the
   session token: `"email": "{{user.primary_email_address}}"`, `"name":
   "{{user.full_name}}"` and `"given_name": "{{user.first_name}}"` (add `email`
   to the template too). Convex reads them from the token (`identity.email` in
   `convex/settings.ts`, the owner's name in `convex/lists.ts`): without `email`
   the reminder cron has nobody to write to and stays silent.
3. Create a free [Convex](https://convex.dev) project.
4. Get a [Google AI Studio](https://aistudio.google.com) API key. Quota is counted
   **per project**, not per key, so use a project of your own.

Then:

```bash
git clone https://github.com/jm-fuster/PickPal.git
cd PickPal
npm install
cp .env.example .env.local        # fill it in — see Configuration below
```

Link the Convex project. This first push fails with *"Environment variable
CLERK_JWT_ISSUER_DOMAIN is used in auth config file but its value was not set"* —
that is expected, and the next two commands are what fix it:

```bash
npx convex dev --once     # writes CONVEX_DEPLOYMENT and NEXT_PUBLIC_CONVEX_URL into .env.local
```

Generate the shared secret, and keep the value — it has to go in two places:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Put that 64-character string into `CONVEX_SERVER_SECRET` in `.env.local`, and then
give Convex the same one:

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-issuer.clerk.accounts.dev
npx convex env set CONVEX_SERVER_SECRET paste-the-same-value-here
```

Now two terminals, both long-running:

```bash
npx convex dev    # keeps watching and pushing convex/ while you work
```

```bash
npm run dev       # http://localhost:3000
```

**What works with only Clerk and Convex configured:** people, dates,
saved ideas, My list and account deletion. `POST /api/recommendations` answers
503 until the AI keys are in place, and emails and push notices silently never
send. That is the designed
failure mode rather than a broken install.

## Configuration

The variables live in three different places, and conflating them is the usual way
to lose an afternoon.

**Next.js** — `.env.local` locally, project settings on Vercel:

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | yes | Clerk → API keys (`pk_test_…`) |
| `CLERK_SECRET_KEY` | yes | Clerk → API keys (`sk_test_…`) |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | yes | `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | yes | `/sign-up` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | yes | `/seres-queridos` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | yes | `/seres-queridos` |
| `NEXT_PUBLIC_CONVEX_URL` | yes | written by `npx convex dev` |
| `CONVEX_DEPLOYMENT` | yes | written by `npx convex dev` |
| `CONVEX_SERVER_SECRET` | yes | **The same value must also exist in Convex.** Missing here, `/api/recommendations` answers 503; present but different from the Convex one, it answers 429 `No autorizado.` |
| `GOOGLE_GENERATIVE_AI_API_KEY` | yes | aistudio.google.com |
| `PEXELS_API_KEY` | no | stock photos on idea cards; degrades quietly |
| `BRANDFETCH_CLIENT_ID` | no | brand-store links; degrades quietly |

**The Convex deployment** — `npx convex env set NAME value`, plus `--prod` for
production:

| Variable | Required | Notes |
| --- | --- | --- |
| `CLERK_JWT_ISSUER_DOMAIN` | yes | the Issuer of the `convex` JWT template |
| `CONVEX_SERVER_SECRET` | yes | the same value as in Next.js |
| `RESEND_API_KEY` | for email | `convex/emails.ts` throws without it |
| `EMAIL_FROM` | no | falls back to a `PickPal <…>` default |
| `EMAIL_UNSUBSCRIBE_SECRET` | for email | signs the unsubscribe link in each reminder; at least 32 characters |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | for push | without all three, push notices are skipped |

**Vercel only** — `CONVEX_DEPLOY_KEY`. You generate it in the Convex dashboard,
not from the CLI.

<details>
<summary><strong>Deploying to Vercel and Convex</strong></summary>

1. Import the repository into Vercel.
2. Add the Next.js variables from the table above to **Settings → Environment
   Variables** — all of them except `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL`,
   which are local-only; the build derives the URL itself from `CONVEX_DEPLOY_KEY`.
3. Override the build command with `npx convex deploy --cmd 'npm run build'`, and
   add `CONVEX_DEPLOY_KEY`.
4. Add the domain Vercel assigns you to **Clerk → Domains**, and point
   `CLERK_JWT_ISSUER_DOMAIN` at your production Clerk instance.
5. **Before the first build**, set the Convex-side variables against production
   from your machine: `npx convex env set CLERK_JWT_ISSUER_DOMAIN <prod issuer> --prod`
   and `npx convex env set CONVEX_SERVER_SECRET <the same value you gave Vercel> --prod`.
   Until they exist, every build dies at `npx convex deploy` on the same auth-config
   check as the local setup. If you have already pushed, set them and redeploy.

`CONVEX_DEPLOY_KEY` decides which Convex deployment the build targets *and*
overwrites `NEXT_PUBLIC_CONVEX_URL` during the build, so changing only the URL
will not move you between deployments.

Every push to `main` redeploys. `vercel.json` skips Vercel builds for
`dependabot/*` branches, since CI already covers them.

</details>

## The design system

The part I am most attached to, and the part you cannot see from the outside: the
design system is checked against the code rather than merely described.

`npm run token-map` runs `scripts/token-map.mjs`, which joins a committed dump of
the Figma variables (`design/figma-tokens.snapshot.json`) with the real custom
properties in `src/app/globals.css`, writes the correspondence table to
[`docs/token-map.md`](docs/token-map.md), and exits non-zero **only** on
divergences, stale registry entries or conflicts that have not been declared in
`design/token-divergences.json`. A
check that goes permanently red teaches you to ignore it, so anything we chose to
live with has to be written down with a reason next to it. The current state is 75
variables mirrored and zero undeclared divergences.

Two other things that came out of doing it properly:

- Every colour token in [`docs/design-system.md`](docs/design-system.md) carries a
  measured contrast ratio rather than an opinion.
- `--primary` was split into `--primary` and `--brand`, and `--secondary` into
  `--secondary` and `--brand-secondary`, because a single token was being asked to
  satisfy two contradictory WCAG requirements at once.

On accessibility, the honest version: the skip link is real
(`src/app/(app)/layout.tsx`, `href="#contenido"`), the Figma file meets AA and the
code has caught up with it, `aria-live` and `role="status"` mark around twenty live regions
between them rather than everywhere they could, and
lint still flags two raw `<img>` uses for the generated avatars.

## Quality gates

```bash
npm test        # 993 tests across 67 files
npm run lint
npm run build
```

CI (`.github/workflows/ci.yml`) runs on every push to `main` and every pull
request, on Node 22: `npm ci`, `npx tsc --noEmit`,
`npx tsc -p convex/tsconfig.json --noEmit`, `npm test`, `npm run lint` and
`npm run build`. That second type-check exists because Convex has its own
tsconfig — without it, Convex-only type errors sail through CI and fail the
Vercel deploy instead. Lint and build are there for the same reason: a major
bump in the tooling can break both without `tsc` or the tests noticing. A second
job auto-squash-merges Dependabot patch and minor bumps once the first one is
green.

## Documentation

| File | What it is |
| --- | --- |
| [`docs/security.md`](docs/security.md) | The trust model, twelve mandatory patterns, a PR checklist keyed to whichever path you touched, an explicit "not implemented yet, and why" section, and a Dependabot post-mortem |
| [`docs/ia-regalos.md`](docs/ia-regalos.md) | The AI pipeline and its three layers of defence. Stale on route paths and the store count — trust the code |
| [`docs/email-notifications.md`](docs/email-notifications.md) | The daily cron end to end, and why the toggle ships off |
| [`docs/tech-stack.md`](docs/tech-stack.md) | Why Convex over Prisma, Clerk over NextAuth, Resend without its SDK. Its intro still says "Next.js 14+" |
| [`docs/figma-tokens.md`](docs/figma-tokens.md) | The normative rulebook for the Figma file: the four-layer model, alias rules, and the requirement that every token is born with a description |
| [`docs/encargo-*.md`](docs) | The brief for each feature, written before the code and closed with the decisions taken in its design interview: shared profiles, saved ideas by occasion, My list (one annex per phase) and lists kept for a child |
| [`docs/token-map.md`](docs/token-map.md) | Generated by `npm run token-map` |
| [`docs/design-system.md`](docs/design-system.md) | A decision log: 3,300 lines, no table of contents, and a dated work journal in its second half. Good for the reasoning, bad for looking up a token |

[`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md) are this project's
contributor rulebook. They are short, and they exist to point at the three
documents you are expected to read before touching security, tokens or the design
system.

Some files under `docs/` predate the current routes and survive only as history.
The routes in this README came out of `npm run build`.

## Contributing

Issues and pull requests are welcome. For anything large, open an issue first so
we can agree on the shape before you write it. See
[`CONTRIBUTING.md`](CONTRIBUTING.md) — and note that it is currently out of date in
a few places that this README supersedes. It opens with an English summary; the
rest of it, like everything under `docs/`, is in Spanish.

Found a security bug? Do not open an issue — [`SECURITY.md`](SECURITY.md) says
where to send it, in English and Spanish.

## Credits

The code is © Jorge Molina Fuster, all rights reserved. Some of what ships alongside it is not mine:

- **Avatars.** DiceBear's *dylan* style, a remix of a Figma Community file by
  **Natalia Spivak**, used under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). PickPal renders it for
  every person, so the credit is here and in the app's own credits, on `/terminos`.
- **Store logos** in `public/stores/` are their owners' trademarks, used for
  identification.
- **Stock photography** on idea cards comes from Pexels, linked from the
  credits on `/terminos`.
- **Type** is Geist for the interface and Fraunces for headings.

## License

© Jorge Molina Fuster. All rights reserved. See [LICENSE](LICENSE).
