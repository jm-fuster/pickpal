import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { aiKeyEncryptionAvailable, decryptApiKey, encryptApiKey } from "./aiKeyCrypto";

const KEY = "sk-ant-api03-ejemplo-de-clave-que-no-existe-0123456789";

let previo: string | undefined;
beforeEach(() => {
  previo = process.env.AI_KEY_ENCRYPTION_KEY;
  process.env.AI_KEY_ENCRYPTION_KEY = randomBytes(32).toString("base64");
});
afterEach(() => {
  if (previo === undefined) delete process.env.AI_KEY_ENCRYPTION_KEY;
  else process.env.AI_KEY_ENCRYPTION_KEY = previo;
});

describe("cifrado de la clave de IA propia", () => {
  it("vuelve a dar la clave a su dueño", () => {
    const ciphertext = encryptApiKey(KEY, "user_alice");
    expect(ciphertext).toMatch(/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/);
    expect(ciphertext).not.toContain(KEY.slice(0, 12));
    expect(decryptApiKey(ciphertext, "user_alice")).toBe(KEY);
  });

  it("cifrar dos veces da textos distintos (IV aleatorio)", () => {
    expect(encryptApiKey(KEY, "user_alice")).not.toBe(encryptApiKey(KEY, "user_alice"));
  });

  it("el texto cifrado de Alice no se descifra como si fuera de Bob", () => {
    const ciphertext = encryptApiKey(KEY, "user_alice");
    expect(() => decryptApiKey(ciphertext, "user_bob")).toThrow();
  });

  it("un texto cifrado tocado no se descifra", () => {
    const ciphertext = encryptApiKey(KEY, "user_alice");
    // El primer carácter del cifrado: sus 6 bits son todos datos. El último
    // puede llevar bits de relleno que el decodificador ignora, y cambiarlo
    // a veces no tocaba ningún byte (la prueba fallaba una de cada pocas veces).
    const at = ciphertext.lastIndexOf(".") + 1;
    const swapped = ciphertext[at] === "A" ? "g" : "A";
    const tampered = ciphertext.slice(0, at) + swapped + ciphertext.slice(at + 1);
    expect(() => decryptApiKey(tampered, "user_alice")).toThrow();
  });

  it("con otra clave de cifrado no se descifra", () => {
    const ciphertext = encryptApiKey(KEY, "user_alice");
    process.env.AI_KEY_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    expect(() => decryptApiKey(ciphertext, "user_alice")).toThrow();
  });

  it("sin variable, o con una que no mide 32 bytes, no está disponible", () => {
    delete process.env.AI_KEY_ENCRYPTION_KEY;
    expect(aiKeyEncryptionAvailable()).toBe(false);
    expect(() => encryptApiKey(KEY, "user_alice")).toThrow();
    process.env.AI_KEY_ENCRYPTION_KEY = randomBytes(16).toString("base64");
    expect(aiKeyEncryptionAvailable()).toBe(false);
  });
});
