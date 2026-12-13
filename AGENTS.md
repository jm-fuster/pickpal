<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

`node_modules/convex/docs/index.md` lists every page.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

# Seguridad

Antes de añadir endpoints, mutations Convex, rutas o variables de entorno, **lee [`docs/security.md`](docs/security.md)**. Contiene los patrones obligatorios (auth, ownership, validación, rate limit, sanitización de errores) y el checklist de PR. Actualízalo en el mismo commit si introduces un patrón nuevo o tomas una decisión explícita de "ahora no".

# Tokens en Figma

Antes de crear, renombrar, reasignar o borrar una variable, un estilo de texto o un estilo de efecto en el archivo Figma, **lee [`docs/figma-tokens.md`](docs/figma-tokens.md)**: el modelo canónico de cuatro capas (primitivo · semántico · marca · componente), las reglas de alias, scope y publicación, y las divergencias asumidas de este archivo respecto al modelo.

**Regla que no se salta: toda variable y todo estilo nuevo nace con una descripción de cómo y dónde se usa.** Sin descripción el token no está terminado. La fórmula y los recortes están en ese documento; el registro de decisiones del archivo, en [`docs/design-system.md`](docs/design-system.md).

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
