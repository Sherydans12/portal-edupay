import assert from "node:assert/strict";
import { test } from "node:test";
import { mapGuardianStatement, type EdupayRawStatementResponse } from "./edupay";
import { enrollmentPaymentBlock, enrollmentPaymentState } from "./enrollment-2027";
import {
  describeCoverage,
  describeDiscount,
  formatPercent,
  isCovered,
  summarizeDiscounts,
} from "./pricing";

type RawInstallment = EdupayRawStatementResponse["students"][number]["installments"][number];

const PROMOTION = "Promoción Año completo por adelantado";
const base: RawInstallment = {
  id: 1201,
  month: "2027-04",
  dueDate: "2027-04-05",
  academicYear: { id: 3, label: "2027" },
  enrollmentCourse: "2° Básico A",
  concept: { name: "Mensualidad 2027" },
  amount: 204_000,
  paidAmount: 0,
  outstandingAmount: 204_000,
  status: "PENDIENTE",
};
const secondChild = { listAmount: 240_000, discountAmount: 36_000, percent: 15, name: "Segundo hijo", isPromotion: false };
const discounted: RawInstallment = { ...base, pricing: secondChild, payments: [] };
const coveredFee: RawInstallment = {
  ...base, id: 1100, month: "2026-12", dueDate: "2026-12-15", isEnrollmentFee: true,
  concept: { name: "Matrícula 2027" }, amount: 0, outstandingAmount: 0, status: "PAGADO",
  pricing: { listAmount: 240_000, discountAmount: 240_000, percent: 100, name: PROMOTION, isPromotion: true },
  payments: [],
};

function map(...installments: RawInstallment[]) {
  return mapGuardianStatement({
    guardian: { rut: "22.222.222-2", name: "Apoderado de prueba" },
    students: [{
      id: 7, rut: "QA", name: "Alumno de prueba", course: { id: 1, name: "2° Básico A" },
      enrollment2027: { id: 9, course: "2° Básico A", returning: true, priorBalance: 0, nationalIdType: "RUN" },
      installments,
    }],
  }).students[0];
}

test("a statement without pricing or payments keeps its amounts and shows no discount", () => {
  const partial = { ...base, id: 2, paidAmount: 4_000, outstandingAmount: 200_000 };
  const paid = { ...base, id: 3, paidAmount: 204_000, outstandingAmount: 0, status: "PAGADO" as const };
  const { installments } = map(base, partial, paid);
  assert.deepEqual(installments.map(({ amount }) => amount), [204_000, 200_000, 204_000]);
  assert.ok(installments.every(({ pricing }) => pricing === undefined));
  assert.deepEqual(installments[0].payments, []);
  assert.deepEqual(summarizeDiscounts(installments), []);
});

test("maps the discount and keeps the amount owed", () => {
  const [installment] = map(discounted).installments;
  assert.equal(installment.amount, 204_000);
  assert.deepEqual(installment.pricing, secondChild);
  assert.equal(describeDiscount(installment.pricing!), "Segundo hijo · 15% menos");
  assert.equal(formatPercent(12.5), "12,5%");
  assert.equal(formatPercent(7), "7%");
});

test("the discount does not depend on what was already paid", () => {
  const { installments } = map({ ...discounted, paidAmount: 100_000, outstandingAmount: 104_000 });
  assert.equal(installments[0].amount, 104_000);
  assert.deepEqual(summarizeDiscounts(installments), [{
    yearLabel: "2027", listAmount: 240_000, discounts: [{ name: "Segundo hijo", amount: 36_000 }],
    billedAmount: 204_000, paidAmount: 100_000, outstandingAmount: 104_000,
  }]);
});

test("an enrollment fee covered by the promotion counts as settled and cannot be paid", () => {
  const student = map(coveredFee);
  const [fee] = student.installments;
  assert.equal(isCovered(fee), true);
  assert.equal(describeCoverage(fee.pricing!), "Cubierta por la promoción Año completo por adelantado");
  assert.equal(enrollmentPaymentState(student), "paid");
  assert.equal(enrollmentPaymentBlock(student, fee, undefined), null);
  // Regla de «Certificado de Deuda Cero» en CertificatesManager.
  assert.equal(student.installments.some(({ status }) => status !== "PAGADO"), false);
  assert.equal(describeCoverage({ ...secondChild, name: "Beca" }), "Cubierta por Beca");
});

test("summarizes each year with its own reasons", () => {
  const { installments } = map(
    coveredFee,
    discounted,
    { ...base, id: 5, amount: 240_000, outstandingAmount: 240_000 },
    { ...base, id: 6, academicYear: { id: 2, label: "2026" } },
  );
  assert.deepEqual(summarizeDiscounts(installments), [{
    yearLabel: "2027", listAmount: 720_000,
    discounts: [{ name: PROMOTION, amount: 240_000 }, { name: "Segundo hijo", amount: 36_000 }],
    billedAmount: 444_000, paidAmount: 0, outstandingAmount: 444_000,
  }]);
});
