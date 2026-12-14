-- ==================== SCHEMA.SQL ====================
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

-- ==================== FUNCTIONS.SQL ====================
-- ============================================================================
-- MICROFIX — SECURE HELPER FUNCTIONS & BUSINESS LOGIC
-- ============================================================================

-- Non-recursive role lookup helper for RLS policies
CREATE OR REPLACE FUNCTION public.get_user_role(uid UUID DEFAULT auth.uid())
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = uid AND is_active = TRUE;
$$;

REVOKE ALL ON FUNCTION public.get_user_role(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_role(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = TRUE
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'staff' AND is_active = TRUE
  );
$$;

REVOKE ALL ON FUNCTION public.is_staff() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated;

-- Check whether current technician is actively assigned to an appointment
CREATE OR REPLACE FUNCTION public.is_assigned_technician(p_appointment_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_assignments sa
    WHERE sa.appointment_id = p_appointment_id
      AND sa.technician_id = auth.uid()
      AND sa.is_active = TRUE
      AND sa.assignment_status IN ('assigned', 'accepted', 'completed')
  );
$$;

REVOKE ALL ON FUNCTION public.is_assigned_technician(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_assigned_technician(UUID) TO authenticated;

-- Non-recursive profile visibility helper for RLS on public.profiles
CREATE OR REPLACE FUNCTION public.can_view_profile(target_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    target_profile_id = auth.uid()
    OR public.is_admin()
    OR (
      public.is_staff()
      AND EXISTS (
        SELECT 1
        FROM public.appointments a
        JOIN public.staff_assignments sa ON sa.appointment_id = a.id
        WHERE a.customer_id = target_profile_id
          AND sa.technician_id = auth.uid()
          AND sa.is_active = TRUE
      )
    )
    OR EXISTS (
      SELECT 1
      FROM public.appointments a
      JOIN public.staff_assignments sa ON sa.appointment_id = a.id
      WHERE a.customer_id = auth.uid()
        AND sa.technician_id = target_profile_id
        AND sa.is_active = TRUE
    );
$$;

REVOKE ALL ON FUNCTION public.can_view_profile(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_profile(UUID) TO authenticated;

-- Check whether a technician has a conflicting active schedule on the same date & time slot
CREATE OR REPLACE FUNCTION public.has_technician_schedule_conflict(
  p_technician_id UUID,
  p_date DATE,
  p_time_slot TEXT,
  p_exclude_appointment_id UUID DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_assignments sa
    JOIN public.appointments a ON a.id = sa.appointment_id
    WHERE sa.technician_id = p_technician_id
      AND sa.is_active = TRUE
      AND sa.assignment_status IN ('assigned', 'accepted')
      AND a.preferred_date = p_date
      AND a.preferred_time_slot = p_time_slot
      AND a.appointment_status NOT IN ('rejected', 'cancelled')
      AND a.repair_status <> 'completed'
      AND (p_exclude_appointment_id IS NULL OR a.id <> p_exclude_appointment_id)
  );
$$;

REVOKE ALL ON FUNCTION public.has_technician_schedule_conflict(UUID, DATE, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_technician_schedule_conflict(UUID, DATE, TEXT, UUID) TO authenticated;

-- Secure append-only audit logger
CREATE OR REPLACE FUNCTION public.write_audit_log(
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id TEXT,
  p_previous_values JSONB DEFAULT NULL,
  p_new_values JSONB DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    previous_values,
    new_values
  )
  VALUES (
    auth.uid(),
    p_action,
    p_entity_type,
    p_entity_id,
    p_previous_values,
    p_new_values
  );
END;
$$;

REVOKE ALL ON FUNCTION public.write_audit_log(TEXT, TEXT, TEXT, JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.write_audit_log(TEXT, TEXT, TEXT, JSONB, JSONB) TO authenticated;

-- Generic updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ==================== TRIGGERS.SQL ====================
-- ============================================================================
-- MICROFIX — DATABASE TRIGGERS (SIGNUP, SECURITY, REFUNDS, AUDIT)
-- ============================================================================

-- 1. SIGNUP TRIGGER: Always creates a 'customer' profile; NEVER trusts signup metadata for role.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, role, full_name, email, phone)
  VALUES (
    NEW.id,
    'customer',
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1)),
    NEW.email,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'phone'), '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Backfill any existing auth.users who signed up before the trigger was installed
INSERT INTO public.profiles (id, role, full_name, email, phone)
SELECT
  u.id,
  'customer',
  COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''), split_part(u.email, '@', 1)),
  u.email,
  NULLIF(TRIM(u.raw_user_meta_data->>'phone'), '')
FROM auth.users u
WHERE u.email IS NOT NULL
ON CONFLICT (id) DO NOTHING;

-- 2. PREVENT PRIVILEGE ESCALATION: Non-admins can never change role or is_active on profiles
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Unauthorized: Only administrators may change user roles.';
    END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Unauthorized: Only administrators may activate or deactivate accounts.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_role_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_role_escalation();

-- 3. PREVENT CONFLICTING TECHNICIAN ASSIGNMENTS
CREATE OR REPLACE FUNCTION public.validate_staff_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_date DATE;
  v_slot TEXT;
  v_tech_role TEXT;
BEGIN
  SELECT role INTO v_tech_role FROM public.profiles WHERE id = NEW.technician_id AND is_active = TRUE;
  IF v_tech_role IS DISTINCT FROM 'staff' THEN
    RAISE EXCEPTION 'Assigned user must be an active staff/technician account.';
  END IF;

  IF NEW.is_active = TRUE AND NEW.assignment_status IN ('assigned', 'accepted') THEN
    SELECT preferred_date, preferred_time_slot
      INTO v_date, v_slot
      FROM public.appointments
      WHERE id = NEW.appointment_id;

    IF public.has_technician_schedule_conflict(NEW.technician_id, v_date, v_slot, NEW.appointment_id) THEN
      RAISE EXCEPTION 'Technician already has an active assignment on % for slot %.', v_date, v_slot;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_staff_assignment ON public.staff_assignments;
CREATE TRIGGER trg_validate_staff_assignment
  BEFORE INSERT OR UPDATE ON public.staff_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_staff_assignment();

-- 4. PREVENT REFUNDS EXCEEDING REMAINING REFUNDABLE AMOUNT
CREATE OR REPLACE FUNCTION public.validate_payment_refund()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment_amount NUMERIC(10,2);
  v_payment_status TEXT;
  v_already_refunded NUMERIC(10,2);
BEGIN
  SELECT amount, status INTO v_payment_amount, v_payment_status
  FROM public.payments
  WHERE id = NEW.payment_id;

  IF v_payment_status <> 'completed' THEN
    RAISE EXCEPTION 'Refunds can only be issued against completed/verified payments.';
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_already_refunded
  FROM public.payment_refunds
  WHERE payment_id = NEW.payment_id
    AND status <> 'rejected'
    AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::UUID);

  IF NEW.status <> 'rejected' AND (v_already_refunded + NEW.amount) > v_payment_amount THEN
    RAISE EXCEPTION 'Refund amount (%.2f) exceeds remaining refundable balance (%.2f).',
      NEW.amount, (v_payment_amount - v_already_refunded);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_payment_refund ON public.payment_refunds;
