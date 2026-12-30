import type { Transaction } from "@prisma/client";
import type {
  EdupayPayment,
  EdupayStatementResponse,
  PortalReceipt,
} from "./edupay";
import prisma from "./prisma";

const receiptFields = {
  buyOrder: true,
  amount: true,
  authorizationCode: true,
  cardLastFour: true,
  installmentsNumber: true,
  transactionDate: true,
  edupayPayload: true,
  receiptItems: true,
} as const;

type ReceiptTransaction = Pick<Transaction, keyof typeof receiptFields>;
type ReceiptItem = PortalReceipt["items"][number];

/**
 * Agrega a cada pago Webpay los datos de su transacción en el portal. El
 * apoderado y el colegio salen de la sesión, nunca del navegador.
 */
export async function attachPortalReceipts(
  statement: EdupayStatementResponse,
  { tenantId, guardianId }: { tenantId?: string; guardianId: string },
): Promise<EdupayStatementResponse> {
  const hasWebpay = statement.students.some(({ installments }) =>
    installments.some(({ payments }) =>
      payments?.some(({ method }) => method === "WEBPAY"),
    ),
  );
  if (!tenantId || !guardianId || !hasWebpay) return statement;

  const transactions = await prisma.transaction.findMany({
    where: { tenantId, guardianId, status: "AUTHORIZED" },
    select: receiptFields,
  });

  return {
    ...statement,
    students: statement.students.map((student) => ({
      ...student,
      installments: student.installments.map((installment) => ({
        ...installment,
        payments: installment.payments?.map((payment) => {
          const transaction = findTransaction(
            transactions,
            installment.id,
            payment,
          );
          return transaction
            ? {
                ...payment,
                portalReceipt: toReceipt(transaction, payment, {
                  installmentId: installment.id,
                  studentName: student.name,
                  concept: installment.concept ?? "Cuota escolar",
                  month: installment.month,
                  amount: payment.amount,
                }),
              }
            : payment;
        }),
      })),
    })),
  };
}

function findTransaction(
  transactions: ReceiptTransaction[],
  installmentId: number,
  payment: EdupayPayment,
) {
  if (payment.method !== "WEBPAY") return undefined;

  const candidates = transactions.filter((transaction) => {
    const ids = parseInstallmentIds(transaction.edupayPayload);
    if (!ids.includes(installmentId)) return false;
    const item = parseReceiptItems(transaction.receiptItems).find(
      (candidate) => candidate.installmentId === installmentId,
    );
    if (item) return item.amount === payment.amount;
    return ids.length === 1
      ? transaction.amount === payment.amount
      : transaction.amount >= payment.amount;
  });
  if (candidates.length <= 1) return candidates[0];

  // BL-002 guarda la fecha de la transacción. Si no distingue una sola, no se
  // elige: el pago queda como Webpay, sin orden ni código.
  const sameDate = candidates.filter(
    ({ transactionDate }) =>
      transactionDate?.getTime() === new Date(payment.paymentDate).getTime(),
  );
  return sameDate.length === 1 ? sameDate[0] : undefined;
}

function toReceipt(
  transaction: ReceiptTransaction,
  payment: EdupayPayment,
  paidItem: ReceiptItem,
): PortalReceipt {
  const items = parseReceiptItems(transaction.receiptItems);
  return {
    buyOrder: transaction.buyOrder,
    authorizationCode: transaction.authorizationCode,
    cardLastFour: transaction.cardLastFour,
    installmentsNumber: transaction.installmentsNumber,
    paidAt: transaction.transactionDate?.toISOString() ?? payment.paymentDate,
    amount: transaction.amount,
    items:
      items.length > 0
        ? items
        : paidItem.amount === transaction.amount
          ? [paidItem]
          : [],
  };
}

function parseInstallmentIds(payload: unknown) {
  return Array.isArray(payload) ? payload.map(Number) : [];
}

function parseReceiptItems(value: unknown): ReceiptItem[] {
  if (!Array.isArray(value)) return [];
  const items = value.flatMap((item: Partial<ReceiptItem> | null) =>
    item &&
    typeof item.installmentId === "number" &&
    typeof item.studentName === "string" &&
    typeof item.concept === "string" &&
    typeof item.month === "string" &&
    typeof item.amount === "number"
      ? [{
          installmentId: item.installmentId,
          studentName: item.studentName,
          concept: item.concept,
          month: item.month,
          amount: item.amount,
        }]
      : [],
  );
  return items.length === value.length ? items : [];
}
