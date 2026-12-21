import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { forEachUserToNotify, type EventToNotify } from "./notifications";
import type { ListUpdate } from "./listUpdates";
import { giftStatusText, ideasPath, occasionPath } from "./pushMessage";
import { unsubscribeUrl } from "./unsubscribe";
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_FROM = "PickPal <hola@pickpal.jorgemolinafuster.com>";
// El remitente no recibe correo (su subdominio es un CNAME a Vercel), así que
// las respuestas van al buzón de contacto que publican /privacidad y /terminos.
const REPLY_TO = "pickpal@jorgemolinafuster.com";
export const APP_BASE_URL = "https://pickpal.jorgemolinafuster.com";
const LOGO_DATA_URI = `${APP_BASE_URL}/logo-mark-email.png`;
const GIFT_ICON_DATA_URI = `${APP_BASE_URL}/gift-icon-email.png`;

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Codifica una URL para incrustarla en `url('…')` dentro de un atributo
 * `style`. `escapeHtml` NO sirve para este contexto: convierte `'` en `&#39;`,
 * y el parser HTML del cliente de correo lo decodifica de vuelta a `'` ANTES
 * de que el CSS se interprete, así que la comilla reaparece, cierra el `url()`
 * y lo que venga detrás se lee como más declaraciones CSS. El percent-encoding
 * sí sobrevive al viaje: es válido dentro de una URL e inerte en CSS.
 *
 * `convex/validators.ts` ya rechaza estos caracteres en `avatarUrl` al
 * guardarlo; esto es la segunda capa, y la que protege a los documentos que se
 * guardaron antes de que existiera la primera.
 */
