import { isAbsolute, sep } from "node:path";
import { Prisma } from "@prisma/client";
import prisma from "./prisma";
import { validateAdministrativeDraft, type FormValues } from "./enrollment-form-2027";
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

export async function loadEnrollmentForm(tenantId: string, guardianId: string, enrollmentId: number) {
  const row = await prisma.enrollmentDocuments.findUnique({
    where: { tenantId_guardianId_enrollmentId_version: { tenantId, guardianId, enrollmentId, version: documentsVersion } },
    select: { draftFields: true, formFields: true, formAt: true, contractAt: true, authorizationsAt: true },
  });
  return {
    draft: validateAdministrativeDraft(row?.draftFields) ? row.draftFields : null,
    form: validateAdministrativeDraft(row?.formFields) ? row.formFields : null,
    progress: {
      form: Boolean(row?.formAt),
      contract: Boolean(row?.contractAt),
      authorizations: Boolean(row?.authorizationsAt),
    },
  };
}

export async function saveEnrollmentForm(
  tenantId: string,
  guardianId: string,
  enrollmentId: number,
  fields: FormValues,
  complete: boolean,
) {
  const key = { tenantId, guardianId, enrollmentId, version: documentsVersion };
  const changes = complete
    ? { formFields: fields, formAt: new Date(), draftFields: Prisma.DbNull }
    : { draftFields: fields };
  await prisma.enrollmentDocuments.upsert({
    where: { tenantId_guardianId_enrollmentId_version: key },
    create: { ...key, ...changes },
    update: changes,
  });
}

export async function markDocument(
  tenantId: string,
  guardianId: string,
  enrollmentId: number,
  document: keyof Omit<DocumentProgress, "form">,
) {
  const key = { tenantId, guardianId, enrollmentId, version: documentsVersion };
  const stamps = {
    contract: "contractAt",
    authorizations: "authorizationsAt",
  } as const;
  const timestamp = { [stamps[document]]: new Date() };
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
