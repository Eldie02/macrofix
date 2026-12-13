"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Home,
  MapPin,
  Plus,
  Smartphone,
  Wrench,
} from "lucide-react";
import { LocationPicker, type SelectedLocation } from "@/components/maps/location-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import {
  formatPHP,
  generateAppointmentReference,
} from "@/lib/utils/format";
import type {
  BusinessSettings,
  CustomerAddress,
  Device,
  RepairService,
  ServiceType,
} from "@/types/database";

const TIME_SLOTS = [
  "09:00 AM - 11:00 AM",
  "11:00 AM - 01:00 PM",
  "01:00 PM - 03:00 PM",
  "03:00 PM - 05:00 PM",
  "05:00 PM - 07:00 PM",
];

const STEPS = [
  "Select Device",
  "Repair Services",
  "Service Mode",
  "Schedule",
  "Summary",
];

export default function BookRepairPage() {
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);

  const [devices, setDevices] = React.useState<Device[]>([]);
  const [services, setServices] = React.useState<RepairService[]>([]);
  const [addresses, setAddresses] = React.useState<CustomerAddress[]>([]);
  const [settings, setSettings] = React.useState<BusinessSettings | null>(null);

  // Quick add device inline
  const [addingDevice, setAddingDevice] = React.useState(false);
  const [newBrand, setNewBrand] = React.useState("");
  const [newModel, setNewModel] = React.useState("");
  const [newType, setNewType] = React.useState<"smartphone" | "tablet" | "other">("smartphone");

  // Wizard state
  const [selectedDeviceId, setSelectedDeviceId] = React.useState("");
  const [selectedServiceIds, setSelectedServiceIds] = React.useState<string[]>([]);
  const [serviceType, setServiceType] = React.useState<ServiceType>("walk_in");
  const [location, setLocation] = React.useState<SelectedLocation | null>(null);
  const [locationInstructions, setLocationInstructions] = React.useState("");
  const [preferredDate, setPreferredDate] = React.useState("");
  const [preferredTimeSlot, setPreferredTimeSlot] = React.useState(TIME_SLOTS[0]);
  const [issueDescription, setIssueDescription] = React.useState("");
  const [confirmedRef, setConfirmedRef] = React.useState<string | null>(null);

  const minDate = React.useMemo(() => {
    const now = new Date();
    return now.toISOString().split("T")[0];
  }, []);

  React.useEffect(() => {
    async function loadData() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const [devRes, srvRes, addrRes, setRes] = await Promise.all([
        supabase
          .from("devices")
          .select("*")
          .eq("customer_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("services")
          .select("*, category:service_categories(*)")
          .eq("is_available", true)
          .order("name"),
        supabase
          .from("customer_addresses")
          .select("*")
          .eq("customer_id", user.id)
          .order("is_default", { ascending: false }),
        supabase.from("business_settings").select("*").eq("id", "default").single(),
      ]);

      const devs = (devRes.data ?? []) as Device[];
      setDevices(devs);
      if (devs.length > 0) setSelectedDeviceId(devs[0].id);

      setServices((srvRes.data ?? []) as RepairService[]);
      const addrs = (addrRes.data ?? []) as CustomerAddress[];
      setAddresses(addrs);
      if (addrs.length > 0) {
        setLocation({
          latitude: addrs[0].latitude,
          longitude: addrs[0].longitude,
          formatted_address: addrs[0].formatted_address,
        });
        setLocationInstructions(addrs[0].landmarks ?? "");
      }
      if (setRes.data) setSettings(setRes.data as BusinessSettings);
      setPreferredDate(new Date().toISOString().split("T")[0]);
      setLoading(false);
    }
    loadData();
  }, []);

  const selectedServices = services.filter((s) => selectedServiceIds.includes(s.id));
  const estimatedTotal = selectedServices.reduce(
    (sum, s) => sum + Number(s.estimated_price),
    0
  );
  const estimatedMinutes = selectedServices.reduce(
    (sum, s) => sum + Number(s.estimated_duration_minutes),
    0
  );
  const selectedDevice = devices.find((d) => d.id === selectedDeviceId);

  function toggleService(id: string) {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleQuickAddDevice() {
    if (!newBrand.trim() || !newModel.trim()) {
      toast.error("Enter device brand and model.");
      return;
    }
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data, error } = await supabase
      .from("devices")
      .insert({
        customer_id: user.id,
        brand: newBrand.trim(),
        model: newModel.trim(),
        device_type: newType,
      })
      .select("*")
      .single();

    if (error || !data) {
      toast.error(error?.message ?? "Failed to add device");
      return;
    }

    const dev = data as Device;
    setDevices((prev) => [dev, ...prev]);
    setSelectedDeviceId(dev.id);
    setAddingDevice(false);
    setNewBrand("");
    setNewModel("");
    toast.success("Device registered and selected");
  }

  function canProceed(): boolean {
    if (step === 0) return Boolean(selectedDeviceId);
    if (step === 1) return selectedServiceIds.length > 0;
    if (step === 2) {
      if (serviceType === "walk_in") return true;
      return Boolean(location && location.formatted_address.length >= 5);
    }
    if (step === 3) {
      return Boolean(
        preferredDate &&
          preferredDate >= minDate &&
          preferredTimeSlot &&
          issueDescription.trim().length >= 10
      );
    }
    return true;
  }

  async function handleConfirmBooking() {
    setSubmitting(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Please sign in again.");
        return;
      }

      const refNumber = generateAppointmentReference();

      const { data: appointment, error: apptErr } = await supabase
        .from("appointments")
        .insert({
          reference_number: refNumber,
          customer_id: user.id,
          device_id: selectedDeviceId,
          service_type: serviceType,
          preferred_date: preferredDate,
          preferred_time_slot: preferredTimeSlot,
          service_address: serviceType === "home_service" ? location?.formatted_address : null,
          latitude: serviceType === "home_service" ? location?.latitude : null,
          longitude: serviceType === "home_service" ? location?.longitude : null,
          location_instructions:
            serviceType === "home_service" ? locationInstructions || null : null,
          issue_description: issueDescription.trim(),
          appointment_status: "pending",
          repair_status: "awaiting_technician",
          estimated_total: estimatedTotal,
        })
        .select("id, reference_number")
        .single();

      if (apptErr || !appointment) {
        toast.error(apptErr?.message ?? "Failed to create appointment");
        return;
      }

      // Insert M:N junction rows preserving booked_price snapshot
      const junctionRows = selectedServices.map((s) => ({
        appointment_id: appointment.id,
        service_id: s.id,
        booked_price: Number(s.estimated_price),
        estimated_duration_minutes: Number(s.estimated_duration_minutes),
      }));

      const { error: juncErr } = await supabase
        .from("appointment_services")
        .insert(junctionRows);

      if (juncErr) {
        toast.error(juncErr.message);
        return;
      }

      // Create customer confirmation notification
      await supabase.from("notifications").insert({
        recipient_id: user.id,
        title: `Booking Confirmed (${refNumber})`,
        message: `Your ${serviceType === "home_service" ? "Home Service" : "Walk-In"} repair appointment for ${selectedDevice?.brand} ${selectedDevice?.model} has been received.`,
        type: "booking",
        appointment_id: appointment.id,
      });

      setConfirmedRef(refNumber);
      toast.success(`Appointment ${refNumber} booked!`);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div className="h-96 animate-pulse rounded-2xl bg-[#101F2D]" />;
  }

  if (confirmedRef) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#B7FF2A]/15 text-[#B7FF2A]">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <Badge variant="lime" className="mb-2">
          Appointment Booked
        </Badge>
        <h1 className="text-2xl font-bold">Reference: {confirmedRef}</h1>
        <p className="mt-2 text-sm text-[#A3B1C2]">
          Your repair request is now visible to MicroFix administrators for approval and technician dispatch. You will receive live notifications as your repair progresses.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button onClick={() => router.push("/customer/appointments")}>
            Track My Appointment
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setConfirmedRef(null);
              setStep(0);
              setSelectedServiceIds([]);
              setIssueDescription("");
            }}
          >
            Book Another Repair
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Book a Repair Appointment</h1>
        <p className="text-sm text-[#A3B1C2]">
          Complete the 5 quick steps below to schedule a Walk-In or Home Service technician.
        </p>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-5 gap-2">
        {STEPS.map((label, idx) => {
          const done = idx < step;
          const active = idx === step;
          return (
            <button
              key={label}
              type="button"
              disabled={idx > step}
              onClick={() => idx < step && setStep(idx)}
              className={`flex flex-col items-center rounded-xl border px-2 py-2.5 text-center transition-colors ${
                active
                  ? "border-[#B7FF2A] bg-[#B7FF2A]/10 text-[#B7FF2A]"
                  : done
                    ? "border-[#24C8F5]/40 bg-[#101F2D] text-[#24C8F5]"
                    : "border-[#A3B1C2]/15 bg-[#0B1723] text-[#A3B1C2]/60"
              }`}
            >
              <span className="text-xs font-bold">
                {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
              </span>
              <span className="mt-1 hidden text-[11px] font-medium sm:block">
                {label}
              </span>
            </button>
          );
        })}
      </div>

      <Card className="p-5 sm:p-7">
        {/* STEP 1: DEVICE */}
        {step === 0 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">Step 1 — Select Your Device</h2>
                <p className="text-xs text-[#A3B1C2]">
                  Choose a registered device or register a new one right here.
                </p>
              </div>
              <Button
                type="button"
                variant="cyan"
                size="sm"
                onClick={() => setAddingDevice((v) => !v)}
              >
                <Plus className="h-3.5 w-3.5" />
                {addingDevice ? "Cancel" : "Add New Device"}
              </Button>
            </div>

            {addingDevice && (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#24C8F5]/30 bg-[#0B1723] p-4 sm:grid-cols-4">
                <Input
                  placeholder="Brand (e.g. Apple)"
                  value={newBrand}
                  onChange={(e) => setNewBrand(e.target.value)}
                />
                <Input
                  placeholder="Model (e.g. iPhone 15)"
                  value={newModel}
                  onChange={(e) => setNewModel(e.target.value)}
                />
                <Select
                  value={newType}
                  onChange={(e) =>
                    setNewType(e.target.value as "smartphone" | "tablet" | "other")
                  }
                >
                  <option value="smartphone">Smartphone</option>
                  <option value="tablet">Tablet</option>
                  <option value="other">Other</option>
                </Select>
                <Button type="button" onClick={handleQuickAddDevice}>
                  Save Device
                </Button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {devices.map((d) => {
                const selected = selectedDeviceId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDeviceId(d.id)}
                    className={`rounded-xl border p-4 text-left transition-all ${
                      selected
                        ? "border-[#B7FF2A] bg-[#B7FF2A]/10"
                        : "border-[#A3B1C2]/15 bg-[#0B1723] hover:border-[#24C8F5]/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Smartphone className="h-5 w-5 text-[#24C8F5]" />
                      <Badge variant={selected ? "lime" : "default"} className="capitalize">
                        {d.device_type}
                      </Badge>
                    </div>
                    <p className="mt-3 font-semibold text-[#F5F8FC]">
                      {d.brand} {d.model}
                    </p>
                    {d.color && (
                      <p className="text-xs text-[#A3B1C2]">{d.color}</p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: REPAIR SERVICES (M:N) */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">Step 2 — Select Repair Services</h2>
                <p className="text-xs text-[#A3B1C2]">
                  You can select multiple services in one appointment. Prices are locked as booking estimates.
                </p>
              </div>
              <Badge variant="lime">
                {selectedServiceIds.length} selected • {formatPHP(estimatedTotal)}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {services.map((srv) => {
                const checked = selectedServiceIds.includes(srv.id);
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => toggleService(srv.id)}
                    className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                      checked
                        ? "border-[#B7FF2A] bg-[#B7FF2A]/10"
                        : "border-[#A3B1C2]/15 bg-[#0B1723] hover:border-[#24C8F5]/40"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#24C8F5]">
                          {srv.category?.name ?? "Repair"}
                        </span>
                        <span className="text-sm font-bold text-[#B7FF2A]">
                          {formatPHP(srv.estimated_price)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-[#F5F8FC]">
                        {srv.name}
                      </p>
                      <p className="mt-1 text-xs text-[#A3B1C2]">{srv.description}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-[#A3B1C2]">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        ~{srv.estimated_duration_minutes} mins
                      </span>
                      <span className={checked ? "font-semibold text-[#B7FF2A]" : ""}>
                        {checked ? "Selected ✓" : "Click to select"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: WALK-IN vs HOME SERVICE */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-semibold">Step 3 — Choose Service Mode</h2>
              <p className="text-xs text-[#A3B1C2]">
                Visit our flagship hub or dispatch a certified technician to your address.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setServiceType("walk_in")}
                className={`rounded-2xl border p-5 text-left transition-all ${
                  serviceType === "walk_in"
                    ? "border-[#B7FF2A] bg-[#B7FF2A]/10"
                    : "border-[#A3B1C2]/15 bg-[#0B1723]"
                }`}
              >
                <Building2 className="h-6 w-6 text-[#24C8F5]" />
                <h3 className="mt-3 text-base font-bold">Walk-In Service</h3>
                <p className="mt-1 text-xs text-[#A3B1C2]">
                  {settings?.shop_address ?? "2F CyberTech Hub, Ayala Avenue, Makati City"}
                </p>
                <p className="mt-1 text-[11px] text-[#24C8F5]">
                  {settings?.operating_hours ?? "Mon–Sat 9:00 AM – 7:00 PM"}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setServiceType("home_service")}
                className={`rounded-2xl border p-5 text-left transition-all ${
                  serviceType === "home_service"
                    ? "border-[#B7FF2A] bg-[#B7FF2A]/10"
                    : "border-[#A3B1C2]/15 bg-[#0B1723]"
                }`}
              >
                <Home className="h-6 w-6 text-[#B7FF2A]" />
                <h3 className="mt-3 text-base font-bold">Home Service Dispatch</h3>
                <p className="mt-1 text-xs text-[#A3B1C2]">
                  Pin your exact location on the interactive map. Only your assigned technician and admins can see it.
                </p>
              </button>
            </div>

            {serviceType === "home_service" && (
              <div className="space-y-4 rounded-2xl border border-[#A3B1C2]/15 bg-[#0B1723]/70 p-4">
                {addresses.length > 0 && (
                  <div>
                    <Label>Use a Saved Address</Label>
                    <div className="flex flex-wrap gap-2">
                      {addresses.map((addr) => (
                        <Button
                          key={addr.id}
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setLocation({
                              latitude: addr.latitude,
                              longitude: addr.longitude,
                              formatted_address: addr.formatted_address,
                            });
                            setLocationInstructions(addr.landmarks ?? "");
                          }}
                        >
                          <MapPin className="h-3.5 w-3.5 text-[#B7FF2A]" />
                          {addr.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                <LocationPicker value={location} onChange={setLocation} />

                <div>
                  <Label htmlFor="landmarks">
                    Additional Directions / Landmarks (Unit #, Gate Code, Lobby Instructions)
                  </Label>
                  <Input
                    id="landmarks"
                    placeholder="e.g. Tower 2, Unit 14B, near main lobby"
                    value={locationInstructions}
                    onChange={(e) => setLocationInstructions(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: SCHEDULE & ISSUE */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-semibold">Step 4 — Schedule &amp; Issue Details</h2>
              <p className="text-xs text-[#A3B1C2]">
                Choose your preferred date, time slot, and describe what happened to the device.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="date">Preferred Date</Label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#A3B1C2]" />
                  <Input
                    id="date"
                    type="date"
                    min={minDate}
                    className="pl-9"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="slot">Available Time Slot</Label>
                <Select
                  id="slot"
                  value={preferredTimeSlot}
                  onChange={(e) => setPreferredTimeSlot(e.target.value)}
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="issue">Repair Description &amp; Symptoms</Label>
              <Textarea
                id="issue"
                rows={4}
                placeholder="Describe the issue in detail (e.g. dropped on concrete, top half of OLED touch unresponsive, battery drains from 80% to 20% in 1 hour)..."
                value={issueDescription}
                onChange={(e) => setIssueDescription(e.target.value)}
              />
              <p className="mt-1 text-xs text-[#A3B1C2]">
                Minimum 10 characters ({issueDescription.trim().length}/10)
              </p>
            </div>
          </div>
        )}

        {/* STEP 5: SUMMARY */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-semibold">Step 5 — Review Booking Summary</h2>
              <p className="text-xs text-[#A3B1C2]">
                Verify all details before confirming. Final repair cost will only be charged after you approve your technician&apos;s quotation.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#A3B1C2]/15 bg-[#0B1723] p-5 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase text-[#A3B1C2]">Device</p>
                <p className="mt-1 font-semibold">
                  {selectedDevice?.brand} {selectedDevice?.model}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase text-[#A3B1C2]">Service Mode</p>
                <p className="mt-1 font-semibold capitalize">
                  {serviceType.replace("_", " ")}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase text-[#A3B1C2]">Schedule</p>
                <p className="mt-1 font-semibold">
                  {preferredDate} • {preferredTimeSlot}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase text-[#A3B1C2]">Estimated Duration</p>
                <p className="mt-1 font-semibold">~{estimatedMinutes} minutes</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs uppercase text-[#A3B1C2]">Location</p>
                <p className="mt-1 text-sm">
                  {serviceType === "walk_in"
                    ? settings?.shop_address ?? "MicroFix Main Shop"
                    : `${location?.formatted_address}${
                        locationInstructions ? ` (${locationInstructions})` : ""
                      }`}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs uppercase text-[#A3B1C2]">Selected Services</p>
                <div className="mt-2 space-y-1.5">
                  {selectedServices.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className="flex items-center gap-2">
                        <Wrench className="h-3.5 w-3.5 text-[#24C8F5]" />
                        {s.name}
                      </span>
                      <span className="font-semibold text-[#B7FF2A]">
                        {formatPHP(s.estimated_price)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[#A3B1C2]/15 pt-3 text-base font-bold">
                  <span>Estimated Total</span>
                  <span className="text-[#B7FF2A]">{formatPHP(estimatedTotal)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer Controls */}
        <div className="mt-7 flex items-center justify-between border-t border-[#A3B1C2]/15 pt-5">
          <Button
            type="button"
            variant="secondary"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>

          {step < STEPS.length - 1 ? (
            <Button
              type="button"
              disabled={!canProceed()}
              onClick={() => setStep((s) => s + 1)}
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              type="button"
              disabled={submitting}
              onClick={handleConfirmBooking}
            >
              {submitting ? "Confirming..." : "Confirm Appointment"}
              <CheckCircle2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
