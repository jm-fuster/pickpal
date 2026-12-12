"use client";

/** Lo que hace falta para «En este móvil» (public/sw.js, convex/push.ts). */

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * El service worker de los avisos, ya activo. `pushManager.subscribe` falla
 * («no active Service Worker») si el worker aún se está instalando, así que se
 * espera a `ready` también cuando ya estaba registrado. Ajustes lo llama al
 * abrirse, para que al tocar el interruptor ya esté listo.
 */
export async function ensureRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (!existing) {
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  }
  return navigator.serviceWorker.ready;
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

/**
 * Al cerrar sesión: este navegador deja de recibir los avisos de la cuenta. En
 * un ordenador o una tableta de casa, si no, el siguiente veía «Cumpleaños de
 * Marta · en 7 días». Borra la fila en Convex mientras aún hay sesión y da de
 * baja la suscripción del navegador; si lo primero falla, el servicio de avisos
 * contesta 410 al próximo envío y `push.removeGone` la borra. Nunca lanza: no
 * debe impedir cerrar la sesión.
 */
export async function dropThisDevice(
  removeFromServer: (endpoint: string) => Promise<unknown>,
): Promise<void> {
  try {
    const sub = await currentPushSubscription();
    if (!sub) return;
    await removeFromServer(sub.endpoint).catch(() => {});
    await sub.unsubscribe();
  } catch {
    // Sin permiso o sin service worker: no hay nada que dar de baja.
  }
}

export type PushKeys = { endpoint: string; p256dh: string; auth: string };

export type PushFailureStep = "register" | "subscribe" | "keys";

export type SubscribeResult =
  | { ok: true; keys: PushKeys }
  /** «Bloquear», ahora o antes: solo se cambia en los ajustes del móvil. */
  | { ok: false; reason: "denied" }
  /** Cerró la pregunta sin contestar: no es un fallo. */
  | { ok: false; reason: "dismissed" }
  | { ok: false; reason: "failed"; step: PushFailureStep; error: string };

const describeError = (err: unknown) =>
  (err instanceof Error ? `${err.name}: ${err.message}` : String(err)).slice(0, 120);

const newSubscription = (reg: ServiceWorkerRegistration, publicKey: string) =>
  reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });

/**
 * Pide permiso y suscribe este navegador. Si había una suscripción vieja (con
 * otra clave, o caducada) y falla, la da de baja y lo intenta una vez más.
 */
export async function subscribeThisDevice(publicKey: string): Promise<SubscribeResult> {
  const permission = await Notification.requestPermission();
  if (permission === "denied") return { ok: false, reason: "denied" };
  if (permission !== "granted") return { ok: false, reason: "dismissed" };

  let reg: ServiceWorkerRegistration;
  try {
    reg = await ensureRegistration();
  } catch (err) {
    return { ok: false, reason: "failed", step: "register", error: describeError(err) };
  }

  let sub: PushSubscription;
  try {
    sub = (await reg.pushManager.getSubscription()) ?? (await newSubscription(reg, publicKey));
  } catch (first) {
    try {
      const stale = await reg.pushManager.getSubscription();
      if (!stale) throw first;
      await stale.unsubscribe();
      sub = await newSubscription(reg, publicKey);
    } catch (err) {
      return { ok: false, reason: "failed", step: "subscribe", error: describeError(err) };
    }
  }

  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return { ok: false, reason: "failed", step: "keys", error: "sin endpoint o claves" };
  }
  return { ok: true, keys: { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth } };
}

/**
 * Navegador y sistema a grandes rasgos, para el log de un fallo al activar los
 * avisos: sin versión ni user agent entero, nada que distinga a una persona.
 */
export function browserLabel(ua = navigator.userAgent, extras = browserExtras()): string {
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : "otro";
  const browser = extras.brave
    ? "Brave"
    : /SamsungBrowser/.test(ua)
      ? "Samsung"
      : /Edg(A|iOS)?\//.test(ua)
        ? "Edge"
        : /OPR\/|Opera/.test(ua)
          ? "Opera"
          : /Firefox|FxiOS/.test(ua)
            ? "Firefox"
            : /Chrome|CriOS/.test(ua)
              ? "Chrome"
              : /Safari/.test(ua)
                ? "Safari"
                : "otro";
  return `${browser} · ${os}${extras.installed ? " · instalada" : ""}`;
}

function browserExtras() {
  return {
    brave: "brave" in navigator,
    installed: window.matchMedia("(display-mode: standalone)").matches,
  };
}

/**
 * Qué decir cuando el navegador no consigue suscribirse. «push service error»
 * es el servicio de avisos del navegador contestando con un error, no PickPal.
 * En Brave viene apagado de serie. En Android (visto el 12-dic-2026 en un
 * Xiaomi con Chrome, con el permiso ya concedido) suele ser el sistema
 * frenando a Servicios de Google Play o a Chrome en segundo plano.
 */
export function failureMessage(
  step: PushFailureStep,
  error: string,
  { brave = "brave" in navigator, android = /Android/.test(navigator.userAgent) } = {},
): string {
  if (step === "subscribe" && brave) {
    return "Brave los bloquea: en Privacidad, activa los servicios de Google para mensajería push.";
  }
  if (step === "subscribe" && android && /push service/i.test(error)) {
    return "Chrome no logra conectar con Google para los avisos. Quita el ahorro de batería a Servicios de Google Play y a Chrome.";
  }
  return "No se pudieron activar en este navegador.";
}
