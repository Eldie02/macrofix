"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import type { BusinessSettings } from "@/types/database";

export default function AdminSettingsPage() {
  const [form, setForm] = React.useState<BusinessSettings | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    const supabase = createClient();
    supabase
      .from("business_settings")
      .select("*")
      .eq("id", "default")
      .single()
      .then(({ data }) => {
        if (data) setForm(data as BusinessSettings);
      });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("business_settings")
        .update({
          business_name: form.business_name,
          slogan: form.slogan,
          shop_address: form.shop_address,
          contact_phone: form.contact_phone,
          contact_email: form.contact_email,
          operating_hours: form.operating_hours,
          gcash_account_name: form.gcash_account_name,
          gcash_account_number: form.gcash_account_number,
          gcash_instructions: form.gcash_instructions,
          walk_in_enabled: form.walk_in_enabled,
          home_service_enabled: form.home_service_enabled,
        })
        .eq("id", "default");

      if (error) toast.error(error.message);
      else toast.success("Business settings saved");
    } finally {
      setSaving(false);
    }
  }

  if (!form) {
    return <div className="h-64 animate-pulse rounded-2xl bg-[#101F2D]" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">System &amp; Business Settings</h1>
        <p className="text-sm text-[#A3B1C2]">
          Configure shop details, operating hours, service availability, and official GCash transfer instructions.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Shop Identity &amp; Operations</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>Business Name</Label>
              <Input
                value={form.business_name}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
              />
            </div>
            <div>
              <Label>Brand Slogan</Label>
              <Input
                value={form.slogan}
                onChange={(e) => setForm({ ...form, slogan: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Physical Shop Address</Label>
              <Input
                value={form.shop_address}
                onChange={(e) => setForm({ ...form, shop_address: e.target.value })}
              />
            </div>
            <div>
              <Label>Contact Phone</Label>
              <Input
                value={form.contact_phone}
                onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
              />
            </div>
            <div>
              <Label>Contact Email</Label>
              <Input
                value={form.contact_email}
                onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Operating Hours</Label>
              <Input
                value={form.operating_hours}
                onChange={(e) => setForm({ ...form, operating_hours: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>GCash Manual Transfer Configuration</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>Official GCash Account Name</Label>
              <Input
                value={form.gcash_account_name}
                onChange={(e) =>
                  setForm({ ...form, gcash_account_name: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Official GCash Number</Label>
              <Input
                value={form.gcash_account_number}
                onChange={(e) =>
                  setForm({ ...form, gcash_account_number: e.target.value })
                }
              />
            </div>
            <div className="sm:col-span-2">
              <Label>Customer Payment Instructions</Label>
              <Textarea
                value={form.gcash_instructions}
                onChange={(e) =>
                  setForm({ ...form, gcash_instructions: e.target.value })
                }
              />
            </div>
          </CardContent>
        </Card>

        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save System Settings"}
        </Button>
      </form>
    </div>
  );
}
