import { describe, expect, test } from "vitest";
import { browserLabel } from "./push";

const plain = { brave: false, installed: false };

describe("browserLabel", () => {
  test("iPhone con la app instalada", () => {
    const ua =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
    expect(browserLabel(ua, { brave: false, installed: true })).toBe("Safari · iOS · instalada");
  });

  test("Chrome, Edge y Samsung en Android", () => {
    const chrome =
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
    expect(browserLabel(chrome, plain)).toBe("Chrome · Android");
    expect(browserLabel(`${chrome} EdgA/131.0.0.0`, plain)).toBe("Edge · Android");
    expect(browserLabel(chrome.replace("Chrome/", "SamsungBrowser/27.0 Chrome/"), plain)).toBe("Samsung · Android");
  });

  test("Brave se presenta como Chrome: lo delata navigator.brave", () => {
    const ua =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    expect(browserLabel(ua, plain)).toBe("Chrome · Windows");
    expect(browserLabel(ua, { brave: true, installed: false })).toBe("Brave · Windows");
  });

  test("Firefox en Mac, sin versión en la etiqueta", () => {
    const ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:133.0) Gecko/20100101 Firefox/133.0";
    expect(browserLabel(ua, plain)).toBe("Firefox · macOS");
  });
});
