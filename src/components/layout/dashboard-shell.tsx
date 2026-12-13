"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BarChart3,
  Bell,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  ScrollText,
  Settings,
  Smartphone,
  UserCircle,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";
import { formatManilaDate } from "@/lib/utils/format";
import type { NotificationItem, Profile } from "@/types/database";

export type NavIconName =
  | "dashboard"
  | "book"
  | "appointments"
  | "devices"
  | "payments"
  | "profile"
  | "jobs"
  | "history"
  | "dispatch"
  | "users"
  | "services"
  | "finance"
  | "audit"
  | "settings";

const ICON_MAP: Record<NavIconName, LucideIcon> = {
  dashboard: LayoutDashboard,
  book: PlusCircle,
  appointments: CalendarCheck,
  devices: Smartphone,
  payments: CreditCard,
  profile: UserCircle,
  jobs: ClipboardList,
  history: CheckCircle2,
  dispatch: CalendarClock,
  users: Users,
  services: Wrench,
  finance: BarChart3,
  audit: ScrollText,
  settings: Settings,
};

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconName;
}

interface DashboardShellProps {
  profile: Profile;
  navItems: NavItem[];
  roleLabel: string;
  children: React.ReactNode;
}

export function DashboardShell({
  profile,
  navItems,
  roleLabel,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<NotificationItem[]>([]);

  React.useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();

    async function loadNotifs() {
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("recipient_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(12);
      if (data) setNotifications(data as NotificationItem[]);
    }

    loadNotifs();

    const channel = supabase
      .channel(`notif-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${profile.id}`,
        },
        (payload) => {
          const item = payload.new as NotificationItem;
          setNotifications((prev) => [item, ...prev].slice(0, 12));
          toast.info(item.title, { description: item.message });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile.id]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  async function markAllRead() {
    if (!isSupabaseConfigured() || unreadCount === 0) return;
    const supabase = createClient();
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("recipient_id", profile.id)
      .eq("is_read", false);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }

  async function handleSignOut() {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    toast.success("Signed out");
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-[#050D15] text-[#F5F8FC]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#A3B1C2]/15 bg-[#0B1723] lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-[#A3B1C2]/15 px-5">
          <BrandLogo href={`/${profile.role}`} />
        </div>

        <div className="px-4 pt-4">
          <div className="rounded-xl border border-[#A3B1C2]/15 bg-[#101F2D] p-3">
            <div className="flex items-center justify-between">
              <span className="truncate text-sm font-semibold text-[#F5F8FC]">
                {profile.full_name}
              </span>
              <Badge variant={profile.role === "admin" ? "lime" : profile.role === "staff" ? "cyan" : "default"}>
                {roleLabel}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#A3B1C2]">{profile.email}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const Icon = ICON_MAP[item.icon];
            const active =
              pathname === item.href ||
              (item.href !== `/${profile.role}` && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#B7FF2A]/15 text-[#B7FF2A] border border-[#B7FF2A]/30"
                    : "text-[#A3B1C2] hover:bg-[#101F2D] hover:text-[#F5F8FC]"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#A3B1C2]/15 p-3">
          <Button
            variant="ghost"
            className="w-full justify-start text-[#A3B1C2] hover:text-red-300"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-[#A3B1C2]/15 bg-[#0B1723]">
            <div className="flex h-16 items-center justify-between border-b border-[#A3B1C2]/15 px-5">
              <BrandLogo href={`/${profile.role}`} />
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-[#A3B1C2] hover:bg-[#101F2D]"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {navItems.map((item) => {
                const Icon = ICON_MAP[item.icon];
                const active =
                  pathname === item.href ||
                  (item.href !== `/${profile.role}` && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium",
                      active
                        ? "bg-[#B7FF2A]/15 text-[#B7FF2A]"
                        : "text-[#A3B1C2] hover:bg-[#101F2D] hover:text-[#F5F8FC]"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-[#A3B1C2]/15 p-3">
              <Button variant="ghost" className="w-full justify-start" onClick={handleSignOut}>
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#A3B1C2]/15 bg-[#050D15]/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-[#A3B1C2] hover:bg-[#101F2D] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-[#F5F8FC] sm:text-base">
              MicroFix {roleLabel} Workspace
            </span>
          </div>

          <div className="relative flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                if (!notifOpen) markAllRead();
              }}
              className="relative rounded-lg border border-[#A3B1C2]/20 bg-[#101F2D] p-2 text-[#A3B1C2] hover:text-[#F5F8FC]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B7FF2A] px-1 text-[10px] font-bold text-[#050D15]">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 z-40 w-80 max-w-[90vw] rounded-2xl border border-[#A3B1C2]/20 bg-[#101F2D] p-3 shadow-2xl">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#A3B1C2]">
                    Notifications
                  </span>
                  <button
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-[#24C8F5]"
                  >
                    Close
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#A3B1C2]">
                    No notifications yet.
                  </p>
                ) : (
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-xl border border-[#A3B1C2]/10 bg-[#0B1723] p-2.5"
                      >
                        <p className="text-xs font-semibold text-[#F5F8FC]">{n.title}</p>
                        <p className="mt-0.5 text-xs text-[#A3B1C2]">{n.message}</p>
                        <p className="mt-1 text-[10px] text-[#A3B1C2]/70">
                          {formatManilaDate(n.created_at, true)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
