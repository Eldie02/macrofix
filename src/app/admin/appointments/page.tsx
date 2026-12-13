"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Archive,
  CheckCircle2,
  ClipboardCheck,
  Download,
  History,
  MapPin,
  Search,
  ShieldCheck,
  UserPlus,
  AlertTriangle,
} from "lucide-react";
import { LocationPicker } from "@/components/maps/location-picker";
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
  PaymentRecord,
  Profile,
  RepairStatusHistory,
} from "@/types/database";

type AdminAppointmentRow = Appointment & {
  customer?: { full_name: string; phone: string | null };
  device?: { brand: string; model: string };
  staff_assignments?: {
    id: string;
    is_active: boolean;
    technician_id: string;
    technician?: { full_name: string };
  }[];
  payments?: PaymentRecord[];
  repair_status_history?: RepairStatusHistory[];
};

function getClosureRecord(a: AdminAppointmentRow): RepairStatusHistory | undefined {
  return a.repair_status_history?.find((h) => h.new_status === "closed_done");
}

function isArchivedAppointment(a: AdminAppointmentRow): boolean {
  return (
    Boolean(getClosureRecord(a)) ||
    a.appointment_status === "rejected" ||
    a.appointment_status === "cancelled"
  );
}

export default function AdminAppointmentsPage() {
  const [appointments, setAppointments] = React.useState<AdminAppointmentRow[]>([]);
  const [technicians, setTechnicians] = React.useState<Profile[]>([]);
  const [viewTab, setViewTab] = React.useState<"active" | "history">("active");
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [typeFilter, setTypeFilter] = React.useState("all");

  // Dispatch modal
  const [selected, setSelected] = React.useState<AdminAppointmentRow | null>(null);
  const [selectedTechId, setSelectedTechId] = React.useState("");

  // Mark Done & Archive modal
  const [closeTarget, setCloseTarget] = React.useState<AdminAppointmentRow | null>(null);
  const [handoverNote, setHandoverNote] = React.useState(
    "Device inspected, released to customer, and covered by 90-day MicroFix parts warranty."
  );
  const [closing, setClosing] = React.useState(false);

  // History Timeline modal
  const [historyDetail, setHistoryDetail] = React.useState<AdminAppointmentRow | null>(null);

  const load = React.useCallback(async () => {
    const supabase = createClient();
    const [{ data: appts }, { data: techs }] = await Promise.all([
      supabase
        .from("appointments")
        .select(
          "*, customer:profiles!appointments_customer_id_fkey(full_name, phone), device:devices(brand, model), staff_assignments(id, is_active, technician_id, technician:profiles!staff_assignments_technician_id_fkey(full_name)), payments(*, refunds:payment_refunds(*)), repair_status_history(*)"
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("profiles")
        .select("*")
        .eq("role", "staff")
        .eq("is_active", true)
        .order("full_name"),
    ]);
    setAppointments((appts ?? []) as AdminAppointmentRow[]);
    setTechnicians((techs ?? []) as Profile[]);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  async function updateAppointmentStatus(
    id: string,
    status: "approved" | "rejected" | "cancelled"
  ) {
    const reason =
      status === "rejected"
        ? window.prompt("Enter rejection reason:") ?? "Unable to accommodate schedule"
        : null;

    const supabase = createClient();
    const { error } = await supabase
      .from("appointments")
      .update({
        appointment_status: status,
        ...(reason ? { rejection_reason: reason } : {}),
      })
      .eq("id", id);

    if (error) toast.error(error.message);
    else {
      toast.success(`Appointment ${status}`);
      load();
    }
  }

  async function assignTechnician(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !selectedTechId) return;
    if (selected.appointment_status === "pending") {
      toast.error("Approve the appointment before assigning a technician.");
      return;
    }

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const prevActive = selected.staff_assignments?.find((s) => s.is_active);
    if (prevActive) {
      await supabase
        .from("staff_assignments")
        .update({ is_active: false, assignment_status: "reassigned" })
        .eq("id", prevActive.id);
    }

    const { error } = await supabase.from("staff_assignments").insert({
      appointment_id: selected.id,
      technician_id: selectedTechId,
      assigned_by: user.id,
      assignment_status: "assigned",
      is_active: true,
    });

    if (error) {
      toast.error(error.message);
      return;
    }

    await supabase
      .from("appointments")
      .update({ appointment_status: "assigned" })
      .eq("id", selected.id);

    await supabase.from("notifications").insert([
      {
        recipient_id: selectedTechId,
        title: `New Job Assigned (${selected.reference_number})`,
        message: `You have been assigned to ${selected.device?.brand} ${selected.device?.model} on ${selected.preferred_date} (${selected.preferred_time_slot}).`,
        type: "dispatch",
        appointment_id: selected.id,
      },
      {
        recipient_id: selected.customer_id,
        title: `Technician Assigned (${selected.reference_number})`,
        message: "A certified MicroFix technician has been dispatched to your appointment.",
        type: "dispatch",
        appointment_id: selected.id,
      },
    ]);

    toast.success("Technician assigned and notified");
    setSelected(null);
    setSelectedTechId("");
    load();
  }

  async function confirmMarkDone(e: React.FormEvent) {
    e.preventDefault();
    if (!closeTarget) return;

    setClosing(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const nowIso = new Date().toISOString();

      // Ensure completed_at timestamp is set on the appointment
      if (!closeTarget.completed_at) {
        await supabase
          .from("appointments")
          .update({ completed_at: nowIso })
          .eq("id", closeTarget.id);
      }

      // Record official admin closeout in repair_status_history
      const { error: histErr } = await supabase
        .from("repair_status_history")
        .insert({
          appointment_id: closeTarget.id,
          previous_status: closeTarget.repair_status,
          new_status: "closed_done",
          updated_by: user.id,
          notes:
            handoverNote.trim() ||
            "Marked done and archived to Appointment History by Administrator.",
        });

      if (histErr) {
        toast.error(histErr.message);
        return;
      }

      // Log to immutable audit_logs
      await supabase.rpc("write_audit_log", {
        p_action: "MARK_APPOINTMENT_DONE_ARCHIVED",
        p_entity_type: "appointments",
        p_entity_id: closeTarget.id,
        p_new_values: {
          reference_number: closeTarget.reference_number,
          handover_note: handoverNote.trim(),
          closed_at: nowIso,
        },
      });

      // Notify customer
      await supabase.from("notifications").insert({
        recipient_id: closeTarget.customer_id,
        title: `Repair Closed & Archived (${closeTarget.reference_number})`,
        message: `Your repair for ${closeTarget.device?.brand} ${closeTarget.device?.model} has been officially marked Done by MicroFix Admin. Thank you for trusting MicroFix!`,
        type: "completed",
        appointment_id: closeTarget.id,
      });

      toast.success(
        `${closeTarget.reference_number} marked Done and moved to Appointment History!`
      );
      setCloseTarget(null);
      setViewTab("history");
      load();
    } finally {
      setClosing(false);
    }
  }

  const activeList = appointments.filter((a) => !isArchivedAppointment(a));
  const historyList = appointments.filter((a) => isArchivedAppointment(a));
  const baseList = viewTab === "active" ? activeList : historyList;

  const filtered = baseList.filter((a) => {
    const q = search.toLowerCase().trim();
    const matchQ =
      !q ||
      a.reference_number.toLowerCase().includes(q) ||
      (a.customer?.full_name ?? "").toLowerCase().includes(q) ||
      `${a.device?.brand ?? ""} ${a.device?.model ?? ""}`.toLowerCase().includes(q);
    const matchStatus =
      statusFilter === "all" ||
      a.appointment_status === statusFilter ||
      a.repair_status === statusFilter;
    const matchType = typeFilter === "all" || a.service_type === typeFilter;
    return matchQ && matchStatus && matchType;
  });

  function exportHistoryCSV() {
    const headers = [
      "Reference",
      "Customer",
      "Device",
      "Service Mode",
      "Schedule",
      "Final Total (PHP)",
      "Payment Status",
      "Closed / Archived At",
      "Handover Notes",
    ];
    const rows = historyList.map((a) => {
      const fin = computeAppointmentFinancials(
        a.final_total ?? a.estimated_total,
        a.payments ?? []
      );
      const closure = getClosureRecord(a);
      return [
        a.reference_number,
        a.customer?.full_name ?? "",
        `${a.device?.brand ?? ""} ${a.device?.model ?? ""}`,
        a.service_type,
        `${a.preferred_date} ${a.preferred_time_slot}`,
        fin.chargeTotal.toFixed(2),
        fin.status,
        closure ? formatManilaDate(closure.created_at, true) : formatManilaDate(a.updated_at, true),
        closure?.notes ?? a.rejection_reason ?? "",
      ];
    });
    const csv = [
      headers.join(","),
      ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `microfix-appointment-history-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Appointment History exported to CSV");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold">
            Appointment Management &amp; Technician Dispatch
          </h1>
          <p className="text-sm text-[#A3B1C2]">
            Approve bookings, dispatch conflict-free technicians, and formally close completed repairs into Appointment History.
          </p>
        </div>
        {viewTab === "history" && historyList.length > 0 && (
          <Button variant="secondary" size="sm" onClick={exportHistoryCSV}>
            <Download className="h-4 w-4 text-[#B7FF2A]" />
            Export History CSV
          </Button>
        )}
      </div>

      {/* Active Queue vs Appointment History Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#A3B1C2]/15 pb-3">
        <Button
          size="sm"
          variant={viewTab === "active" ? "primary" : "secondary"}
          onClick={() => {
            setViewTab("active");
            setStatusFilter("all");
          }}
        >
          <ClipboardCheck className="h-4 w-4" />
          Active Queue ({activeList.length})
        </Button>
        <Button
          size="sm"
          variant={viewTab === "history" ? "primary" : "secondary"}
          onClick={() => {
            setViewTab("history");
            setStatusFilter("all");
          }}
        >
          <History className="h-4 w-4" />
          Appointment History ({historyList.length})
        </Button>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A3B1C2]" />
          <Input
            placeholder="Search reference, customer, or device..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          className="md:w-48"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Statuses</option>
          {viewTab === "active" ? (
            <>
              <option value="pending">Pending Approval</option>
              <option value="approved">Approved (Ready to Assign)</option>
              <option value="assigned">Assigned</option>
              <option value="accepted">Accepted</option>
              <option value="completed">Ready for Final Closeout</option>
            </>
          ) : (
            <>
              <option value="completed">Done &amp; Archived</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </>
          )}
        </Select>
        <Select
          className="md:w-44"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
        >
          <option value="all">All Modes</option>
          <option value="walk_in">Walk-In</option>
          <option value="home_service">Home Service</option>
        </Select>
      </div>

      {/* Appointment Cards */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={viewTab === "active" ? <ClipboardCheck className="h-6 w-6" /> : <History className="h-6 w-6" />}
          title={
            viewTab === "active"
              ? "No active appointments in queue"
              : "No archived appointments yet"
          }
          description={
            viewTab === "active"
              ? "New customer bookings will appear here for approval and technician dispatch."
              : "Completed appointments marked Done by an administrator will appear here."
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((a) => {
            const activeTech = a.staff_assignments?.find((s) => s.is_active)?.technician;
            const fin = computeAppointmentFinancials(
              a.final_total ?? a.estimated_total,
              a.payments ?? []
            );
            const closure = getClosureRecord(a);
            const readyForCloseout =
              viewTab === "active" && a.repair_status === "completed";

            return (
              <Card
                key={a.id}
                className={`p-5 ${
                  readyForCloseout ? "border-[#B7FF2A]/45 bg-[#101F2D]" : ""
                }`}
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#24C8F5]">
                        {a.reference_number}
                      </span>
                      {closure ? (
                        <Badge variant="lime">
                          <CheckCircle2 className="h-3 w-3" />
                          Done &amp; Archived
                        </Badge>
                      ) : (
                        <Badge variant={statusBadgeVariant(a.appointment_status)}>
                          {formatStatusLabel(a.appointment_status)}
                        </Badge>
                      )}
                      <Badge variant={statusBadgeVariant(a.repair_status)}>
                        Repair: {formatStatusLabel(a.repair_status)}
                      </Badge>
                      <Badge variant={statusBadgeVariant(fin.status)}>
                        Pay: {formatStatusLabel(fin.status)}
                      </Badge>
                      <Badge variant="default" className="capitalize">
                        {a.service_type.replace("_", " ")}
                      </Badge>
                      {readyForCloseout && (
                        <Badge variant="lime">Ready for Admin Closeout</Badge>
                      )}
                    </div>

                    <p className="text-sm font-semibold">
                      {a.customer?.full_name} — {a.device?.brand} {a.device?.model}
                    </p>
                    <p className="text-xs text-[#A3B1C2]">
                      {formatManilaDate(a.preferred_date)} ({a.preferred_time_slot}) • Total:{" "}
                      <strong className="text-[#B7FF2A]">
                        {formatPHP(fin.chargeTotal)}
                      </strong>{" "}
                      • Paid: {formatPHP(fin.netCollected)}
                      {activeTech ? ` • Tech: ${activeTech.full_name}` : " • Unassigned"}
                    </p>
                    {closure && (
                      <p className="text-xs text-[#24C8F5]">
                        Closed on {formatManilaDate(closure.created_at, true)}
                        {closure.notes ? ` — "${closure.notes}"` : ""}
                      </p>
                    )}
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap gap-2">
                    {viewTab === "active" ? (
                      <>
                        {a.appointment_status === "pending" && (
                          <>
                            <Button
                              size="sm"
                              variant="cyan"
                              onClick={() => updateAppointmentStatus(a.id, "approved")}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => updateAppointmentStatus(a.id, "rejected")}
                            >
                              Reject
                            </Button>
                          </>
                        )}

                        {readyForCloseout ? (
                          <Button
                            size="sm"
                            onClick={() => setCloseTarget(a)}
                          >
                            <Archive className="h-3.5 w-3.5" />
                            Mark Done &amp; Archive
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            disabled={
                              a.appointment_status === "pending" ||
                              a.appointment_status === "rejected" ||
                              a.appointment_status === "cancelled"
                            }
                            title={
                              a.appointment_status === "pending"
                                ? "Approve this appointment first before assigning a technician"
                                : undefined
                            }
                            onClick={() => {
                              if (
                                a.appointment_status === "pending" ||
                                a.appointment_status === "rejected" ||
                                a.appointment_status === "cancelled"
                              ) {
                                toast.error(
                                  "Approve the appointment before assigning a technician."
                                );
                                return;
                              }
                              setSelected(a);
                              setSelectedTechId(
                                a.staff_assignments?.find((s) => s.is_active)
                                  ?.technician_id ?? ""
                              );
                            }}
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            {a.appointment_status === "pending"
                              ? "Approve First"
                              : activeTech
                                ? "Reassign / Map"
                                : "Assign Tech"}
                          </Button>
                        )}
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setHistoryDetail(a)}
                      >
                        View Closure Record
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Dispatch Modal */}
      {selected && (
        <Modal
          open={Boolean(selected)}
          onClose={() => setSelected(null)}
          title={`Dispatch Technician — ${selected.reference_number}`}
          description={`${selected.preferred_date} • ${selected.preferred_time_slot}`}
          className="max-w-2xl"
        >
          <div className="space-y-5">
            {selected.service_type === "home_service" &&
              selected.latitude != null &&
              selected.longitude != null && (
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-[#24C8F5]">
                    <MapPin className="h-3.5 w-3.5" />
                    Home-Service Location Pin
                  </p>
                  <LocationPicker
                    readOnly
                    height="200px"
                    value={{
                      latitude: selected.latitude,
                      longitude: selected.longitude,
                      formatted_address: selected.service_address ?? "",
                    }}
                  />
                </div>
              )}

            <form onSubmit={assignTechnician} className="space-y-4">
              <div>
                <Label htmlFor="techSelect">Select Available Technician</Label>
                <Select
                  id="techSelect"
                  required
                  value={selectedTechId}
                  onChange={(e) => setSelectedTechId(e.target.value)}
                >
                  <option value="">-- Choose Technician --</option>
                  {technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} {t.specialization ? `(${t.specialization})` : ""}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-xs text-[#A3B1C2]">
                  PostgreSQL trigger automatically prevents double-booking a technician in the same date and time slot.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setSelected(null)}>
                  Cancel
                </Button>
                <Button type="submit">Confirm Dispatch</Button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {/* Final Closeout Verification Modal (Mark Done & Archive) */}
      {closeTarget && (
        <Modal
          open={Boolean(closeTarget)}
          onClose={() => setCloseTarget(null)}
          title={`Final Closeout — ${closeTarget.reference_number}`}
          description="Verify repair completion and payment settlement before archiving to Appointment History."
        >
          {(() => {
            const fin = computeAppointmentFinancials(
              closeTarget.final_total ?? closeTarget.estimated_total,
              closeTarget.payments ?? []
            );
            return (
              <form onSubmit={confirmMarkDone} className="space-y-4">
                <div className="space-y-2 rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#A3B1C2]">Repair Status</span>
                    <Badge variant="lime">Technician Completed ✓</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#A3B1C2]">Final Charge</span>
                    <span className="font-bold text-[#F5F8FC]">
                      {formatPHP(fin.chargeTotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#A3B1C2]">Verified Paid</span>
                    <span className="font-bold text-[#B7FF2A]">
                      {formatPHP(fin.netCollected)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#A3B1C2]/10 pt-2">
                    <span className="text-[#A3B1C2]">Remaining Balance</span>
                    <span
                      className={`font-bold ${
                        fin.outstandingBalance === 0
                          ? "text-[#B7FF2A]"
                          : "text-amber-300"
                      }`}
                    >
                      {formatPHP(fin.outstandingBalance)}
                    </span>
                  </div>
                </div>

                {fin.outstandingBalance > 0 && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      There is still an outstanding balance of{" "}
                      <strong>{formatPHP(fin.outstandingBalance)}</strong> (Pending GCash:{" "}
                      {formatPHP(fin.pendingGcash)}). Verify payment in Payments &amp; GCash first, or proceed if closing with approved balance terms.
                    </span>
                  </div>
                )}

                <div>
                  <Label htmlFor="handoverNote">Admin Handover &amp; Warranty Note</Label>
                  <Textarea
                    id="handoverNote"
                    rows={3}
                    value={handoverNote}
                    onChange={(e) => setHandoverNote(e.target.value)}
                  />
                </div>

                <div className="flex items-center gap-2 rounded-lg bg-[#0B1723] p-2.5 text-xs text-[#A3B1C2]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#24C8F5]" />
                  <span>
                    Archiving records an immutable entry in <code>repair_status_history</code> &amp; <code>audit_logs</code> and notifies the customer.
                  </span>
                </div>

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setCloseTarget(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={closing}>
                    <Archive className="h-4 w-4" />
                    {closing ? "Archiving..." : "Confirm Mark Done & Archive"}
                  </Button>
                </div>
              </form>
            );
          })()}
        </Modal>
      )}

      {/* History Detail & Audit Timeline Modal */}
      {historyDetail && (
        <Modal
          open={Boolean(historyDetail)}
          onClose={() => setHistoryDetail(null)}
          title={`Archived Record — ${historyDetail.reference_number}`}
          description={`${historyDetail.device?.brand} ${historyDetail.device?.model} • ${historyDetail.customer?.full_name}`}
          className="max-w-2xl"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] p-4 text-xs">
              <div>
                <p className="text-[#A3B1C2]">Scheduled</p>
                <p className="mt-0.5 font-semibold text-[#F5F8FC]">
                  {formatManilaDate(historyDetail.preferred_date)} ({historyDetail.preferred_time_slot})
                </p>
              </div>
              <div>
                <p className="text-[#A3B1C2]">Final Total</p>
                <p className="mt-0.5 font-bold text-[#B7FF2A]">
                  {formatPHP(historyDetail.final_total ?? historyDetail.estimated_total)}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#A3B1C2]">
                Complete Audit &amp; Repair Timeline
              </p>
              <div className="space-y-2">
                {[...(historyDetail.repair_status_history ?? [])]
                  .sort(
                    (x, y) =>
                      new Date(x.created_at).getTime() -
                      new Date(y.created_at).getTime()
                  )
                  .map((h) => (
                    <div
                      key={h.id}
                      className="rounded-xl border border-[#A3B1C2]/10 bg-[#0B1723] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <Badge
                          variant={
                            h.new_status === "closed_done" ? "lime" : "cyan"
                          }
                        >
                          {h.new_status === "closed_done"
                            ? "Done & Archived (Admin)"
                            : formatStatusLabel(h.new_status)}
                        </Badge>
                        <span className="text-[#A3B1C2]">
                          {formatManilaDate(h.created_at, true)}
                        </span>
                      </div>
                      {h.notes && (
                        <p className="mt-1.5 text-[#F5F8FC]/90">{h.notes}</p>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
