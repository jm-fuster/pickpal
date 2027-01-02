// @vitest-environment edge-runtime

// La limpieza de las fotos que llegan por MCP (convex/photoMetadata.ts). Lo que
// se fija aquí: que la ubicación y los demás metadatos no pasan, que la imagen
// queda entera y sin tumbarse, y que lo que no es una imagen no vale.

import { describe, expect, test } from "vitest";
import { cleanPhoto } from "./photoMetadata";
import { JPEG, PNG, WEBP, bytesOf, concat, exif, insertAt, jpegSegment, pngChunk, text, tiff, webpWith } from "./photo.fixtures";

const SECRET = "GPS 40.4168,-3.7038";
/** La foto limpia, cuando tiene que valer. */
function limpia(b: Uint8Array) {
  const photo = cleanPhoto(b);
  if (typeof photo === "string") throw new Error(photo);
  return photo.bytes;
}
/** `bytes` con otros encima a partir de `at`. */
function conBytes(bytes: Uint8Array, at: number, ...otros: number[]) {
  const copia = bytes.slice();
  copia.set(otros, at);
  return copia;
}
const has = (b: Uint8Array, needle: string) => String.fromCharCode(...b).includes(needle);

describe("JPEG", () => {
  test("uno sin metadatos sale igual", () => {
    expect(cleanPhoto(JPEG)).toEqual({ type: "image/jpeg", bytes: JPEG });
  });

  test("EXIF, XMP, IPTC, comentarios, miniaturas y bloques desconocidos se van", () => {
    const sucio = insertAt(
      JPEG,
      2,
      exif({ orientation: 1, extra: SECRET }),
      jpegSegment(0xe1, text(`http://ns.adobe.com/xap/1.0/\0${SECRET}`)),
      jpegSegment(0xed, text(`Photoshop 3.0\0${SECRET}`)),
      jpegSegment(0xe0, text(`JFXX\0${SECRET}`)),
      jpegSegment(0xe2, text(`MPF\0${SECRET}`)),
      jpegSegment(0xef, text(SECRET)),
      jpegSegment(0xfe, text(SECRET)),
    );
    expect(cleanPhoto(sucio)).toEqual({ type: "image/jpeg", bytes: JPEG });
  });

  test("lo pegado detrás de la imagen se va", () => {
    expect(limpia(concat(JPEG, text(`ftypmp42 ${SECRET}`)))).toEqual(JPEG);
  });

  test("de su EXIF solo queda cómo girarla, venga en el orden que venga", () => {
    for (const little of [true, false]) {
      const foto = limpia(insertAt(JPEG, 2, exif({ orientation: 6, extra: SECRET, little })));
      expect(has(foto, SECRET)).toBe(false);
      expect(foto).toEqual(insertAt(JPEG, 2, exif({ orientation: 6 })));
      // Volver a limpiarla no cambia nada.
      expect(limpia(foto)).toEqual(foto);
    }
  });

  test("el perfil de color se queda", () => {
    const conPerfil = insertAt(JPEG, 2, jpegSegment(0xe2, text("ICC_PROFILE\0\x01\x01perfil")));
    expect(limpia(conPerfil)).toEqual(conPerfil);
  });

  test("un EXIF roto no rompe nada", () => {
    const entero = exif({ orientation: 6 });
    for (let n = 0; n < entero.length - 4; n++) {
      const roto = jpegSegment(0xe1, entero.slice(4, 4 + n));
      expect(typeof cleanPhoto(insertAt(JPEG, 2, roto)), `cortado en ${n}`).toBe("object");
    }
    const repetido = jpegSegment(0xe1, text("Exif\0\0".repeat(10_000)));
    expect(limpia(insertAt(JPEG, 2, repetido))).toEqual(JPEG);
  });

  test("las rarezas que los navegadores perdonan también valen aquí", () => {
    // Bytes sueltos y relleno entre bloques.
    expect(limpia(insertAt(JPEG, 2, new Uint8Array([0x00, 0x41, 0xff, 0xff])))).toEqual(JPEG);
    // Una marca de reinicio con relleno, dentro de los datos de la imagen.
    const conReinicio = insertAt(JPEG, JPEG.length - 2, new Uint8Array([0x12, 0xff, 0xff, 0xd0, 0x34]));
    expect(limpia(conReinicio)).toEqual(conReinicio);
  });
});

