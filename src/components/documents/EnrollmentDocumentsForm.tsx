"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Download, FileText, LockKeyhole } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { enrollmentDocumentsReady, type DocumentProgress, type EnrollmentPaymentState } from "@/lib/enrollment-2027";
import {
  administrativeGroups,
  administrativeSubmission,
  healthDetails,
  healthQuestions,
  validateAdministrativeForm,
  type FormValues,
} from "@/lib/enrollment-form-2027";

const steps = ["Datos", "Salud", "Documentos", "Pago"] as const;
type Step = (typeof steps)[number];
type Document = keyof DocumentProgress;

const documents = {
  form: {
    title: "Ficha de matrícula",
    file: "Ficha de matrícula 2027.pdf",
    instruction: "Imprime la ficha con tus datos. Firma la sección de salud.",
  },
  contract: {
    title: "Contrato 2027",
    file: "Contrato 2027.pdf",
    instruction: "Imprime el contrato, completa los espacios y fírmalo.",
  },
  authorizations: {
    title: "Autorizaciones y acta",
    file: "Autorizaciones y acta 2027.pdf",
    instruction: "Completa a mano los datos de retiro, las elecciones y las firmas.",
  },
} satisfies Record<Document, { title: string; file: string; instruction: string }>;

const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-tenant-primary px-4 py-2.5 font-bold leading-tight text-white hover:bg-tenant-primary/90 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-tenant-primary disabled:cursor-not-allowed disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-bold leading-tight text-tenant-primary hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-tenant-primary disabled:opacity-50";
const fieldControl = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tenant-primary";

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

function readFields(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form).entries()) as FormValues;
}