CREATE TRIGGER trg_validate_payment_refund
  BEFORE INSERT OR UPDATE ON public.payment_refunds
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_payment_refund();

-- 5. AUTOMATIC AUDIT LOGGING ON CRITICAL TABLES
CREATE OR REPLACE FUNCTION public.audit_critical_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, new_values)
    VALUES (auth.uid(), TG_OP, TG_TABLE_NAME, NEW.id::TEXT, to_jsonb(NEW));
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, previous_values, new_values)
    VALUES (auth.uid(), TG_OP, TG_TABLE_NAME, NEW.id::TEXT, to_jsonb(OLD), to_jsonb(NEW));
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, previous_values)
    VALUES (auth.uid(), TG_OP, TG_TABLE_NAME, OLD.id::TEXT, to_jsonb(OLD));
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_payments ON public.payments;
CREATE TRIGGER trg_audit_payments
  AFTER INSERT OR UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.audit_critical_changes();

DROP TRIGGER IF EXISTS trg_audit_refunds ON public.payment_refunds;
CREATE TRIGGER trg_audit_refunds
  AFTER INSERT OR UPDATE ON public.payment_refunds
  FOR EACH ROW EXECUTE FUNCTION public.audit_critical_changes();

DROP TRIGGER IF EXISTS trg_audit_assignments ON public.staff_assignments;
CREATE TRIGGER trg_audit_assignments
  AFTER INSERT OR UPDATE ON public.staff_assignments
  FOR EACH ROW EXECUTE FUNCTION public.audit_critical_changes();

