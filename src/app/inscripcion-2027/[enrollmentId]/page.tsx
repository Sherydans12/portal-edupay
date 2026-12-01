import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { EnrollmentDocumentsForm } from "@/components/documents/EnrollmentDocumentsForm";
import { authOptions } from "@/lib/auth";
import { getEdupayTenantId, getGuardianStatement } from "@/lib/edupay";
import { enrollmentAccountUrl, enrollmentPaymentState, getFirstGradeDocumentEnrollment } from "@/lib/enrollment-2027";
import { loadEnrollmentForm } from "@/lib/enrollment-2027.server";

export const dynamic = "force-dynamic";

export default async function FirstGradeEnrollment({
  params,
  searchParams,
}: { params: Promise<{ enrollmentId: string }>; searchParams: Promise<{ from?: string }> }) {
  const session = await getServerSession(authOptions);
  const tenantId = getEdupayTenantId();
  if (session?.user.role !== "GUARDIAN" || session.user.tenantId !== tenantId || !session.user.rut) {
    redirect("/login");
  }
  const { enrollmentId: rawId } = await params;
  if (!/^[1-9]\d{0,9}$/.test(rawId)) notFound();
  const enrollmentId = Number(rawId);
  const statement = await getGuardianStatement(session.user.rut);
  const student = statement.students.find((item) => getFirstGradeDocumentEnrollment(item)?.id === enrollmentId);
  const enrollment = student && getFirstGradeDocumentEnrollment(student);
  if (!student || !enrollment) notFound();
  const fromDocuments = (await searchParams).from === "documents";
  const { draft, form, progress } = await loadEnrollmentForm(tenantId, session.user.id, enrollmentId);
  return <EnrollmentDocumentsForm
    enrollmentId={enrollmentId}
    course={enrollment.course}
    studentName={student.name}
    studentId={student.accountNumber}
    idType={enrollment.nationalIdType}
    guardianName={statement.guardian.name}
    guardianRut={statement.guardian.rut}
    paymentState={enrollmentPaymentState(student)}
    accountUrl={enrollmentAccountUrl(enrollmentId)}
    fromDocuments={fromDocuments}
    progress={progress}
    savedDraft={draft}
    savedForm={form}
  />;
}
