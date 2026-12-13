"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Edit2, Plus, Smartphone, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EmptyState, Modal } from "@/components/ui/modal";
import { createClient } from "@/lib/supabase/client";
import { deviceSchema } from "@/lib/validations/schemas";
import type { Device } from "@/types/database";
import type { z } from "zod";

type DeviceForm = z.infer<typeof deviceSchema>;

export default function CustomerDevicesPage() {
  const [devices, setDevices] = React.useState<Device[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Device | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DeviceForm>({
    resolver: zodResolver(deviceSchema),
    defaultValues: { device_type: "smartphone" },
  });

  const loadDevices = React.useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { data, error } = await supabase
      .from("devices")
      .select("*")
      .eq("customer_id", user.id)
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else setDevices((data ?? []) as Device[]);
    setLoading(false);
  }, []);

  React.useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  function openCreate() {
    setEditing(null);
    reset({ brand: "", model: "", device_type: "smartphone", color: "", description: "" });
    setModalOpen(true);
  }

  function openEdit(d: Device) {
    setEditing(d);
    reset({
      brand: d.brand,
      model: d.model,
      device_type: d.device_type,
      color: d.color ?? "",
      description: d.description ?? "",
    });
    setModalOpen(true);
  }

  async function onSubmit(values: DeviceForm) {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    if (editing) {
      const { error } = await supabase
        .from("devices")
        .update({
          brand: values.brand,
          model: values.model,
          device_type: values.device_type,
          color: values.color || null,
          description: values.description || null,
        })
        .eq("id", editing.id);

      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Device updated");
    } else {
      const { error } = await supabase.from("devices").insert({
        customer_id: user.id,
        brand: values.brand,
        model: values.model,
        device_type: values.device_type,
        color: values.color || null,
        description: values.description || null,
      });

      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Device registered");
    }

    setModalOpen(false);
    loadDevices();
  }

  async function handleDelete(device: Device) {
    if (!window.confirm(`Remove ${device.brand} ${device.model}?`)) return;
    const supabase = createClient();
    const { error } = await supabase.from("devices").delete().eq("id", device.id);
    if (error) {
      toast.error(
        "Cannot delete a device that is linked to existing repair appointments."
      );
      return;
    }
    toast.success("Device removed");
    loadDevices();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold">My Devices</h1>
          <p className="text-sm text-[#A3B1C2]">
            Manage your smartphones, tablets, and smart devices for faster repair booking.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Register Device
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl bg-[#101F2D]" />
          ))}
        </div>
      ) : devices.length === 0 ? (
        <EmptyState
          icon={<Smartphone className="h-6 w-6" />}
          title="No registered devices"
          description="Add your phone or tablet so you can select it immediately when booking a repair."
          action={<Button onClick={openCreate}>Register Your First Device</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {devices.map((d) => (
            <Card key={d.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between">
                  <Badge variant="cyan" className="capitalize">
                    {d.device_type}
                  </Badge>
                  {d.color && (
                    <span className="text-xs text-[#A3B1C2]">{d.color}</span>
                  )}
                </div>
                <h3 className="mt-3 text-lg font-semibold">
                  {d.brand} {d.model}
                </h3>
                {d.description && (
                  <p className="mt-1.5 text-xs text-[#A3B1C2]">{d.description}</p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#A3B1C2]/15 pt-3">
                <Button variant="ghost" size="sm" onClick={() => openEdit(d)}>
                  <Edit2 className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button variant="danger" size="sm" onClick={() => handleDelete(d)}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Device" : "Register New Device"}
        description="Provide accurate brand and model details so technicians bring compatible parts."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="brand">Brand</Label>
              <Input id="brand" placeholder="Apple, Samsung, Xiaomi" {...register("brand")} />
              {errors.brand && <p className="mt-1 text-xs text-red-400">{errors.brand.message}</p>}
            </div>
            <div>
              <Label htmlFor="model">Model</Label>
              <Input id="model" placeholder="iPhone 15 Pro, Galaxy S24" {...register("model")} />
              {errors.model && <p className="mt-1 text-xs text-red-400">{errors.model.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="device_type">Device Type</Label>
              <Select id="device_type" {...register("device_type")}>
                <option value="smartphone">Smartphone</option>
                <option value="tablet">Tablet</option>
                <option value="other">Other Supported Device</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="color">Color</Label>
              <Input id="color" placeholder="Natural Titanium" {...register("color")} />
            </div>
          </div>

          <div>
            <Label htmlFor="description">Additional Description</Label>
            <Textarea
              id="description"
              placeholder="Storage capacity, protective case, prior repair notes..."
              {...register("description")}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : editing ? "Save Changes" : "Register Device"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
