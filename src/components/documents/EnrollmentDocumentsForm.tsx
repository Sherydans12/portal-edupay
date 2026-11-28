"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import {
  administrativeGroups, healthDetails, healthQuestions,
  validateAdministrativeForm, type FormValues,
} from "@/lib/enrollment-form-2027";
import type { DocumentProgress } from "@/lib/enrollment-2027";

const names = {
  form: "Ficha de matrícula 2027.pdf",
  contract: "Contrato 2027.pdf",
  authorizations: "Autorizaciones y acta 2027.pdf",
} as const;

const button = "rounded-xl bg-tenant-primary px-4 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50";
const fieldControl = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900";

function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function EnrollmentDocumentsForm({
  enrollmentId, course, studentName, studentId, idType, guardianName, guardianRut,
  progress: initialProgress,
}: {
  enrollmentId: number;
  course: string;
  studentName: string;
  studentId: string;
  idType: string;
  guardianName: string;
  guardianRut: string;
  progress: DocumentProgress;
}) {
  const [progress, setProgress] = useState(initialProgress);
  const [editing, setEditing] = useState(!initialProgress.form);
  const [fields, setFields] = useState<FormValues>({ primaryName: guardianName, primaryRut: guardianRut, siblings: "0" });
  const [health, setHealth] = useState<FormValues>({});
  const [busy, setBusy] = useState<keyof DocumentProgress | null>(null);
  const [error, setError] = useState("");
  const ready = progress.form && progress.contract && progress.authorizations;

  function copyPrimaryFromTutor() {
    setFields((current) => {
      const next = { ...current };
      for (const suffix of ["Name", "Rut", "Relation", "Address", "Phone", "Email"]) {
        const value = current["tutor1" + suffix];
        if (value) next["primary" + suffix] = value;
      }
      return next;
    });
  }

  async function record(document: keyof DocumentProgress, values?: FormValues) {
    const submittedFields = { ...values };
    delete submittedFields.insurance;
    const response = await fetch(`/api/inscripcion-2027/${enrollmentId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(document === "form"
        ? { document, fields: submittedFields }
        : { document }),
    });
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      throw new Error(problem?.error ?? "No pudimos completar este paso. Intenta nuevamente.");
    }
    return response;
  }

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const formData = new FormData(event.currentTarget);
    const values = Object.fromEntries(administrativeGroups.flatMap(({ fields }) =>
      fields.map(({ name }) => [name, String(formData.get(name) ?? "")]),
    ));
    const clinical = Object.fromEntries([
      ...healthQuestions.flatMap(([name]) => [name, name + "Detail"]),
      ...healthDetails.map(({ name }) => name),
    ].map((name) => [name, String(formData.get(name) ?? "")]));
    if (!validateAdministrativeForm(values)) {
      setError("Revisa los datos obligatorios y los cursos de los hermanos.");
      return;
    }
    setBusy("form");
    setError("");
    try {
      const { makeEnrollmentFormPdf } = await import("@/lib/enrollment-form-pdf");
      const pdf = makeEnrollmentFormPdf({ name: studentName, identifier: studentId, idType, course }, values, clinical);
      await record("form", values);
      saveFile(pdf, names.form);
      setProgress((current) => ({ ...current, form: true }));
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Intenta nuevamente.");
    } finally {
      setBusy(null);
    }
  }

  async function download(document: "contract" | "authorizations") {
    if (busy) return;
    setBusy(document);
    setError("");
    try {
      const response = await record(document);
      saveFile(await response.blob(), names[document]);
      setProgress((current) => ({ ...current, [document]: true }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Intenta nuevamente.");
    } finally {
      setBusy(null);
    }
  }

  return <main className="mx-auto max-w-3xl space-y-5 px-4 py-7 text-slate-900 sm:px-8">
    <Link className="font-bold text-tenant-primary underline" href="/">Volver a Pagos</Link>
    <header className="space-y-2">
      <h1 className="text-3xl font-extrabold text-tenant-primary">Matrícula de 1.º básico 2027</h1>
      <p className="font-bold">{studentName} · {course}</p>
      <p>Completa la ficha y descarga los documentos. Luego podrás pagar la matrícula y llevar los documentos firmados al colegio.</p>
    </header>
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-xl font-extrabold">Ficha del estudiante</h2>
      {editing ? <form className="space-y-5" onSubmit={prepare}>
        <p className="text-sm">Los campos marcados con * son obligatorios. Descarga la ficha antes de salir de esta página.</p>
        <fieldset disabled={Boolean(busy)} className="space-y-5">
          {administrativeGroups.map(({ title, fields: group }) => <FieldGroup key={title} title={title}>
            {title === "Apoderado titular" && (
              <button type="button"
                className="w-fit font-bold text-tenant-primary underline sm:col-span-2 disabled:opacity-50"
                disabled={!fields.tutor1Name}
                onClick={copyPrimaryFromTutor}>
                Usar datos del tutor 1
              </button>
            )}
            {group.map((field) => <FormField
              key={field.name}
              field={field}
              value={fields[field.name] ?? ""}
              onChange={(value) => setFields((current) => ({ ...current, [field.name]: value }))}
            />)}
          </FieldGroup>)}
          <div className="space-y-3">
            <p className="rounded-lg bg-slate-100 p-3 text-sm">Los antecedentes de salud quedan en este navegador y en la ficha que descargues. Firma esta sección en papel.</p>
            <FieldGroup title="Antecedentes de salud">
              {healthQuestions.map(([name, label]) => <div key={name} className="space-y-2">
                <FormField field={{ name, label, type: "yes-no", required: true }} value={health[name] ?? ""}
                  onChange={(value) => setHealth((current) => ({ ...current, [name]: value }))} />
                {health[name] === "Sí" && <FormField field={{ name: name + "Detail", label: "Especifica", required: true }}
                  value={health[name + "Detail"] ?? ""} onChange={(value) => setHealth((current) => ({ ...current, [name + "Detail"]: value }))} />}
              </div>)}
              {healthDetails.map((field) => <FormField key={field.name} field={field} value={health[field.name] ?? ""}
                onChange={(value) => setHealth((current) => ({ ...current, [field.name]: value }))} />)}
            </FieldGroup>
          </div>
        </fieldset>
        <button className={button} disabled={Boolean(busy)}>{busy === "form" ? "Preparando ficha…" : "Preparar y descargar ficha"}</button>
      </form> : <div className="flex flex-wrap items-center gap-3">
        <p>Ficha preparada</p>
        <button type="button" className="font-bold text-tenant-primary underline" onClick={() => setEditing(true)}>Volver a preparar ficha</button>
      </div>}
    </section>
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-xl font-extrabold">Documentos para firmar</h2>
      <p>Imprime el contrato y las autorizaciones. Completa a mano las elecciones, los datos de retiro y las firmas.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className={button} disabled={!progress.form || Boolean(busy)} onClick={() => void download("contract")}>
          {busy === "contract" ? "Preparando contrato…" : progress.contract ? "Volver a descargar contrato" : "Descargar contrato"}
        </button>
        <button type="button" className={button} disabled={!progress.form || Boolean(busy)} onClick={() => void download("authorizations")}>
          {busy === "authorizations" ? "Preparando autorizaciones…" : progress.authorizations ? "Volver a descargar autorizaciones y acta" : "Descargar autorizaciones y acta"}
        </button>
      </div>
    </section>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 font-semibold text-red-800">{error}</p>}
    {ready && <section className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-5">
      <h2 className="text-xl font-extrabold">Documentos preparados</h2>
      <Link className={button + " inline-flex"} href="/?year=2027">Ir al pago de matrícula</Link>
    </section>}
  </main>;
}

function FieldGroup({ title, children }: { title: string; children: ReactNode }) {
  return <fieldset className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
    <legend className="px-2 font-bold">{title}</legend>
    {children}
  </fieldset>;
}

function FormField({ field, value, onChange }: {
  field: { name: string; label: string; type?: string; required?: boolean };
  value: string;
  onChange: (value: string) => void;
}) {
  const props = {
    name: field.name, value, required: field.required, className: fieldControl,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange(event.target.value),
  };
  return <label className="grid content-start gap-1 text-sm font-semibold">
    {field.label}{field.required ? " *" : ""}
    {field.type === "yes-no"
      ? <select {...props}><option value="">Selecciona</option><option>Sí</option><option>No</option></select>
      : <input {...props} autoComplete="off" maxLength={160} type={field.type ?? "text"} min={field.type === "number" ? 0 : undefined} max={field.type === "number" ? 99 : undefined} />}
  </label>;
}
