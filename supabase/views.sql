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
