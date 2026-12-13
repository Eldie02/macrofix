"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { formatManilaDate } from "@/lib/utils/format";
import type { AuditLog } from "@/types/database";

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = React.useState<AuditLog[]>([]);
  const [search, setSearch] = React.useState("");
  const [entityFilter, setEntityFilter] = React.useState("all");

  React.useEffect(() => {
    const supabase = createClient();
    supabase
      .from("audit_logs")
      .select("*, actor:profiles(full_name, email, role)")
      .order("created_at", { ascending: false })
      .limit(100)
      .then(({ data }) => {
        setLogs((data ?? []) as AuditLog[]);
      });
  }, []);

  const filtered = logs.filter((l) => {
    const matchEntity = entityFilter === "all" || l.entity_type === entityFilter;
    const q = search.toLowerCase().trim();
    const matchQ =
      !q ||
      l.action.toLowerCase().includes(q) ||
      l.entity_type.toLowerCase().includes(q) ||
      (l.actor?.full_name ?? "").toLowerCase().includes(q);
    return matchEntity && matchQ;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">System Audit Logs</h1>
        <p className="text-sm text-[#A3B1C2]">
          Immutable PostgreSQL activity trail for payments, refunds, staff assignments, quotations, and user provisioning.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A3B1C2]" />
          <Input
            placeholder="Filter by action, table, or actor..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          className="sm:w-52"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
        >
          <option value="all">All Entities</option>
          <option value="payments">Payments</option>
          <option value="payment_refunds">Payment Refunds</option>
          <option value="staff_assignments">Staff Assignments</option>
          <option value="repair_quotes">Repair Quotes</option>
          <option value="profiles">Profiles</option>
        </Select>
      </div>

      <Card className="overflow-x-auto p-5">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-[#A3B1C2]/15 text-xs uppercase text-[#A3B1C2]">
            <tr>
              <th className="py-3 pr-4">Timestamp</th>
              <th className="py-3 pr-4">Actor</th>
              <th className="py-3 pr-4">Action</th>
              <th className="py-3 pr-4">Entity</th>
              <th className="py-3">Record ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#A3B1C2]/10">
            {filtered.map((log) => (
              <tr key={log.id}>
                <td className="py-3 pr-4 text-xs text-[#A3B1C2]">
                  {formatManilaDate(log.created_at, true)}
                </td>
                <td className="py-3 pr-4 text-xs">
                  <span className="font-semibold text-[#F5F8FC]">
                    {log.actor?.full_name ?? "System / Trigger"}
                  </span>
                </td>
                <td className="py-3 pr-4">
                  <Badge variant="cyan">{log.action}</Badge>
                </td>
                <td className="py-3 pr-4 font-mono text-xs text-[#B7FF2A]">
                  {log.entity_type}
                </td>
                <td className="py-3 font-mono text-xs text-[#A3B1C2]">
                  {log.entity_id ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
