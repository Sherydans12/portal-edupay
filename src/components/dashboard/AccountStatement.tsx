"use client";

import Link from "next/link";
import { enrollmentPaymentState, is2027EnrollmentFee, requiresAdmissionDocuments } from "@/lib/enrollment-2027";

import {
  ArrowRight,
  CheckCircle,
  CheckCircle2,
  CircleAlert,
  CreditCard,
  GraduationCap,
  Loader2,
} from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  describeCoverage,
  describeDiscount,
  getBilledAmount,
  isCovered,
  summarizeDiscounts,
  type DiscountSummary,
} from "@/lib/pricing";
import type { EdupayStatementResponse } from "@/lib/edupay";
import type { Installment, InstallmentStatus, Student } from "@/types/payments";

type StudentSelectorProps = {
  students: Student[];
  selectedStudentId: string;
  onSelectStudent: (studentId: string) => void;
};

type AccountStatementProps = {
  statement: EdupayStatementResponse;
  academicYears: Array<[number, string]>;
  selectedAcademicYear: string;
  onSelectAcademicYear: (year: string) => void;
  selectedCuotas: number[];
  isCreatingTransaction: boolean;
  checkoutConflict: boolean;
  onRefreshStatement: () => void;
  onShowPaymentHistory: () => void;
  onToggleInstallment: (installment: Installment) => void;
  onStartWebpayTransaction: () => void;
};

const statusCopy: Record<
  InstallmentStatus,
  { label: string; className: string; dotClassName: string }
> = {
  PAGADO: {
    label: "PAGADO",
    className: "bg-emerald-100 text-emerald-700",
    dotClassName: "bg-emerald-500",
  },
  VENCIDO: {
    label: "VENCIDO",
    className: "bg-red-100 text-red-700",
    dotClassName: "bg-rose-500",
  },
  POR_VENCER: {
    label: "PENDIENTE",
    className: "bg-amber-100 text-amber-700",
    dotClassName: "bg-amber-500",
  },
};

