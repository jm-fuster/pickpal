import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { ConvexError } from "convex/values";
import { fetchMutation } from "convex/nextjs";
import { z } from "zod";
import { api } from "../../../../convex/_generated/api";
import { AI_PROVIDER_IDS, findModel, findProvider } from "../../../../convex/aiModels";
import { aiKeyEncryptionAvailable, encryptApiKey } from "@/lib/server/aiKeyCrypto";
import { checkApiKey } from "@/lib/server/aiProvider";

/**
 * Guarda la clave de IA propia (19-dic-2026). La clave entra aquí en claro,
 * una sola vez: se comprueba contra el proveedor, se cifra y a Convex solo
 * llega el texto cifrado (ver `src/lib/server/aiKeyCrypto.ts`). Nunca se
 * devuelve ni se escribe en el log. Quitarla, cambiar de modelo y los topes
 * van directos a Convex desde Ajustes (`api.aiKeys.*`): no tocan la clave.
 */

const bodySchema = z.object({
  provider: z.enum(AI_PROVIDER_IDS),
  model: z.string().min(1).max(80),
  // Las claves de los tres son ASCII imprimible sin espacios; 20-300 cubre
  // los formatos de hoy con margen.
  apiKey: z.string().trim().min(20).max(300).regex(/^[\x21-\x7e]+$/),
});

export async function POST(req: NextRequest) {
  const { getToken, userId } = await auth();
  const token = await getToken({ template: "convex" });
  if (!token || !userId) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const serverSecret = process.env.CONVEX_SERVER_SECRET;
  if (!serverSecret || !aiKeyEncryptionAvailable()) {
    console.error("[ai-key] Falta CONVEX_SERVER_SECRET o AI_KEY_ENCRYPTION_KEY (32 bytes en base64).");
    return NextResponse.json(
      { error: "Ahora mismo no se pueden guardar claves. Inténtalo más tarde." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    // Sin `issues`: llevarían el valor recibido, que es la clave.
    return NextResponse.json(
      { error: "Esa clave no tiene el formato esperado. Cópiala entera, sin espacios." },
      { status: 400 },
    );
  }
  const { provider, model, apiKey } = parsed.data;
  const providerInfo = findProvider(provider);
  if (!providerInfo || !findModel(provider, model)) {
    return NextResponse.json({ error: "Ese modelo no está disponible." }, { status: 400 });
  }

  // Cuenta el intento antes de probar la clave, valga o no: sin tope, esta
  // route serviría para comprobar claves ajenas desde nuestro servidor.
  try {
    await fetchMutation(api.aiKeys.countKeyCheck, { secret: serverSecret }, { token });
  } catch (err) {
    // Solo el tope de `checkAndIncrement` es «demasiadas claves»; una sesión
    // caducada también es un ConvexError y se dice como lo que es.
    if (err instanceof ConvexError && typeof err.data === "string" && err.data.startsWith("Límite diario")) {
      return NextResponse.json(
        { error: "Has probado demasiadas claves hoy. Vuelve mañana." },
        { status: 429 },
      );
    }
    if (err instanceof ConvexError && typeof err.data === "string" && err.data !== "No autorizado.") {
      return NextResponse.json({ error: err.data }, { status: 401 });
    }
    console.error("[ai-key] countKeyCheck:", err instanceof Error ? err.message : "error");
    return NextResponse.json({ error: "No se pudo guardar. Inténtalo de nuevo." }, { status: 500 });
  }

  const check = await checkApiKey(provider, apiKey);
  if (check === "invalid") {
    return NextResponse.json(
      {
        error: `${providerInfo.keyConsole} no acepta esa clave. Comprueba que la has copiado entera y que sigue activa.`,
      },
      { status: 400 },
    );
  }
  if (check === "unavailable") {
    return NextResponse.json(
      { error: `No hemos podido comprobar la clave con ${providerInfo.keyConsole}. Inténtalo en un rato.` },
      { status: 502 },
    );
  }

  try {
    await fetchMutation(
      api.aiKeys.save,
      {
        secret: serverSecret,
        provider,
        model,
        ciphertext: encryptApiKey(apiKey, userId),
        last4: apiKey.slice(-4),
      },
      { token },
    );
  } catch (err) {
    console.error("[ai-key] save:", err instanceof Error ? err.message : "error");
    return NextResponse.json({ error: "No se pudo guardar. Inténtalo de nuevo." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
