"use client";

import * as React from "react";
import { toast } from "sonner";
import { MapPin, Plus, Trash2 } from "lucide-react";
import { LocationPicker, type SelectedLocation } from "@/components/maps/location-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { createClient } from "@/lib/supabase/client";
import type { CustomerAddress, Profile } from "@/types/database";

export default function CustomerProfilePage() {
  const [profile, setProfile] = React.useState<Profile | null>(null);
  const [fullName, setFullName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [addresses, setAddresses] = React.useState<CustomerAddress[]>([]);
  const [addrModal, setAddrModal] = React.useState(false);
  const [addrLabel, setAddrLabel] = React.useState("Home");
  const [addrLandmarks, setAddrLandmarks] = React.useState("");
  const [addrLoc, setAddrLoc] = React.useState<SelectedLocation | null>(null);

  const load = React.useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const [{ data: prof }, { data: addrs }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase
        .from("customer_addresses")
        .select("*")
        .eq("customer_id", user.id)
        .order("created_at", { ascending: false }),
    ]);
    if (prof) {
      const p = prof as Profile;
      setProfile(p);
      setFullName(p.full_name);
      setPhone(p.phone ?? "");
    }
    setAddresses((addrs ?? []) as CustomerAddress[]);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName.trim(), phone: phone.trim() || null })
      .eq("id", profile.id);
    if (error) toast.error(error.message);
    else toast.success("Profile updated");
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) toast.error(error.message);
    else {
      toast.success("Password updated");
      setNewPassword("");
    }
  }

  async function saveAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !addrLoc) {
      toast.error("Pin an address on the map first.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.from("customer_addresses").insert({
      customer_id: profile.id,
      label: addrLabel.trim() || "Home",
      formatted_address: addrLoc.formatted_address,
      latitude: addrLoc.latitude,
      longitude: addrLoc.longitude,
      landmarks: addrLandmarks.trim() || null,
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Address saved");
      setAddrModal(false);
      setAddrLandmarks("");
      setAddrLoc(null);
      load();
    }
  }

  async function deleteAddress(id: string) {
    if (!window.confirm("Remove this saved address?")) return;
    const supabase = createClient();
    const { error } = await supabase.from("customer_addresses").delete().eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("Address removed");
      load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Profile &amp; Saved Addresses</h1>
        <p className="text-sm text-[#A3B1C2]">
          Manage your personal contact information, account security, and Home Service pins.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveProfile} className="space-y-4">
              <div>
                <Label>Email Address</Label>
                <Input value={profile?.email ?? ""} disabled />
              </div>
              <div>
                <Label htmlFor="fullName">Full Name</Label>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="phone">Contact Number</Label>
                <Input
                  id="phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <Button type="submit">Save Profile</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Change Password</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={changePassword} className="space-y-4">
              <div>
                <Label htmlFor="newPassword">New Password</Label>
                <Input
                  id="newPassword"
                  type="password"
                  placeholder="Min 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <Button type="submit" variant="secondary">
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Saved Home Service Addresses</CardTitle>
          <Button size="sm" onClick={() => setAddrModal(true)}>
            <Plus className="h-4 w-4" />
            Add Address
          </Button>
        </CardHeader>
        <CardContent>
          {addresses.length === 0 ? (
            <p className="text-sm text-[#A3B1C2]">
              No saved addresses yet. Add your home or office pin for 1-click booking.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {addresses.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] p-4"
                >
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <MapPin className="h-4 w-4 text-[#B7FF2A]" />
                      {a.label}
                    </p>
                    <p className="mt-1 text-xs text-[#A3B1C2]">{a.formatted_address}</p>
                    {a.landmarks && (
                      <p className="mt-1 text-[11px] text-[#24C8F5]">{a.landmarks}</p>
                    )}
                  </div>
                  <Button
                    size="icon"
                    variant="danger"
                    onClick={() => deleteAddress(a.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={addrModal}
        onClose={() => setAddrModal(false)}
        title="Add Saved Address"
        description="Search or click on the map to pin your location."
        className="max-w-2xl"
      >
        <form onSubmit={saveAddress} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="addrLabel">Label</Label>
              <Input
                id="addrLabel"
                placeholder="Home, Office, Condo"
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="addrLandmarks">Landmarks / Unit</Label>
              <Input
                id="addrLandmarks"
                placeholder="Near gate 2, Tower B"
                value={addrLandmarks}
                onChange={(e) => setAddrLandmarks(e.target.value)}
              />
            </div>
          </div>
          <LocationPicker value={addrLoc} onChange={setAddrLoc} height="260px" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setAddrModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Address</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
