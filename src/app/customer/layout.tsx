import {
  CalendarCheck,
  CreditCard,
  LayoutDashboard,
  PlusCircle,
  Smartphone,
  UserCircle,
} from "lucide-react";
import { DashboardShell, type NavItem } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/session";

const CUSTOMER_NAV: NavItem[] = [
  { label: "Dashboard", href: "/customer", icon: LayoutDashboard },
  { label: "Book a Repair", href: "/customer/book", icon: PlusCircle },
  { label: "My Appointments", href: "/customer/appointments", icon: CalendarCheck },
  { label: "My Devices", href: "/customer/devices", icon: Smartphone },
  { label: "Payments", href: "/customer/payments", icon: CreditCard },
  { label: "Profile & Addresses", href: "/customer/profile", icon: UserCircle },
];

export default async function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole(["customer"]);

  return (
    <DashboardShell profile={profile} navItems={CUSTOMER_NAV} roleLabel="Customer">
      {children}
    </DashboardShell>
  );
}
