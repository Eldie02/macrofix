import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  CreditCard,
  PlusCircle,
  Smartphone,
  Wrench,
} from "lucide-react";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/modal";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { computeAppointmentFinancials } from "@/lib/utils/finance";
import { formatManilaDate, formatPHP, formatStatusLabel } from "@/lib/utils/format";
import type { Appointment, PaymentRecord } from "@/types/database";

export default async function CustomerDashboardPage() {
  const profile = await requireRole(["customer"]);
  const supabase = await createServerSupabaseClient();

  const [{ data: appointmentsData }, { count: deviceCount }] = await Promise.all([
    supabase
      .from("appointments")
      .select(
        "*, device:devices(brand, model), payments(*, refunds:payment_refunds(*)), repair_quotes(approval_status)"
      )
      .eq("customer_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("devices")
      .select("id", { count: "exact", head: true })
      .eq("customer_id", profile.id),
  ]);

  const appointments = (appointmentsData ?? []) as (Appointment & {
    payments: PaymentRecord[];
    repair_quotes: { approval_status: string }[];
  })[];

  const activeRepairs = appointments.filter(
    (a) =>
      a.appointment_status !== "cancelled" &&
      a.appointment_status !== "rejected" &&
      a.repair_status !== "completed"
  ).length;

  const pendingQuotes = appointments.filter((a) =>
    a.repair_quotes?.some((q) => q.approval_status === "pending")
  ).length;

  const totalOutstanding = appointments.reduce((sum, a) => {
    if (a.appointment_status === "cancelled" || a.appointment_status === "rejected") {
      return sum;
    }
    const fin = computeAppointmentFinancials(
      a.final_total ?? a.estimated_total,
      a.payments ?? []
    );
    return sum + fin.outstandingBalance;
  }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Welcome, {profile.full_name}
          </h1>
          <p className="mt-1 text-sm text-[#A3B1C2]">
            Track your device repairs, approve quotations, and manage payments in real time.
          </p>
        </div>
        <Button asChild>
          <Link href="/customer/book">
            <PlusCircle className="h-4 w-4" />
            Book a Repair
          </Link>
        </Button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Active Repairs", value: String(activeRepairs), icon: Wrench, accent: "text-[#24C8F5]" },
          { label: "Pending Quotes", value: String(pendingQuotes), icon: Clock, accent: "text-amber-300" },
          { label: "Registered Devices", value: String(deviceCount ?? 0), icon: Smartphone, accent: "text-[#B7FF2A]" },
          { label: "Outstanding Balance", value: formatPHP(totalOutstanding), icon: CreditCard, accent: "text-[#F5F8FC]" },
        ].map((stat) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-[#A3B1C2]">
                {stat.label}
              </span>
              <stat.icon className={`h-4 w-4 ${stat.accent}`} />
            </div>
            <p className={`mt-2 text-2xl font-bold ${stat.accent}`}>{stat.value}</p>
          </Card>
        ))}
      </div>

      {/* Recent Appointments */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recent Appointments</CardTitle>
          <Button asChild variant="ghost" size="sm">
            <Link href="/customer/appointments">
              View All
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {appointments.length === 0 ? (
            <EmptyState
              icon={<CalendarCheck className="h-6 w-6" />}
              title="No repair appointments yet"
              description="Register your smartphone or tablet and book your first Walk-In or Home Service appointment."
              action={
                <Button asChild>
                  <Link href="/customer/book">Book Your First Repair</Link>
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {appointments.slice(0, 6).map((appt) => (
                <Link
                  key={appt.id}
                  href={`/customer/appointments?selected=${appt.id}`}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] p-4 transition-colors hover:border-[#24C8F5]/40 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#24C8F5]">
                        {appt.reference_number}
                      </span>
                      <Badge variant={statusBadgeVariant(appt.appointment_status)}>
                        {formatStatusLabel(appt.appointment_status)}
                      </Badge>
                      <Badge variant={statusBadgeVariant(appt.repair_status)}>
                        {formatStatusLabel(appt.repair_status)}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-[#F5F8FC]">
                      {appt.device?.brand} {appt.device?.model} •{" "}
                      <span className="capitalize text-[#A3B1C2]">
                        {appt.service_type.replace("_", " ")}
                      </span>
                    </p>
                    <p className="text-xs text-[#A3B1C2]">
                      {formatManilaDate(appt.preferred_date)} • {appt.preferred_time_slot}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-[#A3B1C2]">
                      {appt.final_total != null ? "Final Cost" : "Estimated"}
                    </p>
                    <p className="text-base font-bold text-[#B7FF2A]">
                      {formatPHP(appt.final_total ?? appt.estimated_total)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
