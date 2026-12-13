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
