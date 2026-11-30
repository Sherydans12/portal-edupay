import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createRegistrationCode,
  REGISTER_CODE_TTL_SECONDS,
  verifyRegistrationCode,
} from "./registration-code";

const registration = {
  tenantId: "qa-school",
  rut: "11.111.111-1",
  email: "guardian@example.test",
};
const secret = "disposable-test-secret";
const now = 1_800_000_000_000;

test("accepts the code only for its registration and browser challenge", () => {
  const { code, challenge } = createRegistrationCode(registration, secret, now);
  const another = createRegistrationCode(registration, secret, now);

  assert.equal(verifyRegistrationCode(registration, secret, challenge, code.toLowerCase(), now), true);
  assert.equal(verifyRegistrationCode(registration, secret, undefined, code, now), false);
  assert.equal(verifyRegistrationCode(registration, secret, another.challenge, code, now), false);
  assert.equal(verifyRegistrationCode({ ...registration, email: "other@example.test" }, secret, challenge, code, now), false);
  assert.equal(verifyRegistrationCode({ ...registration, tenantId: "other-school" }, secret, challenge, code, now), false);
  assert.equal(verifyRegistrationCode({ ...registration, rut: "22.222.222-2" }, secret, challenge, code, now), false);
});

test("rejects expired and modified challenges", () => {
  const { code, challenge } = createRegistrationCode(registration, secret, now);
  const expiresAt = now + REGISTER_CODE_TTL_SECONDS * 1000;
  const extended = challenge.replace(String(expiresAt), String(expiresAt + 1000));

  assert.equal(verifyRegistrationCode(registration, secret, challenge, code, expiresAt), false);
  assert.equal(verifyRegistrationCode(registration, secret, extended, code, now), false);
});
