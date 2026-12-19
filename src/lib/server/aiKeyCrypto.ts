import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Cifrado de las claves de IA propias (19-dic-2026). Solo se usa en las routes
 * de Next (`/api/ai-key` y `/api/recommendations`): Convex guarda el resultado
 * y nunca tiene `AI_KEY_ENCRYPTION_KEY`, así que una copia de la base de datos
 * sola no da las claves.
 *
 * AES-256-GCM con un IV aleatorio de 12 bytes por clave. El id de Clerk del
 * dueño va como dato autenticado (AAD): un texto cifrado copiado a la fila de
 * otro usuario no se descifra.
 *
 * Formato: `v1.<iv>.<cifrado + tag de 16 bytes>`, en base64url. El `v1`
 * deja cambiar de clave o de algoritmo más adelante sin perder las guardadas.
 */

const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

function encryptionKey(): Buffer | null {
  const raw = process.env.AI_KEY_ENCRYPTION_KEY;
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === 32 ? key : null;
}

/** Sin la variable (o mal puesta), la clave propia se desactiva: fail-closed. */
export function aiKeyEncryptionAvailable(): boolean {
  return encryptionKey() !== null;
}

const aad = (clerkUserId: string) => Buffer.from(`pickpal:ai-key:${VERSION}:${clerkUserId}`, "utf8");

export function encryptApiKey(apiKey: string, clerkUserId: string): string {
  const key = encryptionKey();
  if (!key) throw new Error("AI_KEY_ENCRYPTION_KEY no configurada");
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad(clerkUserId));
  const body = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final(), cipher.getAuthTag()]);
  return `${VERSION}.${iv.toString("base64url")}.${body.toString("base64url")}`;
}

export function decryptApiKey(ciphertext: string, clerkUserId: string): string {
  const key = encryptionKey();
  if (!key) throw new Error("AI_KEY_ENCRYPTION_KEY no configurada");
  const [version, ivPart, bodyPart] = ciphertext.split(".");
  if (version !== VERSION || !ivPart || !bodyPart) throw new Error("Formato de clave cifrada desconocido");
  const iv = Buffer.from(ivPart, "base64url");
  const body = Buffer.from(bodyPart, "base64url");
  if (iv.length !== IV_BYTES || body.length <= TAG_BYTES) throw new Error("Clave cifrada corrupta");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(aad(clerkUserId));
  decipher.setAuthTag(body.subarray(body.length - TAG_BYTES));
  return Buffer.concat([decipher.update(body.subarray(0, body.length - TAG_BYTES)), decipher.final()]).toString("utf8");
}
