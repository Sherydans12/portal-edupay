import { isAbsolute, sep } from "node:path";
import prisma from "./prisma";
import { documentsVersion, type DocumentProgress } from "./enrollment-2027";

export async function loadDocumentProgress(
  tenantId: string,
  guardianId: string,
  enrollmentIds: number[],
) {
  if (!enrollmentIds.length) return new Map<number, DocumentProgress>();
  const rows = await prisma.enrollmentDocuments.findMany({
    where: { tenantId, guardianId, enrollmentId: { in: enrollmentIds }, version: documentsVersion },
  });
  return new Map(rows.map((row) => [row.enrollmentId, {
    form: Boolean(row.formAt),
    contract: Boolean(row.contractAt),
    authorizations: Boolean(row.authorizationsAt),
  }]));
}

export async function markDocument(
  tenantId: string,
  guardianId: string,
  enrollmentId: number,
  document: keyof DocumentProgress,
) {
  const key = { tenantId, guardianId, enrollmentId, version: documentsVersion };
  const stamps = {
    form: "formAt",
    contract: "contractAt",
    authorizations: "authorizationsAt",
  } as const;
  const timestamp = { [stamps[document]]: new Date() };
  if (document === "form") {
    await prisma.enrollmentDocuments.upsert({
      where: { tenantId_guardianId_enrollmentId_version: key },
      create: { ...key, ...timestamp },
      update: timestamp,
    });
    return true;
  }
  const result = await prisma.enrollmentDocuments.updateMany({
    where: { ...key, formAt: { not: null } },
    data: timestamp,
  });
  return result.count === 1;
}

export const printDocuments = {
  contract: "Contrato 2027.pdf",
  authorizations: "Autorizaciones y acta 2027.pdf",
} as const;

export async function readPrintDocument(name: keyof typeof printDocuments) {
  const dir = process.env.ENROLLMENT_2027_DOCUMENT_DIR;
  if (!dir || !isAbsolute(dir)) throw new Error("Missing enrollment documents");
  // Resolve the private mount through Node at runtime, outside the build trace.
  const fs = process.getBuiltinModule("node:fs/promises");
  const buffer = await fs.readFile(`${dir}${sep}${printDocuments[name]}`);
  if (buffer.subarray(0, 5).toString() !== "%PDF-") throw new Error("Invalid PDF");
  return new Uint8Array(buffer);
}