DROP TRIGGER IF EXISTS trg_audit_quotes ON public.repair_quotes;
CREATE TRIGGER trg_audit_quotes
  AFTER INSERT OR UPDATE ON public.repair_quotes
  FOR EACH ROW EXECUTE FUNCTION public.audit_critical_changes();

-- 6. UPDATED_AT TRIGGERS
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles', 'customer_addresses', 'devices', 'service_categories',
    'services', 'appointments', 'staff_assignments', 'repair_quotes',
    'payments', 'payment_refunds', 'business_settings'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_updated_at_%I ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_updated_at_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl, tbl
    );
  END LOOP;
END $$;

-- ==================== POLICIES.SQL ====================
-- ============================================================================
-- MICROFIX — ROW LEVEL SECURITY (RLS) POLICIES & SCHEMA GRANTS
-- Enabled on EVERY application table. Enforces strict RBAC at PostgreSQL level.
-- ============================================================================

-- Grant schema & table privileges so PostgreSQL delegates row access to RLS policies
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.service_categories, public.services, public.reviews, public.business_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repair_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repair_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- PROFILES
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (public.can_view_profile(id));

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- ----------------------------------------------------------------------------
-- CUSTOMER ADDRESSES (Strictly private to owner and admin)
-- ----------------------------------------------------------------------------
CREATE POLICY "addresses_owner_or_admin_all" ON public.customer_addresses
  FOR ALL TO authenticated
  USING (customer_id = auth.uid() OR public.is_admin())
  WITH CHECK (customer_id = auth.uid() OR public.is_admin());

-- ----------------------------------------------------------------------------
-- DEVICES
-- ----------------------------------------------------------------------------
CREATE POLICY "devices_select" ON public.devices
  FOR SELECT TO authenticated
  USING (
    customer_id = auth.uid()
    OR public.is_admin()
    OR (
      public.is_staff()
      AND EXISTS (
        SELECT 1
        FROM public.appointments a
        JOIN public.staff_assignments sa ON sa.appointment_id = a.id
        WHERE a.device_id = devices.id
          AND sa.technician_id = auth.uid()
          AND sa.is_active = TRUE
      )
    )
  );

CREATE POLICY "devices_customer_write" ON public.devices
  FOR INSERT TO authenticated
  WITH CHECK (customer_id = auth.uid() OR public.is_admin());

CREATE POLICY "devices_customer_update" ON public.devices
  FOR UPDATE TO authenticated
  USING (customer_id = auth.uid() OR public.is_admin())
  WITH CHECK (customer_id = auth.uid() OR public.is_admin());

CREATE POLICY "devices_customer_delete" ON public.devices
  FOR DELETE TO authenticated
  USING (customer_id = auth.uid() OR public.is_admin());

-- ----------------------------------------------------------------------------
-- SERVICE CATEGORIES & SERVICES (Public readable, Admin writable)
-- ----------------------------------------------------------------------------
CREATE POLICY "categories_public_read" ON public.service_categories
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE OR public.is_admin());

CREATE POLICY "categories_admin_write" ON public.service_categories
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "services_public_read" ON public.services
  FOR SELECT TO anon, authenticated
  USING (is_available = TRUE OR public.is_admin());

CREATE POLICY "services_admin_write" ON public.services
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- APPOINTMENTS
-- ----------------------------------------------------------------------------
CREATE POLICY "appointments_select" ON public.appointments
  FOR SELECT TO authenticated
  USING (
    customer_id = auth.uid()
    OR public.is_admin()
    OR public.is_assigned_technician(id)
  );

