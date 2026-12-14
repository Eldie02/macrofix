"use client";

import * as React from "react";
import { toast } from "sonner";
import { Edit2, Plus, Power, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { createClient } from "@/lib/supabase/client";
import { formatPHP } from "@/lib/utils/format";
import type { RepairService, ServiceCategory } from "@/types/database";

export default function AdminServicesPage() {
  const [categories, setCategories] = React.useState<ServiceCategory[]>([]);
  const [services, setServices] = React.useState<RepairService[]>([]);
  const [srvModal, setSrvModal] = React.useState(false);
  const [catModal, setCatModal] = React.useState(false);
  const [editingSrv, setEditingSrv] = React.useState<RepairService | null>(null);
  const [editingCat, setEditingCat] = React.useState<ServiceCategory | null>(null);

  // Service form
  const [categoryId, setCategoryId] = React.useState("");
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [price, setPrice] = React.useState("");
  const [duration, setDuration] = React.useState("60");

  // Category form
  const [catName, setCatName] = React.useState("");
  const [catDesc, setCatDesc] = React.useState("");

  const load = React.useCallback(async () => {
    const supabase = createClient();
    const [{ data: cats }, { data: srvs }] = await Promise.all([
      supabase.from("service_categories").select("*").order("sort_order"),
      supabase
        .from("services")
        .select("*, category:service_categories(*)")
        .order("name"),
    ]);
    setCategories((cats ?? []) as ServiceCategory[]);
    setServices((srvs ?? []) as RepairService[]);
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  function openNewService() {
    setEditingSrv(null);
    setCategoryId(categories[0]?.id ?? "");
    setName("");
    setDescription("");
    setPrice("");
    setDuration("60");
    setSrvModal(true);
  }

  function openEditService(s: RepairService) {
    setEditingSrv(s);
    setCategoryId(s.category_id);
    setName(s.name);
    setDescription(s.description ?? "");
    setPrice(String(s.estimated_price));
    setDuration(String(s.estimated_duration_minutes));
    setSrvModal(true);
  }

  async function saveService(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    const payload = {
      category_id: categoryId,
      name: name.trim(),
      description: description.trim() || null,
      estimated_price: Number(price),
      estimated_duration_minutes: Number(duration),
    };

    const { error } = editingSrv
      ? await supabase.from("services").update(payload).eq("id", editingSrv.id)
      : await supabase.from("services").insert(payload);

    if (error) toast.error(error.message);
    else {
      toast.success(editingSrv ? "Service updated" : "Service created");
      setSrvModal(false);
      load();
    }
  }

  async function toggleService(s: RepairService) {
    const supabase = createClient();
    const { error } = await supabase
      .from("services")
      .update({ is_available: !s.is_available })
      .eq("id", s.id);
    if (error) toast.error(error.message);
    else {
      toast.success(`Service ${s.is_available ? "deactivated" : "activated"}`);
      load();
    }
  }

  async function deleteService(s: RepairService) {
    if (!window.confirm(`Permanently delete service "${s.name}"?`)) return;
    const supabase = createClient();
    const { error } = await supabase.from("services").delete().eq("id", s.id);
    if (error) {
      toast.error("Cannot delete a service linked to existing appointments. Deactivate it instead.");
      return;
    }
    toast.success("Service deleted");
    load();
  }

  function openNewCategory() {
    setEditingCat(null);
    setCatName("");
    setCatDesc("");
    setCatModal(true);
  }

  function openEditCategory(c: ServiceCategory) {
    setEditingCat(c);
    setCatName(c.name);
    setCatDesc(c.description ?? "");
    setCatModal(true);
  }

  async function toggleCategory(c: ServiceCategory) {
    const supabase = createClient();
    const { error } = await supabase
      .from("service_categories")
      .update({ is_active: !c.is_active })
      .eq("id", c.id);
    if (error) toast.error(error.message);
    else {
      toast.success(`Category ${c.is_active ? "deactivated" : "activated"}`);
      load();
    }
  }

  async function saveCategory(e: React.FormEvent) {
    e.preventDefault();
    const slug = catName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const supabase = createClient();
    const { error } = editingCat
      ? await supabase
          .from("service_categories")
          .update({ name: catName.trim(), slug, description: catDesc.trim() || null })
          .eq("id", editingCat.id)
      : await supabase.from("service_categories").insert({
          name: catName.trim(),
          slug,
          description: catDesc.trim() || null,
          sort_order: categories.length + 1,
        });
    if (error) toast.error(error.message);
    else {
      toast.success(editingCat ? "Category updated" : "Category created");
      setCatModal(false);
      setEditingCat(null);
      setCatName("");
      setCatDesc("");
      load();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold">Repair Categories &amp; Services</h1>
          <p className="text-sm text-[#A3B1C2]">
            Configure repair pricing and durations. Historical appointments preserve their booked price snapshot.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={openNewCategory}>
            <Plus className="h-4 w-4" />
            New Category
          </Button>
          <Button onClick={openNewService}>
            <Plus className="h-4 w-4" />
            New Service
          </Button>
        </div>
      </div>

      {/* Category Chips with Edit & Active Toggle */}
      <Card className="p-4">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#A3B1C2]">
          Repair Categories ({categories.length})
        </p>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <div
              key={c.id}
              className="flex items-center gap-1.5 rounded-xl border border-[#A3B1C2]/15 bg-[#0B1723] px-3 py-1.5 text-xs"
            >
              <span className={c.is_active ? "font-semibold text-[#F5F8FC]" : "text-[#A3B1C2] line-through"}>
                {c.name}
              </span>
              <button
                type="button"
                onClick={() => openEditCategory(c)}
                className="rounded p-1 text-[#24C8F5] hover:bg-[#101F2D]"
                title="Edit category"
              >
                <Edit2 className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => toggleCategory(c)}
                className="rounded p-1 text-[#A3B1C2] hover:bg-[#101F2D] hover:text-[#B7FF2A]"
                title={c.is_active ? "Deactivate category" : "Activate category"}
              >
                <Power className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </Card>

      <Card className="overflow-x-auto p-5">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="border-b border-[#A3B1C2]/15 text-xs uppercase text-[#A3B1C2]">
            <tr>
              <th className="py-3 pr-4">Service Name</th>
              <th className="py-3 pr-4">Category</th>
              <th className="py-3 pr-4">Est. Price</th>
              <th className="py-3 pr-4">Duration</th>
              <th className="py-3 pr-4">Status</th>
              <th className="py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#A3B1C2]/10">
            {services.map((s) => (
              <tr key={s.id}>
                <td className="py-3 pr-4">
                  <p className="font-semibold">{s.name}</p>
                  <p className="text-xs text-[#A3B1C2]">{s.description}</p>
                </td>
                <td className="py-3 pr-4 text-xs text-[#24C8F5]">
                  {s.category?.name ?? "—"}
                </td>
                <td className="py-3 pr-4 font-bold text-[#B7FF2A]">
                  {formatPHP(s.estimated_price)}
                </td>
                <td className="py-3 pr-4 text-xs text-[#A3B1C2]">
                  {s.estimated_duration_minutes} mins
                </td>
                <td className="py-3 pr-4">
                  <Badge variant={s.is_available ? "lime" : "danger"}>
                    {s.is_available ? "Available" : "Hidden"}
                  </Badge>
                </td>
                <td className="py-3 text-right">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => openEditService(s)}>
                      <Edit2 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant={s.is_available ? "danger" : "cyan"}
                      onClick={() => toggleService(s)}
                      title={s.is_available ? "Hide service" : "Make available"}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteService(s)}
                      title="Delete service"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-400" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal
        open={srvModal}
        onClose={() => setSrvModal(false)}
        title={editingSrv ? "Edit Repair Service" : "Create Repair Service"}
      >
        <form onSubmit={saveService} className="space-y-4">
          <div>
            <Label>Category</Label>
            <Select
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Service Name</Label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label>Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Estimated Price (PHP)</Label>
              <Input
                type="number"
                step="0.01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>
            <div>
              <Label>Est. Duration (Minutes)</Label>
              <Input
                type="number"
                required
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setSrvModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Service</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={catModal}
        onClose={() => setCatModal(false)}
        title={editingCat ? "Edit Repair Category" : "Create Repair Category"}
      >
        <form onSubmit={saveCategory} className="space-y-4">
          <div>
            <Label>Category Name</Label>
            <Input
              required
              placeholder="e.g. Micro-Soldering"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
            />
          </div>
          <div>
            <Label>Description</Label>
            <Textarea
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCatModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Category</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
