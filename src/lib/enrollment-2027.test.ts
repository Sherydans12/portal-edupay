import assert from "node:assert/strict";
import { test } from "node:test";
import { administrativeGroups, administrativeSubmission, validateAdministrativeDraft, validateAdministrativeForm } from "./enrollment-form-2027";
import { enrollmentPaymentBlock, enrollmentPaymentState, getAdmissionDocumentEnrollment, requiresAdmissionDocuments } from "./enrollment-2027";
import type { EdupayInstallment, EdupayStudent } from "./edupay";

const fee: EdupayInstallment = {
  id: 10, month: "Diciembre 2026", dueDate: "2026-12-01",
  academicYear: { id: 2027, label: "2027" }, isEnrollmentFee: true,
  status: "POR_VENCER", amount: 80_000,
};
const newStudent: EdupayStudent = {
  id: "42", name: "Alumno de prueba", course: "1.º Básico A", accountNumber: "QA",
  installments: [fee],
  enrollment2027: { id: 4, course: "1.º Básico A", returning: false, priorBalance: 0, nationalIdType: "RUN" },
};

test("requires all document milestones for a new student in any course", () => {
  assert.equal(requiresAdmissionDocuments(newStudent), true);
  assert.equal(requiresAdmissionDocuments({ ...newStudent, enrollment2027: { ...newStudent.enrollment2027!, returning: true } }), false);
  assert.match(enrollmentPaymentBlock(newStudent, fee, undefined) ?? "", /documentos/);
  assert.match(enrollmentPaymentBlock(newStudent, fee, { form: true, contract: true, authorizations: false }) ?? "", /documentos/);
  assert.equal(enrollmentPaymentBlock(newStudent, fee, { form: true, contract: true, authorizations: true }), null);
});

test("applies the document gate to a higher course even before the fee is issued", () => {
  const enrollment2027 = { ...newStudent.enrollment2027!, course: "2.º Medio B" };
  const admission = { ...newStudent, enrollment2027 };
  assert.equal(getAdmissionDocumentEnrollment({ ...admission, installments: [] })?.id, enrollment2027.id);
  assert.equal(enrollmentPaymentBlock(admission, fee, undefined), "Completa los documentos de matrícula");
  const progress = { form: true, contract: true, authorizations: true };
  assert.equal(enrollmentPaymentBlock(admission, fee, progress), null);
  const renewal = { ...admission, enrollment2027: { ...enrollment2027, returning: true } };
  assert.equal(getAdmissionDocumentEnrollment(renewal), undefined);
  assert.equal(enrollmentPaymentBlock(renewal, fee, undefined), null);
});

test("blocks a renewal while any 2026 charge is outstanding and keeps prior-year payments available", () => {
  const enrollment2027 = { ...newStudent.enrollment2027!, returning: true, priorBalance: 1 };
  const student = { ...newStudent, enrollment2027 };
  assert.equal(enrollmentPaymentBlock(student, fee, undefined), "Saldo 2026 pendiente");
  assert.equal(enrollmentPaymentBlock(student, { ...fee, academicYear: { id: 2026, label: "2026" } }, undefined), null);
  assert.equal(enrollmentPaymentBlock({ ...student, enrollment2027: { ...enrollment2027, priorBalance: 0 } }, fee, undefined), null);
});

test("retains the 2027 fence if BL-002 enrollment data is unavailable", () => {
  assert.match(enrollmentPaymentBlock({ ...newStudent, enrollment2027: undefined }, fee, undefined) ?? "", /confirmación/);
});

test("distinguishes a 2027 charge from preparation before emission or payment already recorded", () => {
  const previousYearFee = { ...fee, academicYear: { id: 2026, label: "2026" } };
  assert.equal(enrollmentPaymentState({ ...newStudent, installments: [previousYearFee] }), "awaiting-charge");
  assert.equal(enrollmentPaymentState(newStudent), "available");
  assert.equal(enrollmentPaymentState({ ...newStudent, installments: [{ ...fee, status: "PAGADO" }] }), "paid");
});

test("accepts administrative data and rejects clinical fields in the submitted payload", () => {
  const fields = Object.fromEntries(administrativeGroups.flatMap(({ fields }) => fields)
    .filter((field) => field.required && field.name !== "insurance")
    .map(({ name }) => [name, "Prueba"]));
  Object.assign(fields, { birth: "2019-02-10", siblings: "0", sameSchool: "No" });
  assert.equal(validateAdministrativeForm(fields, "submission"), true);
  assert.equal(validateAdministrativeForm({ ...fields, chronic: "Sí" }, "submission"), false);
  assert.equal(validateAdministrativeForm({ ...fields, insurance: "Prueba" }, "submission"), false);
  assert.equal(validateAdministrativeForm({ ...fields, siblings: "1" }, "submission"), false);
});

test("keeps documents for a historical admission without opening its checkout", () => {
  const historical = {
    ...newStudent,
    enrollment2027: undefined,
    historicalEnrollment2027: newStudent.enrollment2027,
  };
  assert.equal(getAdmissionDocumentEnrollment(historical)?.id, newStudent.enrollment2027?.id);
  assert.equal(requiresAdmissionDocuments(historical), false);
  assert.equal(enrollmentPaymentState(historical), "inactive");
  assert.match(enrollmentPaymentBlock(historical, fee, undefined) ?? "", /Sin confirmación/);
});

test("accepts an incomplete administrative draft and excludes private health data", () => {
  const fields = { address: "Casa de prueba", insurance: "Privado", chronic: "No" };
  assert.deepEqual(administrativeSubmission(fields), { address: "Casa de prueba" });
  assert.equal(validateAdministrativeDraft({ address: "Casa de prueba" }), true);
  assert.equal(validateAdministrativeDraft(fields), false);
  assert.equal(validateAdministrativeDraft({ address: "a".repeat(161) }), false);
});
