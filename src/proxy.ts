import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";

// Default-deny: cualquier ruta no listada aquí requiere sesión.
// Esto bloquea automáticamente nuevas rutas que se creen sin auth explícita.
const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  // Lista de espera: con el registro en modo waitlist (panel de Clerk), es el
  // único camino para quien aún no tiene cuenta. Solo monta <Waitlist />; el
  // email va a Clerk, la app no lee ni guarda nada.
  "/lista-de-espera",
  // Aviso de privacidad: legítimamente público — debe ser legible antes de
  // crear cuenta y para que cualquiera al que un usuario haya añadido como
  // "ser querido" pueda consultar el tratamiento de sus datos.
  "/privacidad",
  // Términos: mismo motivo. La página dice "al registrarte aceptas estos
  // términos", así que tienen que poder leerse *antes* de registrarse; con el
  // default-deny, el enlace del footer y del sign-up llevaba a sign-in.
  "/terminos",
  // «Compartir» de Android (share_target del manifiesto). Llega por POST con lo
  // compartido en el cuerpo, que el servidor nunca ve en una dirección: si el
  // proxy lo mandara a iniciar sesión, los datos se perderían. La ruta no lee
  // nada del usuario ni escribe nada: redirige a /mi-lista/apuntar con lo
  // compartido en el fragmento, y esa sí exige sesión (el fragmento sobrevive
  // hasta la página de entrada, que lo guarda: src/lib/pendingShare.ts).
  "/compartir",
]);

/**
 * Defensa CSRF en profundidad, además del SameSite=Lax de las cookies de
 * Clerk. Lax no protege de otra web del mismo dominio (cualquier página bajo
 * jorgemolinafuster.com), así que esto es lo único que las para.
 *
 * Vale para todo lo que no sea GET o HEAD, no solo para `/api`: comparar el
 * prefijo se saltaba con la ruta codificada (`/%61pi/...`), que el router
 * resuelve igual. La excepción es `/compartir`, que recibe el «Compartir» de
 * Android con `Sec-Fetch-Site: none` y no escribe nada (docs/security.md §11).
 *
 * Con `Sec-Fetch-Site` manda esa cabecera, que un sitio cruzado no puede
 * falsificar. Sin ella (navegadores antiguos), se mira `Origin`.
 */
function isCrossSiteWrite(req: NextRequest): boolean {
  if (req.method === "GET" || req.method === "HEAD") return false;
  if (req.nextUrl.pathname === "/compartir") return false;
  const site = req.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin";
  const origin = req.headers.get("origin");
  return origin !== null && origin !== req.nextUrl.origin;
}

export default clerkMiddleware(async (auth, req) => {
  if (isCrossSiteWrite(req)) {
    return new Response("Forbidden", { status: 403 });
  }
  // La landing es solo para visitantes sin sesión: quien ya la tiene entra
  // directo a «Seres queridos». Se decide aquí y no en la página para que `/` sea
  // estática y la sirva la CDN sin renderizar nada en el servidor.
  if (req.nextUrl.pathname === "/") {
    const { userId } = await auth();
    if (userId) {
      return NextResponse.redirect(new URL("/seres-queridos", req.url));
    }
  }
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
}, {
  // Sin sesión, a la página de entrada de la propia app y no a la alojada por
  // Clerk (otro dominio): solo en la propia llega el fragmento de una dirección
  // del marcador o de «Compartir» y se puede guardar (src/lib/pendingShare.ts).
  // Es lo mismo que fija NEXT_PUBLIC_CLERK_SIGN_IN_URL en .env.example; aquí
  // no depende de que el entorno la tenga puesta.
  signInUrl: "/sign-in",
  signUpUrl: "/sign-up",
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
