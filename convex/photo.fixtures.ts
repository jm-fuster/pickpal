// Imágenes mínimas de verdad (4×2 px, hechas con sharp) y piezas para
// ensuciarlas, para los tests. Con dos puntos en el nombre, Convex no lo
// despliega.

type Bytes = Uint8Array<ArrayBuffer>;

export function bytesOf(base64: string): Bytes {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

export const JPEG = bytesOf(
  "/9j/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjsh" +
    "ITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAACAAQDASIAAhEBAxEB/8QAFQABAQAA" +
    "AAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABAb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oA" +
    "DAMBAAIRAxEAPwCYAIoH/9k=",
);
export const PNG = bytesOf(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEElEQVQImWM4IScHRwzIHABvCggh6kTf5AAAAABJRU5ErkJggg==",
);
export const WEBP = bytesOf(
  "UklGRjQAAABXRUJQVlA4ICgAAACQAQCdASoEAAIAA4BaJaACdLoAA5gA/uveLrvFpRr/5Z/5/fF3uYAA",
);

export function concat(...parts: Uint8Array[]): Bytes {
  return Uint8Array.from(parts.flatMap((p) => [...p]));
}

export function text(s: string): Bytes {
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export function insertAt(b: Uint8Array, at: number, ...parts: Uint8Array[]): Bytes {
  return concat(b.slice(0, at), ...parts, b.slice(at));
}

function uint(value: number, size: number, little = false): Bytes {
  const bytes = Array.from({ length: size }, (_, i) => (value >>> (8 * (size - 1 - i))) & 0xff);
  return Uint8Array.from(little ? bytes.reverse() : bytes);
}

export function jpegSegment(marker: number, data: Uint8Array): Bytes {
  return concat(new Uint8Array([0xff, marker]), uint(data.length + 2, 2), data);
}

/** El contenido de un EXIF: la orientación y, si se pide, un texto detrás (como si fuera el GPS). */
export function tiff({ orientation, extra = "", little = false }: { orientation: number; extra?: string; little?: boolean }) {
  const n = (value: number, size: number) => uint(value, size, little);
  return concat(
    text(little ? "II" : "MM"), n(42, 2), n(8, 4),
    n(1, 2), n(0x0112, 2), n(3, 2), n(1, 4), n(orientation, 2), n(0, 2),
    n(0, 4),
    text(extra),
  );
}

/** Ese EXIF, como va en un JPEG. */
export function exif(options: Parameters<typeof tiff>[0]): Bytes {
  return jpegSegment(0xe1, concat(text("Exif\0\0"), tiff(options)));
}

/** Con el CRC a cero: `cleanPhoto` no lo mira, y estos bloques se tiran. */
export function pngChunk(type: string, data: Uint8Array): Bytes {
  return concat(uint(data.length, 4), text(type), data, uint(0, 4));
}

function webpChunk(type: string, data: Uint8Array): Bytes {
  return concat(text(type), uint(data.length, 4, true), data, new Uint8Array(data.length % 2));
}

/** El WebP de arriba en formato extendido (`VP8X`), con bloques detrás de la imagen. */
export function webpWith({ flags, after }: { flags: number; after: [string, Uint8Array][] }): Bytes {
  const size = new Uint8Array([3, 0, 0, 1, 0, 0]); // ancho - 1 y alto - 1, de 3 bytes
  const body = concat(
    text("WEBP"),
    webpChunk("VP8X", concat(new Uint8Array([flags, 0, 0, 0]), size)),
    WEBP.slice(12),
    ...after.map(([type, data]) => webpChunk(type, data)),
  );
  return concat(text("RIFF"), uint(body.length, 4, true), body);
}
