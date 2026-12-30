import type { EdupayInstallment, EdupayPayment, EdupayStudent } from "./edupay";

const PORTAL_TIME_ZONE = "America/Santiago";

const methodLabels: Record<string, string> = {
  CASH: "Efectivo",
  DEBIT: "Débito",
  CREDIT: "Crédito",
  CHECK: "Cheque",
  TRANSFER: "Transferencia",
  WEBPAY: "Webpay",
};

/**
 * - `portal`: Webpay con su transacción en la base del portal.
 * - `webpay`: Webpay sin transacción local; solo se conocen fecha y monto.
 * - `school`: pago recibido por el colegio.
 */
export type PaymentChannel = "portal" | "webpay" | "school";

export type PaymentHistoryEntry = {
  key: string;
  channel: PaymentChannel;
  methodLabel: string;
  channelLabel: string;
  date: string;
  installment: EdupayInstallment;
  payment: EdupayPayment;
};

export function getPaymentChannel(payment: EdupayPayment): PaymentChannel {
  if (payment.method !== "WEBPAY") return "school";
  return payment.portalReceipt ? "portal" : "webpay";
}

/**
 * El colegio registra un día, guardado a las 00:00 UTC: se lee en UTC para no
 * mostrar el anterior. Con hora real, el día es el de Chile.
 */
function getPaymentTimeZone(date: string) {
  return new Date(date).getTime() % 86_400_000 === 0 ? "UTC" : PORTAL_TIME_ZONE;
}

export function formatPaymentDate(date: string) {
  return new Intl.DateTimeFormat("es-CL", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: getPaymentTimeZone(date),
  }).format(new Date(date));
}

function calendarDay(date: string) {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: getPaymentTimeZone(date),
  }).format(new Date(date));
}

/** Pagos reales del alumno, del más reciente al más antiguo. */
export function buildPaymentHistory(
  student: Pick<EdupayStudent, "installments">,
): PaymentHistoryEntry[] {
  return student.installments
    .flatMap((installment) =>
      (installment.payments ?? [])
        .filter((payment) => payment.amount > 0)
        .map((payment) => {
          const channel = getPaymentChannel(payment);
          return {
            key: `${installment.id}-${payment.id}`,
            channel,
            methodLabel:
              channel === "portal"
                ? "Webpay Plus"
                : (methodLabels[payment.method] ?? "Otro medio"),
            channelLabel: {
              portal: "Pagado en el Portal",
              webpay: "Pago registrado",
              school: "Pagado en el colegio",
            }[channel],
            date: payment.portalReceipt?.paidAt ?? payment.paymentDate,
            installment,
            payment,
          };
        }),
    )
    .sort(
      (left, right) =>
        calendarDay(right.date).localeCompare(calendarDay(left.date)) ||
        right.date.localeCompare(left.date) ||
        right.payment.id - left.payment.id,
    );
}