CREATE POLICY "appointments_customer_insert" ON public.appointments
  FOR INSERT TO authenticated
  WITH CHECK (
    (customer_id = auth.uid() AND appointment_status = 'pending' AND repair_status = 'awaiting_technician')
    OR public.is_admin()
  );

CREATE POLICY "appointments_update" ON public.appointments
  FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR public.is_assigned_technician(id)
    OR (customer_id = auth.uid() AND appointment_status IN ('pending', 'approved'))
  )
  WITH CHECK (
    public.is_admin()
    OR public.is_assigned_technician(id)
    OR (customer_id = auth.uid() AND appointment_status IN ('pending', 'cancelled'))
  );

-- ----------------------------------------------------------------------------
-- APPOINTMENT SERVICES (M:N Junction)
-- ----------------------------------------------------------------------------
CREATE POLICY "appt_services_select" ON public.appointment_services
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.is_assigned_technician(appointment_id)
    OR EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = appointment_services.appointment_id AND a.customer_id = auth.uid()
    )
  );

CREATE POLICY "appt_services_insert" ON public.appointment_services
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = appointment_services.appointment_id AND a.customer_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- STAFF ASSIGNMENTS
-- ----------------------------------------------------------------------------
CREATE POLICY "assignments_select" ON public.staff_assignments
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR technician_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = staff_assignments.appointment_id AND a.customer_id = auth.uid()
    )
  );

CREATE POLICY "assignments_admin_insert" ON public.staff_assignments
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "assignments_update" ON public.staff_assignments
  FOR UPDATE TO authenticated
  USING (public.is_admin() OR (technician_id = auth.uid() AND is_active = TRUE))
  WITH CHECK (public.is_admin() OR (technician_id = auth.uid() AND is_active = TRUE));

-- ----------------------------------------------------------------------------
-- REPAIR STATUS HISTORY
-- ----------------------------------------------------------------------------
CREATE POLICY "status_history_select" ON public.repair_status_history
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.is_assigned_technician(appointment_id)
    OR EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = repair_status_history.appointment_id AND a.customer_id = auth.uid()
    )
  );

CREATE POLICY "status_history_insert" ON public.repair_status_history
  FOR INSERT TO authenticated
  WITH CHECK (
    updated_by = auth.uid()
    AND (
      public.is_admin()
      OR public.is_assigned_technician(appointment_id)
    )
  );

-- ----------------------------------------------------------------------------
-- REPAIR QUOTES
-- ----------------------------------------------------------------------------
CREATE POLICY "quotes_select" ON public.repair_quotes
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR technician_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = repair_quotes.appointment_id AND a.customer_id = auth.uid()
    )
  );

CREATE POLICY "quotes_tech_or_admin_insert" ON public.repair_quotes
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (technician_id = auth.uid() AND public.is_assigned_technician(appointment_id))
  );

CREATE POLICY "quotes_update" ON public.repair_quotes
  FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR technician_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = repair_quotes.appointment_id AND a.customer_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR technician_id = auth.uid()
    OR (
      EXISTS (
        SELECT 1 FROM public.appointments a
        WHERE a.id = repair_quotes.appointment_id AND a.customer_id = auth.uid()
      )
      AND approval_status IN ('approved', 'declined', 'clarification_requested')
    )
  );

-- ----------------------------------------------------------------------------
-- PAYMENTS
-- ----------------------------------------------------------------------------
CREATE POLICY "payments_select" ON public.payments
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.is_assigned_technician(appointment_id)
    OR EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = payments.appointment_id AND a.customer_id = auth.uid()
    )
  );

-- Customers can ONLY submit GCash payments in 'pending_verification' status.
-- Staff can ONLY record Cash payments for their actively assigned appointments.
-- Admins can record either.
CREATE POLICY "payments_insert" ON public.payments
  FOR INSERT TO authenticated
  WITH CHECK (
    recorded_by = auth.uid()
    AND (
      public.is_admin()
      OR (
        method = 'gcash'
        AND status = 'pending_verification'
        AND verified_by IS NULL
        AND EXISTS (
          SELECT 1 FROM public.appointments a
          WHERE a.id = payments.appointment_id AND a.customer_id = auth.uid()
        )
      )
      OR (
        method = 'cash'
        AND status = 'completed'
        AND public.is_assigned_technician(appointment_id)
      )
    )
  );

