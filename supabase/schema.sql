-- ============================================================================
-- MICROFIX — NORMALIZED POSTGRESQL SCHEMA (3NF)
-- Execute Order: 1) schema.sql -> 2) functions.sql -> 3) triggers.sql
--                -> 4) policies.sql -> 5) views.sql -> 6) seed.sql
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES (1:1 with auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('admin', 'staff', 'customer')),
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  avatar_url TEXT,
  specialization TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_active ON public.profiles(is_active);

-- ----------------------------------------------------------------------------
-- 2. CUSTOMER ADDRESSES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (char_length(trim(label)) >= 2),
  formatted_address TEXT NOT NULL CHECK (char_length(trim(formatted_address)) >= 5),
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  landmarks TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer ON public.customer_addresses(customer_id);

-- ----------------------------------------------------------------------------
-- 3. DEVICES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  brand TEXT NOT NULL CHECK (char_length(trim(brand)) >= 2),
  model TEXT NOT NULL CHECK (char_length(trim(model)) >= 1),
  device_type TEXT NOT NULL DEFAULT 'smartphone' CHECK (device_type IN ('smartphone', 'tablet', 'other')),
  color TEXT,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_devices_customer ON public.devices(customer_id);

-- ----------------------------------------------------------------------------
-- 4. SERVICE CATEGORIES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.service_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  icon TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. SERVICES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.service_categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  description TEXT,
  estimated_price NUMERIC(10,2) NOT NULL CHECK (estimated_price >= 0),
  estimated_duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (estimated_duration_minutes >= 10),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (category_id, name)
);

CREATE INDEX IF NOT EXISTS idx_services_category ON public.services(category_id);
CREATE INDEX IF NOT EXISTS idx_services_available ON public.services(is_available);

-- ----------------------------------------------------------------------------
-- 6. APPOINTMENTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_number TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  device_id UUID NOT NULL REFERENCES public.devices(id) ON DELETE RESTRICT,
  service_type TEXT NOT NULL CHECK (service_type IN ('walk_in', 'home_service')),
  preferred_date DATE NOT NULL,
  preferred_time_slot TEXT NOT NULL,
  service_address TEXT,
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180)),
  location_instructions TEXT,
  issue_description TEXT NOT NULL CHECK (char_length(trim(issue_description)) >= 5),
  appointment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (appointment_status IN ('pending', 'approved', 'assigned', 'accepted', 'rejected', 'cancelled')),
  repair_status TEXT NOT NULL DEFAULT 'awaiting_technician'
    CHECK (repair_status IN (
      'awaiting_technician',
      'on_the_way',
      'arrived',
      'diagnosing',
      'awaiting_customer_approval',
      'repairing',
      'completed'
    )),
  rejection_reason TEXT,
  estimated_total NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (estimated_total >= 0),
  final_total NUMERIC(10,2) CHECK (final_total IS NULL OR final_total >= 0),
  before_photo_path TEXT,
  after_photo_path TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_home_service_location CHECK (
    service_type = 'walk_in'
    OR (
      service_address IS NOT NULL
      AND char_length(trim(service_address)) >= 5
      AND latitude IS NOT NULL
      AND longitude IS NOT NULL
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_appointments_customer ON public.appointments(customer_id);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON public.appointments(appointment_status);
CREATE INDEX IF NOT EXISTS idx_appointments_repair_status ON public.appointments(repair_status);
CREATE INDEX IF NOT EXISTS idx_appointments_schedule ON public.appointments(preferred_date, preferred_time_slot);
CREATE INDEX IF NOT EXISTS idx_appointments_created_at ON public.appointments(created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. APPOINTMENT SERVICES (M:N Junction Table with Historical Price Snapshot)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointment_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
  booked_price NUMERIC(10,2) NOT NULL CHECK (booked_price >= 0),
  estimated_duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (estimated_duration_minutes >= 10),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (appointment_id, service_id)
);

CREATE INDEX IF NOT EXISTS idx_appointment_services_appt ON public.appointment_services(appointment_id);
CREATE INDEX IF NOT EXISTS idx_appointment_services_service ON public.appointment_services(service_id);

-- ----------------------------------------------------------------------------
-- 8. STAFF ASSIGNMENTS (Preserves Assignment & Reassignment History)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  technician_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assigned_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assignment_status TEXT NOT NULL DEFAULT 'assigned'
    CHECK (assignment_status IN ('assigned', 'accepted', 'declined', 'reassigned', 'completed')),
  decline_reason TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_assignment_per_appointment
  ON public.staff_assignments(appointment_id)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_staff_assignments_tech ON public.staff_assignments(technician_id, is_active);

-- ----------------------------------------------------------------------------
-- 9. REPAIR STATUS HISTORY
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.repair_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  updated_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_repair_history_appt ON public.repair_status_history(appointment_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 10. REPAIR QUOTES (Versioned Diagnosis & Quotation History)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.repair_quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  technician_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  diagnosis TEXT NOT NULL,
  identified_problem TEXT NOT NULL,
  recommended_solution TEXT NOT NULL,
  required_parts TEXT,
  estimated_amount NUMERIC(10,2) NOT NULL CHECK (estimated_amount > 0),
  final_amount NUMERIC(10,2) CHECK (final_amount IS NULL OR final_amount >= 0),
  estimated_completion_hours NUMERIC(5,1) CHECK (estimated_completion_hours IS NULL OR estimated_completion_hours > 0),
  notes TEXT,
  approval_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'declined', 'clarification_requested', 'superseded')),
  customer_response_note TEXT,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (appointment_id, version)
);

