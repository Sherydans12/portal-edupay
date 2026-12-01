import type { EdupayInstallment, EdupayStudent, Enrollment2027 } from "./edupay";

export const documentsVersion = "2027-v1";

export type DocumentProgress = {
  form: boolean;
  contract: boolean;
  authorizations: boolean;
};

export const emptyProgress: DocumentProgress = {
  form: false,
  contract: false,
  authorizations: false,
};

export function enrollmentDocumentsReady(progress: DocumentProgress | undefined) {
  return Boolean(progress?.form && progress.contract && progress.authorizations);
}

export type EnrollmentPaymentState = "awaiting-charge" | "available" | "paid" | "inactive";

export function enrollmentPaymentState(student: EdupayStudent): EnrollmentPaymentState {
  const fees = student.installments.filter(is2027EnrollmentFee);
  if (fees.length && fees.every(({ status }) => status === "PAGADO")) return "paid";
  if (!student.enrollment2027 && student.historicalEnrollment2027) return "inactive";
  return fees.length ? "available" : "awaiting-charge";
}

export function enrollmentAccountUrl(enrollmentId: number) {
  return `/?year=2027#matricula-${enrollmentId}`;
}

function isFirstGradeAdmission(enrollment: Enrollment2027 | undefined) {
  if (!enrollment || enrollment.returning || typeof enrollment.course !== "string") return false;
  const course = enrollment.course
    .normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  return /^(?:1[.\sº°o]*|primero\s+)\s*basico(?:\b|[a-z]$)/.test(course);
}

export function requiresFirstGradeDocuments(student: EdupayStudent) {
  return isFirstGradeAdmission(student.enrollment2027);
}

export function getFirstGradeDocumentEnrollment(student: EdupayStudent) {
  const enrollment = student.enrollment2027 ?? student.historicalEnrollment2027;
  return isFirstGradeAdmission(enrollment) ? enrollment : undefined;
}

export function is2027EnrollmentFee(installment: EdupayInstallment) {
  if (installment.academicYear?.label !== "2027") return false;
  const concept = installment.concept?.normalize("NFD")
    .replace(/\p{M}/gu, "").toLowerCase();
  return installment.isEnrollmentFee === true || concept?.includes("matricula") === true;
}

export function enrollmentPaymentBlock(
  student: EdupayStudent,
  installment: EdupayInstallment,
  progress: DocumentProgress | undefined,
) {
  if (!is2027EnrollmentFee(installment) || installment.status === "PAGADO") return null;
  const enrollment = student.enrollment2027;
  if (
    !enrollment || !Number.isInteger(enrollment.id) ||
    typeof enrollment.course !== "string" || typeof enrollment.returning !== "boolean" ||
    !Number.isInteger(enrollment.priorBalance) || enrollment.priorBalance < 0
  ) {
    return "Sin confirmación de la matrícula 2027";
  }
  if (enrollment.priorBalance > 0) return "Saldo 2026 pendiente";
  if (requiresFirstGradeDocuments(student)
      && !enrollmentDocumentsReady(progress)) {
    return "Completa los documentos de 1.º básico";
  }
  return null;
}
