"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarCheck2,
  CheckCircle2,
  ChevronRight,
  Download,
  Printer,
  ReceiptText,
  WalletCards,
  X,
} from "lucide-react";
import { InstitutionalDocumentHeader } from "@/components/documents/InstitutionalDocumentHeader";
import { formatCurrency } from "@/lib/format";
import {
  buildPaymentHistory,
  formatPaymentDate,
  type PaymentHistoryEntry,
} from "@/lib/payment-history";
import { generatePaymentRecord, generateReceipt } from "@/lib/pdfGenerator";
import type { PaymentReceiptItem, Student } from "@/types/payments";

type PaymentHistoryProps = {
  student: Student;
};

export function PaymentHistory({ student }: PaymentHistoryProps) {
  const [selectedEntry, setSelectedEntry] =
    useState<PaymentHistoryEntry | null>(null);
  const entries = buildPaymentHistory(student);
  const totalPaid = entries.reduce(
    (total, { payment }) => total + payment.amount,
    0,
  );
  const latestPayment = entries[0];

  return (
    <section>
      <header>
        <h1 className="text-3xl font-black tracking-[-0.03em] text-tenant-primary sm:text-4xl">
          Historial de pagos
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
          Consulta los pagos de {student.name} en el portal y en el colegio, y
          descarga el respaldo de cada uno.
        </p>
      </header>

      <div
        className="mt-6 grid overflow-hidden rounded-[14px] border border-slate-200 bg-white sm:grid-cols-3"
        aria-label="Resumen de pagos"
      >
        <HistorySummary
          icon={ReceiptText}
          label="Pagos registrados"
          value={`${entries.length}`}
        />
        <HistorySummary
          icon={WalletCards}
          label="Total documentado"
          value={formatCurrency(totalPaid)}
          emphasis
        />
        <HistorySummary
          icon={CalendarCheck2}
          label="Último pago"
          value={
            latestPayment
              ? formatPaymentDate(latestPayment.date)
              : "Sin registros"
          }
          compact
        />
      </div>

      {entries.length === 0 ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-[14px] border border-dashed border-slate-300 bg-white px-4 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-tenant-primary/8 text-tenant-primary">
            <ReceiptText className="h-7 w-7" aria-hidden />
          </div>
          <p className="mt-4 max-w-sm text-base font-black leading-6 text-tenant-primary">
            Aún no hay pagos registrados
          </p>
          <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">
            Los pagos en el portal y en el colegio aparecerán aquí con su respaldo descargable.
          </p>
        </div>
      ) : (
        <div className="mt-6 overflow-hidden rounded-[14px] border border-slate-200 bg-white">
          <div className="flex flex-col gap-2 border-b border-slate-200 bg-[#fbfcff] px-5 py-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-black text-tenant-primary">
                Pagos y respaldos
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Del más reciente al más antiguo.
              </p>
            </div>
            <span className="text-sm font-bold text-slate-500">
              {entries.length} {entries.length === 1 ? "pago" : "pagos"}
            </span>
          </div>

          <div className="hidden grid-cols-[160px_1fr_120px_170px_180px] gap-4 border-b border-slate-100 px-5 py-3 text-xs font-bold uppercase tracking-[0.1em] text-slate-500 xl:grid">
            <span>Fecha</span>
            <span>Concepto</span>
            <span>Monto</span>
            <span>Medio de pago</span>
            <span />
          </div>

          {entries.map((entry) => {
            const concept = `${entry.installment.concept ?? "Cuota escolar"} · ${entry.installment.month}`;

            return (
              <div
                key={entry.key}
                className="grid gap-4 border-t border-slate-100 px-5 py-5 first:border-t-0 xl:grid-cols-[160px_1fr_120px_170px_180px] xl:items-center"
              >
                <span className="text-sm font-semibold text-slate-700">
                  <MobileLabel>Fecha</MobileLabel>
                  {formatPaymentDate(entry.date)}
                </span>
                <span>
                  <span className="block font-black text-slate-950">{concept}</span>
                  <span className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                    {entry.channelLabel}
                  </span>
                </span>
                <span className="font-black text-slate-950">
                  <MobileLabel>Monto</MobileLabel>
                  {formatCurrency(entry.payment.amount)}
                </span>
                <span className="text-sm font-semibold text-slate-700">
                  <MobileLabel>Medio de pago</MobileLabel>
                  {entry.methodLabel}
                  {entry.payment.portalReceipt && (
                    <span className="block break-all text-xs text-slate-500">
                      Orden {entry.payment.portalReceipt.buyOrder}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedEntry(entry)}
                  className="flex h-11 w-full items-center justify-between gap-2 whitespace-nowrap rounded-[8px] border border-tenant-primary/20 bg-white px-4 text-sm font-black text-tenant-primary transition hover:border-tenant-primary hover:bg-tenant-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tenant-primary"
                >
                  <span className="relative">
                    {entry.channel === "portal" ? "Ver comprobante" : "Ver constancia"}
                    <span className="sr-only"> de {concept}</span>
                  </span>
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {selectedEntry && (
        <PaymentReceiptModal
          entry={selectedEntry}
          studentName={student.name}
          onClose={() => setSelectedEntry(null)}
        />
      )}
    </section>
  );
}

function MobileLabel({ children }: { children: string }) {
  return (
    <span className="mb-1 block text-xs font-bold uppercase tracking-[0.1em] text-slate-500 xl:hidden">
      {children}
    </span>
  );
}

type PaymentReceiptModalProps = {
  entry: PaymentHistoryEntry;
  studentName: string;
  onClose: () => void;
};

const receiptDateFormatter = new Intl.DateTimeFormat("es-CL", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "America/Santiago",
});

type PaymentDocumentView = {
  documentType: string;
  reference?: string;
  statusTitle: string;
  statusText: string;
  columns: Array<Array<{ label: string; value: string }>>;
  itemsText: string;
  items: PaymentReceiptItem[];
  amount: number;
  disclaimer?: string;
  download: () => Promise<void>;
};

const recordCopy = {
  school: {
    statusTitle: "Pagado en el colegio",
    statusText: "El colegio recibió y registró este pago.",
  },
  webpay: {
    statusTitle: "Pago registrado",
    statusText: "Este pago está registrado en la cuenta del estudiante.",
  },
};

const recordDisclaimer = "Esta constancia no reemplaza la boleta.";

/** Solo un pago con transacción en el portal lleva datos de Webpay. */
function describePaymentDocument(
  { channel, installment, methodLabel, payment, date }: PaymentHistoryEntry,
  studentName: string,
): PaymentDocumentView {
  const receipt = payment.portalReceipt;

  if (receipt) {
    return {
      documentType: "Comprobante de pago",
      reference: receipt.buyOrder,
      statusTitle: "Pago aprobado",
      statusText:
        "Transbank autorizó la operación. Conserva este documento como respaldo institucional de tu pago.",
      columns: [
        [
          { label: "Fecha y hora", value: receiptDateFormatter.format(new Date(receipt.paidAt)) },
          { label: "Medio de pago", value: methodLabel },
          { label: "Últimos 4 dígitos", value: receipt.cardLastFour ? `•••• ${receipt.cardLastFour}` : "No disponible" },
        ],
        [
          { label: "Orden de compra", value: receipt.buyOrder },
          { label: "Código de autorización", value: receipt.authorizationCode ?? "No disponible" },
          { label: "Cuotas de la tarjeta", value: formatCardInstallments(receipt.installmentsNumber) },
        ],
      ],
      itemsText: "Cuotas incluidas en esta operación.",
      items: receipt.items,
      amount: receipt.amount,
      download: () =>
        generateReceipt(
          receipt.amount,
          receipt.buyOrder,
          receipt.authorizationCode,
          receipt.paidAt,
          true,
          {
            items: receipt.items,
            cardLastFour: receipt.cardLastFour,
            installmentsNumber: receipt.installmentsNumber,
          },
        ),
    };
  }

  const copy = recordCopy[channel === "school" ? "school" : "webpay"];
  const paymentDate = formatPaymentDate(date);
  const item: PaymentReceiptItem = {
    installmentId: installment.id,
    studentName,
    concept: installment.concept ?? "Cuota escolar",
    month: installment.month,
    amount: payment.amount,
  };

  return {
    documentType: "Constancia de pago",
    ...copy,
    columns: [
      [{ label: "Fecha de pago", value: paymentDate }],
      [{ label: "Medio de pago", value: methodLabel }],
    ],
    itemsText: "Cuota a la que se aplicó este pago.",
    items: [item],
    amount: payment.amount,
    disclaimer: recordDisclaimer,
    download: () =>
      generatePaymentRecord({
        ...copy,
        paymentId: payment.id,
        methodLabel,
        paymentDate,
        item,
        disclaimer: recordDisclaimer,
      }),
  };
}

function formatCardInstallments(installments: number | null) {
  if (installments === null) return "No disponible";
  if (installments <= 0) return "Sin cuotas";
  return `${installments} ${installments === 1 ? "cuota" : "cuotas"}`;
}

function PaymentReceiptModal({
  entry,
  studentName,
  onClose,
}: PaymentReceiptModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;
    const getButtons = () =>
      dialogRef.current?.querySelectorAll<HTMLElement>("button") ?? [];
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeRef.current();
      }
      if (event.key === "Tab") {
        const buttons = getButtons();
        const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
        const target = event.shiftKey ? buttons[buttons.length - 1] : buttons[0];
        if (document.activeElement === edge) {
          event.preventDefault();
          target?.focus();
        }
      }
    };

    document.body.style.overflow = "hidden";
    getButtons()[0]?.focus();
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, []);

  const view = describePaymentDocument(entry, studentName);

  return createPortal(
    <div
      ref={dialogRef}
      className="history-receipt-modal fixed inset-0 z-[60] overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-sm sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-receipt-title"
      onClick={onClose}
    >
      <main
        className="voucher-page mx-auto flex min-h-full w-full max-w-3xl items-center justify-center text-slate-900"
        onClick={(event) => event.stopPropagation()}
      >
        <section className="voucher-receipt w-full overflow-hidden rounded-[14px] bg-white shadow-2xl shadow-slate-950/15">
          <InstitutionalDocumentHeader
            documentType={view.documentType}
            reference={view.reference}
            action={
              <button
                type="button"
                onClick={onClose}
                className="print-hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-slate-200 bg-white text-slate-500 transition hover:border-tenant-primary/30 hover:text-tenant-primary"
                aria-label="Cerrar documento"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            }
          />

          <div className="voucher-content px-6 py-7 sm:px-8">
            <div className="flex items-start gap-3 rounded-[12px] border border-emerald-200 bg-emerald-50 px-4 py-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden />
              <div>
                <h2 id="history-receipt-title" className="font-black text-emerald-950">
                  {view.statusTitle}
                </h2>
                <p className="mt-1 text-sm leading-6 text-emerald-900/75">
                  {view.statusText}
                </p>
              </div>
            </div>

            <dl className="mt-7 grid divide-y divide-dashed divide-slate-200 border-y border-dashed border-slate-300 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              {view.columns.map((rows, index) => (
                <div key={index} className={index === 0 ? "sm:pr-6" : "sm:pl-6"}>
                  {rows.map((row) => (
                    <ReceiptRow key={row.label} {...row} />
                  ))}
                </div>
              ))}
            </dl>

            <section className="mt-7" aria-labelledby="history-receipt-details-title">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 id="history-receipt-details-title" className="text-lg font-black text-tenant-primary">Detalle del pago</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {view.itemsText}
                  </p>
                </div>
                {view.items.length > 0 && (
                  <span className="text-sm font-semibold text-slate-500">
                    {view.items.length} {view.items.length === 1 ? "cuota" : "cuotas"}
                  </span>
                )}
              </div>

              <div className="voucher-table-wrapper mt-4 overflow-x-auto rounded-xl border border-slate-200">
                <table className="voucher-items-table w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead className="bg-slate-100 text-xs uppercase tracking-[0.1em] text-slate-500">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-bold">Alumno</th>
                      <th scope="col" className="px-4 py-3 font-bold">Concepto</th>
                      <th scope="col" className="px-4 py-3 font-bold">Mes</th>
                      <th scope="col" className="px-4 py-3 text-right font-bold">Monto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.items.map((item) => (
                      <tr key={item.installmentId}>
                        <td className="px-4 py-3 font-bold text-slate-900">{item.studentName}</td>
                        <td className="px-4 py-3 text-slate-600">{item.concept}</td>
                        <td className="px-4 py-3 text-slate-600">{item.month}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-bold text-slate-900">{formatCurrency(item.amount)}</td>
                      </tr>
                    ))}
                    {view.items.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-5 text-center text-sm text-slate-500">
                          El detalle de cuotas no está disponible para esta transacción anterior.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="mt-6 flex items-end justify-between gap-4 rounded-[12px] bg-[#f4f6fb] p-5">
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Monto total</span>
              <span className="text-2xl font-black text-tenant-primary sm:text-3xl">{formatCurrency(view.amount)}</span>
            </div>
            {view.disclaimer && (
              <p className="mt-4 text-sm text-slate-600">{view.disclaimer}</p>
            )}

            <div className="print-hidden mt-7 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-[8px] border border-tenant-primary/25 bg-white px-4 text-sm font-bold text-tenant-primary transition hover:border-tenant-primary hover:bg-tenant-primary/5"
              >
                <Printer className="h-5 w-5" aria-hidden />
                Imprimir o guardar
              </button>
              <button
                type="button"
                onClick={() => void view.download()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-[8px] bg-tenant-primary px-4 text-sm font-bold text-white transition hover:bg-tenant-primary/90"
              >
                <Download className="h-5 w-5" aria-hidden />
                Descargar PDF
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>,
    document.body,
  );
}

function HistorySummary({
  icon: Icon,
  label,
  value,
  emphasis = false,
  compact = false,
}: {
  icon: typeof ReceiptText;
  label: string;
  value: string;
  emphasis?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-3 border-t border-slate-200 p-5 first:border-t-0 sm:border-l sm:border-t-0 sm:first:border-l-0 ${
        emphasis ? "bg-[#fffaf0]" : "bg-white"
      }`}
    >
      <span
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
          emphasis
            ? "bg-tenant-secondary/20 text-[#9b6500]"
            : "bg-tenant-primary/8 text-tenant-primary"
        }`}
      >
        <Icon className="h-4.5 w-4.5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-500">{label}</p>
        <p
          className={`mt-1 truncate font-black ${
            compact ? "text-sm text-tenant-primary" : "text-xl text-tenant-primary"
          }`}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
      <dt className="text-sm font-medium text-slate-500">{label}</dt>
      <dd className="m-0 break-words text-sm font-bold text-slate-950 sm:text-right">{value}</dd>
    </div>
  );
}