describe("PNG", () => {
  test("se queda la imagen; los textos, el EXIF y lo de detrás se van", () => {
    const sucio = concat(
      insertAt(
        PNG,
        33, // tras la firma (8) y el IHDR (25)
        pngChunk("tEXt", text(`Comment\0${SECRET}`)),
        pngChunk("iTXt", text(`XML:com.adobe.xmp\0${SECRET}`)),
        pngChunk("eXIf", text(SECRET)),
        pngChunk("tIME", new Uint8Array(7)),
      ),
      text(SECRET),
    );
    expect(cleanPhoto(sucio)).toEqual({ type: "image/png", bytes: PNG });
  });

  test("girada, conserva solo el giro, con su CRC", () => {
    const foto = limpia(insertAt(PNG, 33, pngChunk("eXIf", tiff({ orientation: 6, extra: SECRET }))));
    const giro = pngChunk("eXIf", tiff({ orientation: 6 }));
    giro.set([0xd6, 0x67, 0x4b, 0x69], giro.length - 4); // calculado con zlib
    expect(foto).toEqual(insertAt(PNG, 33, giro)); // tras el IHDR
    expect(limpia(foto)).toEqual(foto);
  });
});

describe("WebP", () => {
  test("se van el EXIF y el XMP, y la cabecera deja de anunciarlos", () => {
    const sucio = webpWith({ flags: 0x0c, after: [["EXIF", text(SECRET)], ["XMP ", text(SECRET)], ["RARO", text(SECRET)]] });
    expect(cleanPhoto(sucio)).toEqual({ type: "image/webp", bytes: webpWith({ flags: 0, after: [] }) });
  });

  test("girada, conserva solo el giro, lleve o no «Exif» delante", () => {
    const esperada = webpWith({ flags: 0x08, after: [["EXIF", tiff({ orientation: 6 })]] });
    for (const delante of ["", "Exif\0\0"]) {
      const sucio = webpWith({ flags: 0x0c, after: [["EXIF", concat(text(delante), tiff({ orientation: 6, extra: SECRET }))]] });
      expect(limpia(sucio)).toEqual(esperada);
    }
  });

  test("uno sencillo sale igual", () => {
    expect(cleanPhoto(WEBP)).toEqual({ type: "image/webp", bytes: WEBP });
  });
});

describe("lo que no es una foto entera", () => {
  test("no vale", () => {
    const malas: Record<string, Uint8Array> = {
      vacío: new Uint8Array(0),
      html: text("<!doctype html><script>alert(1)</script>"),
      svg: text('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      gif: text("GIF89a\x01\0\x01\0"),
      "solo la cabecera de un JPEG": bytesOf("/9j/"),
      "JPEG sin imagen": new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
      "WebP sin imagen": text("RIFF\x04\0\0\0WEBP"),
      "PNG de 0 px": conBytes(PNG, 16, 0, 0, 0, 0),
    };
    for (const [nombre, bytes] of Object.entries(malas)) expect(cleanPhoto(bytes), nombre).toBe("unreadable");
  });

  test("cortada en cualquier punto, tampoco, y nunca lanza", () => {
    for (const entera of [JPEG, PNG, WEBP]) {
      for (let n = 0; n < entera.length; n++) expect(cleanPhoto(entera.slice(0, n)), `${n} bytes`).toBe("unreadable");
    }
  });
});

describe("las medidas", () => {
  // Dónde va el ancho en cada archivo de ejemplo.
  const sof = JPEG.findIndex((byte, i) => byte === 0xff && JPEG[i + 1] === 0xc0);
  const anchos: Record<string, (px: number) => Uint8Array> = {
    JPEG: (px) => conBytes(JPEG, sof + 7, px >> 8, px & 0xff),
    PNG: (px) => conBytes(PNG, 16, 0, 0, px >> 8, px & 0xff),
    WebP: (px) => conBytes(WEBP, 26, px & 0xff, px >> 8),
  };

  test("como mucho 4096 px por lado, pese lo que pese", () => {
    for (const [nombre, con] of Object.entries(anchos)) {
      expect(typeof cleanPhoto(con(4096)), nombre).toBe("object");
      expect(cleanPhoto(con(4097)), nombre).toBe("too-many-pixels");
    }
  });
});
