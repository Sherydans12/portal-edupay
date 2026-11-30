import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const REGISTER_CODE_TTL_SECONDS = 10 * 60;
export const REGISTER_CODE_COOKIE = "edupay-registration";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

type Registration = {
  tenantId: string;
  rut: string;
  email: string;
};

export function createRegistrationCode(
  registration: Registration,
  secret: string,
  now = Date.now(),
) {
  const code = Array.from(randomBytes(12), (byte) => ALPHABET[byte & 31]).join("");
  const nonce = randomBytes(16).toString("hex");
  const expiresAt = now + REGISTER_CODE_TTL_SECONDS * 1000;
  const digest = codeDigest(registration, secret, nonce, expiresAt, code);
  return {
    code: `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`,
    challenge: `${nonce}.${expiresAt}.${digest.toString("hex")}`,
  };
}

export function verifyRegistrationCode(
  registration: Registration,
  secret: string,
  challenge: string | undefined,
  suppliedCode: string,
  now = Date.now(),
) {
  const token = challenge?.match(/^([a-f0-9]{32})\.(\d{13})\.([a-f0-9]{64})$/);
  const code = suppliedCode.trim().toUpperCase().replace(/[\s-]/g, "");
  if (!token || !/^[A-HJ-NP-Z2-9]{12}$/.test(code)) return false;

  const [, nonce, expiration, digest] = token;
  const expiresAt = Number(expiration);
  if (expiresAt <= now) return false;

  return timingSafeEqual(
    Buffer.from(digest, "hex"),
    codeDigest(registration, secret, nonce, expiresAt, code),
  );
}

function codeDigest(
  { tenantId, rut, email }: Registration,
  secret: string,
  nonce: string,
  expiresAt: number,
  code: string,
) {
  return createHmac("sha256", secret)
    .update(JSON.stringify(["edupay-registration-v1", tenantId, rut, email, nonce, expiresAt, code]))
    .digest();
}
