import type { Transaction } from "@prisma/client";
import { syncPaymentWithEduPay } from "./edupay";
import prisma from "./prisma";

export const paymentSyncFields = {
  buyOrder: true,
  tenantId: true,
  amount: true,
  authorizationCode: true,
  cardLastFour: true,
  transactionDate: true,
  updatedAt: true,
  edupayPayload: true,
} as const;

type SyncCandidate = Pick<Transaction, keyof typeof paymentSyncFields>;

/** BL-002 deduplicates the same order and its allocations per tenant. */
export async function syncAuthorizedPayment(transaction: SyncCandidate) {
  const { tenantId, buyOrder, edupayPayload } = transaction;
  const ids = Array.isArray(edupayPayload) ? edupayPayload.map(Number) : [];
  if (!ids.length || !ids.every((id) => Number.isSafeInteger(id) && id > 0)) {
    throw new Error("La transacción no contiene cuotas válidas para sincronizar");
  }

  const result = await syncPaymentWithEduPay({
    buyOrder,
    amount: transaction.amount,
    authorizationCode: transaction.authorizationCode,
    cardNumber: transaction.cardLastFour,
    paymentDate: (transaction.transactionDate ?? transaction.updatedAt).toISOString(),
    chargeIds: ids,
  }, tenantId);

  if (!result.synced) throw new Error("EduPay no confirmó la sincronización");

  await prisma.transaction.updateMany({
    where: { buyOrder, tenantId, status: "AUTHORIZED", edupaySynced: false },
    data: { edupaySynced: true },
  });
}
