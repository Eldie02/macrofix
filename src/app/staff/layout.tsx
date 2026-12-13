import { CheckCircle2, ClipboardList, LayoutDashboard } from "lucide-react";
import { DashboardShell, type NavItem } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/session";

const STAFF_NAV: NavItem[] = [
  { label: "Dashboard", href: "/staff", icon: LayoutDashboard },
  { label: "Assigned Jobs", href: "/staff/jobs", icon: ClipboardList },
  { label: "Completed History", href: "/staff/history", icon: CheckCircle2 },
];

export default async function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole(["staff"]);

  return (
    <DashboardShell profile={profile} navItems={STAFF_NAV} roleLabel="Technician">
      {children}
    </DashboardShell>
  );
}
