# API pública y servidor MCP de «Mi lista»

Para apuntar cosas en «Mi lista» (o en las listas que llevas para otra persona)
desde fuera de la app: un script que trae la lista de otra web, o un asistente
de IA conectado por MCP que la rellena por ti. Decisiones de seguridad en
[`security.md`](security.md) §13; código en
[`convex/publicApi.ts`](../convex/publicApi.ts),
[`convex/apiAccess.ts`](../convex/apiAccess.ts) y
[`convex/apiKeys.ts`](../convex/apiKeys.ts).

## Alcance

Solo «Mi lista» y las listas a cargo, y solo sus elementos: título, enlace,
nota, precio aproximado, foto y «lo que más ilusión te haría». La API **no**
llega a los seres queridos ni a sus fechas, notas o alergias, ni a quién lee la
lista, ni a lo que han marcado otros, ni a la nota o el cumpleaños de la lista.
Las fotos se ven por `photoUrl` en los dos sitios, pero solo se ponen por MCP
(ver «Poner una foto»); REST no tiene ruta para subirlas.

## Claves

Se crean en **Ajustes → Acceso para otras apps**. Cada clave lleva:

| | Opciones |
|---|---|
| Permisos | `list:read` (ver), `list:write` (apuntar y editar), `list:delete` (borrar). Por separado: para traer una lista basta con los dos primeros. |
| Listas | «Mi lista» y/o cualquiera de las que llevas. La clave no ve las demás, ni para decir que existen. |
| Caducidad | 7 días, 30 días, 3 meses o 1 año. Siempre caduca. |

La clave (`pickpal_` + 43 caracteres) se enseña **una sola vez**. PickPal guarda
solo su SHA-256, así que no se puede recuperar: si se pierde, se revoca y se
crea otra. Revocar es inmediato. Como mucho 10 claves por cuenta y 10 creadas
al día. Borrar la cuenta borra las claves.

Va siempre en la cabecera:

```
Authorization: Bearer pickpal_…
```

Nunca en la dirección: no se acepta ahí, porque las direcciones acaban en
registros.

## Dónde

Las dos cosas viven en el dominio HTTP del deployment de Convex
(`CONVEX_SITE_URL`, `https://<deployment>.convex.site`). Ajustes enseña las
direcciones exactas al crear la clave.

- API: `https://<deployment>.convex.site/api/v1`
- MCP: `https://<deployment>.convex.site/mcp`

No se aceptan llamadas desde un navegador (cualquier petición con cabecera
`Origin` recibe 403, y no hay CORS): la clave no debe vivir en una página web.

## MCP

Servidor MCP por HTTP (Streamable HTTP, sin estado y sin SSE), con la clave
como cabecera. En Claude Code:

```bash
claude mcp add --transport http pickpal https://<deployment>.convex.site/mcp \
  --header "Authorization: Bearer pickpal_…"
```

En otros clientes (Claude Desktop, Cursor…), el mismo URL con la misma
cabecera. Los clientes que solo saben conectar con OAuth (por ejemplo, los
conectores personalizados de claude.ai) no sirven todavía: ver «Lo que NO está
implementado» en `security.md`.

Herramientas (solo salen las que permite la clave):

| Herramienta | Permiso | Qué hace |
|---|---|---|
| `list_lists` | ninguno | Listas, permisos y caducidad de la clave |
| `get_items` | `list:read` | Elementos de una lista, en su orden |
| `add_items` | `list:write` | Apunta de 1 a 100; varios van todos o ninguno |
| `update_item` | `list:write` | Cambia campos sueltos; `null` quita enlace, nota o precio; `favorite` |
| `create_photo_upload` | `list:write` | Dirección temporal para subir la foto de un elemento |
| `set_item_photo` | `list:write` | Pone la foto subida; si ya tenía una, la cambia |
| `delete_item` | `list:delete` | Borra; `reason: "got"` es «Ya lo tengo» |

`list` es `"own"` (la tuya) o el id de una lista a cargo, y se puede omitir si
la clave cubre una sola lista. Un ejemplo de lo que se le puede pedir al
asistente: «Esta es mi lista de deseos de Amazon: [pegada]. Pásala a mi lista
de PickPal con enlace y precio, sin repetir lo que ya tenga.»

