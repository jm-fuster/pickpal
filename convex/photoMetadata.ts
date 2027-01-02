import { LIST_PHOTO_TYPES } from "./validators";

/**
 * Quita de una foto todo lo que no hace falta para pintarla: EXIF (con la
 * ubicación GPS), XMP, IPTC, comentarios, miniaturas y lo que venga pegado
 * detrás de la imagen (el vídeo de una «foto en movimiento»).
 *
 * En la app esto lo hace el navegador al volver a codificar la foto
 * (src/lib/photoPrep.ts). Las que pone un asistente por MCP no pasan por un
 * navegador, así que se limpian aquí antes de apuntarlas
 * (convex/publicApi.ts). No se descodifica la imagen: se recorre el archivo
 * por bloques y se copian solo los de una lista corta de permitidos, así que
 * un bloque desconocido se queda fuera.
 *
 * De paso dice de qué tipo es de verdad el archivo, por sus bytes y no por lo
 * que declaró la subida. Si no vale, dice por qué:
 *
 * - `unreadable`: no es un JPG, PNG o WebP entero, o es un WebP animado.
 * - `too-many-pixels`: pesa poco pero mide demasiado. Una imagen lisa de
 *   16.000 px cabe en 1,5 MB y ocupa 1 GB de memoria al pintarla, también en
 *   el móvil de quien lee la lista.
 */
export type PhotoType = (typeof LIST_PHOTO_TYPES)[number];
export type PhotoProblem = "unreadable" | "too-many-pixels";

/** Tope por lado. La app las deja en 1200 px; aquí no se reducen, solo se acotan. */
export const MAX_PHOTO_SIDE = 4096;

interface Parsed {
  parts: Uint8Array[];
  width: number;
  height: number;
}

export function cleanPhoto(bytes: Uint8Array): { type: PhotoType; bytes: Uint8Array<ArrayBuffer> } | PhotoProblem {
  let type: PhotoType;
  let parsed: Parsed | null;
  if (startsWith(bytes, [0xff, 0xd8])) {
    type = "image/jpeg";
    parsed = parseJpeg(bytes);
  } else if (startsWith(bytes, PNG_SIGNATURE)) {
    type = "image/png";
    parsed = parsePng(bytes);
  } else if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    type = "image/webp";
    parsed = parseWebp(bytes);
  } else {
    return "unreadable";
  }
  if (!parsed || parsed.width === 0 || parsed.height === 0) return "unreadable";
  if (Math.max(parsed.width, parsed.height) > MAX_PHOTO_SIDE) return "too-many-pixels";
  return { type, bytes: concat(parsed.parts) };
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(b: Uint8Array, expected: readonly number[]): boolean {
  return expected.every((byte, i) => b[i] === byte);
}

function ascii(b: Uint8Array, at: number, length: number): string {
  return String.fromCharCode(...b.subarray(at, at + length));
}

function view(b: Uint8Array): DataView {
  return new DataView(b.buffer, b.byteOffset, b.byteLength);
}

