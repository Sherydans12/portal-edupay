import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { getPublicAppUrl } from "@/lib/app-url";
import { logCriticalError } from "@/lib/critical-error";
import { getEdupayTenantId, getGuardianStatement } from "@/lib/edupay";
import { enrollmentPaymentBlock, is2027EnrollmentFee, requiresFirstGradeDocuments } from "@/lib/enrollment-2027";
import { loadDocumentProgress } from "@/lib/enrollment-2027.server";
import prisma from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  getRateLimitHeaders,
  hashRateLimitIdentifier,
  type RateLimitResult,
} from "@/lib/rate-limit";
import { getWebpayTransaction } from "@/lib/transbank";
import type { PaymentReceiptItem } from "@/types/payments";

export const dynamic = "force-dynamic";

const MINIMUM_WEBPAY_AMOUNT = 50;

type WebpayCreateResponse = Awaited<
  ReturnType<ReturnType<typeof getWebpayTransaction>["create"]>
>;

type InitWebpayBody = {
  amount?: unknown;
  sessionId?: unknown;
  edupayPayload?: unknown;
  receiptItems?: unknown;
};

export async function POST(request: Request) {
  const ipLimit = checkRateLimit({
    namespace: "webpay-init-ip",
    identifier: hashRateLimitIdentifier(getClientIp(request.headers)),
    limit: 20,
    windowMs: 5 * 60 * 1000,
  });

  if (!ipLimit.allowed) {
    return createRateLimitResponse(ipLimit);
  }

  const session = await getServerSession(authOptions);
  const tenantId = getEdupayTenantId();

  if (
    !session?.user?.id ||
    session.user.role !== "GUARDIAN" ||
    !session.user.tenantId ||
    session.user.tenantId !== tenantId
  ) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const guardianLimit = checkRateLimit({
    namespace: "webpay-init-guardian",
    identifier: hashRateLimitIdentifier(
      `${session.user.tenantId}:${session.user.id}`,
    ),
    limit: 5,
    windowMs: 5 * 60 * 1000,
  });

  if (!guardianLimit.allowed) {
    return createRateLimitResponse(guardianLimit);
  }

  const body = (await request.json()) as InitWebpayBody;
  const amount = Number(body.amount);
  const requestedReceiptItems = parseReceiptItems(body.receiptItems);

  if (
    !Number.isInteger(amount) ||
    amount < MINIMUM_WEBPAY_AMOUNT ||
    typeof body.sessionId !== "string" ||
    body.sessionId.trim().length === 0 ||
    !Array.isArray(body.edupayPayload) ||
    body.edupayPayload.length === 0 ||
    new Set(body.edupayPayload).size !== body.edupayPayload.length ||
    !body.edupayPayload.every(
      (id) => typeof id === "number" && Number.isInteger(id) && id > 0,
    ) ||
    (body.receiptItems !== undefined && requestedReceiptItems === null) ||
    (requestedReceiptItems !== null &&
      !receiptItemsMatchPayment(requestedReceiptItems, body.edupayPayload, amount))
  ) {
    return NextResponse.json(
      { error: "Datos de pago inválidos" },
      { status: 400 },
    );
  }

  const guardian = await prisma.guardianUser.findFirst({
    where: {
      id: session.user.id,
      tenantId,
    },
    select: {
      id: true,
      tenantId: true,
      rut: true,
    },
  });

  if (!guardian) {
    return NextResponse.json({ error: "Apoderado no encontrado" }, { status: 404 });
  }

  let receiptItems: PaymentReceiptItem[];
  try {
    const requestedIds = new Set(body.edupayPayload);
    const pendingSync = await prisma.transaction.findMany({
      where: { tenantId, guardianId: guardian.id, status: "AUTHORIZED", edupaySynced: false },
      select: { edupayPayload: true },
    });
    if (pendingSync.some(({ edupayPayload }) =>
      Array.isArray(edupayPayload) && edupayPayload.some((id) => requestedIds.has(Number(id))),
    )) {
      return NextResponse.json({
        error: "Ya hay un pago aprobado para estas cuotas. Espera a que se actualice tu estado de cuenta.",
      }, { status: 409 });
    }
    const statement = await getGuardianStatement(guardian.rut);
    const studentsNeedingDocuments = statement.students.filter((student) =>
      requiresFirstGradeDocuments(student) && student.installments.some(
        (installment) => requestedIds.has(installment.id) && is2027EnrollmentFee(installment),
      ),
    );
    const progress = await loadDocumentProgress(tenantId, guardian.id,
      studentsNeedingDocuments.map((student) => student.enrollment2027!.id),
    );
    for (const student of statement.students) {
      for (const installment of student.installments) {
        if (!requestedIds.has(installment.id)) continue;
        const block = enrollmentPaymentBlock(
          student, installment, progress.get(student.enrollment2027?.id ?? 0),
        );
        if (block) return NextResponse.json({ error: block }, { status: 409 });
      }
    }
    receiptItems = statement.students.flatMap((student) =>
      student.installments
        .filter((installment) =>
          requestedIds.has(installment.id) && installment.status !== "PAGADO" && installment.amount > 0)
        .map((installment) => ({
          installmentId: installment.id,
          studentName: student.name,
          concept: installment.concept ?? "Cuota escolar",
          month: installment.month,
          amount: installment.amount,
        })),
    );
  } catch (error) {
    logCriticalError({ path: "/api/webpay/init/statement", error });
    return NextResponse.json({ error: "No fue posible verificar las cuotas. Intenta nuevamente." }, { status: 502 });
  }
  if (!receiptItemsMatchPayment(receiptItems, body.edupayPayload, amount)) {
    return NextResponse.json({
      error: "Una cuota cambió o ya no está disponible. Actualiza tu estado de cuenta.",
    }, { status: 409 });
  }

  const returnUrl = new URL(
    "/api/webpay/return",
    getPublicAppUrl(request),
  ).toString();
  const buyOrder = `OC-${Date.now()}`;
  let transbankResponse: WebpayCreateResponse;

  try {
    transbankResponse = await getWebpayTransaction().create(
      buyOrder,
      body.sessionId,
      amount,
      returnUrl,
    );
  } catch (error) {
    logCriticalError({ path: "/api/webpay/init", error, buyOrder });
    return NextResponse.json(
      { error: "No fue posible iniciar el pago. Intenta nuevamente." },
      { status: 502 },
    );
  }

  await prisma.transaction.create({
    data: {
      tenantId,
      guardianId: guardian.id,
      buyOrder,
      sessionId: body.sessionId,
      tokenWs: transbankResponse.token,
      amount,
      status: "PENDING",
      edupayPayload: body.edupayPayload,
      receiptItems,
    },
  });

  return NextResponse.json(
    {
      url: transbankResponse.url,
      token_ws: transbankResponse.token,
      // Alias temporal para clientes desplegados antes del cambio de contrato.
      token: transbankResponse.token,
    },
    {
      headers: getRateLimitHeaders(guardianLimit),
    },
  );
}

