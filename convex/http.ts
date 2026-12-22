import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { escapeHtml, APP_BASE_URL } from "./emails";
import { isValidUnsubscribeRequest } from "./unsubscribe";
import { API_PREFIX, mcp, mcpMethodNotAllowed, restApi } from "./publicApi";

const http = httpRouter();

/**
 * Página mínima para quien abre el enlace de baja en el navegador. Sin estilos
 * de la app ni scripts: solo texto y, en la de confirmar, un formulario.
 */
function page(title: string, body: string, status = 200): Response {
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(title)} · PickPal</title></head>
<body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#FBF7EE;color:#302621;margin:0;padding:48px 16px;">
<main style="max-width:420px;margin:0 auto;line-height:1.5;">
<h1 style="font-size:22px;font-weight:600;margin:0 0 12px;">${escapeHtml(title)}</h1>
${body}
</main></body></html>`;
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
    },
  });
}

const invalid = () =>
  page(
    "Este enlace no vale",
    `<p>Puede que esté incompleto. Los recordatorios también se apagan desde <a href="${APP_BASE_URL}/settings">Ajustes</a>.</p>`,
    400,
  );

function params(req: Request): { u: string; t: string } {
  const url = new URL(req.url);
  return { u: url.searchParams.get("u") ?? "", t: url.searchParams.get("t") ?? "" };
}

/**
 * Abrir el enlace no da de baja: los antivirus y las vistas previas de los
 * clientes de correo abren los enlaces solos. Solo enseña un botón que hace el
 * POST de abajo.
 */
http.route({
  path: "/baja",
  method: "GET",
  handler: httpAction(async (_ctx, req) => {
    const { u, t } = params(req);
    if (!(await isValidUnsubscribeRequest(u, t))) return invalid();
    const action = `?u=${encodeURIComponent(u)}&t=${encodeURIComponent(t)}`;
    return page(
      "¿Dejar de recibir recordatorios?",
      `<p>Dejarás de recibir los correos que te avisan de las fechas que se acercan. Puedes volver a activarlos cuando quieras desde Ajustes.</p>
<form method="post" action="${escapeHtml(action)}">
<button type="submit" style="font:inherit;font-weight:600;background:#F1704B;color:#fff;border:0;border-radius:8px;padding:10px 20px;cursor:pointer;">Dejar de recibirlos</button>
</form>`,
    );
  }),
});

/**
 * La baja de verdad. La usan el botón de la página y el «Anular suscripción»
 * de Gmail, que manda `List-Unsubscribe=One-Click` (RFC 8058) sin cookies ni
 * sesión: por eso la autoriza la firma del enlace y no una sesión.
 */
http.route({
  path: "/baja",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const { u, t } = params(req);
    if (!(await isValidUnsubscribeRequest(u, t))) return invalid();
    await ctx.runMutation(internal.unsubscribe.disableEmailReminders, { clerkUserId: u });
    return page(
      "Hecho",
      `<p>Ya no te llegarán recordatorios por correo. Si cambias de idea, actívalos otra vez en <a href="${APP_BASE_URL}/settings">Ajustes</a>.</p>`,
    );
  }),
});

// API pública y servidor MCP de «Mi lista», con claves de API de grano fino
// (convex/publicApi.ts, docs/api.md, docs/security.md §13). Sin ruta OPTIONS a
// propósito: sin respuesta CORS, un navegador no puede llamarlas. PUT no lo usa
// ninguna ruta, pero se registra para que `restApi` conteste 405 y no el 404
// del router.
for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"] as const) {
  http.route({ pathPrefix: API_PREFIX, method, handler: restApi });
}
http.route({ path: "/mcp", method: "POST", handler: mcp });
for (const method of ["GET", "PUT", "PATCH", "DELETE"] as const) {
  http.route({ path: "/mcp", method, handler: mcpMethodNotAllowed });
}

export default http;