CREATE INDEX IF NOT EXISTS idx_repair_quotes_appt ON public.repair_quotes(appointment_id);

-- ----------------------------------------------------------------------------
-- 11. PAYMENTS (Cash & Manual GCash Transfer — Supports Partial Payments)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE RESTRICT,
  recorded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  method TEXT NOT NULL CHECK (method IN ('cash', 'gcash')),
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'completed', 'rejected')),
  transaction_reference TEXT,
  proof_path TEXT,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_gcash_requires_reference_and_proof CHECK (
    method = 'cash'
    OR (
      transaction_reference IS NOT NULL
      AND char_length(trim(transaction_reference)) >= 6
      AND proof_path IS NOT NULL
      AND char_length(trim(proof_path)) >= 3
    )
  )
);

-- Prevent duplicate GCash transaction references across non-rejected records
CREATE UNIQUE INDEX IF NOT EXISTS uq_gcash_transaction_reference
  ON public.payments (UPPER(TRIM(transaction_reference)))
  WHERE method = 'gcash' AND status <> 'rejected' AND transaction_reference IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_appointment ON public.payments(appointment_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_created_at ON public.payments(created_at DESC);

-- ----------------------------------------------------------------------------
-- 12. PAYMENT REFUNDS (Separate Immutable Refund Ledger)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  authorized_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 5),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_refunds_payment ON public.payment_refunds(payment_id);

-- ----------------------------------------------------------------------------
-- 13. NOTIFICATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'system',
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON public.notifications(recipient_id, is_read, created_at DESC);

-- ----------------------------------------------------------------------------
-- 14. AUDIT LOGS (Append-Only System Activity Trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  previous_values JSONB,
  new_values JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id);

-- ----------------------------------------------------------------------------
-- 15. CUSTOMER REVIEWS (Supporting Table for Section 4.1 Customer Feedback)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL UNIQUE REFERENCES public.appointments(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  technician_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 16. BUSINESS SETTINGS (Supporting Singleton Table for Section 4.3 & 8.2)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.business_settings (
  id TEXT PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  business_name TEXT NOT NULL DEFAULT 'MicroFix Smart Device Repair',
  slogan TEXT NOT NULL DEFAULT 'Don''t Replace It. Revive It.',
  shop_address TEXT NOT NULL DEFAULT '2F CyberTech Hub, Ayala Avenue, Makati City, Metro Manila',
  shop_latitude DOUBLE PRECISION NOT NULL DEFAULT 14.5547,
  shop_longitude DOUBLE PRECISION NOT NULL DEFAULT 121.0244,
  contact_phone TEXT NOT NULL DEFAULT '+63 917 824 5590',
  contact_email TEXT NOT NULL DEFAULT 'support@microfix.ph',
  operating_hours TEXT NOT NULL DEFAULT 'Mon–Sat: 9:00 AM – 7:00 PM | Sun: 10:00 AM – 5:00 PM',
  gcash_account_name TEXT NOT NULL DEFAULT 'MICROFIX REPAIR SERVICES',
  gcash_account_number TEXT NOT NULL DEFAULT '0917-824-5590',
  gcash_instructions TEXT NOT NULL DEFAULT 'Send the exact repair amount via GCash Express Send, save your receipt screenshot, and enter the 13-digit GCash Reference Number below. Do NOT share your MPIN or OTP.',
  walk_in_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  home_service_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- SUPABASE STORAGE BUCKETS (Private by default)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('payment-proofs', 'payment-proofs', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('repair-evidence', 'repair-evidence', FALSE, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;
