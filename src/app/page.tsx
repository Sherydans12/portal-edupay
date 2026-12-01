import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PortalApp } from "@/components/PortalApp";
import { AccountStatementSkeleton } from "@/components/dashboard/AccountStatementSkeleton";
import { authOptions } from "@/lib/auth";
import {
  getGuardianStatement,
  getEdupayTenantId,
  type EdupayStatementResponse,
} from "@/lib/edupay";
import { enrollmentDocumentsReady, enrollmentPaymentBlock, getFirstGradeDocumentEnrollment } from "@/lib/enrollment-2027";
import { loadDocumentProgress } from "@/lib/enrollment-2027.server";

export default async function Home() {
  const session = await getServerSession(authOptions);

  if (session?.user?.role === "SUPERADMIN") {
    redirect("/admin");
  }

  if (session?.user?.role !== "GUARDIAN" || !session.user.rut) {
    redirect("/login");
  }

  return (
    <Suspense fallback={<AccountStatementSkeleton />}>
      <AccountStatementContent guardianRut={session.user.rut} guardianId={session.user.id} />
    </Suspense>
  );
}

async function AccountStatementContent({ guardianRut, guardianId }: {
  guardianRut: string;
  guardianId: string;
}) {
  let statement: EdupayStatementResponse | null = null;

  try {
    statement = await getGuardianStatement(guardianRut);
    const enrollments = statement.students.flatMap((student) => {
      const enrollment = getFirstGradeDocumentEnrollment(student);
      return enrollment ? [enrollment.id] : [];
    });
    const progress = await loadDocumentProgress(getEdupayTenantId(), guardianId, enrollments)
      .catch(() => new Map());
    statement = {
      ...statement,
      students: statement.students.map((student) => {
        const enrollment = getFirstGradeDocumentEnrollment(student);
        const studentProgress = enrollment ? progress.get(enrollment.id) : undefined;
        return {
          ...student,
          enrollmentDocumentsComplete: enrollmentDocumentsReady(studentProgress),
          installments: student.installments.map((installment) => ({
            ...installment,
            paymentBlock: enrollmentPaymentBlock(student, installment, studentProgress) ?? undefined,
          })),
        };
      }),
    };
  } catch (error) {
    console.error(
      "No se pudo cargar el estado de cuenta desde EduPay:",
      error instanceof Error ? error.message : "Error desconocido",
    );
  }

  return <PortalApp statement={statement} guardianRut={guardianRut} />;
}
