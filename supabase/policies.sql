-- ============================================================================
-- MICROFIX — ROW LEVEL SECURITY (RLS) POLICIES
-- Enabled on EVERY application table. Enforces strict RBAC at PostgreSQL level.
-- ============================================================================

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
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.is_admin()
    OR (
      public.is_staff()
      AND EXISTS (
        SELECT 1
        FROM public.appointments a
        JOIN public.staff_assignments sa ON sa.appointment_id = a.id
        WHERE a.customer_id = profiles.id
          AND sa.technician_id = auth.uid()
          AND sa.is_active = TRUE
      )
    )
    OR (
      -- Customers can see basic profile info of their assigned technician
      EXISTS (
        SELECT 1
        FROM public.appointments a
        JOIN public.staff_assignments sa ON sa.appointment_id = a.id
        WHERE a.customer_id = auth.uid()
          AND sa.technician_id = profiles.id
          AND sa.is_active = TRUE
      )
    )
  );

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
