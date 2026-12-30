import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { WebpayPlus } from "transbank-sdk";

const TENANT = "colegio-qa";
process.env.NEXT_PUBLIC_TENANT_ID = TENANT;
process.env.EDUPAY_USE_DEMO_DATA = "true";
process.env.WEBPAY_ENVIRONMENT = "integration";
process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";

// Sesión, base de datos y Transbank simulados: la prueba no sale del proceso.
const require = createRequire(import.meta.url);
const nextAuthPath = require.resolve("next-auth");
require.cache[nextAuthPath] = {
  id: nextAuthPath, filename: nextAuthPath, loaded: true, children: [], paths: [],
  exports: {
    getServerSession: async () => ({
      user: { id: "guardian-qa", tenantId: TENANT, role: "GUARDIAN", rut: "22.222.222-2" },
    }),
  },
} as unknown as NodeJS.Module;

const stored: Array<{ amount: number; edupayPayload: number[] }> = [];
(globalThis as { prismaGlobal?: unknown }).prismaGlobal = {
  guardianUser: { findFirst: async () => ({ id: "guardian-qa", tenantId: TENANT, rut: "22.222.222-2" }) },
  transaction: {
    findMany: async () => [],
    create: async ({ data }: { data: (typeof stored)[number] }) => stored.push(data),
  },
};
const charged: number[] = [];
WebpayPlus.Transaction.prototype.create = async (_order: string, _session: string, amount: number) => {
  charged.push(amount);
  return { token: "qa-token", url: "https://webpay.test" };
};

async function pay(installmentId: number, amount: number) {
  const { POST } = await import("./route");
  const response = await POST(new Request("http://localhost:3000/api/webpay/init", {
    method: "POST",
    body: JSON.stringify({ amount, sessionId: "qa", edupayPayload: [installmentId] }),
  }));
  return response.status;
}

test("charges the balance of a discounted installment, never its normal amount", async () => {
  assert.equal(await pay(313, 240_000), 409);
  assert.deepEqual(charged, []);
  assert.equal(await pay(313, 204_000), 200);
  assert.equal(await pay(314, 104_000), 200);
  assert.deepEqual(charged, [204_000, 104_000]);
  assert.deepEqual(stored.map(({ amount, edupayPayload }) => [amount, edupayPayload]), [
    [204_000, [313]],
    [104_000, [314]],
  ]);
});

test("does not open Webpay for an installment covered by a discount", async () => {
  const before = charged.length;
  assert.equal(await pay(301, 240_000), 409);
  assert.equal(charged.length, before);
});
