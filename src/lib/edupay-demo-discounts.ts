import type {
  EdupayInstallment,
  EdupayPayment,
  EdupayPricing,
  EdupayStatementResponse,
} from "./edupay";

const PROMOTION = "Promoción Año completo por adelantado";
const LIST_AMOUNT = 240_000;
const academicYear = { id: 3, label: "2027" };

function monthly(
  id: number,
  month: string,
  dueDate: string,
  course: string,
  data: Partial<EdupayInstallment>,
): EdupayInstallment {
  return {
    id,
    month,
    dueDate,
    academicYear,
    enrollmentCourse: course,
    concept: "Mensualidad 2027",
    status: "POR_VENCER",
    amount: LIST_AMOUNT,
    paidAmount: 0,
    payments: [],
    ...data,
  };
}

function discount(
  name: string,
  percent: number,
  isPromotion = false,
): EdupayPricing {
  return {
    listAmount: LIST_AMOUNT,
    discountAmount: (LIST_AMOUNT * percent) / 100,
    percent,
    name,
    isPromotion,
  };
}

function prepaid(id: number): Partial<EdupayInstallment> {
  const payment: EdupayPayment = {
    id,
    amount: 223_200,
    method: "TRANSFER",
    paymentDate: "2026-12-29T00:00:00.000Z",
  };
  return {
    status: "PAGADO",
    amount: payment.amount,
    paidAmount: payment.amount,
    pricing: discount(PROMOTION, 7, true),
    payments: [payment],
  };
}

/** Familia sintética con todos los casos de descuento y de medio de pago. */
export function getDemoDiscountStatement(
  guardianRut: string,
): EdupayStatementResponse {
  const sofia = "4° Básico A";
  const diego = "2° Básico A";
  const secondChild = discount("Segundo hijo", 15);

  return {
    guardian: {
      id: guardianRut,
      name: "Carolina Rojas",
      rut: guardianRut,
      email: "carolina.rojas@example.com",
    },
    students: [
      {
        id: "sofia-rojas",
        name: "Sofía Rojas",
        course: sofia,
        accountNumber: guardianRut,
        installments: [
          monthly(301, "Diciembre 2026", "2026-12-15", sofia, {
            isEnrollmentFee: true,
            concept: "Matrícula 2027",
            status: "PAGADO",
            amount: 0,
            pricing: discount(PROMOTION, 100, true),
          }),
          monthly(302, "Marzo 2027", "2027-03-05", sofia, prepaid(1302)),
          monthly(303, "Abril 2027", "2027-04-05", sofia, prepaid(1303)),
        ],
      },
      {
        id: "diego-rojas",
        name: "Diego Rojas",
        course: diego,
        accountNumber: guardianRut,
        installments: [
          monthly(311, "Diciembre 2026", "2026-12-15", diego, {
            isEnrollmentFee: true,
            concept: "Matrícula 2027",
            status: "PAGADO",
            paidAmount: LIST_AMOUNT,
            payments: [
              // Pagada en el portal: su transacción la crea `prisma/seed.ts`.
              { id: 1311, amount: LIST_AMOUNT, method: "WEBPAY", paymentDate: "2026-12-19T01:40:00.000Z" },
            ],
          }),
          monthly(312, "Marzo 2027", "2027-03-05", diego, {
            status: "PAGADO",
            amount: 204_000,
            paidAmount: 204_000,
            pricing: secondChild,
            payments: [
              { id: 1312, amount: 100_000, method: "CASH", paymentDate: "2026-12-22T00:00:00.000Z" },
              // Webpay sin transacción en la base del portal.
              { id: 1313, amount: 104_000, method: "WEBPAY", paymentDate: "2026-12-23T14:05:00.000Z" },
            ],
          }),
          monthly(313, "Abril 2027", "2027-04-05", diego, {
            amount: 204_000,
            pricing: secondChild,
          }),
          monthly(314, "Mayo 2027", "2027-05-05", diego, {
            amount: 104_000,
            paidAmount: 100_000,
            pricing: secondChild,
            payments: [
              { id: 1314, amount: 100_000, method: "CHECK", paymentDate: "2026-12-28T00:00:00.000Z" },
            ],
          }),
          monthly(315, "Junio 2027", "2027-06-05", diego, {
            amount: 210_000,
            pricing: discount("Convenio", 12.5),
          }),
          monthly(316, "Julio 2027", "2027-07-05", diego, {
            status: "PAGADO",
            amount: 0,
            pricing: discount("Beca de excelencia", 100),
          }),
        ],
      },
    ],
  };
}
