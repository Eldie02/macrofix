import { CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/modal";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatManilaDate, formatPHP } from "@/lib/utils/format";

export default async function StaffHistoryPage() {
  const profile = await requireRole(["staff"]);
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("staff_assignments")
    .select(
      "id, completed_at, appointment:appointments(reference_number, final_total, estimated_total, service_type, device:devices(brand, model), customer:profiles!appointments_customer_id_fkey(full_name))"
    )
    .eq("technician_id", profile.id)
    .eq("assignment_status", "completed")
    .order("completed_at", { ascending: false });

  const history = (data ?? []) as unknown as {
    id: string;
    completed_at: string | null;
    appointment: {
      reference_number: string;
      final_total: number | null;
      estimated_total: number;
      service_type: string;
      device?: { brand: string; model: string };
      customer?: { full_name: string };
    };
  }[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Completed Repair History</h1>
        <p className="text-sm text-[#A3B1C2]">
          Archive of all repairs you have completed at MicroFix.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Completed Jobs ({history.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-6 w-6" />}
              title="No completed repairs yet"
              description="Completed jobs will automatically appear in your performance history."
            />
          ) : (
            <div className="space-y-3">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#24C8F5]">
                        {item.appointment.reference_number}
                      </span>
                      <Badge variant="lime">Completed</Badge>
                    </div>
                    <p className="mt-1 text-sm font-semibold">
                      {item.appointment.device?.brand} {item.appointment.device?.model} —{" "}
                      {item.appointment.customer?.full_name}
                    </p>
                    <p className="text-xs text-[#A3B1C2]">
                      Completed: {formatManilaDate(item.completed_at, true)}
                    </p>
                  </div>
                  <p className="text-base font-bold text-[#B7FF2A]">
                    {formatPHP(
                      item.appointment.final_total ?? item.appointment.estimated_total
                    )}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
