"use client";

import {
  Analytics as VercelAnalytics,
  type BeforeSend,
} from "@vercel/analytics/next";
import {
  asksNotToTrack,
  browserStorage,
  readAnalyticsOptOut,
  scrubAnalyticsUrl,
} from "@/lib/privacySignals";

// Vercel Web Analytics no usa cookies, pero su script envía cada visita, y eso
// también cae bajo el art. 22.2 LSSI. La guía de cookies de la AEPD (2023) lo
// tolera para medición propia y agregada si se informa y se deja negarse. Se
// puede negar de dos formas: con la señal GPC/DNT del navegador o con el
// interruptor de /privacidad. Se comprueba en cada evento, así que el cambio
// vale al momento. Ver docs/privacy.md §2.4.
//
// La dirección sale sin query, sin fragmento y sin ids (`scrubAnalyticsUrl`):
// llevan la ocasión en texto libre, lo que se apunta desde una tienda y el id
// de cada ficha.
const respectPrivacyChoices: BeforeSend = (event) =>
  asksNotToTrack(navigator) || readAnalyticsOptOut(browserStorage())
    ? null
    : { ...event, url: scrubAnalyticsUrl(event.url) };

export function Analytics() {
  return <VercelAnalytics beforeSend={respectPrivacyChoices} />;
}
