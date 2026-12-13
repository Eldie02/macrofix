"use client";

import * as React from "react";
import { toast } from "sonner";
import { Search, ShieldCheck, UserCheck, UserPlus, UserX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { createClient } from "@/lib/supabase/client";
import { formatManilaDate } from "@/lib/utils/format";
import type { Profile } from "@/types/database";

export default function AdminUsersPage() {
  const [profiles, setProfiles] = React.useState<Profile[]>([]);
  const [tab, setTab] = React.useState<"staff" | "customer">("staff");
  const [search, setSearch] = React.useState("");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  // Create Staff form
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [specialization, setSpecialization] = React.useState("");
  const [password, setPassword] = React.useState("");

  const loadProfiles = React.useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .in("role", ["staff", "customer"])
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else setProfiles((data ?? []) as Profile[]);
  }, []);

  React.useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  async function toggleActive(p: Profile) {
    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ is_active: !p.is_active })
      .eq("id", p.id);
    if (error) toast.error(error.message);
    else {
      toast.success(
        `${p.full_name} ${p.is_active ? "deactivated" : "activated"}`
      );
      loadProfiles();
    }
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          email,
          phone,
          specialization,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to create technician account");
        return;
      }
      toast.success(`Technician account created for ${data.full_name}`);
      setModalOpen(false);
      setFullName("");
      setEmail("");
      setPhone("");
      setSpecialization("");
      setPassword("");
      loadProfiles();
    } finally {
      setSubmitting(false);
    }
  }

  const filtered = profiles.filter((p) => {
    if (p.role !== tab) return false;
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      p.full_name.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q) ||
      (p.phone ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold">Users &amp; Technician Management</h1>
          <p className="text-sm text-[#A3B1C2]">
            Create technician accounts securely via server-side admin provisioning and manage user access.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <UserPlus className="h-4 w-4" />
          Create Technician Account
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          <Button
            variant={tab === "staff" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTab("staff")}
          >
            Technicians ({profiles.filter((p) => p.role === "staff").length})
          </Button>
          <Button
            variant={tab === "customer" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTab("customer")}
          >
            Customers ({profiles.filter((p) => p.role === "customer").length})
          </Button>
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A3B1C2]" />
          <Input
            placeholder="Search name, email, phone..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <Card className="overflow-x-auto p-5">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-[#A3B1C2]/15 text-xs uppercase text-[#A3B1C2]">
            <tr>
              <th className="py-3 pr-4">Name</th>
              <th className="py-3 pr-4">Email &amp; Phone</th>
              {tab === "staff" && <th className="py-3 pr-4">Specialization</th>}
              <th className="py-3 pr-4">Status</th>
              <th className="py-3 pr-4">Joined</th>
              <th className="py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#A3B1C2]/10">
            {filtered.map((p) => (
              <tr key={p.id}>
                <td className="py-3 pr-4 font-semibold">{p.full_name}</td>
                <td className="py-3 pr-4 text-xs text-[#A3B1C2]">
                  <div>{p.email}</div>
                  <div>{p.phone ?? "—"}</div>
                </td>
                {tab === "staff" && (
                  <td className="py-3 pr-4 text-xs text-[#24C8F5]">
                    {p.specialization ?? "General Repair"}
                  </td>
                )}
                <td className="py-3 pr-4">
                  <Badge variant={p.is_active ? "lime" : "danger"}>
                    {p.is_active ? "Active" : "Deactivated"}
                  </Badge>
                </td>
                <td className="py-3 pr-4 text-xs text-[#A3B1C2]">
                  {formatManilaDate(p.created_at)}
                </td>
                <td className="py-3 text-right">
                  <Button
                    size="sm"
                    variant={p.is_active ? "danger" : "cyan"}
                    onClick={() => toggleActive(p)}
                  >
                    {p.is_active ? (
                      <>
                        <UserX className="h-3.5 w-3.5" /> Deactivate
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5" /> Activate
                      </>
                    )}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Provision New Technician Account"
        description="Staff accounts can only be created by administrators via our server-side route."
      >
        <form onSubmit={handleCreateStaff} className="space-y-4">
          <div>
            <Label>Full Name</Label>
            <Input
              required
              placeholder="Engr. Rafael Cruz"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>Work Email</Label>
              <Input
                type="email"
                required
                placeholder="tech@microfix.ph"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <Label>Contact Number</Label>
              <Input
                required
                placeholder="+63 917 555 0102"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label>Specialization</Label>
            <Input
              placeholder="OLED Display & Micro-Soldering"
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
            />
          </div>
          <div>
            <Label>Initial Password (min 8 chars)</Label>
            <Input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-[#0B1723] p-3 text-xs text-[#A3B1C2]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#B7FF2A]" />
            <span>
              Service-role credentials run strictly on the server and are never exposed to the browser.
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating..." : "Create Technician"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
