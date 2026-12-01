import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getEdupayTenantId, getGuardianStatement } from "@/lib/edupay";
import { getFirstGradeDocumentEnrollment } from "@/lib/enrollment-2027";
import { markDocument, printDocuments, readPrintDocument, saveEnrollmentForm } from "@/lib/enrollment-2027.server";
import { validateAdministrativeDraft, validateAdministrativeForm } from "@/lib/enrollment-form-2027";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };

export async function POST(
  request: Request,
  context: { params: Promise<{ enrollmentId: string }> },
) {
  const session = await getServerSession(authOptions);
  const tenantId = getEdupayTenantId();
  if (session?.user.role !== "GUARDIAN" || session.user.tenantId !== tenantId || !session.user.rut) {
    return Response.json({ error: "Inicia sesión como apoderado." }, { status: 401, headers: noStore });
  }
  const { enrollmentId: rawId } = await context.params;
  if (!/^[1-9]\d{0,9}$/.test(rawId)) return new Response(null, { status: 404 });
  const enrollmentId = Number(rawId);
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response(null, { status: 415 });
  }
  const raw = await request.text();
  if (raw.length > 12_000) return new Response(null, { status: 413 });
  let input: { document?: unknown; fields?: unknown };
  try {
    input = JSON.parse(raw);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error();
  } catch {
    return Response.json({ error: "Solicitud inválida." }, { status: 400, headers: noStore });
  }
  const { document } = input;
  if (document !== "draft" && document !== "form" && document !== "contract" && document !== "authorizations") {
    return new Response(null, { status: 400 });
  }
  try {
    const statement = await getGuardianStatement(session.user.rut);
    const ownsEnrollment = statement.students.some((student) =>
      getFirstGradeDocumentEnrollment(student)?.id === enrollmentId,
    );
    if (!ownsEnrollment) return new Response(null, { status: 404, headers: noStore });
    if (document === "form" || document === "draft") {
      if (!validateAdministrativeDraft(input.fields) ||
          (document === "form" && !validateAdministrativeForm(input.fields, "submission"))) {
        return Response.json({ error: "Revisa los datos de la ficha e inténtalo nuevamente." }, { status: 400, headers: noStore });
      }
      await saveEnrollmentForm(tenantId, session.user.id, enrollmentId, input.fields, document === "form");
      return Response.json({ ok: true }, { headers: noStore });
    }
    const bytes = await readPrintDocument(document);
    if (!(await markDocument(tenantId, session.user.id, enrollmentId, document))) {
      return Response.json({ error: "Prepara primero tu ficha de matrícula." }, { status: 409, headers: noStore });
    }
    return new Response(bytes, {
      headers: {
        ...noStore,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${printDocuments[document]}"`,
      },
    });
  } catch {
    return Response.json({ error: "El documento no está disponible por ahora. Inténtalo nuevamente." }, { status: 503, headers: noStore });
  }
}