function createRateLimitResponse(result: RateLimitResult) {
  return NextResponse.json(
    {
      error: "Demasiadas solicitudes de pago. Intenta nuevamente más tarde.",
      retryAfterSeconds: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        ...getRateLimitHeaders(result),
        "Cache-Control": "no-store",
      },
    },
  );
}

function parseReceiptItems(value: unknown): PaymentReceiptItem[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) {
    return null;
  }

  const items: PaymentReceiptItem[] = [];

  for (const item of value) {
    if (
      typeof item !== "object" ||
      item === null ||
      !("installmentId" in item) ||
      !("studentName" in item) ||
      !("concept" in item) ||
      !("month" in item) ||
      !("amount" in item)
    ) {
      return null;
    }

    const installmentId = Number(item.installmentId);
    const amount = Number(item.amount);
    const studentName = cleanReceiptText(item.studentName);
    const concept = cleanReceiptText(item.concept);
    const month = cleanReceiptText(item.month);

    if (
      !Number.isInteger(installmentId) ||
      installmentId <= 0 ||
      !Number.isInteger(amount) ||
      amount <= 0 ||
      !studentName ||
      !concept ||
      !month
    ) {
      return null;
    }

    items.push({ installmentId, studentName, concept, month, amount });
  }

  return items;
}

function cleanReceiptText(value: unknown) {
  return typeof value === "string" && value.trim().length <= 120
    ? value.trim()
    : "";
}

function receiptItemsMatchPayment(
  receiptItems: PaymentReceiptItem[],
  installmentIds: unknown[],
  amount: number,
) {
  const expectedIds = [...installmentIds].map(Number).sort((a, b) => a - b);
  const receivedIds = receiptItems
    .map((item) => item.installmentId)
    .sort((a, b) => a - b);
  const receiptTotal = receiptItems.reduce(
    (total, item) => total + item.amount,
    0,
  );

  return (
    new Set(receivedIds).size === receivedIds.length &&
    expectedIds.length === receivedIds.length &&
    expectedIds.every((id, index) => id === receivedIds[index]) &&
    receiptTotal === amount
  );
}
