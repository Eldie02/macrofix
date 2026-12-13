import { CreditCard } from "lucide-react";
import { Badge, statusBadgeVariant } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/modal";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatManilaDate, formatPHP, formatStatusLabel } from "@/lib/utils/format";

export default async function CustomerPaymentsPage() {
  const profile = await requireRole(["customer"]);
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("payments")
    .select("*, appointment:appointments!inner(reference_number, customer_id)")
    .eq("appointment.customer_id", profile.id)
    .order("created_at", { ascending: false });

  const payments = (data ?? []) as {
    id: string;
    method: string;
    amount: number;
    status: string;
    transaction_reference: string | null;
    rejection_reason: string | null;
    created_at: string;
    appointment: { reference_number: string };
  }[];

  const totalVerified = payments
    .filter((p) => p.status === "completed")
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const pendingGcash = payments
    .filter((p) => p.status === "pending_verification")
    .reduce((sum, p) => sum + Number(p.amount), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Payment History</h1>
        <p className="text-sm text-[#A3B1C2]">
          View all Cash and GCash transactions, partial payments, and administrator verification statuses.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wider text-[#A3B1C2]">
            Total Verified Payments
          </p>
          <p className="mt-2 text-2xl font-bold text-[#B7FF2A]">
            {formatPHP(totalVerified)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wider text-[#A3B1C2]">
            Pending GCash Verification
          </p>
          <p className="mt-2 text-2xl font-bold text-amber-300">
            {formatPHP(pendingGcash)}
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Transaction Ledger</CardTitle>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="h-6 w-6" />}
              title="No payment transactions yet"
              description="Submit GCash payment proofs or pay Cash from your appointment details page."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-[#A3B1C2]/15 text-xs uppercase text-[#A3B1C2]">
                  <tr>
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Appointment</th>
                    <th className="py-3 pr-4">Method</th>
                    <th className="py-3 pr-4">Reference</th>
                    <th className="py-3 pr-4">Amount</th>
                    <th className="py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#A3B1C2]/10">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4 text-xs text-[#A3B1C2]">
                        {formatManilaDate(p.created_at, true)}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#24C8F5]">
                        {p.appointment.reference_number}
                      </td>
                      <td className="py-3 pr-4 uppercase">{p.method}</td>
                      <td className="py-3 pr-4 font-mono text-xs">
                        {p.transaction_reference ?? "Cash Receipt"}
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[#F5F8FC]">
                        {formatPHP(p.amount)}
                      </td>
                      <td className="py-3">
                        <Badge variant={statusBadgeVariant(p.status)}>
                          {formatStatusLabel(p.status)}
                        </Badge>
                        {p.rejection_reason && (
                          <p className="mt-1 text-[11px] text-red-300">
                            {p.rejection_reason}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