-- ONLY Administrators can verify/reject GCash or update payment records.
CREATE POLICY "payments_admin_update" ON public.payments
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- PAYMENT REFUNDS (Admin ONLY can create or update refunds; never delete)
-- ----------------------------------------------------------------------------
CREATE POLICY "refunds_select" ON public.payment_refunds
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.payments p
      JOIN public.appointments a ON a.id = p.appointment_id
      WHERE p.id = payment_refunds.payment_id AND a.customer_id = auth.uid()
    )
  );

CREATE POLICY "refunds_admin_write" ON public.payment_refunds
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() AND authorized_by = auth.uid());

CREATE POLICY "refunds_admin_update" ON public.payment_refunds
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- NOTIFICATIONS
-- ----------------------------------------------------------------------------
CREATE POLICY "notifications_own" ON public.notifications
  FOR SELECT TO authenticated
  USING (recipient_id = auth.uid() OR public.is_admin());

CREATE POLICY "notifications_mark_read" ON public.notifications
  FOR UPDATE TO authenticated
  USING (recipient_id = auth.uid() OR public.is_admin())
  WITH CHECK (recipient_id = auth.uid() OR public.is_admin());

CREATE POLICY "notifications_insert" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR public.is_staff() OR recipient_id = auth.uid());

-- ----------------------------------------------------------------------------
-- AUDIT LOGS (Admin read-only; no updates or deletes allowed)
-- ----------------------------------------------------------------------------
CREATE POLICY "audit_logs_admin_read" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- REVIEWS
-- ----------------------------------------------------------------------------
CREATE POLICY "reviews_public_read" ON public.reviews
  FOR SELECT TO anon, authenticated
  USING (TRUE);

CREATE POLICY "reviews_customer_insert" ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    customer_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = reviews.appointment_id
        AND a.customer_id = auth.uid()
        AND a.repair_status = 'completed'
    )
  );

-- ----------------------------------------------------------------------------
-- BUSINESS SETTINGS (Public read, Admin update)
-- ----------------------------------------------------------------------------
CREATE POLICY "settings_public_read" ON public.business_settings
  FOR SELECT TO anon, authenticated
  USING (TRUE);

CREATE POLICY "settings_admin_update" ON public.business_settings
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- STORAGE POLICIES (Private Receipts & Repair Evidence)
-- ----------------------------------------------------------------------------
CREATE POLICY "payment_proofs_upload_owner" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'payment-proofs'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

CREATE POLICY "payment_proofs_read_owner_or_admin" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'payment-proofs'
    AND (
      (storage.foldername(name))[1] = auth.uid()::TEXT
      OR public.is_admin()
    )
  );

CREATE POLICY "repair_evidence_staff_or_admin_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'repair-evidence'
    AND (public.is_staff() OR public.is_admin())
  );

CREATE POLICY "repair_evidence_authorized_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'repair-evidence'
    AND (public.is_admin() OR public.is_staff() OR auth.uid() IS NOT NULL)
  );

-- ==================== VIEWS.SQL ====================
-- ============================================================================
-- MICROFIX — SQL VIEWS FOR DASHBOARD & ASIA/MANILA FINANCIAL REPORTING
-- ============================================================================

