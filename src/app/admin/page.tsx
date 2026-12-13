import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldAlert,
  TrendingUp,
  Users,
  Wrench,
} from "lucide-react";
import {
  AdminOverviewCharts,
  type DailyRevenuePoint,
} from "@/components/charts/admin-overview-charts";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatManilaDate, formatPHP, formatStatusLabel } from "@/lib/utils/format";

export default async function AdminDashboardPage() {
  await requireRole(["admin"]);
  const supabase = await createServerSupabaseClient();

  const [
    { data: summary },
    { data: recentAppointments },
    { data: pendingPayments },
    { data: dailyRevenueRows },
    { data: allAppointments },
  ] = await Promise.all([
    supabase.from("v_admin_dashboard_summary").select("*").single(),
    supabase
      .from("appointments")
      .select(
        "id, reference_number, service_type, preferred_date, appointment_status, repair_status, estimated_total, customer:profiles!appointments_customer_id_fkey(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(6),
    supabase
      .from("payments")
      .select(
        "id, amount, transaction_reference, created_at, appointment:appointments(reference_number)"
      )
      .eq("method", "gcash")
      .eq("status", "pending_verification")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("v_daily_revenue_manila")
      .select("report_date, cash_revenue, gcash_revenue, gross_revenue")
      .order("report_date", { ascending: true })
      .limit(14),
    supabase
      .from("appointments")
      .select("service_type, appointment_status, repair_status"),
  ]);

  const gross = Number(summary?.gross_collected_revenue ?? 0);
  const refunds = Number(summary?.completed_refunds ?? 0);
  const netRevenue = Math.max(0, gross - refunds);

  const revenueData: DailyRevenuePoint[] = (dailyRevenueRows ?? []).map(
    (r: Record<string, unknown>) => ({
      date: String(r.report_date),
      cash: Number(r.cash_revenue ?? 0),
      gcash: Number(r.gcash_revenue ?? 0),
      total: Number(r.gross_revenue ?? 0),
    })
  );

  const appts = (allAppointments ?? []) as {
    service_type: string;
    appointment_status: string;
    repair_status: string;
  }[];

  const modeData = [
    {
      name: "Walk-In",
      value: appts.filter((a) => a.service_type === "walk_in").length,
    },
    {
      name: "Home Service",
      value: appts.filter((a) => a.service_type === "home_service").length,
    },
  ];

  const pipelineData = [
    {
      stage: "Pending Approval",
      count: appts.filter((a) => a.appointment_status === "pending").length,
    },
    {
      stage: "Active / In Repair",
      count: appts.filter(
        (a) =>
          !["pending", "rejected", "cancelled"].includes(a.appointment_status) &&
          a.repair_status !== "completed"
      ).length,
    },
    {
      stage: "Completed",
      count: appts.filter((a) => a.repair_status === "completed").length,
    },
    {
      stage: "Rejected / Cancelled",
      count: appts.filter((a) =>
        ["rejected", "cancelled"].includes(a.appointment_status)
      ).length,
    },
  ];

  const kpis = [
    { label: "Total Customers", value: String(summary?.total_customers ?? 0), icon: Users, color: "text-[#F5F8FC]" },
    { label: "Active Technicians", value: String(summary?.active_technicians ?? 0), icon: Wrench, color: "text-[#24C8F5]" },
    { label: "Pending Bookings", value: String(summary?.pending_appointments ?? 0), icon: Clock, color: "text-amber-300" },
    { label: "Active Repairs", value: String(summary?.active_repairs ?? 0), icon: CalendarClock, color: "text-[#24C8F5]" },
    { label: "Completed Repairs", value: String(summary?.completed_repairs ?? 0), icon: CheckCircle2, color: "text-[#B7FF2A]" },
    { label: "Net Collected Revenue", value: formatPHP(netRevenue), icon: TrendingUp, color: "text-[#B7FF2A]" },
    { label: "Pending GCash Verify", value: formatPHP(summary?.pending_gcash_total ?? 0), icon: ShieldAlert, color: "text-amber-300" },
    { label: "Outstanding Balances", value: formatPHP(summary?.total_outstanding_balance ?? 0), icon: CreditCard, color: "text-red-300" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Administrator Command Center</h1>
          <p className="mt-1 text-sm text-[#A3B1C2]">
            Live operational metrics, revenue graphs, technician dispatch, and GCash verification.
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="secondary" size="sm">
            <Link href="/admin/finance">Full Financial Reports</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/admin/appointments">Dispatch Queue</Link>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-[#A3B1C2]">
                {kpi.label}
              </span>
              <kpi.icon className={`h-4 w-4 ${kpi.color}`} />
            </div>
            <p className={`mt-2 text-2xl font-bold ${kpi.color}`}>{kpi.value}</p>
          </Card>
        ))}
      </div>

      {/* Live Recharts Graphs */}
      <AdminOverviewCharts
        revenueData={revenueData}
        pipelineData={pipelineData}
        modeData={modeData}
      />

      {/* Latest Bookings & Pending GCash */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Latest Appointments</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/appointments">
                Manage All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {(recentAppointments ?? []).length === 0 ? (
              <p className="text-sm text-[#A3B1C2]">No appointments recorded yet.</p>
            ) : (
              (recentAppointments ?? []).map((a: Record<string, unknown>) => {
                const cust = a.customer as { full_name?: string } | null;
                return (
                  <div
                    key={String(a.id)}
                    className="flex items-center justify-between rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] p-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#24C8F5]">
                          {String(a.reference_number)}
                        </span>
                        <Badge variant={statusBadgeVariant(String(a.appointment_status))}>
                          {formatStatusLabel(String(a.appointment_status))}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#A3B1C2]">
                        {cust?.full_name ?? "Customer"} • {formatManilaDate(String(a.preferred_date))}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-[#B7FF2A]">
                      {formatPHP(Number(a.estimated_total))}
                    </span>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Pending GCash Verifications</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/payments">
                Review Queue <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {(pendingPayments ?? []).length === 0 ? (
              <p className="text-sm text-[#A3B1C2]">
                All GCash submissions have been verified.
              </p>
            ) : (
              (pendingPayments ?? []).map((p: Record<string, unknown>) => {
                const appt = p.appointment as { reference_number?: string } | null;
                return (
                  <div
                    key={String(p.id)}
                    className="flex items-center justify-between rounded-xl border border-amber-500/25 bg-[#0B1723] p-3.5"
                  >
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#F5F8FC]">
                        Ref: {String(p.transaction_reference)}
                      </p>
                      <p className="text-xs text-[#A3B1C2]">
                        Appt: {appt?.reference_number ?? "—"} •{" "}
                        {formatManilaDate(String(p.created_at), true)}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-amber-300">
                      {formatPHP(Number(p.amount))}
                    </span>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
