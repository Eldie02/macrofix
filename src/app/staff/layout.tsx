import { DashboardShell, type NavItem } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/session";

const STAFF_NAV: NavItem[] = [
  { label: "Dashboard", href: "/staff", icon: "dashboard" },
  { label: "Assigned Jobs", href: "/staff/jobs", icon: "jobs" },
  { label: "Completed History", href: "/staff/history", icon: "history" },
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