export function encodeCssUrl(url: string): string {
  return url.replace(
    /['"()\\\s]/g,
    (c) => `%${c.charCodeAt(0).toString(16).padStart(2, "0").toUpperCase()}`,
  );
}

function avatarHtml(name: string, avatarUrl?: string): string {
  if (avatarUrl) {
    // Use background-image instead of <img> so Gmail dark mode doesn't apply image filters
    return `<div role="img" aria-label="${escapeHtml(name)}"
      style="width:44px;height:44px;border-radius:50%;overflow:hidden;
      background-image:url('${escapeHtml(encodeCssUrl(avatarUrl))}');background-size:cover;
      background-position:center;border:2px solid #3D5040;box-sizing:border-box;
      display:block;"></div>`;
  }
  const initial = escapeHtml(name.trim().charAt(0).toUpperCase());
  return `<table cellpadding="0" cellspacing="0" width="44" height="44"
    style="width:44px;height:44px;border-radius:50%;overflow:hidden;">
    <tr>
      <td width="44" height="44" bgcolor="#3D5040" align="center" valign="middle"
        style="background-color:#3D5040;width:44px;height:44px;border-radius:50%;
        font-size:18px;font-weight:700;color:#FBF7EE;text-align:center;
        font-family:system-ui,-apple-system,sans-serif;">${initial}</td>
    </tr>
  </table>`;
}

/**
 * «Laura tiene 3 cosas en su lista que nadie ha marcado todavía», enlazado a
 * la sección de la lista en su ficha (decisión 18 de docs/encargo-lista.md).
 * Debajo, si a quien lo recibe le faltan por comprar cosas de esa lista que
 * marcó con «Lo regalo yo», una segunda línea con cuántas, con el mismo enlace.
 * Solo cifras: el correo pasa por Resend y no lleva títulos de la lista.
 * Vacío si las dos cifras son 0 o no llegan.
 */
export function listLineHtml(
  e: Pick<EventToNotify, "personId" | "personName" | "listUnclaimed" | "listMine">,
): string {
  const libres = e.listUnclaimed ?? 0;
  const mias = e.listMine ?? 0;
  const href = `${APP_BASE_URL}/seres-queridos/${encodeURIComponent(e.personId)}#lista`;
  const linea = (texto: string) => `<div style="font-size:12px;margin-top:6px;">
                  <a href="${href}" style="color:#FBF7EE;text-decoration:underline;">${texto}</a>
                </div>`;
  const lineas = [];
  if (libres > 0) {
    const cosas = libres === 1 ? "1 cosa" : `${libres} cosas`;
    lineas.push(
      linea(`${escapeHtml(e.personName)} tiene ${cosas} en su lista que nadie ha marcado todavía`),
    );
  }
  if (mias > 0) {
    lineas.push(
      linea(
        mias === 1
          ? "Te queda 1 cosa de su lista por comprar"
          : `Te quedan ${mias} cosas de su lista por comprar`,
      ),
    );
  }
  return lineas.join("\n                ");
}

/** Cómo va el regalo de esa ocasión. Vacío si aún no ha elegido ninguno. */
export function giftLineHtml({ giftsToBuy }: Pick<EventToNotify, "giftsToBuy">): string {
  if (giftsToBuy === undefined) return "";
  const listo = giftsToBuy === 0;
  return `<div style="font-size:13px;color:${listo ? "#a8c0a0" : "#FBF7EE"};margin-top:6px;">${
    listo ? "&#10003; " : ""
  }${giftStatusText(giftsToBuy)}</div>`;
}

function formatEventCard(e: EventToNotify): string {
  const dd = String(e.day).padStart(2, "0");
  const mm = String(e.month).padStart(2, "0");
  const daysText =
    e.daysUntil === 0
      ? "hoy"
      : e.daysUntil === 1
        ? "mañana"
        : `en ${e.daysUntil} días`;

  return `
    <table cellpadding="0" cellspacing="0" width="100%"
      style="background-color:#2D4033;border-radius:10px;margin-bottom:10px;">
      <tr>
        <td bgcolor="#2D4033"
          style="padding:14px 18px;background-color:#2D4033;border-radius:10px;">
          <table cellpadding="0" cellspacing="0" width="100%">
            <tr>
              <td style="width:44px;vertical-align:middle;padding-right:14px;">
                ${avatarHtml(e.personName, e.personAvatarUrl)}
              </td>
              <td style="vertical-align:middle;">
                <div style="font-size:15px;font-weight:600;color:#FBF7EE;">${escapeHtml(e.personName)}</div>
                <div style="font-size:13px;color:#a8c0a0;margin-top:2px;">${escapeHtml(e.label)} &middot; ${dd}/${mm}</div>
                <div style="font-size:12px;font-weight:600;color:#F1704B;margin-top:2px;">${daysText}</div>
                ${giftLineHtml(e)}
                ${listLineHtml(e)}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>`;
}

function buildSubject(events: EventToNotify[]): string {
  if (events.length === 1) {
    const e = events[0];
    const when =
      e.daysUntil === 0
        ? "hoy"
        : e.daysUntil === 1
          ? "mañana"
          : `en ${e.daysUntil} días`;
    return `PickPal · ${e.label} de ${e.personName} ${when}`;
  }
  return `PickPal · ${events.length} ocasiones próximas`;
}

export function ctaHtml(href: string, label: string, withGiftIcon: boolean, quiet = false): string {
  // El discreto no lleva a hacer nada: solo borde, sin relleno coral.
  const fill = quiet ? "border:1px solid #5a7a5e;color:#FBF7EE;" : "background-color:#F1704B;color:#ffffff;";
  const icon = withGiftIcon
    ? `<span aria-hidden="true"
          style="display:inline-block;width:16px;height:16px;background-image:url('${GIFT_ICON_DATA_URI}');
          background-size:16px 16px;background-repeat:no-repeat;background-position:center;
          vertical-align:middle;margin-right:7px;position:relative;top:-1px;"></span
        >`
    : "";
  return `
    <div style="text-align:center;margin:28px 0 8px;">
      <a href="${href}"
         style="display:inline-block;${fill}text-decoration:none;
                font-size:14px;font-weight:600;padding:12px 24px;border-radius:8px;
                letter-spacing:0.01em;white-space:nowrap;">
        ${icon}<span style="vertical-align:middle;">${label}</span>
      </a>
    </div>`;
}

/** El botón según cómo va el regalo. `label` sin escapar: lo comparten el HTML y el texto. */
function reminderCta(events: EventToNotify[]): { href: string; label: string; gift: boolean; quiet: boolean } {
  if (events.length !== 1) {
    return { href: `${APP_BASE_URL}/seres-queridos`, label: "Ver próximas ocasiones", gift: true, quiet: false };
  }
  const e = events[0];
  if (e.giftsToBuy === undefined) {
    return { href: `${APP_BASE_URL}${ideasPath(e)}`, label: `Ideas para ${e.personName}`, gift: true, quiet: false };
  }
  const listo = e.giftsToBuy === 0;
  return {
    href: `${APP_BASE_URL}${occasionPath(e)}`,
    label: listo ? "Ver su ficha" : e.giftsToBuy === 1 ? "Ver el regalo" : "Ver los regalos",
    gift: false,
    quiet: listo,
  };
}

function buildCta(events: EventToNotify[]): string {
  const { href, label, gift, quiet } = reminderCta(events);
  return ctaHtml(href, escapeHtml(label), gift, quiet);
}

/**
 * La carcasa común de los correos: página oscura, cabecera con el logo y un
 * subtítulo, cuerpo y pie. `body` y `footer` llegan ya escapados.
 */
export function emailShell({
  subtitle,
  body,
  footer,
}: {
  subtitle: string;
  body: string;
  footer: string;
}): string {
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
</head>
<body style="margin:0;padding:0;background-color:#141e17;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" bgcolor="#141e17"
    style="background-color:#141e17;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">

          <!-- Header -->
          <tr>
            <td bgcolor="#2D4033"
              style="background-color:#2D4033;border-radius:12px 12px 0 0;padding:24px 32px;">
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:12px;">
                    <div role="img" aria-label="PickPal"
                      style="width:36px;height:36px;background-image:url('${LOGO_DATA_URI}');
                      background-size:36px 36px;background-repeat:no-repeat;
                      background-position:center;display:block;"></div>
                  </td>
                  <td style="vertical-align:middle;">
                    <div style="font-size:20px;font-weight:700;color:#FBF7EE;letter-spacing:-0.01em;">PickPal</div>
                    <div style="font-size:12px;color:#a8c0a0;margin-top:2px;">${subtitle}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td bgcolor="#1E2D24"
              style="background-color:#1E2D24;padding:24px 24px 8px;">
              ${body}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td bgcolor="#1E2D24"
              style="background-color:#1E2D24;border-radius:0 0 12px 12px;padding:12px 24px 24px;">
              <p style="margin:0;font-size:12px;color:#5a7a5e;line-height:1.6;">
                ${footer}
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function whenText(daysUntil: number): string {
  return daysUntil === 0 ? "hoy" : daysUntil === 1 ? "mañana" : `en ${daysUntil} días`;
}

// ─── Lo nuevo en las listas que te comparten (convex/listUpdates.ts) ─────────

type ListUpdateLine = Pick<ListUpdate, "ownerName" | "managed" | "personId" | "count">;

/** «Marta ha apuntado 3 cosas nuevas en su lista». Una lista a cargo no dice de quién es. */
export function listUpdateText(u: ListUpdateLine): string {
  const cosas = u.count === 1 ? "1 cosa nueva" : `${u.count} cosas nuevas`;
  return `${u.ownerName} ha apuntado ${cosas} en ${u.managed ? "una lista que lleva" : "su lista"}`;
}

/** A la lista dentro de su ficha si la asociaste a una; si no, a «Seres queridos», donde están las recibidas. */
export function listUpdateHref(u: ListUpdateLine): string {
  return u.personId
    ? `${APP_BASE_URL}/seres-queridos/${encodeURIComponent(u.personId)}#lista`
    : `${APP_BASE_URL}/seres-queridos`;
}

function listUpdatesHtml(updates: ListUpdateLine[]): string {
  return updates
    .map(
      (u) => `<p style="margin:0 0 10px;font-size:14px;color:#FBF7EE;">${escapeHtml(listUpdateText(u))}.
                <a href="${listUpdateHref(u)}" style="color:#F1704B;text-decoration:underline;">Verla</a></p>`,
    )
    .join("\n              ");
}

function listUpdatesTextLines(updates: ListUpdateLine[]): string[] {
  return updates.map((u) => `- ${listUpdateText(u)}: ${listUpdateHref(u)}`);
}

function footerHtml(unsubscribe: string | null, what: string): string {
  return `Si no quieres seguir recibiendo ${what}, desactívalos en tus
                <a href="${APP_BASE_URL}/settings" style="color:#5a7a5e;text-decoration:underline;">ajustes</a>
                de PickPal${
                  unsubscribe
                    ? ` o <a href="${escapeHtml(unsubscribe)}" style="color:#5a7a5e;text-decoration:underline;">date de baja con un clic</a>`
                    : ""
                }.`;
}

/**
 * Correo solo con lo nuevo de las listas, para los días en que no sale ningún
 * recordatorio. Con una sola lista, el botón lleva a ella.
 */
export function buildListUpdatesEmail(
  updates: ListUpdateLine[],
  unsubscribe: string | null,
): OutgoingEmail {
  const single = updates.length === 1 ? updates[0] : null;
  const subject = single ? `PickPal · ${listUpdateText(single)}` : "PickPal · Novedades en las listas que te comparten";
  const body = single
    ? `<p style="margin:0 0 8px;font-size:15px;color:#FBF7EE;">${escapeHtml(listUpdateText(single))}.</p>
              ${ctaHtml(listUpdateHref(single), "Ver su lista", false)}`
    : listUpdatesHtml(updates);
  const text = [
    single ? `${listUpdateText(single)}.` : "Novedades en las listas que te comparten:",
    "",
    ...(single ? [`Ver su lista: ${listUpdateHref(single)}`] : listUpdatesTextLines(updates)),
    "",
    "--",
    `Si no quieres estos avisos, desactívalos en Ajustes: ${APP_BASE_URL}/settings`,
    ...(unsubscribe ? [`O date de baja con un clic: ${unsubscribe}`] : []),
  ].join("\n");
  return {
    subject,
    html: emailShell({ subtitle: "Novedades en una lista", body, footer: footerHtml(unsubscribe, "estos avisos") }),
    text,
    unsubscribeUrl: unsubscribe,
  };
}

/**
 * La versión en texto plano del recordatorio. Va junto al HTML: un correo solo
 * en HTML es una de las señales que llevan a Gmail a archivarlo en
 * Promociones, y es lo que ven los clientes que no pintan HTML.
 */
export function buildReminderText(
  events: EventToNotify[],
  unsubscribe: string | null,
  listUpdates: ListUpdateLine[] = [],
): string {
  const cta = reminderCta(events);
  const lines = [events.length === 1 ? "Tienes una ocasión próxima:" : "Tienes varias ocasiones próximas:", ""];
  for (const e of events) {
    const dd = String(e.day).padStart(2, "0");
    const mm = String(e.month).padStart(2, "0");
    lines.push(`- ${e.personName}: ${e.label}, ${dd}/${mm} (${whenText(e.daysUntil)})`);
    if (e.giftsToBuy !== undefined) lines.push(`  ${giftStatusText(e.giftsToBuy)}`);
    const libres = e.listUnclaimed ?? 0;
    const mias = e.listMine ?? 0;
    if (libres > 0) {
      lines.push(`  ${e.personName} tiene ${libres === 1 ? "1 cosa" : `${libres} cosas`} en su lista que nadie ha marcado todavía`);
    }
    if (mias > 0) {
      lines.push(mias === 1 ? "  Te queda 1 cosa de su lista por comprar" : `  Te quedan ${mias} cosas de su lista por comprar`);
    }
  }
  lines.push(
    "",
    `${cta.label}: ${cta.href}`,
    ...(listUpdates.length > 0 ? ["", "Y en las listas que te comparten:", ...listUpdatesTextLines(listUpdates)] : []),
    "",
    "--",
    `Si no quieres seguir recibiendo estos recordatorios, desactívalos en Ajustes: ${APP_BASE_URL}/settings`,
  );
  if (unsubscribe) lines.push(`O date de baja con un clic: ${unsubscribe}`);
  return lines.join("\n");
}

function buildHtml(
  events: EventToNotify[],
  unsubscribe: string | null,
  listUpdates: ListUpdateLine[] = [],
): string {
  const cards = events.map(formatEventCard).join("");
  const intro =
    events.length === 1
      ? "Tienes una ocasión próxima:"
      : "Tienes varias ocasiones próximas:";
  return emailShell({
    subtitle: "Recordatorio de ocasión",
    body: `<p style="margin:0 0 16px;font-size:15px;color:#a8c0a0;">${intro}</p>
              ${cards}
              ${buildCta(events)}${
                listUpdates.length > 0
                  ? `
              <div style="border-top:1px solid #2D4033;margin-top:20px;padding-top:16px;">
              ${listUpdatesHtml(listUpdates)}
              </div>`
                  : ""
              }`,
    footer: `Si no quieres seguir recibiendo estos recordatorios, desactívalos en tus
                <a href="${APP_BASE_URL}/settings" style="color:#5a7a5e;text-decoration:underline;">ajustes</a>
                de PickPal${
                  unsubscribe
                    ? ` o <a href="${escapeHtml(unsubscribe)}" style="color:#5a7a5e;text-decoration:underline;">date de baja con un clic</a>`
                    : ""
                }.`,
  });
}

/**
 * Aviso de que alguien te ha compartido su lista (docs/encargo-lista.md,
 * decisión 9, cambiada el 10-oct-2026). El nombre lo elige cada usuario en
 * Clerk, así que no prueba nada: el correo enseña también el email, que está
 * verificado. No lleva nada de la lista, porque sus elementos los escribe
 * otra persona y no deben viajar por correo.
 *
 * Con `managed` es una lista que el dueño lleva para otra persona, como un
 * hijo (docs/encargo-listas-ninos.md, decisión 7): «Marta te ha compartido una
 * lista en PickPal», sin decir para quién es. El nombre de un niño no pasa por
 * Resend; se ve al entrar en la app. Tampoco promete que el dueño no vea lo
 * que marcas: en esas listas ve qué está cogido.
 */
export function buildListInviteEmail({
  ownerName,
  ownerEmail,
  managed = false,
}: {
  ownerName?: string;
  ownerEmail?: string;
  managed?: boolean;
}): { subject: string; html: string; text: string } {
  const display = ownerName?.trim() || ownerEmail?.trim() || "Alguien";
  const oneLine = display.replace(/[\r\n]+/g, " ");
  const name = escapeHtml(oneLine);
  const emailLine =
    ownerName?.trim() && ownerEmail
      ? `<div style="font-size:13px;color:#a8c0a0;margin-top:2px;">${escapeHtml(ownerEmail)}</div>`
      : "";
  const who = ownerEmail ? escapeHtml(ownerEmail) : "otra cuenta de PickPal";
  const title = managed
    ? `${name} te ha compartido una lista en PickPal`
    : `${name} te ha compartido su lista`;
  const explanation = managed
    ? "Entra para ver de quién es y guardarla en su ficha. Podrás marcar lo que vas a regalar, para que nadie regale lo mismo dos veces."
    : "Son cosas que le haría ilusión recibir. Guárdala en su ficha y podrás marcar lo que vas a regalarle: no verá lo que marcas.";
  const card = `
    <table cellpadding="0" cellspacing="0" width="100%"
      style="background-color:#2D4033;border-radius:10px;margin-bottom:10px;">
      <tr>
        <td bgcolor="#2D4033"
          style="padding:16px 18px;background-color:#2D4033;border-radius:10px;">
          <div style="font-size:15px;font-weight:600;color:#FBF7EE;">${title}</div>
          ${emailLine}
          <div style="font-size:13px;color:#a8c0a0;margin-top:10px;line-height:1.5;">${explanation}</div>
        </td>
      </tr>
    </table>`;
  const plainWho = ownerEmail ?? "otra cuenta de PickPal";
  const plainTitle = managed
    ? `${oneLine} te ha compartido una lista en PickPal`
    : `${oneLine} te ha compartido su lista`;
  const text = [
    plainTitle + (ownerName?.trim() && ownerEmail ? ` (${ownerEmail})` : ""),
    "",
    explanation,
    "",
    `${managed ? "Ver la lista" : "Ver su lista"}: ${APP_BASE_URL}/seres-queridos`,
    "",
    "--",
    `Te llega porque ${plainWho} te ha dado acceso a ${managed ? "una lista" : "su lista"} en PickPal. Si no te interesa, pulsa «No me interesa» en la tarjeta de la app. Como mucho recibirás un aviso cada 30 días por cada persona.`,
  ].join("\n");
  return {
    text,
    subject: managed
      ? `${oneLine} te ha compartido una lista en PickPal`
      : `PickPal · ${oneLine} te ha compartido su lista`,
    html: emailShell({
      subtitle: "Lista compartida",
      body: `<p style="margin:0 0 16px;font-size:15px;color:#a8c0a0;">Tienes una lista nueva:</p>
              ${card}
              ${ctaHtml(`${APP_BASE_URL}/seres-queridos`, managed ? "Ver la lista" : "Ver su lista", false)}`,
      footer: `Te llega porque ${who} te ha dado acceso a ${managed ? "una lista" : "su lista"} en PickPal. Si no te
                interesa, pulsa «No me interesa» en la tarjeta de la app. Como mucho
                recibirás un aviso cada 30 días por cada persona.`,
    }),
  };
}

export type OutgoingEmail = {
  subject: string;
  html: string;
  /** Siempre con versión en texto: ver `buildReminderText`. */
  text: string;
  /**
   * Solo en los recordatorios: añade `List-Unsubscribe` y
   * `List-Unsubscribe-Post` (baja con un clic, RFC 8058). Ver unsubscribe.ts.
   */
  unsubscribeUrl?: string | null;
};

export async function sendEmail(to: string, email: OutgoingEmail): Promise<void> {
  const { subject, html, text, unsubscribeUrl: unsub } = email;
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("RESEND_API_KEY no configurada en Convex.");
  }
  const from = process.env.EMAIL_FROM ?? DEFAULT_FROM;

  const res = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to,
      reply_to: REPLY_TO,
      subject,
      html,
      text,
      ...(unsub
        ? {
            headers: {
              "List-Unsubscribe": `<${unsub}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          }
        : {}),
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Resend respondió ${res.status}: ${detail.slice(0, 200)}`);
  }
}

async function sendViaResend(
  to: string,
  events: EventToNotify[],
  unsubscribe: string | null,
  listUpdates: ListUpdateLine[] = [],
): Promise<void> {
  await sendEmail(to, {
    subject: buildSubject(events),
    html: buildHtml(events, unsubscribe, listUpdates),
    text: buildReminderText(events, unsubscribe, listUpdates),
    unsubscribeUrl: unsubscribe,
  });
}

/**
 * La programa `lists.grantAccess` al conceder un acceso nuevo. Es
 * `internalAction`: el destinatario sale de `userSettings.email` del lector,
 * nunca de un argumento del cliente. `managed` elige la variante de una lista
 * a cargo, que no lleva para quién es.
 */
export const sendListInviteEmail = internalAction({
  args: {
    to: v.string(),
    ownerName: v.optional(v.string()),
    ownerEmail: v.optional(v.string()),
    managed: v.optional(v.boolean()),
  },
  handler: async (_ctx, { to, ownerName, ownerEmail, managed }) => {
    const email = buildListInviteEmail({ ownerName, ownerEmail, managed });
    try {
      await sendEmail(to, email);
    } catch (err) {
      console.error("[emails] Falló el aviso de lista compartida:", err);
    }
  },
});

export const sendBatchedReminderEmail = internalAction({
  args: {
    to: v.string(),
    // Para el enlace de baja: el destinatario sigue saliendo de sus ajustes.
    clerkUserId: v.string(),
    events: v.array(
      v.object({
        dateId: v.id("importantDates"),
        personId: v.id("people"),
        occurrenceYear: v.number(),
        label: v.string(),
        personName: v.string(),
        personAvatarUrl: v.optional(v.string()),
        month: v.number(),
        day: v.number(),
        daysUntil: v.number(),
        listUnclaimed: v.optional(v.number()),
        listMine: v.optional(v.number()),
        giftsToBuy: v.optional(v.number()),
      }),
    ),
    listUpdates: v.optional(
      v.array(
        v.object({
          shareId: v.id("listShares"),
          ownerName: v.string(),
          managed: v.boolean(),
          personId: v.optional(v.id("people")),
          count: v.number(),
          upTo: v.number(),
        }),
      ),
    ),
  },
  handler: async (_ctx, { to, clerkUserId, events, listUpdates = [] }) => {
    const unsubscribe = await unsubscribeUrl(clerkUserId);
    // Sin recordatorios hoy: lo de las listas sale en su propio correo.
    if (events.length === 0) {
      if (listUpdates.length > 0) await sendEmail(to, buildListUpdatesEmail(listUpdates, unsubscribe));
      return;
    }
    await sendViaResend(to, events, unsubscribe, listUpdates);
  },
});

/**
 * Envío de prueba manual, con datos de muestra.
 *
 * Es `internalAction`: no aparece en `api.*`, así que solo se invoca desde
 * el dashboard de Convex, `npx convex run` u otra función del backend —
 * nunca desde el navegador. Por eso no lleva rate limit; el bucket
 * `email_test` que sugiere `docs/security.md` aplicará el día que se
 * exponga un botón "enviar prueba" en Ajustes, que sí sería superficie
 * pública.
 *
 * Sirve para verificar la cadena completa (API key, remitente, dominio
 * verificado y DNS) sin esperar al cron ni depender de que hoy haya
 * eventos dentro de la ventana de antelación.
 *
 * Sin argumentos manda dos tarjetas y el CTA apunta a /seres-queridos. Pasando
 * `personId` + `dateId` reales manda una sola tarjeta con el CTA a la ficha
 * de esa persona, que es la variante que reciben los usuarios cuando solo
 * tienen un evento próximo.
 */
export const sendTestEmail = internalAction({
  args: {
    to: v.string(),
    personId: v.optional(v.id("people")),
    dateId: v.optional(v.id("importantDates")),
  },
  handler: async (_ctx, { to, personId, dateId }): Promise<string> => {
    const single = personId !== undefined && dateId !== undefined;

    // `buildCta` solo lee los ids en la variante de un evento único; con dos
    // tarjetas enlaza a /seres-queridos y no los dereferencia. Estos placeholders,
    // por tanto, nunca llegan a viajar a una URL.
    const SAMPLE_PERSON = "muestra" as unknown as Id<"people">;
    const SAMPLE_DATE = "muestra" as unknown as Id<"importantDates">;

    const primary: EventToNotify = {
      dateId: dateId ?? SAMPLE_DATE,
      personId: personId ?? SAMPLE_PERSON,
      occurrenceYear: 2026,
      label: "Cumpleaños",
      personName: "Marta",
      month: 8,
      day: 3,
      daysUntil: 0,
      // Las líneas de «Mi lista» solo salen en esta tarjeta, para ver las dos
      // variantes en el mismo correo.
      listUnclaimed: 3,
      listMine: 1,
    };

    const secondary: EventToNotify = {
      dateId: SAMPLE_DATE,
      personId: SAMPLE_PERSON,
      occurrenceYear: 2026,
      label: "Aniversario",
      personName: "Luis",
      // Ejercita la rama de avatar con imagen (`background-image`, el
      // workaround del modo oscuro de Gmail) frente a la inicial de Marta.
      personAvatarUrl: `${APP_BASE_URL}/logo-mark-email.png`,
      month: 8,
      day: 12,
      daysUntil: 5,
      giftsToBuy: 1,
    };

    // `daysUntil` 0 y 5 cubren dos de las tres redacciones de `daysText`
    // ("hoy" y "en N días"); "mañana" es `daysUntil === 1`.
    const events = single ? [primary] : [primary, secondary];
    // Sin cuenta detrás no hay a quién dar de baja: la prueba sale sin
    // cabeceras de baja.
    await sendViaResend(to, events, null);

    const from = process.env.EMAIL_FROM ?? DEFAULT_FROM;
    return `Enviado a ${to} desde "${from}" — ${events.length} tarjeta(s), CTA a ${single ? "la ficha de la persona" : "/seres-queridos"}.`;
  },
});

export const runDailyEmailNotifications = internalAction({
  args: {},
  handler: async (ctx) => {
    let sentUsers = 0;
    let failedUsers = 0;
    await forEachUserToNotify(ctx, async (user) => {
      try {
        let pushed = false;
        if (user.push && (user.events.length > 0 || user.listUpdates.length > 0)) {
          // Un móvil que falla no debe impedir el correo.
          try {
            pushed = await ctx.runAction(internal.pushSend.sendDatePush, {
              clerkUserId: user.clerkUserId,
              events: user.events.map((e) => ({
                personId: e.personId,
                personName: e.personName,
                label: e.label,
                daysUntil: e.daysUntil,
                dateId: e.dateId,
                ...(e.giftsToBuy !== undefined ? { giftsToBuy: e.giftsToBuy } : {}),
              })),
              lists: user.listUpdates.map((u) => ({
                ownerName: u.ownerName,
                count: u.count,
                ...(u.personId ? { personId: u.personId } : {}),
              })),
            });
          } catch (err) {
            console.error(`[push] Falló el aviso a ${user.clerkUserId}:`, err);
          }
        }
        const mailed = user.email !== null && (user.events.length > 0 || user.listUpdates.length > 0);
        if (user.email !== null && mailed) {
          await ctx.runAction(internal.emails.sendBatchedReminderEmail, {
            to: user.email,
            clerkUserId: user.clerkUserId,
            events: user.events,
            listUpdates: user.listUpdates,
          });
        }
        if (user.events.length > 0 && (mailed || pushed)) {
          await ctx.runMutation(internal.notifications.markEmailsSent, {
            clerkUserId: user.clerkUserId,
            items: user.events.map((e) => ({
              dateId: e.dateId,
              occurrenceYear: e.occurrenceYear,
              leadDays: e.daysUntil,
            })),
          });
        }
        if (user.listUpdates.length > 0 && (mailed || pushed)) {
          await ctx.runMutation(internal.listUpdates.markListUpdatesSent, {
            clerkUserId: user.clerkUserId,
            items: user.listUpdates.map((u) => ({ shareId: u.shareId, upTo: u.upTo })),
          });
        }
        sentUsers++;
      } catch (err) {
        failedUsers++;
        console.error(
          `[emails] Falló envío a usuario ${user.clerkUserId}:`,
          err,
        );
      }
    });
    console.log(
      `[emails] Cron diario: ${sentUsers} usuario(s) notificados, ${failedUsers} fallo(s).`,
    );
  },
});
