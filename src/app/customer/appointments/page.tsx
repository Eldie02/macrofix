"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Search,
  Star,
  Upload,
  Wrench,
} from "lucide-react";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EmptyState, Modal } from "@/components/ui/modal";
import { createClient } from "@/lib/supabase/client";
import { computeAppointmentFinancials } from "@/lib/utils/finance";
import { formatManilaDate, formatPHP, formatStatusLabel } from "@/lib/utils/format";
import type {
  Appointment,
  BusinessSettings,
  PaymentRecord,
  RepairQuote,
  RepairStatus,
} from "@/types/database";

const REPAIR_STAGES: RepairStatus[] = [
  "awaiting_technician",
  "on_the_way",
  "arrived",
  "diagnosing",
  "awaiting_customer_approval",
  "repairing",
  "completed",
];

type DetailedAppointment = Appointment & {
  payments: PaymentRecord[];
  repair_quotes: RepairQuote[];
  staff_assignments: {
    is_active: boolean;
    assignment_status: string;
    technician?: { full_name: string; phone: string | null };
  }[];
};

export default function CustomerAppointmentsPage() {
  const [appointments, setAppointments] = React.useState<DetailedAppointment[]>([]);
  const [settings, setSettings] = React.useState<BusinessSettings | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [selected, setSelected] = React.useState<DetailedAppointment | null>(null);

  // GCash Payment modal state
  const [gcashOpen, setGcashOpen] = React.useState(false);
  const [gcashAmount, setGcashAmount] = React.useState("");
  const [gcashRef, setGcashRef] = React.useState("");
  const [gcashFile, setGcashFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);

  // Review modal state
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const [rating, setRating] = React.useState(5);
  const [reviewComment, setReviewComment] = React.useState("");

  const loadAppointments = React.useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data }, { data: setData }] = await Promise.all([
      supabase
        .from("appointments")
        .select(
          "*, device:devices(*), appointment_services(*, service:services(name)), staff_assignments(*, technician:profiles!staff_assignments_technician_id_fkey(full_name, phone)), repair_quotes(*), payments(*, refunds:payment_refunds(*))"
        )
        .eq("customer_id", user.id)
        .order("created_at", { ascending: false }),
      supabase.from("business_settings").select("*").eq("id", "default").single(),
    ]);

    const list = (data ?? []) as DetailedAppointment[];
    setAppointments(list);
    if (setData) setSettings(setData as BusinessSettings);
    setSelected((prev) => (prev ? list.find((a) => a.id === prev.id) ?? null : null));
    setLoading(false);
  }, []);

  React.useEffect(() => {
    loadAppointments();
    const supabase = createClient();
    const channel = supabase
      .channel("customer-appointments-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "appointments" },
        () => loadAppointments()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "repair_quotes" },
        () => loadAppointments()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadAppointments]);

  async function respondToQuote(
    quoteId: string,
    appointmentId: string,
    decision: "approved" | "declined" | "clarification_requested"
  ) {
    const note =
      decision === "approved"
        ? "Approved by customer"
        : window.prompt("Optional note or question for the technician:") ?? "";

    const supabase = createClient();
    const { error } = await supabase
      .from("repair_quotes")
      .update({
        approval_status: decision,
        customer_response_note: note,
        responded_at: new Date().toISOString(),
      })
      .eq("id", quoteId);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success(`Quotation ${formatStatusLabel(decision)}`);
    loadAppointments();
  }

  async function submitGcashPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    if (!gcashFile) {
      toast.error("Please upload your GCash receipt screenshot.");
      return;
    }
    const amt = Number(gcashAmount);
    if (!amt || amt <= 0) {
      toast.error("Enter a valid payment amount.");
      return;
    }
    if (gcashRef.trim().length < 6) {
      toast.error("Enter a valid GCash transaction reference.");
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const ext = gcashFile.name.split(".").pop() || "png";
      const filePath = `${user.id}/${selected.id}-${Date.now()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("payment-proofs")
        .upload(filePath, gcashFile, { upsert: false });

      if (uploadErr) {
        toast.error(`Receipt upload failed: ${uploadErr.message}`);
        return;
      }

      const { error: payErr } = await supabase.from("payments").insert({
        appointment_id: selected.id,
        recorded_by: user.id,
        method: "gcash",
        amount: amt,
        status: "pending_verification",
        transaction_reference: gcashRef.trim().toUpperCase(),
        proof_path: filePath,
      });

      if (payErr) {
        toast.error(
          payErr.message.includes("uq_gcash_transaction_reference")
            ? "This GCash reference number has already been submitted."
            : payErr.message
        );
        return;
      }

      toast.success("GCash proof submitted! An administrator will verify it shortly.");
      setGcashOpen(false);
      setGcashAmount("");
      setGcashRef("");
      setGcashFile(null);
      loadAppointments();
    } finally {
      setUploading(false);
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase.from("reviews").insert({
      appointment_id: selected.id,
      customer_id: user.id,
      rating,
      comment: reviewComment.trim() || null,
    });

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Thank you for rating your MicroFix repair!");
    setReviewOpen(false);
    setReviewComment("");
  }

  const filtered = appointments.filter((a) => {
    const matchesStatus =
      statusFilter === "all" || a.appointment_status === statusFilter || a.repair_status === statusFilter;
    const q = search.toLowerCase().trim();
    const matchesSearch =
      !q ||
      a.reference_number.toLowerCase().includes(q) ||
      `${a.device?.brand ?? ""} ${a.device?.model ?? ""}`.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">My Appointments &amp; Live Repair Tracking</h1>
        <p className="text-sm text-[#A3B1C2]">
          Monitor real-time milestones, review technician quotations, and submit GCash payment proofs.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A3B1C2]" />
          <Input
            placeholder="Search reference number or device..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          className="sm:w-56"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="assigned">Assigned</option>
          <option value="diagnosing">Diagnosing</option>
          <option value="awaiting_customer_approval">Awaiting Quote Approval</option>
          <option value="repairing">Repairing</option>
          <option value="completed">Completed</option>
        </Select>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-[#101F2D]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Wrench className="h-6 w-6" />}
          title="No matching appointments"
          description="Try clearing your filter or book a new device repair."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((appt) => {
            const fin = computeAppointmentFinancials(
              appt.final_total ?? appt.estimated_total,
              appt.payments ?? []
            );
            const activeTech = appt.staff_assignments?.find((s) => s.is_active)?.technician;
            return (
              <Card
                key={appt.id}
                className="cursor-pointer p-5 transition-colors hover:border-[#24C8F5]/40"
                onClick={() => setSelected(appt)}
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#24C8F5]">
                        {appt.reference_number}
                      </span>
                      <Badge variant={statusBadgeVariant(appt.appointment_status)}>
                        {formatStatusLabel(appt.appointment_status)}
                      </Badge>
                      <Badge variant={statusBadgeVariant(appt.repair_status)}>
                        {formatStatusLabel(appt.repair_status)}
                      </Badge>
                      <Badge variant={statusBadgeVariant(fin.status)}>
                        {formatStatusLabel(fin.status)}
                      </Badge>
                    </div>
                    <h3 className="text-base font-semibold">
                      {appt.device?.brand} {appt.device?.model} •{" "}
                      <span className="capitalize text-[#A3B1C2]">
                        {appt.service_type.replace("_", " ")}
                      </span>
                    </h3>
                    <p className="text-xs text-[#A3B1C2]">
                      {formatManilaDate(appt.preferred_date)} ({appt.preferred_time_slot})
                      {activeTech ? ` • Tech: ${activeTech.full_name}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-[#A3B1C2]">Total / Balance</p>
                      <p className="text-base font-bold text-[#B7FF2A]">
                        {formatPHP(fin.chargeTotal)}{" "}
                        <span className="text-xs font-normal text-[#A3B1C2]">
                          (Bal: {formatPHP(fin.outstandingBalance)})
                        </span>
                      </p>
                    </div>
                    <Button size="sm" variant="secondary">
                      Inspect Details
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Detailed Appointment Modal */}
      {selected && (
        <Modal
          open={Boolean(selected)}
          onClose={() => setSelected(null)}
          title={`Appointment ${selected.reference_number}`}
          description={`${selected.device?.brand} ${selected.device?.model} • ${selected.service_type.replace("_", " ")}`}
          className="max-w-3xl"
        >
          {(() => {
            const stageIdx = REPAIR_STAGES.indexOf(selected.repair_status);
            const fin = computeAppointmentFinancials(
              selected.final_total ?? selected.estimated_total,
              selected.payments ?? []
            );
            const quotes = [...(selected.repair_quotes ?? [])].sort(
              (a, b) => b.version - a.version
            );

            return (
              <div className="space-y-6">
                {/* Progress Timeline */}
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#A3B1C2]">
                    Live Repair Progress
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {REPAIR_STAGES.map((st, idx) => {
                      const reached = idx <= stageIdx;
                      return (
                        <div
                          key={st}
                          className={`rounded-xl border p-2.5 text-xs ${
                            reached
                              ? "border-[#B7FF2A]/40 bg-[#B7FF2A]/10 text-[#F5F8FC]"
                              : "border-[#A3B1C2]/15 bg-[#0B1723] text-[#A3B1C2]/60"
                          }`}
                        >
                          <div className="flex items-center gap-1.5 font-semibold">
                            {reached ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#B7FF2A]" />
                            ) : (
                              <Clock className="h-3.5 w-3.5" />
                            )}
                            <span>{formatStatusLabel(st)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Quotations */}
                <div className="space-y-3">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <FileText className="h-4 w-4 text-[#24C8F5]" />
                    Technician Diagnosis &amp; Quotations
                  </h3>
                  {quotes.length === 0 ? (
                    <p className="rounded-xl bg-[#0B1723] p-4 text-xs text-[#A3B1C2]">
                      No quotation submitted yet. Once your technician diagnoses the device, the quotation will appear here for your approval.
                    </p>
                  ) : (
                    quotes.map((q) => (
                      <div
                        key={q.id}
                        className="rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] p-4 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">Quotation v{q.version}</span>
                          <Badge variant={statusBadgeVariant(q.approval_status)}>
                            {formatStatusLabel(q.approval_status)}
                          </Badge>
                        </div>
                        <p className="mt-2 text-xs text-[#A3B1C2]">
                          <strong className="text-[#F5F8FC]">Diagnosis:</strong> {q.diagnosis}
                        </p>
                        <p className="mt-1 text-xs text-[#A3B1C2]">
                          <strong className="text-[#F5F8FC]">Solution:</strong>{" "}
                          {q.recommended_solution}
                        </p>
                        {q.required_parts && (
                          <p className="mt-1 text-xs text-[#A3B1C2]">
                            <strong className="text-[#F5F8FC]">Parts:</strong>{" "}
                            {q.required_parts}
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#A3B1C2]/10 pt-3">
                          <span className="text-base font-bold text-[#B7FF2A]">
                            Quoted: {formatPHP(q.estimated_amount)}
                          </span>
                          {q.approval_status === "pending" && (
                            <div className="flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                onClick={() =>
                                  respondToQuote(q.id, selected.id, "approved")
                                }
                              >
                                Approve Quote
                              </Button>
                              <Button
                                size="sm"
                                variant="cyan"
                                onClick={() =>
                                  respondToQuote(
                                    q.id,
                                    selected.id,
                                    "clarification_requested"
                                  )
                                }
                              >
                                Ask Question
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() =>
                                  respondToQuote(q.id, selected.id, "declined")
                                }
                              >
                                Decline
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Payment Summary & Actions */}
                <div className="rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        <CreditCard className="h-4 w-4 text-[#B7FF2A]" />
                        Payment Summary
                      </p>
                      <p className="mt-1 text-xs text-[#A3B1C2]">
                        Paid: {formatPHP(fin.netCollected)} • Pending GCash:{" "}
                        {formatPHP(fin.pendingGcash)} • Remaining:{" "}
                        <strong className="text-[#F5F8FC]">
                          {formatPHP(fin.outstandingBalance)}
                        </strong>
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {fin.outstandingBalance > 0 && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setGcashAmount(String(fin.outstandingBalance));
                            setGcashOpen(true);
                          }}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Submit GCash Payment
                        </Button>
                      )}
                      {selected.repair_status === "completed" && (
                        <Button
                          size="sm"
                          variant="cyan"
                          onClick={() => setReviewOpen(true)}
                        >
                          <Star className="h-3.5 w-3.5" />
                          Rate Repair
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </Modal>
      )}

      {/* GCash Submission Modal */}
      <Modal
        open={gcashOpen}
        onClose={() => setGcashOpen(false)}
        title="Submit Manual GCash Transfer Proof"
        description="Transfer via your GCash app and upload your receipt screenshot. Never share your MPIN or OTP."
      >
        <div className="mb-4 rounded-xl border border-[#24C8F5]/30 bg-[#0B1723] p-3.5 text-xs">
          <p className="font-semibold text-[#24C8F5]">MicroFix GCash Account</p>
          <p className="mt-1 text-[#F5F8FC]">
            {settings?.gcash_account_name ?? "MICROFIX REPAIR SERVICES"} •{" "}
            <strong>{settings?.gcash_account_number ?? "0917-824-5590"}</strong>
          </p>
          <p className="mt-1 text-[#A3B1C2]">
            {settings?.gcash_instructions ??
              "Send via GCash Express Send and upload your receipt below. Payments are verified manually by an administrator."}
          </p>
        </div>

        <form onSubmit={submitGcashPayment} className="space-y-4">
          <div>
            <Label htmlFor="gcashAmount">Amount Transferred (PHP)</Label>
            <Input
              id="gcashAmount"
              type="number"
              step="0.01"
              required
              value={gcashAmount}
              onChange={(e) => setGcashAmount(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="gcashRef">GCash Transaction Reference Number</Label>
            <Input
              id="gcashRef"
              placeholder="e.g. 9012345678901"
              required
              value={gcashRef}
              onChange={(e) => setGcashRef(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="gcashFile">Receipt Screenshot (JPG/PNG/PDF, max 5MB)</Label>
            <Input
              id="gcashFile"
              type="file"
              accept="image/*,.pdf"
              required
              onChange={(e) => setGcashFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setGcashOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={uploading}>
              {uploading ? "Submitting..." : "Submit for Verification"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Review Modal */}
      <Modal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Rate Your MicroFix Repair"
        description="Share your feedback to help us improve our service quality."
      >
        <form onSubmit={submitReview} className="space-y-4">
          <div>
            <Label>Rating (1 to 5 Stars)</Label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className={`rounded-lg border px-3 py-2 text-sm font-bold ${
                    rating >= n
                      ? "border-[#B7FF2A] bg-[#B7FF2A]/15 text-[#B7FF2A]"
                      : "border-[#A3B1C2]/20 bg-[#0B1723] text-[#A3B1C2]"
                  }`}
                >
                  ★ {n}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label htmlFor="reviewComment">Review Comment</Label>
            <Textarea
              id="reviewComment"
              placeholder="How was your technician and device repair experience?"
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setReviewOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Submit Review</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
