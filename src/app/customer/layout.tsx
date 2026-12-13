import { DashboardShell, type NavItem } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/session";

const CUSTOMER_NAV: NavItem[] = [
  { label: "Dashboard", href: "/customer", icon: "dashboard" },
  { label: "Book a Repair", href: "/customer/book", icon: "book" },
  { label: "My Appointments", href: "/customer/appointments", icon: "appointments" },
  { label: "My Devices", href: "/customer/devices", icon: "devices" },
  { label: "Payments", href: "/customer/payments", icon: "payments" },
  { label: "Profile & Addresses", href: "/customer/profile", icon: "profile" },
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
