"use client";

import * as React from "react";
import { toast } from "sonner";
import { Check, ExternalLink, RotateCcw, X } from "lucide-react";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { createClient } from "@/lib/supabase/client";
import { getRemainingRefundableAmount } from "@/lib/utils/finance";
import { formatManilaDate, formatPHP, formatStatusLabel } from "@/lib/utils/format";
import type { PaymentRecord, PaymentRefund } from "@/types/database";

type AdminPaymentRow = PaymentRecord & {
  appointment?: { reference_number: string; customer_id: string };
  refunds: PaymentRefund[];
};

export default function AdminPaymentsPage() {
  const [payments, setPayments] = React.useState<AdminPaymentRow[]>([]);
  const [filterStatus, setFilterStatus] = React.useState("all");
  const [refundTarget, setRefundTarget] = React.useState<AdminPaymentRow | null>(null);
  const [refundAmount, setRefundAmount] = React.useState("");
  const [refundReason, setRefundReason] = React.useState("");

  const load = React.useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("payments")
      .select(
        "*, appointment:appointments(reference_number, customer_id), refunds:payment_refunds(*)"
      )
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else setPayments((data ?? []) as AdminPaymentRow[]);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  async function viewReceipt(proofPath: string) {
    const res = await fetch("/api/storage/signed-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bucket: "payment-proofs", path: proofPath }),
    });
    const data = await res.json();
    if (!res.ok || !data.signedUrl) {
      toast.error(data.error ?? "Unable to load receipt");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function verifyGcash(p: AdminPaymentRow, approve: boolean) {
    const reason = approve
      ? null
      : window.prompt("Enter rejection reason for this GCash transaction:") ??
        "Reference number or amount did not match GCash ledger";

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase
      .from("payments")
      .update({
        status: approve ? "completed" : "rejected",
        verified_by: user.id,
        verified_at: new Date().toISOString(),
        rejection_reason: reason,
      })
      .eq("id", p.id);

    if (error) {
      toast.error(error.message);
      return;
    }

    if (p.appointment?.customer_id) {
      await supabase.from("notifications").insert({
        recipient_id: p.appointment.customer_id,
        title: approve ? "GCash Payment Verified" : "GCash Payment Rejected",
        message: approve
          ? `Your GCash payment of ${formatPHP(p.amount)} (${p.transaction_reference}) has been verified.`
          : `Your GCash submission (${p.transaction_reference}) was rejected: ${reason}`,
        type: "payment",
        appointment_id: p.appointment_id,
      });
    }

    toast.success(approve ? "GCash payment verified" : "GCash payment rejected");
    load();
  }

  async function issueRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;

    const remaining = getRemainingRefundableAmount(
      refundTarget,
      refundTarget.refunds ?? []
    );
    const amt = Number(refundAmount);
    if (!amt || amt <= 0 || amt > remaining) {
      toast.error(`Refund must be between ₱0.01 and ${formatPHP(remaining)}`);
      return;
    }

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase.from("payment_refunds").insert({
      payment_id: refundTarget.id,
      authorized_by: user.id,
      amount: amt,
      reason: refundReason.trim(),
      status: "completed",
    });

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success(`Refund of ${formatPHP(amt)} recorded`);
    setRefundTarget(null);
    setRefundAmount("");
    setRefundReason("");
    load();
  }

  const filtered = payments.filter((p) =>
    filterStatus === "all" ? true : p.status === filterStatus
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold">Payment Center &amp; GCash Verification</h1>
          <p className="text-sm text-[#A3B1C2]">
            Manually verify GCash receipts, review cash collections, and authorize immutable refunds.
          </p>
        </div>
        <Select
          className="sm:w-56"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="all">All Transactions</option>
          <option value="pending_verification">Pending GCash Verification</option>
          <option value="completed">Verified / Completed</option>
          <option value="rejected">Rejected</option>
        </Select>
      </div>

      <Card className="overflow-x-auto p-5">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="border-b border-[#A3B1C2]/15 text-xs uppercase text-[#A3B1C2]">
            <tr>
              <th className="py-3 pr-4">Date</th>
              <th className="py-3 pr-4">Appointment</th>
              <th className="py-3 pr-4">Method</th>
              <th className="py-3 pr-4">Reference / Proof</th>
              <th className="py-3 pr-4">Amount</th>
              <th className="py-3 pr-4">Status</th>
              <th className="py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#A3B1C2]/10">
            {filtered.map((p) => {
              const remaining = getRemainingRefundableAmount(p, p.refunds ?? []);
              return (
                <tr key={p.id}>
                  <td className="py-3 pr-4 text-xs text-[#A3B1C2]">
                    {formatManilaDate(p.created_at, true)}
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#24C8F5]">
                    {p.appointment?.reference_number ?? "—"}
                  </td>
                  <td className="py-3 pr-4 uppercase">{p.method}</td>
                  <td className="py-3 pr-4 text-xs">
                    <div className="font-mono">
                      {p.transaction_reference ?? "Cash Collection"}
                    </div>
                    {p.proof_path && (
                      <button
                        type="button"
                        onClick={() => viewReceipt(p.proof_path!)}
                        className="mt-0.5 inline-flex items-center gap-1 text-[#24C8F5] hover:underline"
                      >
                        View Receipt <ExternalLink className="h-3 w-3" />
                      </button>
                    )}
                  </td>
                  <td className="py-3 pr-4 font-bold text-[#F5F8FC]">
                    {formatPHP(p.amount)}
                    {(p.refunds?.length ?? 0) > 0 && (
                      <p className="text-[11px] font-normal text-violet-300">
                        Refunded:{" "}
                        {formatPHP(
                          p.refunds
                            .filter((r) => r.status === "completed")
                            .reduce((s, r) => s + Number(r.amount), 0)
                        )}
                      </p>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <Badge variant={statusBadgeVariant(p.status)}>
                      {formatStatusLabel(p.status)}
                    </Badge>
                  </td>
                  <td className="py-3 text-right">
                    <div className="flex justify-end gap-1.5">
                      {p.method === "gcash" && p.status === "pending_verification" && (
                        <>
                          <Button size="sm" onClick={() => verifyGcash(p, true)}>
                            <Check className="h-3.5 w-3.5" /> Verify
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => verifyGcash(p, false)}
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </Button>
                        </>
                      )}
                      {p.status === "completed" && remaining > 0 && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setRefundTarget(p);
                            setRefundAmount(String(remaining));
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Refund
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title="Authorize Payment Refund"
        description="Original payment records are never deleted. Refunds are stored in payment_refunds."
      >
        <form onSubmit={issueRefund} className="space-y-4">
          <div>
            <Label>Refund Amount (PHP)</Label>
            <Input
              type="number"
              step="0.01"
              required
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
            />
          </div>
          <div>
            <Label>Refund Reason</Label>
            <Input
              required
              placeholder="e.g. Overpayment adjustment / Cancelled repair"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setRefundTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit">Confirm Refund</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
