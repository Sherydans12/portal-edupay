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
import { enrollmentDocumentsReady, enrollmentPaymentBlock, getAdmissionDocumentEnrollment } from "@/lib/enrollment-2027";
import { loadDocumentProgress } from "@/lib/enrollment-2027.server";
import { attachPortalReceipts } from "@/lib/portal-receipts.server";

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
      <AccountStatementContent
        guardianRut={session.user.rut}
        guardianId={session.user.id}
        tenantId={session.user.tenantId}
      />
    </Suspense>
  );
}

async function AccountStatementContent({ guardianRut, guardianId, tenantId }: {
  guardianRut: string;
  guardianId: string;
  tenantId?: string;
}) {
  let statement: EdupayStatementResponse | null = null;

  try {
    const edupayStatement = await getGuardianStatement(guardianRut);
    statement = await attachPortalReceipts(edupayStatement, { tenantId, guardianId })
      .catch((error: unknown) => {
        console.error(
          "No se pudieron cargar los comprobantes del portal:",
          error instanceof Error ? error.message : "Error desconocido",
        );
        return edupayStatement;
      });
    const enrollments = statement.students.flatMap((student) => {
      const enrollment = getAdmissionDocumentEnrollment(student);
      return enrollment ? [enrollment.id] : [];
    });
    const progress = await loadDocumentProgress(getEdupayTenantId(), guardianId, enrollments)
      .catch(() => new Map());
    statement = {
      ...statement,
      students: statement.students.map((student) => {
        const enrollment = getAdmissionDocumentEnrollment(student);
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
