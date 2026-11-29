import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { EnrollmentDocumentsForm } from "@/components/documents/EnrollmentDocumentsForm";
import { authOptions } from "@/lib/auth";
import { getEdupayTenantId, getGuardianStatement } from "@/lib/edupay";
import { emptyProgress, enrollmentAccountUrl, enrollmentPaymentState, requiresFirstGradeDocuments } from "@/lib/enrollment-2027";
import { loadDocumentProgress } from "@/lib/enrollment-2027.server";

export const dynamic = "force-dynamic";

export default async function FirstGradeEnrollment({
  params,
}: { params: Promise<{ enrollmentId: string }> }) {
  const session = await getServerSession(authOptions);
  const tenantId = getEdupayTenantId();
  if (session?.user.role !== "GUARDIAN" || session.user.tenantId !== tenantId || !session.user.rut) {
    redirect("/login");
  }
  const { enrollmentId: rawId } = await params;
  if (!/^[1-9]\d{0,9}$/.test(rawId)) notFound();
  const enrollmentId = Number(rawId);
  const statement = await getGuardianStatement(session.user.rut);
  const student = statement.students.find((item) => item.enrollment2027?.id === enrollmentId);
  if (!student?.enrollment2027 || !requiresFirstGradeDocuments(student)) notFound();
  const progress = await loadDocumentProgress(tenantId, session.user.id, [enrollmentId]);
  return <EnrollmentDocumentsForm
    enrollmentId={enrollmentId}
    course={student.enrollment2027.course}
    studentName={student.name}
    studentId={student.accountNumber}
    idType={student.enrollment2027.nationalIdType}
    guardianName={statement.guardian.name}
    guardianRut={statement.guardian.rut}
    paymentState={enrollmentPaymentState(student)}
    accountUrl={enrollmentAccountUrl(enrollmentId)}
    progress={progress.get(enrollmentId) ?? emptyProgress}
  />;
}