export function StudentSelector({
  students,
  selectedStudentId,
  onSelectStudent,
}: StudentSelectorProps) {
  return (
    <div className="mb-6">
      <p className="text-sm font-black text-tenant-primary">
        Selecciona un estudiante
      </p>
      <p className="mt-1 text-sm text-slate-500">
        El historial se actualizará con sus pagos y comprobantes.
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {students.map((student) => {
          const isSelected = student.id === selectedStudentId;
          const debt = getDebt(student.installments);

          return (
            <button
              key={student.id}
              type="button"
              onClick={() => onSelectStudent(student.id)}
              className={`rounded-[8px] border bg-white p-4 text-left shadow-sm transition hover:border-tenant-primary/40 ${
                isSelected
                  ? "border-tenant-primary ring-4 ring-tenant-primary/10"
                  : "border-slate-200"
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <StudentIcon />
                  <div className="min-w-0">
                    <h2 className="font-black text-slate-950">{student.name}</h2>
                    <p className="text-sm text-slate-500">{student.course}</p>
                  </div>
                </div>
                <span className="w-fit max-w-full truncate rounded-full border border-tenant-secondary/40 bg-tenant-secondary/10 px-3 py-1 text-xs font-bold text-tenant-primary">
                  {formatCurrency(debt)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function AccountStatement({
  statement,
  academicYears,
  selectedAcademicYear,
  onSelectAcademicYear,
  selectedCuotas,
  isCreatingTransaction,
  checkoutConflict,
  onRefreshStatement,
  onShowPaymentHistory,
  onToggleInstallment,
  onStartWebpayTransaction,
}: AccountStatementProps) {
  const allInstallments = statement.students.flatMap(
    (student) => student.installments,
  );
  const selectedInstallments = allInstallments.filter(
    (installment) =>
      installment.status !== "PAGADO" &&
      selectedCuotas.includes(installment.id),
  );
  const selectedTotal = getDebt(selectedInstallments);
  const totalDebt = getDebt(allInstallments);
  const pendingCount = allInstallments.filter(({ status, amount }) => status !== "PAGADO" && amount > 0).length;
  const yearLabel = academicYears.find(([id]) => String(id) === selectedAcademicYear)?.[1];
  const priorYear = academicYears.find(([, label]) => label === "2026");
  const showEnrollment2027 = !yearLabel || yearLabel === "2027";
  const showCards = pendingCount > 0 || allInstallments.some(({ pricing }) => pricing) || (showEnrollment2027 && statement.students.some(requiresAdmissionDocuments));
  const hasMultipleStudents = statement.students.length > 1;
  const accountTitle =
    statement.students.length === 1
      ? `Estado de Cuenta de ${statement.students[0].name}`
      : "Estado de Cuenta Familiar";
  const hasSelectedCuotas = selectedCuotas.length > 0;

  return (
    <div className={hasSelectedCuotas ? "pb-52 sm:pb-28" : ""}>
      <header className="mb-6">
        <h1 className="text-3xl font-black tracking-[-0.03em] text-tenant-primary sm:text-4xl">
          {accountTitle}
        </h1>
        {hasMultipleStudents && (
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Revisa las cuotas de cada estudiante y reúne las que quieras pagar en una sola transacción.
          </p>
        )}
      </header>

      {academicYears.length > 0 && (
        <div className="mb-5 max-w-xs">
          <label htmlFor="statement-academic-year" className="block text-sm font-bold text-slate-700">
            Año académico
          </label>
          <select
            id="statement-academic-year"
            className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-tenant-primary"
            value={selectedAcademicYear}
            disabled={isCreatingTransaction}
            onChange={(event) => onSelectAcademicYear(event.target.value)}
          >
            <option value="">Todos los años</option>
            {academicYears.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </div>
      )}

      {checkoutConflict ? (
        <div role="alert" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <p className="flex items-center gap-2 font-semibold"><CircleAlert className="h-5 w-5" aria-hidden />Cambió el saldo de una cuota.</p>
          <p className="mt-1 text-sm">Actualiza el estado de cuenta antes de volver a seleccionar las cuotas.</p>
          <button type="button" onClick={onRefreshStatement} disabled={isCreatingTransaction}
            className="mt-2 min-h-11 rounded-lg px-2 text-sm font-semibold underline underline-offset-2 focus-visible:outline-2">
            Actualizar estado de cuenta
          </button>
        </div>
      ) : null}

      {pendingCount > 0 ? (
        <section className="mb-5 grid overflow-hidden rounded-[14px] border border-slate-200 bg-white sm:grid-cols-3" aria-label={yearLabel ? `Resumen de ${yearLabel}` : "Resumen de todos los años"}>
          <SummaryItem label={yearLabel ? `Pendiente en ${yearLabel}` : "Pendiente de todos los años"} value={formatCurrency(totalDebt)} emphasis />
          <SummaryItem label="Cuotas por pagar" value={String(pendingCount)} />
          <SummaryItem label="Vencimiento de la primera cuota pendiente" value={getNextDueDate(allInstallments)} detail />
        </section>
      ) : null}

      <div>
        {statement.students.length === 0 ? (
          <EmptyStudents />
        ) : !showCards && allInstallments.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-700">El colegio aún no ha publicado cuotas para esta cuenta.</p>
        ) : !showCards ? (
          <EmptyDebtState yearLabel={yearLabel} onShowPaymentHistory={onShowPaymentHistory} />
        ) : (
          statement.students.map((student) => (
            <StudentStatementCard
              key={student.id}
              student={student}
              showEnrollment2027={showEnrollment2027}
              onShowPriorYear={priorYear ? () => onSelectAcademicYear(String(priorYear[0])) : undefined}
              selectedCuotas={selectedCuotas}
              isCreatingTransaction={isCreatingTransaction || checkoutConflict}
              onToggleInstallment={onToggleInstallment}
            />
          ))
        )}
      </div>

      <PaymentBar
        isVisible={hasSelectedCuotas && !checkoutConflict}
        selectedCount={selectedInstallments.length}
        selectedTotal={selectedTotal}
        isCreatingTransaction={isCreatingTransaction}
        onStartWebpayTransaction={onStartWebpayTransaction}
      />
    </div>
  );
}

function StudentStatementCard({
  student,
  showEnrollment2027,
  onShowPriorYear,
  selectedCuotas,
  isCreatingTransaction,
  onToggleInstallment,
}: {
  student: Student;
  showEnrollment2027: boolean;
  onShowPriorYear?: () => void;
  selectedCuotas: number[];
  isCreatingTransaction: boolean;
  onToggleInstallment: (installment: Installment) => void;
}) {
  const payableInstallments = student.installments.filter(
    (installment) => installment.status !== "PAGADO",
  );
  const studentDebt = getDebt(student.installments);
  const enrollment = student.enrollment2027;
  const newAdmission = showEnrollment2027 && requiresAdmissionDocuments(student);
  const payment = enrollmentPaymentState(student);
  const enrollmentCovered = student.installments.filter(is2027EnrollmentFee).some(isCovered);
  const discountSummaries = summarizeDiscounts(student.installments);
  const isUpToDate = payableInstallments.length === 0;

  return (
    <article id={showEnrollment2027 && enrollment ? `matricula-${enrollment.id}` : undefined}
      className="mb-6 scroll-mt-24 overflow-hidden rounded-[14px] border border-slate-200 bg-white transition-shadow hover:shadow-[0_18px_38px_rgba(20,34,76,0.06)]">
      <header className="flex flex-col gap-3 border-b border-slate-200 bg-[#fbfcff] p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <StudentIcon />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-black text-tenant-primary">
              {student.name}
            </h2>
            <p className="truncate text-sm text-slate-500">
              Cuenta {student.accountNumber} · Deuda{" "}
              <span className="font-bold text-slate-700">
                {formatCurrency(studentDebt)}
              </span>
            </p>
          </div>
        </div>
        <span className="w-fit max-w-full truncate rounded-full border border-tenant-primary/15 bg-white px-3 py-1.5 text-xs font-black text-tenant-primary">
          {student.course}
        </span>
      </header>

      {enrollment && newAdmission && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 text-sm">
          <div className="space-y-1">
            <p className="font-extrabold text-tenant-primary">Ingreso al colegio en 2027</p>
            <p className="text-slate-700">
              {payment === "paid" ? `Matrícula ${enrollmentCovered ? "cubierta" : "pagada"}. Puedes volver a los documentos.`
                : student.enrollmentDocumentsComplete ? "Documentos listos."
                  : "Completa la ficha y descarga los documentos para continuar al pago."}
            </p>
          </div>
          <Link className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-tenant-primary px-3 py-2 font-bold text-white hover:bg-tenant-primary/90"
            href={`/inscripcion-2027/${enrollment.id}`}>
            {student.enrollmentDocumentsComplete ? "Ver documentos" : "Continuar inscripción"} <ArrowRight aria-hidden size={16} />
          </Link>
        </div>
      )}
      {enrollment?.returning && enrollment.priorBalance > 0
        && student.installments.some((fee) => fee.paymentBlock === "Saldo 2026 pendiente") && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm">
          <p className="font-semibold text-amber-950">
            Para pagar la matrícula 2027, regulariza el saldo 2026 de {formatCurrency(enrollment.priorBalance)}.
          </p>
          {onShowPriorYear && <button type="button" className="min-h-11 font-bold text-tenant-primary underline" onClick={onShowPriorYear}>Ver cuotas de 2026</button>}
        </div>
      )}

      {isUpToDate && (
        <div className="flex items-center gap-3 px-5 py-8">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle className="h-6 w-6" aria-hidden />
          </div>
          <p className="text-sm font-semibold text-slate-700 sm:text-base">
            {newAdmission && payment === "awaiting-charge"
              ? "El cargo de matrícula aparecerá cuando el colegio lo emita."
              : newAdmission && payment === "paid" ? `Matrícula 2027 ${enrollmentCovered ? "cubierta" : "pagada"}.`
              : "¡Todo al día! No hay deudas pendientes para este alumno"}
          </p>
        </div>
      )}
      {discountSummaries.map((summary) => (
        <DiscountBreakdown key={summary.yearLabel ?? "sin-año"} summary={summary} />
      ))}
      {(!isUpToDate || discountSummaries.length > 0) && (
        <div className="overflow-x-auto">
          <div className="hidden min-w-[760px] grid-cols-[56px_1fr_150px_130px_140px] border-b border-slate-100 bg-white px-4 py-3 text-xs font-bold uppercase tracking-[0.1em] text-slate-500 xl:grid">
            <span />
            <span>Concepto</span>
            <span>Vencimiento</span>
            <span>Estado</span>
            <span className="text-right">Monto</span>
          </div>

          {student.installments.map((installment) => (
            <InstallmentRow
              key={installment.id}
              installment={installment}
              isSelected={selectedCuotas.includes(installment.id)}
              isCreatingTransaction={isCreatingTransaction}
              onToggleInstallment={onToggleInstallment}
            />
          ))}
        </div>
      )}
    </article>
  );
}

function InstallmentRow({
  installment,
  isSelected,
  isCreatingTransaction,
  onToggleInstallment,
}: {
  installment: Installment;
  isSelected: boolean;
  isCreatingTransaction: boolean;
  onToggleInstallment: (installment: Installment) => void;
}) {
  const isPaid = installment.status === "PAGADO";
  const covered = isCovered(installment);
  // Una cuota cubierta no tiene casilla, así que no necesita etiqueta.
  const Row = covered ? "div" : "label";

  return (
    <Row
      className={`block border-b border-slate-100 px-4 py-4 transition last:border-none xl:grid xl:min-w-[760px] xl:grid-cols-[56px_1fr_150px_130px_140px] xl:items-center xl:gap-3 ${
        covered
          ? "bg-slate-50"
          : isPaid
            ? `cursor-not-allowed bg-slate-50 ${installment.pricing ? "" : "opacity-60"}`
            : "cursor-pointer bg-white hover:bg-[#fffdf7]"
      }`}
    >
      <span className="hidden items-center xl:flex">
        {!covered && (
          <InstallmentCheckbox
            installment={installment}
            isSelected={isSelected}
            isCreatingTransaction={isCreatingTransaction}
            onToggleInstallment={onToggleInstallment}
          />
        )}
      </span>
      <span className="hidden xl:block">
        <span className="block font-bold text-slate-950">
          {installment.concept ?? "Cuota escolar"}
        </span>
        <span className="text-sm text-slate-600">{installment.academicYear ? `Año académico ${installment.academicYear.label}` : installment.month}</span>
        <PricingNote installment={installment} />
      </span>
      <span className="hidden text-sm font-medium text-slate-600 xl:block">
        {formatDate(installment.dueDate)}
      </span>
      <span className="hidden xl:block">
        {installment.paymentBlock ? (
          <span className="text-sm font-semibold text-amber-900">{installment.paymentBlock}</span>
        ) : <StatusBadge status={installment.status} covered={covered} />}
      </span>
      <span className="hidden text-left text-base font-black text-slate-950 xl:block xl:text-right">
        <ListAmount installment={installment} />
        {formatCurrency(installment.amount)}
      </span>

      <span className="xl:hidden">
        <span className="flex items-start gap-3">
          {!covered && (
            <InstallmentCheckbox
              installment={installment}
              isSelected={isSelected}
              isCreatingTransaction={isCreatingTransaction}
              onToggleInstallment={onToggleInstallment}
              mobile
            />
          )}
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 font-black text-slate-950">
                {installment.concept ?? "Cuota escolar"}
              </span>
              {!installment.paymentBlock && <StatusBadge status={installment.status} covered={covered} />}
            </span>
            {installment.academicYear ? <span className="mt-1 block text-xs text-slate-600">Año académico {installment.academicYear.label}</span> : null}
            <PricingNote installment={installment} />
            {installment.paymentBlock && (
              <span className="mt-1 block text-sm font-semibold text-amber-900">{installment.paymentBlock}</span>
            )}
            <span className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <span>
                <span className="block text-xs font-bold uppercase tracking-[0.1em] text-slate-400">
                  Vence
                </span>
                <span className="font-semibold text-slate-700">
                  {formatDate(installment.dueDate)}
                </span>
              </span>
              <span className="text-right">
                <span className="block text-xs font-bold uppercase tracking-[0.1em] text-slate-400">
                  Monto
                </span>
                <span className="font-black text-slate-950">
                  <ListAmount installment={installment} />
                  {formatCurrency(installment.amount)}
                </span>
              </span>
            </span>
          </span>
        </span>
      </span>
    </Row>
  );
}

function ListAmount({ installment: { pricing } }: { installment: Installment }) {
  if (!pricing) return null;
  const listAmount = formatCurrency(pricing.listAmount);

  return (
    <span className="relative block text-sm font-semibold text-slate-600">
      <span className="sr-only">Valor normal {listAmount}</span>
      <s aria-hidden>{listAmount}</s>
    </span>
  );
}

function PricingNote({ installment }: { installment: Installment }) {
  const { pricing, paidAmount = 0, status } = installment;
  const partial = status !== "PAGADO" && paidAmount > 0;
  if (!pricing && !partial) return null;

  return (
    <span className="mt-1 block text-sm font-semibold text-emerald-800">
      {pricing && (isCovered(installment) ? describeCoverage(pricing) : describeDiscount(pricing))}
      {partial && (
        <span className="block text-slate-700">
          Abonado {formatCurrency(paidAmount)} de {formatCurrency(getBilledAmount(installment))}
        </span>
      )}
    </span>
  );
}

function DiscountBreakdown({ summary }: { summary: DiscountSummary }) {
  const title = summary.yearLabel ? `Descuentos ${summary.yearLabel}` : "Descuentos";
  const rows: Array<{ label: string; value: string; className?: string }> = [
    { label: "Valor normal", value: formatCurrency(summary.listAmount) },
    ...summary.discounts.map(({ name, amount }) => ({
      label: name, value: `−${formatCurrency(amount)}`, className: "text-emerald-800",
    })),
    ...(summary.paidAmount > 0 ? [
      { label: "Total con descuentos", value: formatCurrency(summary.billedAmount) },
      { label: "Pagado", value: `−${formatCurrency(summary.paidAmount)}` },
    ] : []),
  ];

  return (
    <section aria-label={title} className="border-b border-slate-200 px-5 py-4">
      <h3 className="text-sm font-black text-tenant-primary">{title}</h3>
      <dl className="mt-2 max-w-md space-y-1.5 text-sm text-slate-700">
        {rows.map(({ label, value, className = "" }) => (
          <div key={label} className={`flex justify-between gap-4 ${className}`}>
            <dt>{label}</dt>
            <dd className="shrink-0 font-bold tabular-nums">{value}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 border-t border-slate-200 pt-1.5 font-black text-slate-950">
          <dt>Total a pagar</dt>
          <dd className="shrink-0 tabular-nums">{formatCurrency(summary.outstandingAmount)}</dd>
        </div>
      </dl>
    </section>
  );
}

function InstallmentCheckbox({
  installment,
  isSelected,
  isCreatingTransaction,
  onToggleInstallment,
  mobile = false,
}: {
  installment: Installment;
  isSelected: boolean;
  isCreatingTransaction: boolean;
  onToggleInstallment: (installment: Installment) => void;
  mobile?: boolean;
}) {
  const isPaid = installment.status === "PAGADO";

  return (
    <input
      type="checkbox"
      aria-label={`Seleccionar ${installment.concept ?? "cuota escolar"} ${installment.academicYear?.label ?? installment.month}`}
      checked={isSelected}
      disabled={isPaid || Boolean(installment.paymentBlock) || isCreatingTransaction}
      onChange={() => onToggleInstallment(installment)}
      className={`${mobile ? "mt-1" : ""} h-5 w-5 rounded border-slate-300 text-tenant-primary accent-tenant-primary disabled:cursor-not-allowed`}
    />
  );
}

function StudentIcon() {
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-tenant-primary/10 bg-[#f2f5ff] text-tenant-primary">
      <GraduationCap className="h-5 w-5" aria-hidden />
    </div>
  );
}

function EmptyStudents() {
  return (
    <div className="rounded-[8px] border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
      <GraduationCap
        className="mx-auto h-10 w-10 text-slate-300"
        aria-hidden
      />
      <p className="mt-4 font-bold text-slate-700">
        No hay alumnos vinculados a esta cuenta.
      </p>
    </div>
  );
}

function EmptyDebtState({ yearLabel, onShowPaymentHistory }: { yearLabel?: string; onShowPaymentHistory: () => void }) {
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-12 text-center shadow-sm sm:px-8">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white text-emerald-600 shadow-sm">
        <CheckCircle2 className="h-9 w-9" aria-hidden />
      </div>
      <h2 className="mt-5 text-xl font-black text-emerald-900">
        {yearLabel ? `Tus cuotas de ${yearLabel} están al día` : "Tus cuotas están al día"}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-emerald-800/80">
        Consulta tus pagos y comprobantes en el historial.
      </p>
      <button type="button" onClick={onShowPaymentHistory} className="mt-3 min-h-11 rounded-lg px-3 text-sm font-semibold text-tenant-primary underline underline-offset-2 focus-visible:outline-2">
        Ver historial de pagos
      </button>
    </div>
  );
}

function StatusBadge({ status, covered = false }: { status: InstallmentStatus; covered?: boolean }) {
  const current = statusCopy[status];

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${current.className}`}
    >
      <span className={`h-2 w-2 rounded-full ${current.dotClassName}`} />
      {covered ? "CUBIERTA" : current.label}
    </span>
  );
}

function PaymentBar({
  isVisible,
  selectedCount,
  selectedTotal,
  isCreatingTransaction,
  onStartWebpayTransaction,
}: {
  isVisible: boolean;
  selectedCount: number;
  selectedTotal: number;
  isCreatingTransaction: boolean;
  onStartWebpayTransaction: () => void;
}) {
  return (
    <div
      aria-hidden={!isVisible}
      className={`fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-0 right-0 z-40 border-t border-tenant-secondary/50 bg-[#fffdf7] px-3 py-2.5 shadow-[0_-14px_36px_rgba(20,34,76,0.12)] transition-all duration-300 ease-out sm:bottom-0 sm:p-4 lg:left-72 ${
        isVisible
          ? "translate-y-0 opacity-100"
          : "pointer-events-none translate-y-full opacity-0"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 sm:gap-6">
        <div className="flex min-w-0 flex-1 flex-col justify-center sm:flex-row sm:items-end sm:justify-start sm:gap-6">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.1em] text-slate-500">
              <span className="sm:hidden">
                {selectedCount} seleccionada{selectedCount === 1 ? "" : "s"}
              </span>
              <span className="hidden sm:inline">
                {selectedCount} {selectedCount === 1 ? "cuota" : "cuotas"}{" "}
                {selectedCount === 1 ? "seleccionada" : "seleccionadas"}
              </span>
            </p>
            <p className="mt-1 hidden text-sm font-semibold text-slate-600 sm:block">
              Total a pagar
            </p>
          </div>
          <p className="text-2xl font-black tracking-[-0.03em] text-tenant-primary sm:text-4xl">
            {formatCurrency(selectedTotal)}
          </p>
        </div>

        <button
          type="button"
          disabled={selectedTotal === 0 || isCreatingTransaction}
          onClick={onStartWebpayTransaction}
          aria-busy={isCreatingTransaction}
          className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-tenant-primary px-4 text-sm font-black text-white shadow-lg shadow-tenant-primary/20 transition hover:-translate-y-0.5 hover:bg-tenant-primary/90 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none sm:min-w-56 sm:px-6 sm:text-base"
        >
          {isCreatingTransaction ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          ) : (
            <CreditCard className="h-5 w-5" aria-hidden />
          )}
          {isCreatingTransaction ? "Creando transacción" : "Pagar con Webpay"}
        </button>
      </div>
    </div>
  );
}

function SummaryItem({ label, value, emphasis = false, detail = false }: { label: string; value: string; emphasis?: boolean; detail?: boolean }) {
  return (
    <div className={`p-5 sm:p-6 ${emphasis ? "bg-[#fffaf0]" : "bg-white"}`}>
      <p className="text-xs font-black uppercase tracking-[0.1em] text-slate-500">{label}</p>
      <p className={`mt-2 ${detail ? "text-lg" : "text-2xl sm:text-3xl"} font-black tracking-[-0.03em] ${emphasis ? "text-[#c88200]" : "text-tenant-primary"}`}>{value}</p>
    </div>
  );
}

function getNextDueDate(installments: Installment[]) {
  let earliest: string | undefined;
  for (const installment of installments) {
    if (installment.status !== "PAGADO" && installment.amount > 0 &&
      (!earliest || installment.dueDate < earliest)) {
      earliest = installment.dueDate;
    }
  }
  return earliest ? formatDate(earliest) : "Sin cuotas pendientes";
}

export function getDebt(installments: Installment[]) {
  return installments
    .filter((installment) => installment.status !== "PAGADO")
    .reduce((total, installment) => total + installment.amount, 0);
}