function concat(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

// ─── Orientación ─────────────────────────────────────────────────────────────
// Los móviles guardan la foto como sale del sensor y dicen en el EXIF cómo
// girarla. Es lo único que se conserva de él: sin ese dato saldría tumbada.

/** Cómo hay que girar la foto (1–8) según su EXIF, o 1 si no lo dice. */
function orientationOf(exif: Uint8Array): number {
  // Un bloque TIFF. En un JPEG, y a veces en un WebP, con "Exif\0\0" delante.
  const tiff = ascii(exif, 0, 6) === "Exif\0\0" ? exif.subarray(6) : exif;
  const order = ascii(tiff, 0, 2);
  if (tiff.length < 8 || (order !== "II" && order !== "MM")) return 1;
  const little = order === "II";
  const data = view(tiff);
  const ifd = data.getUint32(4, little);
  if (ifd + 2 > tiff.length) return 1;
  const count = data.getUint16(ifd, little);
  for (let n = 0; n < count; n++) {
    const entry = ifd + 2 + n * 12;
    if (entry + 12 > tiff.length) return 1;
    if (data.getUint16(entry, little) !== 0x0112) continue;
    const value = data.getUint16(entry + 8, little);
    return value >= 1 && value <= 8 ? value : 1;
  }
  return 1;
}

/** Un bloque TIFF con la orientación y nada más (26 bytes). */
function orientationTiff(orientation: number): Uint8Array {
  return new Uint8Array([
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // big-endian, IFD en el byte 8
    0x00, 0x01, // una sola entrada
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, // no hay más IFD
  ]);
}

// ─── JPEG ────────────────────────────────────────────────────────────────────

const SOS = 0xda;
const EOI = 0xd9;
const APP1 = 0xe1;

function parseJpeg(b: Uint8Array): Parsed | null {
  const parts: Uint8Array[] = [];
  let orientation = 1;
  let width = 0;
  let height = 0;
  let hasScan = false;
  let i = 2;
  while (i + 1 < b.length) {
    const marker = b[i + 1];
    // Un marcador puede llevar varios 0xFF delante, y algún programa deja bytes
    // sueltos entre bloques: se saltan, como hacen los navegadores.
    if (b[i] !== 0xff || marker === 0xff || marker === 0x00) {
      i++;
      continue;
    }
    if (marker === EOI) {
      if (!hasScan) return null;
      // Aquí acaba la imagen: lo que venga detrás no se copia.
      const exif =
        orientation === 1
          ? []
          : [new Uint8Array([0xff, APP1, 0x00, 0x22, ...EXIF_HEADER]), orientationTiff(orientation)];
      return {
        parts: [new Uint8Array([0xff, 0xd8]), ...exif, ...parts, new Uint8Array([0xff, EOI])],
        width,
        height,
      };
    }
    if (i + 4 > b.length) return null;
    const length = view(b).getUint16(i + 2);
    const end = i + 2 + length;
    if (length < 2 || end > b.length) return null;
    const segment = b.subarray(i, end);
    if (marker === APP1 && ascii(segment, 4, 6) === "Exif\0\0") orientation = orientationOf(segment.subarray(4));
    if (isFrameHeader(marker)) {
      if (segment.length < 9) return null;
      height = Math.max(height, view(segment).getUint16(5));
      width = Math.max(width, view(segment).getUint16(7));
    }
    if (keepJpegSegment(marker, segment)) parts.push(segment);
    i = end;
    if (marker === SOS) {
      i = endOfScan(b, end);
      parts.push(b.subarray(end, i));
      hasScan = true;
    }
  }
  return null;
}

/** "Exif\0\0" */
const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00];

/**
 * Dónde acaban los datos de la imagen que empiezan en `i`: en el siguiente
 * marcador de verdad. 0xFF00 es un 0xFF escapado y 0xFFD0–0xFFD7 son marcas de
 * reinicio, que pueden llevar más 0xFF delante: las dos cosas son datos.
 */
function endOfScan(b: Uint8Array, i: number): number {
  while (i < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    let next = i + 1;
    while (b[next] === 0xff) next++;
    const isData = b[next] === 0x00 || (b[next] >= 0xd0 && b[next] <= 0xd7);
    if (!isData) return i;
    i = next + 1;
  }
  return b.length;
}

