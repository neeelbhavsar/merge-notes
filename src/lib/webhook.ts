import { createHmac, timingSafeEqual } from "node:crypto";

export function isValidSignature(body: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(body).digest("hex")}`);
  const actual = Buffer.from(signature);
  // timingSafeEqual throws when the lengths differ.
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
