-- ============================================================================
-- MICROFIX — INITIAL SEED DATA (CATEGORIES, SERVICES, BUSINESS SETTINGS)
-- ============================================================================

INSERT INTO public.business_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- 10 Core Repair Categories from Section 5 Step 2
INSERT INTO public.service_categories (name, slug, description, icon, sort_order) VALUES
  ('Screen Replacement', 'screen-replacement', 'Cracked glass, dead OLED/LCD panels, touch digitizer & True Tone calibration.', 'Smartphone', 1),
  ('Battery Replacement', 'battery-replacement', 'Swollen, fast-draining, or degraded lithium-ion cells with 0-cycle OEM-grade batteries.', 'BatteryCharging', 2),
  ('Charging Port Repair', 'charging-port-repair', 'Loose USB-C/Lightning ports, slow charging IC diagnostics, and flex replacement.', 'PlugZap', 3),
  ('Camera Repair', 'camera-repair', 'Blurry focus, cracked sapphire lens glass, and front/rear camera module swaps.', 'Camera', 4),
  ('Speaker Repair', 'speaker-repair', 'Distorted loudspeaker, quiet earpiece audio, and acoustic mesh restoration.', 'Volume2', 5),
  ('Microphone Repair', 'microphone-repair', 'Voice memo & call audio capture restoration and lower flex mic replacement.', 'Mic', 6),
  ('Software Troubleshooting', 'software-troubleshooting', 'OS bootloops, firmware recovery, data backup, and performance optimization.', 'Terminal', 7),
  ('Water Damage Assessment', 'water-damage-assessment', 'Ultrasonic logic-board cleaning, corrosion removal, and board-level diagnostics.', 'Droplets', 8),
  ('Power and Boot Issues', 'power-and-boot-issues', 'No-power motherboard diagnostics, PMIC/Tristar chip micro-soldering, and short recovery.', 'Power', 9),
  ('Other Repair Services', 'other-repair-services', 'Back glass replacement, housing swaps, button flex, and custom hardware diagnostics.', 'Wrench', 10)
ON CONFLICT (slug) DO NOTHING;

-- Realistic Seed Repair Services (PHP pricing)
INSERT INTO public.services (category_id, name, description, estimated_price, estimated_duration_minutes)
SELECT c.id, s.name, s.description, s.estimated_price, s.estimated_duration_minutes
FROM (VALUES
  ('screen-replacement', 'OLED / AMOLED Premium Display Replacement', 'Full display assembly replacement with True Tone & oleophobic coating restoration.', 4800.00, 60),
  ('screen-replacement', 'LCD Standard Display Replacement', 'High-brightness LCD assembly swap for mid-range & legacy smartphones.', 2400.00, 45),
  ('battery-replacement', 'High-Capacity OEM Battery Replacement', '0-cycle battery replacement with fresh waterproof adhesive gasket.', 1500.00, 35),
  ('charging-port-repair', 'USB-C / Lightning Charging Port Flex Replacement', 'Replaces worn charging connector and restores fast charging.', 1350.00, 45),
  ('camera-repair', 'Rear Camera Module & Lens Replacement', 'Restores crisp autofocus, OIS stabilization, and replaces scratched lens glass.', 2800.00, 50),
  ('speaker-repair', 'Loudspeaker & Earpiece Acoustic Repair', 'Replaces blown loudspeaker module and cleans acoustic mesh.', 1200.00, 40),
  ('microphone-repair', 'Primary Call Microphone Replacement', 'Fixes muffled or dead voice capture during calls and recordings.', 1150.00, 40),
  ('software-troubleshooting', 'OS Recovery & Bootloop Repair', 'Firmware reflash, storage error fix, and safe OS restoration.', 950.00, 60),
  ('water-damage-assessment', 'Ultrasonic Water Damage Recovery & Diagnostics', 'Complete disassembly, ultrasonic PCB bath, and multi-rail short testing.', 1800.00, 120),
  ('power-and-boot-issues', 'Motherboard Power IC / No-Boot Micro-Soldering', 'Board-level schematic diagnostics for dead or shorted devices.', 3500.00, 180),
  ('other-repair-services', 'Laser Back Glass Replacement', 'Precision laser removal and factory-fit rear glass installation.', 2200.00, 90)
) AS s(slug, name, description, estimated_price, estimated_duration_minutes)
JOIN public.service_categories c ON c.slug = s.slug
ON CONFLICT (category_id, name) DO NOTHING;
