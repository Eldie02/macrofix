import { DashboardShell, type NavItem } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/session";

const ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/admin", icon: "dashboard" },
  { label: "Appointments & Dispatch", href: "/admin/appointments", icon: "dispatch" },
  { label: "Users & Technicians", href: "/admin/users", icon: "users" },
  { label: "Repair Services", href: "/admin/services", icon: "services" },
  { label: "Payments & GCash", href: "/admin/payments", icon: "payments" },
  { label: "Financial Analytics", href: "/admin/finance", icon: "finance" },
  { label: "Audit Logs", href: "/admin/audit-logs", icon: "audit" },
  { label: "System Settings", href: "/admin/settings", icon: "settings" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole(["admin"]);

  return (
    <DashboardShell profile={profile} navItems={ADMIN_NAV} roleLabel="Admin">
      {children}
    </DashboardShell>
  );
}
