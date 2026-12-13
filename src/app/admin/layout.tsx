import {
  BarChart3,
  CalendarClock,
  CreditCard,
  LayoutDashboard,
  ScrollText,
  Settings,
  Users,
  Wrench,
} from "lucide-react";
import { DashboardShell, type NavItem } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/session";

const ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Appointments & Dispatch", href: "/admin/appointments", icon: CalendarClock },
  { label: "Users & Technicians", href: "/admin/users", icon: Users },
  { label: "Repair Services", href: "/admin/services", icon: Wrench },
  { label: "Payments & GCash", href: "/admin/payments", icon: CreditCard },
  { label: "Financial Analytics", href: "/admin/finance", icon: BarChart3 },
  { label: "Audit Logs", href: "/admin/audit-logs", icon: ScrollText },
  { label: "System Settings", href: "/admin/settings", icon: Settings },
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