/** SOF0–SOF15: llevan las medidas. C4, C8 y CC caen en medio y son otra cosa. */
function isFrameHeader(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

function keepJpegSegment(marker: number, segment: Uint8Array): boolean {
  // Lo que describe la imagen: tamaño, tablas y datos.
  if (marker >= 0xc0 && marker <= 0xcf) return true;
  if (marker >= SOS && marker <= 0xdd) return true;
  // JFIF sin miniatura dentro (con ella pasa de 18 bytes).
  if (marker === 0xe0) return ascii(segment, 4, 5) === "JFIF\0" && segment.length === 18;
  // El perfil de color y el aviso de Adobe: sin ellos los colores cambian.
  if (marker === 0xe2) return ascii(segment, 4, 12) === "ICC_PROFILE\0";
  if (marker === 0xee) return ascii(segment, 4, 5) === "Adobe";
  return false;
}

// ─── PNG ─────────────────────────────────────────────────────────────────────

/** La imagen, su transparencia y su color. Un PNG animado se queda en su primera imagen. */
const PNG_CHUNKS = new Set([
  "IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "cICP", "sBIT", "bKGD", "pHYs",
]);

function parsePng(b: Uint8Array): Parsed | null {
  const parts = [b.subarray(0, 8)];
  let orientation = 1;
  let hasData = false;
  let i = 8;
  // Cada bloque: longitud (4), tipo (4), datos y CRC (4).
  while (i + 12 <= b.length) {
    const type = ascii(b, i + 4, 4);
    const size = view(b).getUint32(i);
    const end = i + 12 + size;
    if (end > b.length || (i === 8 && (type !== "IHDR" || size !== 13))) return null;
    if (type === "eXIf") orientation = orientationOf(b.subarray(i + 8, end - 4));
    if (type === "IDAT") hasData = true;
    if (type === "IEND") {
      if (!hasData) return null;
      parts.push(b.subarray(i, end));
      // Tras la firma y el IHDR: detrás de la imagen, los lectores no lo miran.
      if (orientation !== 1) parts.splice(2, 0, pngChunk("eXIf", orientationTiff(orientation)));
      return { parts, width: view(b).getUint32(16), height: view(b).getUint32(20) };
    }
    if (PNG_CHUNKS.has(type)) parts.push(b.subarray(i, end));
    i = end;
  }
  return null;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  view(chunk).setUint32(0, data.length);
  for (let n = 0; n < 4; n++) chunk[4 + n] = type.charCodeAt(n);
  chunk.set(data, 8);
  // El CRC cubre el tipo y los datos.
  view(chunk).setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

function crc32(b: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of b) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return ~crc >>> 0;
}

// ─── WebP ────────────────────────────────────────────────────────────────────

const WEBP_CHUNKS = new Set(["VP8X", "VP8 ", "VP8L", "ALPH", "ICCP"]);
/** En `VP8X`, los bits que anuncian que hay EXIF y XMP. */
const WEBP_EXIF_FLAG = 0x08;
const WEBP_XMP_FLAG = 0x04;

function parseWebp(b: Uint8Array): Parsed | null {
  const end = 8 + view(b).getUint32(4, true);
  if (end > b.length) return null;
  const chunks: Uint8Array[] = [];
  let extended: Uint8Array | null = null;
  let orientation = 1;
  let size: { width: number; height: number } | null = null;
  let i = 12;
  // Cada bloque: tipo (4), longitud (4) y datos, rellenados hasta ser pares.
  while (i + 8 <= end) {
    const type = ascii(b, i, 4);
    const length = view(b).getUint32(i + 4, true);
    const next = i + 8 + length + (length % 2);
    if (next > end) return null;
    const chunk = b.slice(i, next);
    const data = chunk.subarray(8, 8 + length);
    if (type === "EXIF") orientation = orientationOf(data);
    if (type === "VP8X" && data.length >= 10) extended = chunk;
    if (type === "VP8 " || type === "VP8L") size = webpSize(type, data);
    if (WEBP_CHUNKS.has(type)) chunks.push(chunk);
    i = next;
  }
  if (!size) return null;
  if (extended) {
    extended[8] &= ~(WEBP_EXIF_FLAG | WEBP_XMP_FLAG);
    // Solo el formato extendido (`VP8X`) puede llevar un EXIF.
    if (orientation !== 1) {
      extended[8] |= WEBP_EXIF_FLAG;
      const tiff = orientationTiff(orientation);
      chunks.push(new Uint8Array([0x45, 0x58, 0x49, 0x46, tiff.length, 0, 0, 0]), tiff); // "EXIF"
    }
  }
  const header = b.slice(0, 12);
  view(header).setUint32(4, 4 + chunks.reduce((sum, c) => sum + c.length, 0), true);
  return { parts: [header, ...chunks], ...size };
}

/** Las medidas que dice la propia imagen, en 14 bits cada una. */
function webpSize(type: "VP8 " | "VP8L", data: Uint8Array): { width: number; height: number } | null {
  if (type === "VP8 ") {
    if (data.length < 10 || data[3] !== 0x9d || data[4] !== 0x01 || data[5] !== 0x2a) return null;
    return { width: view(data).getUint16(6, true) & 0x3fff, height: view(data).getUint16(8, true) & 0x3fff };
  }
  if (data.length < 5 || data[0] !== 0x2f) return null;
  const bits = view(data).getUint32(1, true);
  return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
}
