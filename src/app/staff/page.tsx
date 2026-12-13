import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Wrench,
} from "lucide-react";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/modal";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatManilaDate, formatStatusLabel } from "@/lib/utils/format";

export default async function StaffDashboardPage() {
  const profile = await requireRole(["staff"]);
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("staff_assignments")
    .select(
      "*, appointment:appointments(*, customer:profiles!appointments_customer_id_fkey(full_name, phone), device:devices(brand, model))"
    )
    .eq("technician_id", profile.id)
    .eq("is_active", true)
    .order("assigned_at", { ascending: false });

  const assignments = (data ?? []) as {
    id: string;
    assignment_status: string;
    appointment: {
      id: string;
      reference_number: string;
      service_type: string;
      preferred_date: string;
      preferred_time_slot: string;
      repair_status: string;
      customer?: { full_name: string };
      device?: { brand: string; model: string };
    };
  }[];

  const todayStr = new Date().toISOString().split("T")[0];
  const todaysCount = assignments.filter(
    (a) => a.appointment?.preferred_date === todayStr
  ).length;
  const activeCount = assignments.filter(
    (a) => a.appointment?.repair_status !== "completed"
  ).length;
  const completedCount = assignments.filter(
    (a) => a.appointment?.repair_status === "completed"
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">
            Technician Console — {profile.full_name}
          </h1>
          <p className="mt-1 text-sm text-[#A3B1C2]">
            {profile.specialization ?? "Certified MicroFix Repair Specialist"} • Manage your assigned repair queue.
          </p>
        </div>
        <Button asChild>
          <Link href="/staff/jobs">
            Open Assigned Jobs
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Today's Schedule", value: String(todaysCount), icon: Calendar, color: "text-[#24C8F5]" },
          { label: "Active Assigned Jobs", value: String(activeCount), icon: Wrench, color: "text-amber-300" },
          { label: "Completed Repairs", value: String(completedCount), icon: CheckCircle2, color: "text-[#B7FF2A]" },
        ].map((kpi) => (
          <Card key={kpi.label} className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-[#A3B1C2]">
                {kpi.label}
              </span>
              <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
            </div>
            <p className={`mt-2 text-2xl font-bold ${kpi.color}`}>{kpi.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Active Assignments</CardTitle>
        </CardHeader>
        <CardContent>
          {assignments.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="h-6 w-6" />}
              title="No jobs assigned yet"
              description="When an administrator dispatches a repair appointment to you, it will appear here immediately."
            />
          ) : (
            <div className="space-y-3">
              {assignments.slice(0, 8).map((row) => (
                <Link
                  key={row.id}
                  href="/staff/jobs"
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] p-4 hover:border-[#24C8F5]/40 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#24C8F5]">
                        {row.appointment.reference_number}
                      </span>
                      <Badge variant={statusBadgeVariant(row.assignment_status)}>
                        {formatStatusLabel(row.assignment_status)}
                      </Badge>
                      <Badge variant={statusBadgeVariant(row.appointment.repair_status)}>
                        {formatStatusLabel(row.appointment.repair_status)}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold">
                      {row.appointment.device?.brand} {row.appointment.device?.model} —{" "}
                      {row.appointment.customer?.full_name}
                    </p>
                    <p className="text-xs text-[#A3B1C2]">
                      {formatManilaDate(row.appointment.preferred_date)} •{" "}
                      {row.appointment.preferred_time_slot} •{" "}
                      <span className="capitalize">
                        {row.appointment.service_type.replace("_", " ")}
                      </span>
                    </p>
                  </div>
                  <Button size="sm" variant="secondary">
                    Manage Job
                  </Button>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
