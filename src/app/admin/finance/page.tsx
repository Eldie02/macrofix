"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { computeAppointmentFinancials } from "@/lib/utils/finance";
import { formatManilaDate, formatPHP } from "@/lib/utils/format";
import type { Appointment, PaymentRecord, PaymentRefund } from "@/types/database";

type DatePreset = "today" | "week" | "month" | "year" | "custom";

type FinPayment = PaymentRecord & {
  appointment?: { reference_number: string; service_type: string };
  refunds: PaymentRefund[];
};

const COLORS = ["#B7FF2A", "#24C8F5", "#F59E0B", "#A78BFA"];

function getManilaDateKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export default function AdminFinancePage() {
  const [preset, setPreset] = React.useState<DatePreset>("month");
  const [fromDate, setFromDate] = React.useState("");
  const [toDate, setToDate] = React.useState("");
  const [payments, setPayments] = React.useState<FinPayment[]>([]);
  const [appointments, setAppointments] = React.useState<
    (Appointment & { payments: PaymentRecord[] })[]
  >([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    async function load() {
      const supabase = createClient();
      const [{ data: payData }, { data: apptData }] = await Promise.all([
        supabase
          .from("payments")
          .select(
            "*, appointment:appointments(reference_number, service_type), refunds:payment_refunds(*)"
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("appointments")
          .select("*, payments(*, refunds:payment_refunds(*))"),
      ]);
      setPayments((payData ?? []) as FinPayment[]);
      setAppointments(
        (apptData ?? []) as (Appointment & { payments: PaymentRecord[] })[]
      );
      setLoading(false);
    }
    load();
  }, []);

  const rangeBounds = React.useMemo(() => {
    const todayKey = getManilaDateKey(new Date().toISOString());
    const today = new Date(`${todayKey}T00:00:00+08:00`);
    if (preset === "today") return { start: todayKey, end: todayKey };
    if (preset === "week") {
      const d = new Date(today);
      d.setDate(d.getDate() - 6);
      return { start: getManilaDateKey(d.toISOString()), end: todayKey };
    }
    if (preset === "month") {
      return { start: `${todayKey.slice(0, 7)}-01`, end: todayKey };
    }
    if (preset === "year") {
      return { start: `${todayKey.slice(0, 4)}-01-01`, end: todayKey };
    }
    return { start: fromDate || "2020-01-01", end: toDate || todayKey };
  }, [preset, fromDate, toDate]);

  const filteredPayments = React.useMemo(() => {
    return payments.filter((p) => {
      const key = getManilaDateKey(p.created_at);
      return key >= rangeBounds.start && key <= rangeBounds.end;
    });
  }, [payments, rangeBounds]);

  const metrics = React.useMemo(() => {
    const verified = filteredPayments.filter((p) => p.status === "completed");
    const grossCollected = verified.reduce((s, p) => s + Number(p.amount), 0);
    const cashRevenue = verified
      .filter((p) => p.method === "cash")
      .reduce((s, p) => s + Number(p.amount), 0);
    const gcashRevenue = verified
      .filter((p) => p.method === "gcash")
      .reduce((s, p) => s + Number(p.amount), 0);
    const pendingGcash = filteredPayments
      .filter((p) => p.method === "gcash" && p.status === "pending_verification")
      .reduce((s, p) => s + Number(p.amount), 0);
    const completedRefunds = filteredPayments
      .flatMap((p) => p.refunds ?? [])
      .filter((r) => r.status === "completed")
      .reduce((s, r) => s + Number(r.amount), 0);
    const netRevenue = Math.max(0, grossCollected - completedRefunds);

    const outstandingBalances = appointments.reduce((sum, a) => {
      if (a.appointment_status === "cancelled" || a.appointment_status === "rejected") {
        return sum;
      }
      const fin = computeAppointmentFinancials(
        a.final_total ?? a.estimated_total,
        a.payments ?? []
      );
      return sum + fin.outstandingBalance;
    }, 0);

    return {
      grossCollected,
      cashRevenue,
      gcashRevenue,
      pendingGcash,
      completedRefunds,
      netRevenue,
      outstandingBalances,
    };
  }, [filteredPayments, appointments]);

  const dailyTrendData = React.useMemo(() => {
    const map = new Map<string, { date: string; cash: number; gcash: number }>();
    filteredPayments
      .filter((p) => p.status === "completed")
      .forEach((p) => {
        const key = getManilaDateKey(p.created_at);
        const cur = map.get(key) ?? { date: key, cash: 0, gcash: 0 };
        if (p.method === "cash") cur.cash += Number(p.amount);
        else cur.gcash += Number(p.amount);
        map.set(key, cur);
      });
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredPayments]);

  const methodPieData = [
    { name: "Cash", value: metrics.cashRevenue },
    { name: "GCash (Verified)", value: metrics.gcashRevenue },
  ];

  const modePieData = React.useMemo(() => {
    const walkIn = appointments.filter((a) => a.service_type === "walk_in").length;
    const home = appointments.filter((a) => a.service_type === "home_service").length;
    return [
      { name: "Walk-In", value: walkIn },
      { name: "Home Service", value: home },
    ];
  }, [appointments]);

  function exportCSV() {
    const headers = [
      "Date (Asia/Manila)",
      "Appointment Ref",
      "Method",
      "Transaction Reference",
      "Amount (PHP)",
      "Status",
    ];
    const rows = filteredPayments.map((p) => [
      formatManilaDate(p.created_at, true),
      p.appointment?.reference_number ?? "",
      p.method.toUpperCase(),
      p.transaction_reference ?? "CASH",
      Number(p.amount).toFixed(2),
      p.status,
    ]);

    const csvLines = [
      `MicroFix Financial Report (${rangeBounds.start} to ${rangeBounds.end})`,
      `Net Revenue,${metrics.netRevenue.toFixed(2)},Gross Collected,${metrics.grossCollected.toFixed(2)},Refunds,${metrics.completedRefunds.toFixed(2)},Outstanding,${metrics.outstandingBalances.toFixed(2)}`,
      "",
      headers.join(","),
      ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")),
    ];

    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `microfix-financial-report-${rangeBounds.start}-to-${rangeBounds.end}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV financial report exported");
  }

  async function exportPDF() {
    const { default: jsPDF } = await import("jspdf");
    const { default: autoTable } = await import("jspdf-autotable");

    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text("MicroFix Smart Device Repair — Financial Report", 14, 18);
    doc.setFontSize(10);
    doc.text(`Report Period: ${rangeBounds.start} to ${rangeBounds.end} (Asia/Manila)`, 14, 26);
    doc.text(`Generated: ${formatManilaDate(new Date(), true)}`, 14, 32);

    autoTable(doc, {
      startY: 38,
      head: [["Metric", "Amount (PHP)"]],
      body: [
        ["Gross Collected Payments", formatPHP(metrics.grossCollected)],
        ["Cash Revenue", formatPHP(metrics.cashRevenue)],
        ["Verified GCash Revenue", formatPHP(metrics.gcashRevenue)],
        ["Completed Refunds", formatPHP(metrics.completedRefunds)],
        ["Net Revenue", formatPHP(metrics.netRevenue)],
        ["Pending GCash Verification", formatPHP(metrics.pendingGcash)],
        ["Total Outstanding Balances", formatPHP(metrics.outstandingBalances)],
      ],
    });

    const finalY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? 100;

    autoTable(doc, {
      startY: finalY + 10,
      head: [["Date", "Appointment", "Method", "Reference", "Amount", "Status"]],
      body: filteredPayments.map((p) => [
        formatManilaDate(p.created_at, true),
        p.appointment?.reference_number ?? "—",
        p.method.toUpperCase(),
        p.transaction_reference ?? "CASH",
        formatPHP(p.amount),
        p.status,
      ]),
    });

    doc.save(`microfix-financial-report-${rangeBounds.start}-to-${rangeBounds.end}.pdf`);
    toast.success("PDF financial report exported");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-bold">Financial Analytics &amp; Revenue Reports</h1>
          <p className="text-sm text-[#A3B1C2]">
            All revenue figures are computed strictly from verified database payments in Asia/Manila timezone.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={exportCSV}>
            <FileSpreadsheet className="h-4 w-4 text-[#B7FF2A]" />
            Export CSV
          </Button>
          <Button size="sm" onClick={exportPDF}>
            <FileText className="h-4 w-4" />
            Export PDF
            <Download className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Date Filter Bar */}
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <Select
          className="sm:w-44"
          value={preset}
          onChange={(e) => setPreset(e.target.value as DatePreset)}
        >
          <option value="today">Today</option>
          <option value="week">Last 7 Days</option>
          <option value="month">This Month</option>
          <option value="year">This Year</option>
          <option value="custom">Custom Range</option>
        </Select>
        {preset === "custom" && (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              className="w-40"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <span className="text-xs text-[#A3B1C2]">to</span>
            <Input
              type="date"
              className="w-40"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
        )}
        <span className="text-xs text-[#A3B1C2] sm:ml-auto">
          Showing: <strong className="text-[#F5F8FC]">{rangeBounds.start}</strong> to{" "}
          <strong className="text-[#F5F8FC]">{rangeBounds.end}</strong>
        </span>
      </Card>

      {/* Financial KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Net Revenue", value: formatPHP(metrics.netRevenue), color: "text-[#B7FF2A]" },
          { label: "Cash Revenue", value: formatPHP(metrics.cashRevenue), color: "text-[#24C8F5]" },
          { label: "Verified GCash Revenue", value: formatPHP(metrics.gcashRevenue), color: "text-[#24C8F5]" },
          { label: "Pending GCash Verify", value: formatPHP(metrics.pendingGcash), color: "text-amber-300" },
          { label: "Gross Collected", value: formatPHP(metrics.grossCollected), color: "text-[#F5F8FC]" },
          { label: "Completed Refunds", value: formatPHP(metrics.completedRefunds), color: "text-violet-300" },
          { label: "Outstanding Balances", value: formatPHP(metrics.outstandingBalances), color: "text-red-300" },
          { label: "Verified Transactions", value: String(filteredPayments.filter((p) => p.status === "completed").length), color: "text-[#F5F8FC]" },
        ].map((card) => (
          <Card key={card.label} className="p-5">
            <p className="text-xs uppercase tracking-wider text-[#A3B1C2]">
              {card.label}
            </p>
            <p className={`mt-2 text-2xl font-bold ${card.color}`}>{card.value}</p>
          </Card>
        ))}
      </div>

      {/* Charts */}
      {!loading && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Daily Verified Revenue Trend (Cash vs GCash)</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              {dailyTrendData.length === 0 ? (
                <p className="flex h-full items-center justify-center text-sm text-[#A3B1C2]">
                  No verified payments in selected date range.
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyTrendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E3448" />
                    <XAxis dataKey="date" stroke="#A3B1C2" fontSize={11} />
                    <YAxis stroke="#A3B1C2" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#101F2D",
                        border: "1px solid rgba(163,177,194,0.2)",
                        borderRadius: "10px",
                      }}
                    />
                    <Legend />
                    <Bar dataKey="cash" name="Cash (PHP)" fill="#B7FF2A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="gcash" name="GCash (PHP)" fill="#24C8F5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Walk-In vs Home Service</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={modePieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={4}
                  >
                    {modePieData.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Payment Method Distribution</CardTitle>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={methodPieData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3448" />
                  <XAxis type="number" stroke="#A3B1C2" fontSize={11} />
                  <YAxis type="category" dataKey="name" stroke="#A3B1C2" fontSize={12} width={130} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#101F2D",
                      border: "1px solid rgba(163,177,194,0.2)",
                      borderRadius: "10px",
                    }}
                  />
                  <Bar dataKey="value" name="Collected (PHP)" fill="#24C8F5" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