export function EnrollmentDocumentsForm({
  enrollmentId, course, studentName, studentId, idType, guardianName, guardianRut,
  paymentState, accountUrl, fromDocuments, progress: initialProgress, savedDraft, savedForm,
}: {
  enrollmentId: number;
  course: string;
  studentName: string;
  studentId: string;
  idType: string;
  guardianName: string;
  guardianRut: string;
  paymentState: EnrollmentPaymentState;
  accountUrl: string;
  fromDocuments: boolean;
  progress: DocumentProgress;
  savedDraft: FormValues | null;
  savedForm: FormValues | null;
}) {
  const [progress, setProgress] = useState(initialProgress);
  const [step, setStep] = useState<Step>(() =>
    initialProgress.form && !savedDraft ? "Documentos" : "Datos",
  );
  const [fields, setFields] = useState<FormValues>({
    primaryName: guardianName,
    primaryRut: guardianRut,
    siblings: "0",
    ...(savedDraft ?? savedForm),
  });
  const [completedFields, setCompletedFields] = useState(savedForm);
  const [health, setHealth] = useState<FormValues>({});
  const [generatedForm, setGeneratedForm] = useState<Blob | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const [busy, setBusy] = useState<Document | "draft" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const ready = enrollmentDocumentsReady(progress);
  const documentArchive = paymentState === "paid" || paymentState === "inactive";
  const downloadCount = Object.values(progress).filter(Boolean).length;
  const stepIndex = steps.indexOf(step);

  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  function go(next: Step) {
    moved.current = true;
    setError("");
    setNotice("");
    setStep(next);
  }

  function copyPrimaryFromTutor(form: HTMLFormElement | null) {
    if (!form) return;
    const current = readFields(form);
    const next = { ...current };
    for (const suffix of ["Name", "Rut", "Relation", "Address", "Phone", "Email"]) {
      const value = current["tutor1" + suffix];
      if (value) next["primary" + suffix] = value;
    }
    setFields(next);
  }

  async function record(document: Document | "draft", values?: FormValues) {
    const response = await fetch(`/api/inscripcion-2027/${enrollmentId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values ? { document, fields: administrativeSubmission(values) } : { document }),
    });
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      throw new Error(problem?.error ?? "No pudimos completar este paso. Intenta nuevamente.");
    }
    return response;
  }

  async function saveDraft(values: FormValues, next?: Step) {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy("draft");
    try {
      await record("draft", values);
      if (next) go(next);
      else setNotice("Borrador guardado. Puedes continuar al volver a entrar.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No pudimos guardar el borrador.");
    } finally {
      setBusy(null);
    }
  }

  function continueToHealth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = readFields(event.currentTarget);
    if (!validateAdministrativeForm(values)) {
      setError("Revisa los campos obligatorios y los cursos de los hermanos.");
      return;
    }
    setFields(values);
    void saveDraft(values, "Salud");
  }

  async function makePdf(values: FormValues, clinical: FormValues) {
    const { makeEnrollmentFormPdf } = await import("@/lib/enrollment-form-pdf");
    return makeEnrollmentFormPdf(
      { name: studentName, identifier: studentId, idType, course, enrollmentId },
      values,
      clinical,
    );
  }

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const clinical = readFields(event.currentTarget);
    setHealth(clinical);
    setBusy("form");
    setError("");
    try {
      const pdf = await makePdf(fields, clinical);
      await record("form", fields);
      setCompletedFields(administrativeSubmission(fields));
      setGeneratedForm(pdf);
      saveFile(pdf, documents.form.file);
      setProgress((current) => ({ ...current, form: true }));
      go("Documentos");
      setNotice("Descarga de la ficha iniciada. Búscala en Descargas de tu dispositivo.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Intenta nuevamente.");
    } finally {
      setBusy(null);
    }
  }

  async function download(document: Document) {
    if (busy) return;
    setError("");
    setNotice("");
    if (document === "form" && !generatedForm && !completedFields) {
      go("Datos");
      return;
    }
    setBusy(document);
    try {
      if (document === "form") {
        const file = generatedForm ?? await makePdf(completedFields!, {});
        saveFile(file, documents.form.file);
        setNotice(generatedForm ? "Descarga de la ficha iniciada." : "Copia descargada. Completa los antecedentes de salud y previsión antes de firmarla.");
        return;
      }
      const response = await record(document);
      saveFile(await response.blob(), documents[document].file);
      setProgress((current) => ({ ...current, [document]: true }));
      setNotice(`Descarga iniciada. Busca «${documents[document].file}» en tu dispositivo.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Intenta nuevamente.");
    } finally {
      setBusy(null);
    }
  }

  const titles: Record<Step, string> = {
    Datos: "Datos del estudiante y sus contactos",
    Salud: "Antecedentes de salud",
    Documentos: "Descarga los documentos",
    Pago: paymentState === "paid" ? "Matrícula pagada" : "Documentos listos",
  };
  const feedback = error && (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-900">{error}</p>
  );

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 pb-12 pt-5 text-slate-900 md:px-8">
      <header className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <BrandLogo />
          <Link className="inline-flex min-h-11 items-center gap-2 font-bold text-tenant-primary hover:underline" href={fromDocuments ? "/?section=certificates" : accountUrl}>
            <ArrowLeft aria-hidden size={17} /> {fromDocuments ? "Volver a documentos" : "Volver al estado de cuenta"}
          </Link>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-tenant-primary sm:text-3xl">Matrícula de 1.º básico 2027</h1>
          <p className="text-sm font-bold text-slate-700">{studentName} · {course}</p>
          <p className="max-w-prose text-sm text-slate-700">
            {ready
              ? "Aquí puedes volver a descargar los documentos de matrícula."
              : "Completa la ficha y descarga los tres documentos para preparar la entrega en el colegio."}
          </p>
        </div>
      </header>

      <ol aria-label="Pasos de matrícula" className="grid grid-cols-2 gap-1 rounded-[14px] border border-slate-200 bg-white p-1.5 sm:grid-cols-4">
        {steps.map((label, index) => {
          const current = step === label;
          const done = index < stepIndex;
          return (
            <li key={label} aria-current={current ? "step" : undefined}
              className={`flex min-h-11 items-center gap-2 rounded-lg px-2 py-2 text-sm font-bold sm:px-3 ${current
                ? "bg-tenant-primary text-white"
                : done ? "text-tenant-primary" : "text-slate-600"}`}>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${current ? "bg-white text-tenant-primary" : "bg-slate-100"}`}>
                {done ? <Check aria-hidden size={15} /> : index + 1}
              </span>
              {done && <span className="sr-only">Completado. </span>}{label}
            </li>
          );
        })}
      </ol>

      <section aria-labelledby="enrollment-step" className="space-y-5 rounded-[14px] border border-slate-200 bg-white p-4 sm:p-6">
        <h2 id="enrollment-step" ref={heading} tabIndex={-1} className="scroll-mt-4 text-xl font-extrabold tracking-tight text-tenant-primary focus:outline-none sm:text-2xl">
          {titles[step]}
        </h2>

        {step === "Datos" && (
          <form className="space-y-5" onSubmit={continueToHealth} onInvalid={(event) => {
            const parent = (event.target as HTMLElement).closest("details");
            if (parent) parent.open = true;
          }}>
            <p className="max-w-prose text-sm text-slate-700">Completa los campos marcados con *. Ten a mano los datos de los tutores y un contacto de emergencia. Puedes guardar los datos y retomar la ficha al volver. La previsión de salud se usa solo para armar el PDF en esta pestaña.</p>
            {administrativeGroups.map(({ title, fields: group }) => {
              const optional = !group.some(({ required }) => required);
              const body = (
                <FieldGroup title={title} hideLegend={optional}>
                  {title === "Apoderado titular" && (
                    <button type="button" className={`${secondary} justify-self-start sm:col-span-2`}
                      disabled={!fields.tutor1Name?.trim()}
                      onClick={(event) => copyPrimaryFromTutor(event.currentTarget.form)}>
                      Usar datos del tutor 1
                    </button>
                  )}
                  {group.map((field) => {
                    if (field.name === "siblingCourses" && !(Number(fields.siblings) > 0)) return null;
                    return (
                      <FormField
                        key={field.name}
                        field={field.name === "siblingCourses" ? { ...field, required: true } : field}
                        value={fields[field.name] ?? ""}
                        onChange={(value) => setFields((current) => ({
                          ...current, [field.name]: value,
                          ...(field.name === "siblings" && !(Number(value) > 0) ? { siblingCourses: "" } : {}),
                        }))}
                      />
                    );
                  })}
                </FieldGroup>
              );
              return optional ? (
                <details key={title} className="rounded-lg border border-slate-200">
                  <summary className="min-h-11 cursor-pointer rounded-lg px-3 py-3 text-sm font-bold text-tenant-primary hover:bg-slate-50">
                    {title} <span className="font-normal text-slate-600">· Opcional</span>
                  </summary>
                  <div className="px-3 pb-3">{body}</div>
                </details>
              ) : <div key={title} className="border-b border-slate-200 pb-5">{body}</div>;
            })}
            {notice && <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm text-slate-800">{notice}</p>}
            {feedback}
            <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:-mx-6 sm:px-6">
              <button className={`${primary} max-sm:px-3 max-sm:text-sm`} disabled={Boolean(busy)}>Continuar a salud <ArrowRight aria-hidden size={17} /></button>
              <button type="button" className={`${secondary} max-sm:px-3 max-sm:text-sm`} disabled={Boolean(busy)} onClick={(event) => {
                if (event.currentTarget.form) void saveDraft(readFields(event.currentTarget.form));
              }}>{busy === "draft" ? "Guardando…" : "Guardar borrador"}</button>
              {progress.form && <button type="button" className={secondary} disabled={Boolean(busy)} onClick={() => go("Documentos")}>Ver documentos</button>}
            </div>
          </form>
        )}

        {step === "Salud" && (
          <form className="space-y-5" onSubmit={prepare}>
            <p className="flex items-start gap-2 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">
              <LockKeyhole className="mt-0.5 shrink-0 text-tenant-primary" aria-hidden size={17} />
              Tus respuestas se usan en esta pestaña para preparar la ficha. Guarda el PDF y firma esta sección en papel.
            </p>
            <fieldset disabled={Boolean(busy)} className="space-y-3">
              <legend className="sr-only">Preguntas de salud</legend>
              {healthQuestions.map(([name, label]) => (
                <fieldset key={name} className="grid gap-2 border-b border-slate-200 pb-3">
                  <legend className="mb-1 text-sm font-bold">{label}</legend>
                  <div className="flex gap-2">
                    {["Sí", "No"].map((answer) => (
                      <label key={answer} className="flex min-h-11 min-w-20 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold has-checked:border-tenant-primary has-checked:bg-tenant-primary/5">
                        <input type="radio" className="accent-tenant-primary" name={name} value={answer} required
                          checked={health[name] === answer}
                          onChange={() => setHealth((current) => ({ ...current, [name]: answer }))} />
                        {answer}
                      </label>
                    ))}
                  </div>
                  {health[name] === "Sí" && (
                    <FormField field={{ name: name + "Detail", label: "Especifica", required: true }}
                      value={health[name + "Detail"] ?? ""}
                      onChange={(value) => setHealth((current) => ({ ...current, [name + "Detail"]: value }))} />
                  )}
                </fieldset>
              ))}
              <FieldGroup title="Información adicional, si corresponde">
                {healthDetails.map((field) => (
                  <FormField key={field.name} field={field} value={health[field.name] ?? ""}
                    onChange={(value) => setHealth((current) => ({ ...current, [field.name]: value }))} />
                ))}
              </FieldGroup>
            </fieldset>
            {feedback}
            <div className="flex flex-wrap gap-3">
              <button type="button" className={secondary} disabled={Boolean(busy)} onClick={() => go("Datos")}>Atrás</button>
              <button className={primary} disabled={Boolean(busy)}>
                <Download aria-hidden size={17} /> {busy === "form" ? "Preparando ficha…" : "Preparar y descargar ficha"}
              </button>
            </div>
          </form>
        )}

        {step === "Documentos" && (
          <>
            <p role="status" className="text-sm font-semibold text-slate-700">{downloadCount} de 3 descargas iniciadas</p>
            <ul className="divide-y divide-slate-200 border-y border-slate-200">
              {(Object.keys(documents) as Document[]).map((document) => (
                <li key={document} className="grid gap-3 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div className="flex items-start gap-3">
                    <FileText aria-hidden size={20} className="mt-0.5 shrink-0 text-tenant-primary" />
                    <div className="min-w-0">
                      <h3 className="break-words font-extrabold">{documents[document].title}</h3>
                      <p className="text-sm text-slate-700">{documents[document].instruction}</p>
                      {progress[document] && (
                        <span className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-emerald-800">
                          <Check aria-hidden size={14} /> Descarga iniciada
                        </span>
                      )}
                    </div>
                  </div>
                  <button type="button" className={secondary} disabled={Boolean(busy)}
                    aria-label={document === "form" && !generatedForm && !completedFields
                      ? "Volver a preparar ficha" : `Descargar ${documents[document].title}`}
                    onClick={() => void download(document)}>
                    {document === "form" && !generatedForm && !completedFields ? "Volver a preparar"
                      : busy === document ? "Preparando…" : progress[document] ? "Descargar otra vez" : "Descargar PDF"}
                  </button>
                </li>
              ))}
            </ul>
            {ready && paymentState !== "inactive" && <DocumentDeliveryNotice canPayBeforeDelivery={!documentArchive} />}
            {completedFields && !generatedForm && (
              <p className="text-sm text-slate-700">La copia guardada incluye los datos administrativos. Puedes completar la salud y la previsión en papel o preparar otra copia desde el portal.</p>
            )}
            <button type="button" className={secondary} onClick={() => go("Datos")} disabled={Boolean(busy)}>Revisar datos y salud</button>
            {notice && <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm text-slate-800">{notice}</p>}
            {feedback}
            <div className="flex flex-wrap items-center gap-3">
              {documentArchive ? (
                <Link className={primary} href="/?section=certificates">Ver archivos de la familia</Link>
              ) : (
                <>
                  <button type="button" className={primary} disabled={!ready || Boolean(busy)} onClick={() => go("Pago")}>
                    Continuar al pago <ArrowRight aria-hidden size={17} />
                  </button>
                  {!ready && <p className="text-sm text-slate-700">Descarga los tres archivos para continuar.</p>}
                </>
              )}
            </div>
          </>
        )}

        {step === "Pago" && (
          <>
            <p className="text-sm font-semibold text-slate-800">
              {paymentState === "paid"
                ? "El estado de cuenta muestra el pago de la matrícula 2027."
                : paymentState === "available"
                  ? "Selecciona la matrícula 2027 en el estado de cuenta y paga con Webpay."
                  : "La matrícula aparecerá en el estado de cuenta cuando el colegio emita el cargo."}
            </p>
            <DocumentDeliveryNotice canPayBeforeDelivery={paymentState !== "paid"} />
            <div className="flex flex-wrap gap-3">
              <Link className={primary} href={accountUrl}>{paymentState === "available" ? "Ver matrícula para pagar" : "Ver estado de cuenta"}</Link>
              <button type="button" className={secondary} onClick={() => go("Documentos")}>Volver a documentos</button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

function DocumentDeliveryNotice({ canPayBeforeDelivery }: { canPayBeforeDelivery: boolean }) {
  return (
    <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
      <h3 className="text-base font-extrabold">Entrega los tres documentos en el colegio</h3>
      <p>Si aún falta la entrega, lleva los tres PDF impresos y firma en papel donde corresponda.</p>
      <ul className="list-disc space-y-1 pl-5">
        <li><strong>Ficha de matrícula.</strong> Firma la sección de salud.</li>
        <li><strong>Contrato 2027.</strong> Completa los espacios y fírmalo.</li>
        <li><strong>Autorizaciones y acta.</strong> Completa y firma las secciones que correspondan.</li>
      </ul>
      {canPayBeforeDelivery && <p>Puedes pagar la matrícula en línea antes de entregar los documentos.</p>}
    </div>
  );
}

function FieldGroup({ title, hideLegend, children }: { title: string; hideLegend?: boolean; children: ReactNode }) {
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className={hideLegend ? "sr-only" : "mb-3 font-extrabold"}>{title}</legend>
      {children}
    </fieldset>
  );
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
  return (
    <label className="grid min-w-0 content-start gap-1 text-sm font-semibold">
      <span>{field.label}{field.required ? " *" : ""}</span>
      {field.type === "yes-no"
        ? <select {...props}><option value="">Selecciona</option><option>Sí</option><option>No</option></select>
        : <input {...props} autoComplete="off" maxLength={160}
          type={field.type ?? "text"}
          min={field.type === "number" ? 0 : undefined}
          max={field.type === "number" ? 99 : undefined} />}
    </label>
  );
}
