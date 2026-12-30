import assert from "node:assert/strict";
import { test } from "node:test";
import type { EdupayInstallment, EdupayPayment, EdupayStatementResponse } from "./edupay";
import { buildPaymentHistory, formatPaymentDate } from "./payment-history";

type Row = Record<string, unknown> & { tenantId: string; guardianId: string; status: string };
let rows: Row[] = [];
let queries = 0;

// `prisma.ts` reutiliza este cliente global: la consulta se evalúa contra `rows`.
(globalThis as { prismaGlobal?: unknown }).prismaGlobal = {
  transaction: {
    findMany: async ({ where }: { where: Record<string, unknown> }) => {
      queries += 1;
      return rows.filter((row) => Object.entries(where).every(([key, value]) => row[key] === value));
    },
  },
};
const receipts = import("./portal-receipts.server");

const webpay: EdupayPayment = { id: 1, amount: 204_000, method: "WEBPAY", paymentDate: "2026-12-19T01:40:00.000Z" };
const transfer: EdupayPayment = { id: 77, amount: 223_200, method: "TRANSFER", paymentDate: "2026-12-29T00:00:00.000Z" };
const session = { tenantId: "colegio-a", guardianId: "guardian-a" };
const transaction: Row = {
  ...session, status: "AUTHORIZED", buyOrder: "OC-QA-1", amount: 204_000,
  authorizationCode: "QA01", cardLastFour: "6623", installmentsNumber: 3,
  transactionDate: new Date(webpay.paymentDate), edupayPayload: [10], receiptItems: null,
};

function installment(id: number, payments: EdupayPayment[], data: Partial<EdupayInstallment> = {}): EdupayInstallment {
  return { id, month: "Abril 2027", dueDate: "2027-04-05", status: "PAGADO", amount: 204_000, payments, ...data };
}
function statement(...installments: EdupayInstallment[]): EdupayStatementResponse {
  return {
    guardian: { id: "QA", name: "QA", rut: "QA", email: "" },
    students: [{ id: "1", name: "Alumno de prueba", course: "QA", accountNumber: "QA", installments }],
  };
}
async function history(data: EdupayStatementResponse, who: { tenantId?: string; guardianId: string } = session) {
  const { attachPortalReceipts } = await receipts;
  return buildPaymentHistory((await attachPortalReceipts(data, who)).students[0]);
}

test("reads school days in UTC and Webpay times in Chile", () => {
  assert.match(formatPaymentDate(transfer.paymentDate), /^29 de diciembre/);
  assert.match(formatPaymentDate(webpay.paymentDate), /^18 de diciembre/);
});

test("lists each payment, newest first, and leaves covered installments out", async () => {
  rows = [];
  const pricing = { listAmount: 240_000, discountAmount: 240_000, percent: 100, name: "Beca", isPromotion: false };
  const cash: EdupayPayment = { ...transfer, id: 78, method: "CASH", paymentDate: "2026-12-20T00:00:00.000Z" };
  const entries = await history(statement(
    installment(1, [], { amount: 0, pricing }),
    installment(2, [cash, transfer], { status: "POR_VENCER" }),
    installment(3, []),
  ));
  assert.deepEqual(entries.map(({ payment }) => payment.id), [77, 78]);
});

test("a school payment never carries portal data", async () => {
  rows = [{ ...transaction, amount: transfer.amount }];
  const [entry] = await history(statement(installment(10, [transfer])));
  assert.equal(entry.channel, "school");
  assert.equal(entry.methodLabel, "Transferencia");
  assert.equal(entry.payment.portalReceipt, undefined);
  assert.doesNotMatch(JSON.stringify(entry), /webpay|transbank|OC-|QA01/i);
});

test("a portal payment carries the data of its own transaction", async () => {
  rows = [transaction, { ...transaction, buyOrder: "OC-QA-2", edupayPayload: [11] }];
  const [entry] = await history(statement(installment(10, [webpay])));
  assert.equal(entry.channel, "portal");
  assert.deepEqual(entry.payment.portalReceipt, {
    buyOrder: "OC-QA-1", authorizationCode: "QA01", cardLastFour: "6623", installmentsNumber: 3,
    paidAt: webpay.paymentDate, amount: 204_000,
    items: [{ installmentId: 10, studentName: "Alumno de prueba", concept: "Cuota escolar", month: "Abril 2027", amount: 204_000 }],
  });
});

test("does not expose the transaction of another guardian, another school or an unapproved one", async () => {
  for (const change of [{ guardianId: "guardian-b" }, { tenantId: "colegio-b" }, { status: "REJECTED" }]) {
    rows = [{ ...transaction, ...change }];
    const [entry] = await history(statement(installment(10, [webpay])));
    assert.equal(entry.channel, "webpay");
    assert.equal(entry.methodLabel, "Webpay");
    assert.equal(entry.payment.portalReceipt, undefined);
  }
});

test("does not query without the school of the session", async () => {
  rows = [transaction];
  queries = 0;
  const [entry] = await history(statement(installment(10, [webpay])), { guardianId: session.guardianId });
  assert.equal(entry.channel, "webpay");
  assert.equal(queries, 0);
});

test("does not guess between two possible transactions", async () => {
  const later = { ...transaction, buyOrder: "OC-QA-2", transactionDate: new Date("2026-12-20T12:00:00.000Z") };
  rows = [transaction, later];
  const [exact] = await history(statement(installment(10, [webpay])));
  assert.equal(exact.payment.portalReceipt?.buyOrder, "OC-QA-1");
  const [unknown] = await history(statement(installment(10, [{ ...webpay, paymentDate: "2026-12-21T12:00:00.000Z" }])));
  assert.equal(unknown.channel, "webpay");
});
