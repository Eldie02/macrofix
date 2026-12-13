"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Banknote,
  Camera,
  CheckCircle2,
  ExternalLink,
  FileText,
  Lock,
  MapPin,
  Wrench,
} from "lucide-react";
import { LocationPicker } from "@/components/maps/location-picker";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { EmptyState, Modal } from "@/components/ui/modal";
import { createClient } from "@/lib/supabase/client";
import { computeAppointmentFinancials } from "@/lib/utils/finance";
import {
  formatManilaDate,
  formatPHP,
  formatStatusLabel,
  getGoogleMapsNavigationUrl,
} from "@/lib/utils/format";
import type {
  Appointment,
  PaymentRecord,
  RepairQuote,
  RepairStatus,
} from "@/types/database";

interface AssignedJobRow {
  id: string;
  assignment_status: "assigned" | "accepted" | "declined" | "reassigned" | "completed";
  appointment: Appointment & {
    customer?: { full_name: string; phone: string | null; email: string };
    repair_quotes: RepairQuote[];
    payments: PaymentRecord[];
  };
}

export default function StaffJobsPage() {
  const [jobs, setJobs] = React.useState<AssignedJobRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [activeJob, setActiveJob] = React.useState<AssignedJobRow | null>(null);

  // Diagnosis & Quote modal
  const [quoteOpen, setQuoteOpen] = React.useState(false);
  const [diagnosis, setDiagnosis] = React.useState("");
  const [problem, setProblem] = React.useState("");
  const [solution, setSolution] = React.useState("");
  const [parts, setParts] = React.useState("");
  const [estAmount, setEstAmount] = React.useState("");
  const [estHours, setEstHours] = React.useState("1.5");

  // Cash collection modal
  const [cashOpen, setCashOpen] = React.useState(false);
  const [cashAmount, setCashAmount] = React.useState("");
  const [cashNotes, setCashNotes] = React.useState("");

  const loadJobs = React.useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from("staff_assignments")
      .select(
        "id, assignment_status, appointment:appointments(*, customer:profiles!appointments_customer_id_fkey(full_name, phone, email), device:devices(*), repair_quotes(*), payments(*, refunds:payment_refunds(*)))"
      )
      .eq("technician_id", user.id)
      .eq("is_active", true)
      .order("assigned_at", { ascending: false });

    if (error) toast.error(error.message);
    else {
      const list = (data ?? []) as unknown as AssignedJobRow[];
      setJobs(list);
      setActiveJob((prev) =>
        prev ? list.find((j) => j.id === prev.id) ?? null : null
      );
    }
    setLoading(false);
  }, []);

  React.useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  async function respondAssignment(job: AssignedJobRow, accept: boolean) {
    const supabase = createClient();
    const reason = accept
      ? null
      : window.prompt("Provide reason for declining this assignment:") ?? "Schedule unavailable";

    const { error } = await supabase
      .from("staff_assignments")
      .update({
        assignment_status: accept ? "accepted" : "declined",
        decline_reason: reason,
        is_active: accept,
        accepted_at: accept ? new Date().toISOString() : null,
      })
      .eq("id", job.id);

    if (error) {
      toast.error(error.message);
      return;
    }

    if (accept) {
      await supabase
        .from("appointments")
        .update({ appointment_status: "accepted" })
        .eq("id", job.appointment.id);
    }

    toast.success(accept ? "Assignment accepted" : "Assignment declined");
    loadJobs();
  }

  async function updateRepairStatus(job: AssignedJobRow, nextStatus: RepairStatus) {
    const hasApprovedQuote = job.appointment.repair_quotes?.some(
      (q) => q.approval_status === "approved"
    );

    if ((nextStatus === "repairing" || nextStatus === "completed") && !hasApprovedQuote) {
      toast.error(
        "Policy Rule: Customer must approve a repair quotation before chargeable repair or completion."
      );
      return;
    }

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const approvedQuote = [...(job.appointment.repair_quotes ?? [])]
      .filter((q) => q.approval_status === "approved")
      .sort((a, b) => b.version - a.version)[0];

    const updates: Record<string, unknown> = {
      repair_status: nextStatus,
    };

    if (nextStatus === "completed") {
      updates.completed_at = new Date().toISOString();
      if (approvedQuote) {
        updates.final_total = approvedQuote.estimated_amount;
      }
    }

    const { error } = await supabase
      .from("appointments")
      .update(updates)
      .eq("id", job.appointment.id);

    if (error) {
      toast.error(error.message);
      return;
    }

    await supabase.from("repair_status_history").insert({
      appointment_id: job.appointment.id,
      previous_status: job.appointment.repair_status,
      new_status: nextStatus,
      updated_by: user.id,
      notes: `Technician updated status to ${formatStatusLabel(nextStatus)}`,
    });

    await supabase.from("notifications").insert({
      recipient_id: job.appointment.customer_id,
      title: `Repair Update (${job.appointment.reference_number})`,
      message: `Your device repair status is now: ${formatStatusLabel(nextStatus)}.`,
      type: "repair_progress",
      appointment_id: job.appointment.id,
    });

    if (nextStatus === "completed") {
      await supabase
        .from("staff_assignments")
        .update({
          assignment_status: "completed",
          completed_at: new Date().toISOString(),
        })
        .eq("id", job.id);
    }

    toast.success(`Status updated to ${formatStatusLabel(nextStatus)}`);
    loadJobs();
  }

  async function submitQuote(e: React.FormEvent) {
    e.preventDefault();
    if (!activeJob) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const nextVersion =
      (activeJob.appointment.repair_quotes?.reduce(
        (max, q) => Math.max(max, q.version),
        0
      ) ?? 0) + 1;

    const { error } = await supabase.from("repair_quotes").insert({
      appointment_id: activeJob.appointment.id,
      technician_id: user.id,
      version: nextVersion,
      diagnosis: diagnosis.trim(),
      identified_problem: problem.trim(),
      recommended_solution: solution.trim(),
      required_parts: parts.trim() || null,
      estimated_amount: Number(estAmount),
      estimated_completion_hours: Number(estHours) || 1.5,
      approval_status: "pending",
    });

    if (error) {
      toast.error(error.message);
      return;
    }

    await supabase
      .from("appointments")
      .update({ repair_status: "awaiting_customer_approval" })
      .eq("id", activeJob.appointment.id);

    await supabase.from("notifications").insert({
      recipient_id: activeJob.appointment.customer_id,
      title: `Quotation Ready (${activeJob.appointment.reference_number})`,
      message: `Your technician submitted Quotation v${nextVersion} for ${formatPHP(Number(estAmount))}. Please review and approve to begin repair.`,
      type: "quote",
      appointment_id: activeJob.appointment.id,
    });

    toast.success(`Quotation v${nextVersion} sent to customer for approval`);
    setQuoteOpen(false);
    setDiagnosis("");
    setProblem("");
    setSolution("");
    setParts("");
    setEstAmount("");
    loadJobs();
  }

  async function uploadEvidence(
    job: AssignedJobRow,
    kind: "before_photo_path" | "after_photo_path",
    file: File
  ) {
    const supabase = createClient();
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${job.appointment.id}/${kind}-${Date.now()}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from("repair-evidence")
      .upload(path, file);

    if (upErr) {
      toast.error(upErr.message);
      return;
    }

    const { error } = await supabase
      .from("appointments")
      .update({ [kind]: path })
      .eq("id", job.appointment.id);

    if (error) toast.error(error.message);
    else {
      toast.success(
        kind === "before_photo_path"
          ? "Before-repair photo uploaded"
          : "After-repair photo uploaded"
      );
      loadJobs();
    }
  }

  async function recordCashCollection(e: React.FormEvent) {
    e.preventDefault();
    if (!activeJob) return;
    const amt = Number(cashAmount);
    if (!amt || amt <= 0) {
      toast.error("Enter a valid cash amount.");
      return;
    }

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase.from("payments").insert({
      appointment_id: activeJob.appointment.id,
      recorded_by: user.id,
      method: "cash",
      amount: amt,
      status: "completed",
      notes: cashNotes.trim() || "Cash collected by assigned technician",
    });

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success(`Recorded ${formatPHP(amt)} cash payment`);
    setCashOpen(false);
    setCashAmount("");
    setCashNotes("");
    loadJobs();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Assigned Repair Jobs</h1>
        <p className="text-sm text-[#A3B1C2]">
          You can only view and operate on appointments actively assigned to you.
        </p>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-[#101F2D]" />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={<Wrench className="h-6 w-6" />}
          title="No active job assignments"
          description="Check back once an administrator assigns you a walk-in or home-service repair."
        />
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => {
            const appt = job.appointment;
            const fin = computeAppointmentFinancials(
              appt.final_total ?? appt.estimated_total,
              appt.payments ?? []
            );

            return (
              <Card key={job.id} className="p-5">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#24C8F5]">
                        {appt.reference_number}
                      </span>
                      <Badge variant={statusBadgeVariant(job.assignment_status)}>
                        Assignment: {formatStatusLabel(job.assignment_status)}
                      </Badge>
                      <Badge variant={statusBadgeVariant(appt.repair_status)}>
                        Repair: {formatStatusLabel(appt.repair_status)}
                      </Badge>
                      <Badge variant="default" className="capitalize">
                        {appt.service_type.replace("_", " ")}
                      </Badge>
                    </div>
                    <h3 className="text-base font-semibold">
                      {appt.device?.brand} {appt.device?.model} —{" "}
                      <span className="text-[#A3B1C2]">
                        {appt.customer?.full_name} ({appt.customer?.phone ?? "No phone"})
                      </span>
                    </h3>
                    <p className="text-xs text-[#A3B1C2]">
                      {formatManilaDate(appt.preferred_date)} • {appt.preferred_time_slot} •{" "}
                      Balance: <strong className="text-[#B7FF2A]">{formatPHP(fin.outstandingBalance)}</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {job.assignment_status === "assigned" && (
                      <>
                        <Button size="sm" onClick={() => respondAssignment(job, true)}>
                          Accept Job
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => respondAssignment(job, false)}
                        >
                          Decline
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={job.assignment_status === "assigned"}
                      title={
                        job.assignment_status === "assigned"
                          ? "Accept this job assignment first before opening the workspace"
                          : undefined
                      }
                      onClick={() => {
                        if (job.assignment_status === "assigned") {
                          toast.error("Please accept this assignment first to unlock the workspace.");
                          return;
                        }
                        setActiveJob(job);
                      }}
                    >
                      {job.assignment_status === "assigned" ? (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          Accept First
                        </>
                      ) : (
                        "Open Workspace"
                      )}
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Job Operations Workspace Modal */}
      {activeJob && (
        <Modal
          open={Boolean(activeJob)}
          onClose={() => setActiveJob(null)}
          title={`Job Workspace — ${activeJob.appointment.reference_number}`}
          description={`${activeJob.appointment.device?.brand} ${activeJob.appointment.device?.model} • Customer: ${activeJob.appointment.customer?.full_name}`}
          className="max-w-3xl"
        >
          <div className="space-y-6">
            {/* Issue Description */}
            <div className="rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] p-4">
              <p className="text-xs uppercase text-[#A3B1C2]">Reported Issue</p>
              <p className="mt-1 text-sm text-[#F5F8FC]">
                {activeJob.appointment.issue_description}
              </p>
            </div>

            {/* Home Service Map & Navigation */}
            {activeJob.appointment.service_type === "home_service" &&
              activeJob.appointment.latitude != null &&
              activeJob.appointment.longitude != null && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <MapPin className="h-4 w-4 text-[#B7FF2A]" />
                      Authorized Home-Service Location
                    </p>
                    <a
                      href={getGoogleMapsNavigationUrl(
                        activeJob.appointment.latitude,
                        activeJob.appointment.longitude
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#24C8F5] hover:underline"
                    >
                      Start Google Maps Navigation
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                  {activeJob.appointment.location_instructions && (
                    <p className="text-xs text-amber-200">
                      Landmarks: {activeJob.appointment.location_instructions}
                    </p>
                  )}
                  <LocationPicker
                    readOnly
                    height="220px"
                    value={{
                      latitude: activeJob.appointment.latitude,
                      longitude: activeJob.appointment.longitude,
                      formatted_address: activeJob.appointment.service_address ?? "",
                    }}
                  />
                </div>
              )}

            {/* Status Progression Buttons */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-[#A3B1C2]">
                Update Repair Milestone
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    "on_the_way",
                    "arrived",
                    "diagnosing",
                    "repairing",
                    "completed",
                  ] as RepairStatus[]
                ).map((st) => (
                  <Button
                    key={st}
                    size="sm"
                    variant={
                      activeJob.appointment.repair_status === st ? "primary" : "secondary"
                    }
                    onClick={() => updateRepairStatus(activeJob, st)}
                  >
                    {formatStatusLabel(st)}
                  </Button>
                ))}
              </div>
            </div>

            {/* Diagnosis/Quote, Evidence, and Cash Collection Actions */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Button variant="cyan" onClick={() => setQuoteOpen(true)}>
                <FileText className="h-4 w-4" />
                Submit Diagnosis &amp; Quotation
              </Button>
              <Button variant="primary" onClick={() => setCashOpen(true)}>
                <Banknote className="h-4 w-4" />
                Record Cash Received
              </Button>
            </div>

            {/* Evidence Uploads */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] p-4 sm:grid-cols-2">
              <div>
                <Label>Before-Repair Photo</Label>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadEvidence(activeJob, "before_photo_path", f);
                  }}
                />
                {activeJob.appointment.before_photo_path && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#B7FF2A]">
                    <Camera className="h-3.5 w-3.5" /> Uploaded
                  </p>
                )}
              </div>
              <div>
                <Label>After-Repair Photo</Label>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadEvidence(activeJob, "after_photo_path", f);
                  }}
                />
                {activeJob.appointment.after_photo_path && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#B7FF2A]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Uploaded
                  </p>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Diagnosis & Quotation Modal */}
      <Modal
        open={quoteOpen}
        onClose={() => setQuoteOpen(false)}
        title="Submit Device Diagnosis & Quotation"
        description="Customer must approve this quotation before chargeable repair begins."
      >
        <form onSubmit={submitQuote} className="space-y-4">
          <div>
            <Label>Technical Diagnosis</Label>
            <Textarea
              required
              placeholder="Detailed inspection findings..."
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
            />
          </div>
          <div>
            <Label>Identified Problem</Label>
            <Input
              required
              placeholder="e.g. Shattered OLED digitizer & degraded 68% battery"
              value={problem}
              onChange={(e) => setProblem(e.target.value)}
            />
          </div>
          <div>
            <Label>Recommended Solution</Label>
            <Input
              required
              placeholder="e.g. Replace OLED assembly + install OEM 0-cycle battery"
              value={solution}
              onChange={(e) => setSolution(e.target.value)}
            />
          </div>
          <div>
            <Label>Required Replacement Parts</Label>
            <Input
              placeholder="e.g. iPhone 14 Pro OLED Display, Waterproof Seal"
              value={parts}
              onChange={(e) => setParts(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Quoted Amount (PHP)</Label>
              <Input
                type="number"
                step="0.01"
                required
                value={estAmount}
                onChange={(e) => setEstAmount(e.target.value)}
              />
            </div>
            <div>
              <Label>Est. Completion (Hours)</Label>
              <Input
                type="number"
                step="0.5"
                value={estHours}
                onChange={(e) => setEstHours(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setQuoteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Send Quotation</Button>
          </div>
        </form>
      </Modal>

      {/* Record Cash Modal */}
      <Modal
        open={cashOpen}
        onClose={() => setCashOpen(false)}
        title="Record Cash Payment Received"
        description="Only record physical cash actually received. GCash verification and refunds are strictly Administrator-only."
      >
        <form onSubmit={recordCashCollection} className="space-y-4">
          <div>
            <Label>Cash Amount Received (PHP)</Label>
            <Input
              type="number"
              step="0.01"
              required
              value={cashAmount}
              onChange={(e) => setCashAmount(e.target.value)}
            />
          </div>
          <div>
            <Label>Collection Notes</Label>
            <Input
              placeholder="e.g. Full cash payment collected at home service"
              value={cashNotes}
              onChange={(e) => setCashNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCashOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Record Cash Payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
