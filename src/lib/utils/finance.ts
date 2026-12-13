import type {
  AppointmentPaymentSummaryStatus,
  PaymentRecord,
  PaymentRefund,
} from "@/types/database";

export interface AppointmentFinancialSummary {
  chargeTotal: number;
  grossCollected: number;
  pendingGcash: number;
  completedRefunds: number;
  pendingRefunds: number;
  netCollected: number;
  outstandingBalance: number;
  overpaidCredit: number;
  status: AppointmentPaymentSummaryStatus;
}

/**
 * Pure financial rules matching Section 8 & 9 of MicroFix specification:
 * - Gross Collected Payments = sum of verified/completed payments only.
 * - Pending GCash and rejected payments NEVER count as collected revenue.
 * - Net Revenue = Gross Collected Payments - Completed Refunds.
 * - Outstanding Balance = max(0, Charge Total - Net Collected).
 * - Overpaid Credit = max(0, Net Collected - Charge Total).
 */
export function computeAppointmentFinancials(
  chargeTotalInput: number | null | undefined,
  payments: PaymentRecord[],
  refunds: PaymentRefund[] = []
): AppointmentFinancialSummary {
  const chargeTotal = Math.max(0, roundCurrency(Number(chargeTotalInput ?? 0)));

  const grossCollected = roundCurrency(
    payments
      .filter((p) => p.status === "completed")
      .reduce((sum, p) => sum + Number(p.amount), 0)
  );

  const pendingGcash = roundCurrency(
    payments
      .filter((p) => p.method === "gcash" && p.status === "pending_verification")
      .reduce((sum, p) => sum + Number(p.amount), 0)
  );

  const allRefunds =
    refunds.length > 0
      ? refunds
      : payments.flatMap((p) => p.refunds ?? []);

  const completedRefunds = roundCurrency(
    allRefunds
      .filter((r) => r.status === "completed")
      .reduce((sum, r) => sum + Number(r.amount), 0)
  );

  const pendingRefunds = roundCurrency(
    allRefunds
      .filter((r) => r.status === "pending")
      .reduce((sum, r) => sum + Number(r.amount), 0)
  );

  const netCollected = roundCurrency(Math.max(0, grossCollected - completedRefunds));
  const outstandingBalance = roundCurrency(Math.max(0, chargeTotal - netCollected));
  const overpaidCredit = roundCurrency(Math.max(0, netCollected - chargeTotal));

  let status: AppointmentPaymentSummaryStatus = "unpaid";

  if (pendingRefunds > 0) {
    status = "refund_pending";
  } else if (completedRefunds > 0 && netCollected === 0) {
    status = "refunded";
  } else if (completedRefunds > 0 && netCollected > 0 && netCollected < grossCollected) {
    status = "partially_refunded";
  } else if (chargeTotal > 0 && netCollected > chargeTotal) {
    status = "overpaid";
  } else if (chargeTotal > 0 && netCollected >= chargeTotal) {
    status = "paid";
  } else if (netCollected > 0 && netCollected < chargeTotal) {
    status = "partially_paid";
  } else if (chargeTotal === 0 && grossCollected > 0) {
    status = "overpaid";
  } else {
    status = "unpaid";
  }

  return {
    chargeTotal,
    grossCollected,
    pendingGcash,
    completedRefunds,
    pendingRefunds,
    netCollected,
    outstandingBalance,
    overpaidCredit,
    status,
  };
}

export function getRemainingRefundableAmount(
  payment: PaymentRecord,
  existingRefunds: PaymentRefund[]
): number {
  if (payment.status !== "completed") return 0;
  const committed = existingRefunds
    .filter((r) => r.payment_id === payment.id && r.status !== "rejected")
    .reduce((sum, r) => sum + Number(r.amount), 0);
  return roundCurrency(Math.max(0, Number(payment.amount) - committed));
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
