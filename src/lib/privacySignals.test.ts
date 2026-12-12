import { describe, expect, it } from "vitest";
import {
  ANALYTICS_OPT_OUT_KEY,
  asksNotToTrack,
  readAnalyticsOptOut,
  scrubAnalyticsUrl,
  writeAnalyticsOptOut,
} from "./privacySignals";

describe("scrubAnalyticsUrl", () => {
  const BASE = "https://pickpal.jorgemolinafuster.com";

  it("quita la ocasión y el id de la ficha", () => {
    expect(
      scrubAnalyticsUrl(`${BASE}/seres-queridos/k57a2bq9xw3j8m1d4c6e0f7g5h9n2p3r/gifts?occasion=Cumplea%C3%B1os%20de%20Leo`),
    ).toBe(`${BASE}/seres-queridos/[id]/gifts`);
  });

  it("quita el fragmento del marcador y la vuelta del inicio de sesión", () => {
    expect(scrubAnalyticsUrl(`${BASE}/mi-lista/apuntar#t=Bici&u=https%3A%2F%2Ftienda.es`)).toBe(
      `${BASE}/mi-lista/apuntar`,
    );
    expect(scrubAnalyticsUrl(`${BASE}/sign-in?redirect_url=${encodeURIComponent(BASE + "/agenda")}`)).toBe(
      `${BASE}/sign-in`,
    );
  });

  it("deja las rutas sin datos como están", () => {
    expect(scrubAnalyticsUrl(`${BASE}/mi-lista/llevas`)).toBe(`${BASE}/mi-lista/llevas`);
    expect(scrubAnalyticsUrl(`${BASE}/`)).toBe(`${BASE}/`);
  });
});

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const brokenStorage = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
  removeItem: () => {
    throw new Error("SecurityError");
  },
};

describe("asksNotToTrack", () => {
  it("respeta Global Privacy Control", () => {
    expect(asksNotToTrack({ globalPrivacyControl: true })).toBe(true);
  });

  it("respeta Do Not Track", () => {
    expect(asksNotToTrack({ doNotTrack: "1" })).toBe(true);
  });

  it("cuenta la visita si no llega ninguna señal", () => {
    expect(asksNotToTrack({})).toBe(false);
    expect(asksNotToTrack({ doNotTrack: null })).toBe(false);
  });

  it("no toma por negativa una señal desactivada", () => {
    expect(
      asksNotToTrack({ globalPrivacyControl: false, doNotTrack: "0" }),
    ).toBe(false);
  });
});

describe("preferencia de no contar visitas", () => {
  it("se guarda, se lee y se retira", () => {
    const storage = memoryStorage();
    expect(readAnalyticsOptOut(storage)).toBe(false);

    expect(writeAnalyticsOptOut(storage, true)).toBe(true);
    expect(storage.getItem(ANALYTICS_OPT_OUT_KEY)).toBe("1");
    expect(readAnalyticsOptOut(storage)).toBe(true);

    expect(writeAnalyticsOptOut(storage, false)).toBe(true);
    expect(storage.getItem(ANALYTICS_OPT_OUT_KEY)).toBeNull();
    expect(readAnalyticsOptOut(storage)).toBe(false);
  });

  it("sin almacenamiento no hay preferencia ni se finge guardarla", () => {
    expect(readAnalyticsOptOut(undefined)).toBe(false);
    expect(writeAnalyticsOptOut(undefined, true)).toBe(false);
  });

  it("si el navegador bloquea el almacenamiento, no lanza", () => {
    expect(readAnalyticsOptOut(brokenStorage)).toBe(false);
    expect(writeAnalyticsOptOut(brokenStorage, true)).toBe(false);
    expect(writeAnalyticsOptOut(brokenStorage, false)).toBe(false);
  });
});
