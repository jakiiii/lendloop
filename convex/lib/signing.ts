import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
const enc = new TextEncoder();
export function sign(
  secret: string,
  method: string,
  path: string,
  timestamp: string,
  nonce: string,
  raw: string,
) {
  return bytesToHex(
    hmac(
      sha256,
      enc.encode(secret),
      enc.encode(
        [method.toUpperCase(), path, timestamp, nonce, raw].join("\n"),
      ),
    ),
  );
}
export function equal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export function verify(
  secret: string,
  method: string,
  path: string,
  t: string,
  n: string,
  raw: string,
  sig: string,
  now = Date.now(),
) {
  return (
    secret.length >= 32 &&
    /^\d{13}$/.test(t) &&
    Math.abs(now - Number(t)) <= 300000 &&
    /^[0-9a-zA-Z-]{16,100}$/.test(n) &&
    /^[0-9a-f]{64}$/.test(sig) &&
    equal(sign(secret, method, path, t, n, raw), sig)
  );
}
