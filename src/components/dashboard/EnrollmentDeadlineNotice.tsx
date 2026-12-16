"use client";

import { CalendarDays, CreditCard, Wallet } from "lucide-react";
import { useEffect, useRef } from "react";
import styles from "./EnrollmentDeadlineNotice.module.css";

const noticeEndsAt = Date.parse("2026-12-19T00:00:00-03:00");

export function EnrollmentDeadlineNotice({ guardianId }: { guardianId: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dismissedKey = `enrollment-2027-dec-18-notice:${guardianId}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open || Date.now() >= noticeEndsAt) return;

    try {
      if (sessionStorage.getItem(dismissedKey)) return;
    } catch {
      // The notice can still open when browser storage is unavailable.
    }
    dialog.showModal();
  }, [dismissedKey]);

  function markDismissed() {
    try {
      sessionStorage.setItem(dismissedKey, "1");
    } catch {
      // Closing the notice works independently of storage.
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="enrollment-deadline-title"
      onClose={markDismissed}
      className={`${styles.notice} fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-[0_28px_64px_-24px_#14224c90] backdrop:bg-slate-950/60`}
    >
      <form method="dialog" className="p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-900">
            <CalendarDays size={22} aria-hidden="true" />
          </div>
          <div>
            <h2 id="enrollment-deadline-title" className="text-2xl font-black tracking-tight text-tenant-primary">
              Matrícula 2027
            </h2>
            <p className="mt-1 text-base leading-6 text-slate-700">
              El plazo para pagar vence el <strong><time dateTime="2026-12-18">viernes 18 de diciembre</time></strong>.
            </p>
          </div>
        </div>

        <section aria-labelledby="annual-payment-title" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-amber-950 sm:px-5">
          <h3 id="annual-payment-title" className="text-base font-extrabold">Promoción exclusiva para pago presencial</h3>
          <p className="mt-2 text-3xl font-black tracking-tight tabular-nums">$2.232.000</p>
          <p className="mt-1 text-sm leading-6">
            Paga el año escolar completo con <strong>7% de descuento y matrícula sin costo</strong>.
          </p>
          <p className="mt-2 text-sm leading-6">Disponible al pagar directamente en el colegio.</p>
        </section>

        <section aria-labelledby="in-person-payment-title" className="mt-5">
          <h3 id="in-person-payment-title" className="text-sm font-bold">Medios de pago en el colegio</h3>
          <ul className="mt-2.5 space-y-2.5 text-sm leading-5 text-slate-700">
            <li className="flex items-start gap-2.5">
              <CreditCard size={18} className="mt-px shrink-0 text-tenant-primary" aria-hidden="true" />
              <span>
                Tarjetas de crédito y débito en la máquina Transbank.
                <span className="block text-slate-600">Con crédito, consulta las cuotas disponibles.</span>
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Wallet size={18} className="mt-px shrink-0 text-tenant-primary" aria-hidden="true" />
              <span>Efectivo, transferencia bancaria o cheque.</span>
            </li>
          </ul>
        </section>

        <button
          type="submit"
          className="mt-5 min-h-11 w-full rounded-xl bg-tenant-primary px-4 py-2.5 text-base font-bold text-white hover:bg-tenant-primary/90 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-tenant-primary"
        >
          Entendido
        </button>
      </form>
    </dialog>
  );
}
