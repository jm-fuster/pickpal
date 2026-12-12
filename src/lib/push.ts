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

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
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

export type PushKeys ={ endpoint: string; p256dh: string; auth: string };

/** Pide permiso y suscribe este navegador. `null` si la persona dice que no. */
export async function subscribeThisDevice(publicKey: string): Promise<PushKeys | null> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return null;
  const reg = await registration();
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return null;
  return { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth };
}