-- 1. Appointment Payment Summary View (Derived from payments + payment_refunds)
CREATE OR REPLACE VIEW public.v_appointment_payment_summary
WITH (security_invoker = true) AS
SELECT
  a.id AS appointment_id,
  a.reference_number,
  a.customer_id,
  COALESCE(a.final_total, a.estimated_total, 0)::NUMERIC(10,2) AS charge_total,
  COALESCE(SUM(CASE WHEN p.status = 'completed' THEN p.amount ELSE 0 END), 0)::NUMERIC(10,2) AS gross_collected,
  COALESCE(SUM(CASE WHEN p.method = 'gcash' AND p.status = 'pending_verification' THEN p.amount ELSE 0 END), 0)::NUMERIC(10,2) AS pending_gcash,
  COALESCE((
    SELECT SUM(pr.amount)
    FROM public.payment_refunds pr
    JOIN public.payments p2 ON p2.id = pr.payment_id
    WHERE p2.appointment_id = a.id AND pr.status = 'completed'
  ), 0)::NUMERIC(10,2) AS completed_refunds,
  GREATEST(
    0,
    COALESCE(SUM(CASE WHEN p.status = 'completed' THEN p.amount ELSE 0 END), 0)
    - COALESCE((
      SELECT SUM(pr.amount)
      FROM public.payment_refunds pr
      JOIN public.payments p2 ON p2.id = pr.payment_id
      WHERE p2.appointment_id = a.id AND pr.status = 'completed'
    ), 0)
  )::NUMERIC(10,2) AS net_collected,
  GREATEST(
    0,
    COALESCE(a.final_total, a.estimated_total, 0) - GREATEST(
      0,
      COALESCE(SUM(CASE WHEN p.status = 'completed' THEN p.amount ELSE 0 END), 0)
      - COALESCE((
        SELECT SUM(pr.amount)
        FROM public.payment_refunds pr
        JOIN public.payments p2 ON p2.id = pr.payment_id
        WHERE p2.appointment_id = a.id AND pr.status = 'completed'
      ), 0)
    )
  )::NUMERIC(10,2) AS outstanding_balance
FROM public.appointments a
LEFT JOIN public.payments p ON p.appointment_id = a.id
GROUP BY a.id;

-- 2. Daily Revenue View (Asia/Manila Timezone)
CREATE OR REPLACE VIEW public.v_daily_revenue_manila
WITH (security_invoker = true) AS
SELECT
  (p.created_at AT TIME ZONE 'Asia/Manila')::DATE AS report_date,
  COUNT(DISTINCT p.id) FILTER (WHERE p.status = 'completed') AS verified_payment_count,
  COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'completed' AND p.method = 'cash'), 0)::NUMERIC(10,2) AS cash_revenue,
  COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'completed' AND p.method = 'gcash'), 0)::NUMERIC(10,2) AS gcash_revenue,
  COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'completed'), 0)::NUMERIC(10,2) AS gross_revenue,
  COALESCE(SUM(p.amount) FILTER (WHERE p.method = 'gcash' AND p.status = 'pending_verification'), 0)::NUMERIC(10,2) AS pending_gcash_amount
FROM public.payments p
GROUP BY (p.created_at AT TIME ZONE 'Asia/Manila')::DATE
ORDER BY report_date DESC;

-- 3. Admin Dashboard KPI Summary View
CREATE OR REPLACE VIEW public.v_admin_dashboard_summary
WITH (security_invoker = true) AS
SELECT
  (SELECT COUNT(*) FROM public.profiles WHERE role = 'customer') AS total_customers,
  (SELECT COUNT(*) FROM public.profiles WHERE role = 'staff' AND is_active = TRUE) AS active_technicians,
  (SELECT COUNT(*) FROM public.appointments) AS total_appointments,
  (SELECT COUNT(*) FROM public.appointments WHERE appointment_status = 'pending') AS pending_appointments,
  (SELECT COUNT(*) FROM public.appointments WHERE repair_status IN ('on_the_way', 'arrived', 'diagnosing', 'awaiting_customer_approval', 'repairing')) AS active_repairs,
  (SELECT COUNT(*) FROM public.appointments WHERE repair_status = 'completed') AS completed_repairs,
  (SELECT COALESCE(SUM(amount), 0)::NUMERIC(10,2) FROM public.payments WHERE status = 'completed') AS gross_collected_revenue,
  (SELECT COALESCE(SUM(amount), 0)::NUMERIC(10,2) FROM public.payment_refunds WHERE status = 'completed') AS completed_refunds,
  (SELECT COALESCE(SUM(amount), 0)::NUMERIC(10,2) FROM public.payments WHERE method = 'gcash' AND status = 'pending_verification') AS pending_gcash_total,
  (SELECT COALESCE(SUM(outstanding_balance), 0)::NUMERIC(10,2) FROM public.v_appointment_payment_summary) AS total_outstanding_balance;

-- ==================== SEED.SQL ====================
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
