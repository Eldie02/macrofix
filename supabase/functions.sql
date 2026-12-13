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
