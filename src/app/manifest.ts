import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PickPal",
    short_name: "PickPal",
    description:
      "Apunta lo que sabes de cada persona y sus fechas. PickPal te avisa cuando se acercan y te propone ideas de regalo.",
    // La identidad de la app instalada. Sin `id`, Chrome usa `start_url`, así
    // que se fija al valor de antes para que cambiar `start_url` no la
    // convierta en otra app.
    id: "/",
    // Abre en «Seres queridos», no en la landing: con la sesión caducada (7 días fijos
    // en el plan gratuito de Clerk) el proxy lleva directo a iniciar sesión y
    // vuelve aquí, en vez de enseñar la página pública. Con sesión, `/` ya
    // redirigía allí.
    start_url: "/seres-queridos",
    display: "standalone",
    // «Compartir» del móvil → PickPal, con la app instalada (Android; iPhone no
    // lo admite). POST para que el enlace no viaje en la query: ver
    // src/app/compartir/route.ts.
    share_target: {
      action: "/compartir",
      method: "POST",
      enctype: "application/x-www-form-urlencoded",
      params: { title: "title", text: "text", url: "url" },
    },
    background_color: "#FBF7EE",
    theme_color: "#FBF7EE",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        // Logo at 56% over the background so it survives Android's mask
        // (safe zone = centred circle of 80%).
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
