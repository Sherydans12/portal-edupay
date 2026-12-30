import type { EdupayInstallment, EdupayPricing } from "./edupay";

const percentFormatter = new Intl.NumberFormat("es-CL", {
  maximumFractionDigits: 2,
});

export function formatPercent(percent: number) {
  return `${percentFormatter.format(percent)}%`;
}

export function describeDiscount({ name, percent }: EdupayPricing) {
  return `${name} · ${formatPercent(percent)} menos`;
}

/** Cuota que un descuento dejó en $0. No es un pago ni se puede pagar. */
export function isCovered(installment: EdupayInstallment) {
  return (
    installment.status === "PAGADO" &&
    installment.amount === 0 &&
    installment.pricing !== undefined
  );
}

export function describeCoverage({ name, isPromotion }: EdupayPricing) {
  if (!isPromotion) return `Cubierta por ${name}`;
  return `Cubierta por la promoción ${name.replace(/^promoción\s+/i, "")}`;
}

/** Lo que cobra el colegio por la cuota, antes de restar abonos. */
export function getBilledAmount(installment: EdupayInstallment) {
  if (installment.pricing) {
    return installment.pricing.listAmount - installment.pricing.discountAmount;
  }
  return installment.status === "PAGADO"
    ? installment.amount
    : installment.amount + (installment.paidAmount ?? 0);
}

export type DiscountSummary = {
  yearLabel: string | null;
  listAmount: number;
  discounts: Array<{ name: string; amount: number }>;
  billedAmount: number;
  paidAmount: number;
  outstandingAmount: number;
};

/** Un resumen por cada año con descuentos: normal − descuentos − pagado = por pagar. */
export function summarizeDiscounts(
  installments: EdupayInstallment[],
): DiscountSummary[] {
  const byYear = new Map<string | null, EdupayInstallment[]>();
  for (const installment of installments) {
    const year = installment.academicYear?.label ?? null;
    byYear.set(year, [...(byYear.get(year) ?? []), installment]);
  }

  return [...byYear]
    .filter(([, items]) => items.some(({ pricing }) => pricing))
    .sort(([left], [right]) => (right ?? "").localeCompare(left ?? "", "es"))
    .map(([yearLabel, items]) => {
      const discounts = new Map<string, number>();
      let listAmount = 0;
      let billedAmount = 0;
      let outstandingAmount = 0;

      for (const item of items) {
        const billed = getBilledAmount(item);
        billedAmount += billed;
        listAmount += item.pricing?.listAmount ?? billed;
        if (item.status !== "PAGADO") outstandingAmount += item.amount;
        if (item.pricing) {
          const { name, discountAmount } = item.pricing;
          discounts.set(name, (discounts.get(name) ?? 0) + discountAmount);
        }
      }

      return {
        yearLabel,
        listAmount,
        discounts: [...discounts].map(([name, amount]) => ({ name, amount })),
        billedAmount,
        paidAmount: billedAmount - outstandingAmount,
        outstandingAmount,
      };
    });
}