### Poner una foto

Son tres pasos, porque un asistente no puede mandar una foto dentro de una
llamada de MCP (tendría que escribirla entera en base64):

1. `create_photo_upload` con el `itemId` → `{ uploadUrl, method,
   contentTypes, maxBytes, maxSidePixels }`.
2. Mandar el archivo tal cual a `uploadUrl`, con su `Content-Type` (sin él no
   vale). La dirección dura alrededor de una hora y no lleva la clave. Responde
   `{"storageId": "…"}`.

   ```bash
   curl -sS -X POST -H 'Content-Type: image/jpeg' --data-binary @foto.jpg '<uploadUrl>'
   ```
3. `set_item_photo` con el `itemId` y ese `storageId` → el elemento, con su `photoUrl`.

JPG, PNG o WebP (sin animar) de como mucho 1,5 MB y 4096 px por lado. PickPal
le quita al archivo la ubicación y los demás metadatos, pero no lo reduce: si
se pasa, lo encoge antes el asistente (con 1200 px por el lado largo sobra). Un
`storageId` vale una vez.

El paso 2 lo da el asistente, así que tiene que poder mandar un archivo por
HTTP: Claude Code y los que tienen terminal pueden; uno que solo sepa llamar a
herramientas, no. PickPal no descarga la imagen de un enlace, a propósito
(`security.md` §13).

## REST

Respuestas en JSON. Los errores: `{"error": {"code": "...", "message": "..."}}`,
con el mensaje en español, el mismo que vería la app.

| Método y ruta | Permiso | Cuerpo / respuesta |
|---|---|---|
| `GET /api/v1/me` | — | `{ name, scopes, expiresAt, lists: [{ id, kind, forName }] }` |
| `GET /api/v1/lists/{list}/items` | `list:read` | `{ list, items: [{ id, title, url, note, favorite, priceCents, photoUrl, createdAt }] }` |
| `POST /api/v1/lists/{list}/items` | `list:write` | Un elemento `{ title, url?, note?, priceCents? }` o `{ items: [...] }` (1–100). → `201 { list, ids }` |
| `PATCH /api/v1/items/{id}` | `list:write` | `{ title?, url?, note?, priceCents?, favorite? }`; `null` quita. → el elemento |
| `DELETE /api/v1/items/{id}` | `list:delete` | `?reason=got` opcional. → `{ deleted }` |

`{list}` es `own` o el id de una lista a cargo.

```bash
curl -sS https://<deployment>.convex.site/api/v1/lists/own/items \
  -H "Authorization: Bearer $PICKPAL_KEY" \
  -H "Content-Type: application/json" \
  -d '{"items":[{"title":"Auriculares","url":"https://…","priceCents":4999},{"title":"Libro de cerámica"}]}'
```

| Estado | Cuándo |
|---|---|
| 400 `invalid_request` / `invalid_json` | Cuerpo mal formado o que no pasa la validación de la app (el mensaje dice cuál; en lotes, con «Fila N:») |
| 401 `unauthorized` | Sin clave, mal formada, revocada o caducada (no se distingue) |
| 403 `forbidden` | La clave no tiene ese permiso, o la llamada viene de un navegador |
| 404 `not_found` | La lista o el elemento no existe, es de otro o la clave no lo cubre (no se distingue) |
| 405 `method_not_allowed` | La ruta existe pero no con ese método; la cabecera `Allow` dice cuáles valen |
| 413 `payload_too_large` | Cuerpo de más de 512 KB |
| 429 `rate_limited` | Se acabó un cupo diario |

## Límites

Los de la app, más uno propio. Todos por usuario y día UTC, sumando todas sus
claves y lo que haga en la app:

- 1.000 llamadas a la API o herramientas de MCP (`api_request`), también las que
  fallan. Conectarse al MCP (`initialize`, `ping`, `tools/list`) no cuenta.
- 100 elementos apuntados de uno en uno (`create_list_item`).
- 5 lotes de varios elementos (`import_list`), de hasta 100 cada uno.
- 30 subidas de fotos (`list_photo_upload`), una por `create_photo_upload`.
- 100 elementos por lista y 5 «lo que más ilusión te haría».
