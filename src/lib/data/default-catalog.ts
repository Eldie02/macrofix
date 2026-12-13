export interface PublicServiceItem {
  id: string;
  category: string;
  slug: string;
  name: string;
  description: string;
  estimated_price: number;
  estimated_duration_minutes: number;
}

export const DEFAULT_SERVICES: PublicServiceItem[] = [
  {
    id: "srv-1",
    category: "Screen Replacement",
    slug: "screen-replacement",
    name: "OLED / AMOLED Premium Display Replacement",
    description:
      "Full display assembly replacement with True Tone & oleophobic coating restoration.",
    estimated_price: 4800,
    estimated_duration_minutes: 60,
  },
  {
    id: "srv-2",
    category: "Screen Replacement",
    slug: "screen-replacement",
    name: "LCD Standard Display Replacement",
    description:
      "High-brightness LCD assembly swap for mid-range & legacy smartphones.",
    estimated_price: 2400,
    estimated_duration_minutes: 45,
  },
  {
    id: "srv-3",
    category: "Battery Replacement",
    slug: "battery-replacement",
    name: "High-Capacity OEM Battery Replacement",
    description:
      "0-cycle battery replacement with fresh waterproof adhesive gasket.",
    estimated_price: 1500,
    estimated_duration_minutes: 35,
  },
  {
    id: "srv-4",
    category: "Charging Port Repair",
    slug: "charging-port-repair",
    name: "USB-C / Lightning Charging Port Flex Replacement",
    description:
      "Replaces worn charging connector and restores fast charging.",
    estimated_price: 1350,
    estimated_duration_minutes: 45,
  },
  {
    id: "srv-5",
    category: "Camera Repair",
    slug: "camera-repair",
    name: "Rear Camera Module & Lens Replacement",
    description:
      "Restores crisp autofocus, OIS stabilization, and replaces scratched lens glass.",
    estimated_price: 2800,
    estimated_duration_minutes: 50,
  },
  {
    id: "srv-6",
    category: "Speaker Repair",
    slug: "speaker-repair",
    name: "Loudspeaker & Earpiece Acoustic Repair",
    description:
      "Replaces blown loudspeaker module and cleans acoustic mesh.",
    estimated_price: 1200,
    estimated_duration_minutes: 40,
  },
  {
    id: "srv-7",
    category: "Microphone Repair",
    slug: "microphone-repair",
    name: "Primary Call Microphone Replacement",
    description:
      "Fixes muffled or dead voice capture during calls and recordings.",
    estimated_price: 1150,
    estimated_duration_minutes: 40,
  },
  {
    id: "srv-8",
    category: "Software Troubleshooting",
    slug: "software-troubleshooting",
    name: "OS Recovery & Bootloop Repair",
    description:
      "Firmware reflash, storage error fix, and safe OS restoration.",
    estimated_price: 950,
    estimated_duration_minutes: 60,
  },
  {
    id: "srv-9",
    category: "Water Damage Assessment",
    slug: "water-damage-assessment",
    name: "Ultrasonic Water Damage Recovery & Diagnostics",
    description:
      "Complete disassembly, ultrasonic PCB bath, and multi-rail short testing.",
    estimated_price: 1800,
    estimated_duration_minutes: 120,
  },
  {
    id: "srv-10",
    category: "Power and Boot Issues",
    slug: "power-and-boot-issues",
    name: "Motherboard Power IC / No-Boot Micro-Soldering",
    description:
      "Board-level schematic diagnostics for dead or shorted devices.",
    estimated_price: 3500,
    estimated_duration_minutes: 180,
  },
  {
    id: "srv-11",
    category: "Other Repair Services",
    slug: "other-repair-services",
    name: "Laser Back Glass Replacement",
    description:
      "Precision laser removal and factory-fit rear glass installation.",
    estimated_price: 2200,
    estimated_duration_minutes: 90,
  },
];

export const FAQ_ITEMS = [
  {
    q: "How does MicroFix Home Service work?",
    a: "During booking, choose Home Service, pin your exact address on our interactive map, and pick a time slot. Once an admin assigns a certified technician, you can track when they are on the way, arrived, diagnosing, and repairing.",
  },
  {
    q: "Will I be charged before seeing the final repair cost?",
    a: "Never. After inspecting your device, your technician submits a detailed diagnosis and quotation. No chargeable repair begins until you explicitly approve the quote in your dashboard.",
  },
  {
    q: "What payment methods are accepted?",
    a: "MicroFix accepts Cash (at our shop or directly to your assigned home-service technician) and manual GCash Transfer (upload your receipt and reference number for administrator verification). Partial payments are also supported.",
  },
  {
    q: "Is my home address visible to everyone?",
    a: "No. Row Level Security (RLS) in PostgreSQL ensures your home-service coordinates are strictly visible only to you, authorized MicroFix administrators, and the specific technician actively assigned to your appointment.",
  },
  {
    q: "Can I book multiple repairs in one appointment?",
    a: "Yes! Our booking wizard lets you select multiple services (such as Screen Replacement + Battery Replacement) in a single appointment with transparent bundled estimates.",
  },
];

export const DEMO_TESTIMONIALS = [
  {
    name: "Marco Villanueva",
    device: "iPhone 14 Pro — OLED Screen",
    mode: "Home Service • Makati",
    quote:
      "Pinned my condo lobby on the map, technician arrived on schedule, sent a clear quote before opening the phone, and finished in under an hour.",
  },
  {
    name: "Clarisse Mendoza",
    device: "Samsung Galaxy S23 — Battery & Port",
    mode: "Walk-In • CyberTech Hub",
    quote:
      "Loved being able to see every repair milestone and pay via GCash with instant admin verification receipt right inside my account.",
  },
  {
    name: "Jerome Santos",
    device: "iPad Air — Water Damage Recovery",
    mode: "Walk-In • Diagnostic",
    quote:
      "Other shops told me to replace the unit. MicroFix diagnosed the shorted rail, shared before/after photos, and saved my thesis files.",
  },
];

export const SUPPORTED_BRANDS = [
  "Apple",
  "Samsung",
  "Xiaomi",
  "OPPO",
  "Vivo",
  "Google Pixel",
  "OnePlus",
  "Realme",
  "Huawei",
];
