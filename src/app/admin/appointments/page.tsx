"use client";

import * as React from "react";
import { toast } from "sonner";
import { MapPin, Search, UserPlus } from "lucide-react";
import { LocationPicker } from "@/components/maps/location-picker";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { createClient } from "@/lib/supabase/client";
import { formatManilaDate, formatPHP, formatStatusLabel } from "@/lib/utils/format";
import type { Appointment, Profile } from "@/types/database";

type AdminAppointmentRow = Appointment & {
  customer?: { full_name: string; phone: string | null };
  device?: { brand: string; model: string };
  staff_assignments?: {
    id: string;
    is_active: boolean;
    technician_id: string;
    technician?: { full_name: string };
  }[];
};

export default function AdminAppointmentsPage() {
  const [appointments, setAppointments] = React.useState<AdminAppointmentRow[]>([]);
  const [technicians, setTechnicians] = React.useState<Profile[]>([]);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [typeFilter, setTypeFilter] = React.useState("all");
  const [selected, setSelected] = React.useState<AdminAppointmentRow | null>(null);
  const [selectedTechId, setSelectedTechId] = React.useState("");

  const load = React.useCallback(async () => {
    const supabase = createClient();
    const [{ data: appts }, { data: techs }] = await Promise.all([
      supabase
        .from("appointments")
        .select(
          "*, customer:profiles!appointments_customer_id_fkey(full_name, phone), device:devices(brand, model), staff_assignments(id, is_active, technician_id, technician:profiles!staff_assignments_technician_id_fkey(full_name))"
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
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    // Deactivate any previous active assignment (preserves history!)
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

  const filtered = appointments.filter((a) => {
    const q = search.toLowerCase().trim();
    const matchQ =
      !q ||
      a.reference_number.toLowerCase().includes(q) ||
      (a.customer?.full_name ?? "").toLowerCase().includes(q) ||
      `${a.device?.brand ?? ""} ${a.device?.model ?? ""}`.toLowerCase().includes(q);
    const matchStatus =
      statusFilter === "all" || a.appointment_status === statusFilter;
    const matchType = typeFilter === "all" || a.service_type === typeFilter;
    return matchQ && matchStatus && matchType;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Appointment Management &amp; Technician Dispatch</h1>
        <p className="text-sm text-[#A3B1C2]">
          Approve bookings, dispatch conflict-free technicians, and inspect home-service pins.
        </p>
      </div>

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
          className="md:w-44"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="assigned">Assigned</option>
          <option value="accepted">Accepted</option>
          <option value="rejected">Rejected</option>
          <option value="cancelled">Cancelled</option>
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

      <div className="space-y-3">
        {filtered.map((a) => {
          const activeTech = a.staff_assignments?.find((s) => s.is_active)?.technician;
          return (
            <Card key={a.id} className="p-5">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#24C8F5]">
                      {a.reference_number}
                    </span>
                    <Badge variant={statusBadgeVariant(a.appointment_status)}>
                      {formatStatusLabel(a.appointment_status)}
                    </Badge>
                    <Badge variant={statusBadgeVariant(a.repair_status)}>
                      {formatStatusLabel(a.repair_status)}
                    </Badge>
                    <Badge variant="default" className="capitalize">
                      {a.service_type.replace("_", " ")}
                    </Badge>
                  </div>
                  <p className="text-sm font-semibold">
                    {a.customer?.full_name} — {a.device?.brand} {a.device?.model}
                  </p>
                  <p className="text-xs text-[#A3B1C2]">
                    {formatManilaDate(a.preferred_date)} ({a.preferred_time_slot}) • Est:{" "}
                    <strong className="text-[#B7FF2A]">
                      {formatPHP(a.final_total ?? a.estimated_total)}
                    </strong>
                    {activeTech ? ` • Assigned: ${activeTech.full_name}` : " • Unassigned"}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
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
                        toast.error("Approve the appointment before assigning a technician.");
                        return;
                      }
                      setSelected(a);
                      setSelectedTechId(
                        a.staff_assignments?.find((s) => s.is_active)?.technician_id ?? ""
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
                </div>
              </div>
            </Card>
          );
        })}
      </div>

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
    </div>
  );
}
