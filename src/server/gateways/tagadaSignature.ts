import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Vérifie l'en-tête `X-TagadaPay-Signature` d'une notification Tagada.
 *
 * Format documenté : `sha256=<empreinte hexadécimale>`, HMAC-SHA256 du corps
 * brut (UTF-8) avec le secret de l'endpoint. La comparaison se fait à temps
 * constant pour ne rien laisser deviner de l'empreinte attendue.
 */
export function verifyTagadaSignature(body: string, header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  const match = /^sha256=([0-9a-f]{64})$/i.exec(header.trim());
  if (!match) return false;

  const expected = createHmac("sha256", secret).update(body, "utf8").digest();
  const received = Buffer.from(match[1], "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
