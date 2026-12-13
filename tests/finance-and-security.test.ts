import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  computeAppointmentFinancials,
  getRemainingRefundableAmount,
} from "@/lib/utils/finance";
import { bookingSchema, gcashPaymentSchema } from "@/lib/validations/schemas";
import type { PaymentRecord, PaymentRefund } from "@/types/database";

const basePayment: Omit<PaymentRecord, "id" | "method" | "amount" | "status"> = {
  appointment_id: "11111111-1111-1111-1111-111111111111",
  recorded_by: "22222222-2222-2222-2222-222222222222",
  transaction_reference: null,
  proof_path: null,
  verified_by: null,
  verified_at: null,
  rejection_reason: null,
  notes: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe("MicroFix Financial Rules (Section 8 & 9)", () => {
  it("calculates partial payments accurately (PHP 2,500 -> 1,000 -> 1,500 -> 0)", () => {
    const first: PaymentRecord = {
      ...basePayment,
      id: "p1",
      method: "cash",
      amount: 1000,
      status: "completed",
    };

    const step1 = computeAppointmentFinancials(2500, [first]);
    expect(step1.grossCollected).toBe(1000);
    expect(step1.outstandingBalance).toBe(1500);
    expect(step1.status).toBe("partially_paid");

    const second: PaymentRecord = {
      ...basePayment,
      id: "p2",
      method: "gcash",
      amount: 1500,
      status: "completed",
      transaction_reference: "GCASH123456789",
    };

    const step2 = computeAppointmentFinancials(2500, [first, second]);
    expect(step2.grossCollected).toBe(2500);
    expect(step2.outstandingBalance).toBe(0);
    expect(step2.status).toBe("paid");
  });

  it("never counts pending_verification or rejected GCash payments as revenue", () => {
    const payments: PaymentRecord[] = [
      {
        ...basePayment,
        id: "p1",
        method: "gcash",
        amount: 2000,
        status: "pending_verification",
        transaction_reference: "GC9999999999",
      },
      {
        ...basePayment,
        id: "p2",
        method: "gcash",
        amount: 1500,
        status: "rejected",
        transaction_reference: "GC8888888888",
      },
    ];

    const summary = computeAppointmentFinancials(2000, payments);
    expect(summary.grossCollected).toBe(0);
    expect(summary.netCollected).toBe(0);
    expect(summary.pendingGcash).toBe(2000);
    expect(summary.outstandingBalance).toBe(2000);
    expect(summary.status).toBe("unpaid");
  });

  it("subtracts completed refunds from net collected and caps refundable amount", () => {
    const pay: PaymentRecord = {
      ...basePayment,
      id: "p1",
      method: "cash",
      amount: 3000,
      status: "completed",
    };
    const refunds: PaymentRefund[] = [
      {
        id: "r1",
        payment_id: "p1",
        authorized_by: "admin-1",
        amount: 1000,
        reason: "Partial service adjustment",
        status: "completed",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    const summary = computeAppointmentFinancials(3000, [pay], refunds);
    expect(summary.grossCollected).toBe(3000);
    expect(summary.completedRefunds).toBe(1000);
    expect(summary.netCollected).toBe(2000);
    expect(summary.status).toBe("partially_refunded");
    expect(getRemainingRefundableAmount(pay, refunds)).toBe(2000);
  });
});

describe("MicroFix Booking & Payment Validation", () => {
  it("allows walk-in bookings without home coordinates", () => {
    const res = bookingSchema.safeParse({
      device_id: "11111111-1111-1111-1111-111111111111",
      service_ids: ["22222222-2222-2222-2222-222222222222"],
      service_type: "walk_in",
      preferred_date: "2026-12-20",
      preferred_time_slot: "09:00 AM - 11:00 AM",
      issue_description: "Cracked OLED display after accidental drop.",
    });
    expect(res.success).toBe(true);
  });

  it("rejects home-service bookings without pinned coordinates", () => {
    const res = bookingSchema.safeParse({
      device_id: "11111111-1111-1111-1111-111111111111",
      service_ids: ["22222222-2222-2222-2222-222222222222"],
      service_type: "home_service",
      preferred_date: "2026-12-20",
      preferred_time_slot: "09:00 AM - 11:00 AM",
      issue_description: "Battery drains very quickly and swells.",
    });
    expect(res.success).toBe(false);
  });

  it("enforces GCash reference length", () => {
    const bad = gcashPaymentSchema.safeParse({
      appointment_id: "11111111-1111-1111-1111-111111111111",
      amount: 1500,
      transaction_reference: "123",
    });
    expect(bad.success).toBe(false);
  });
});

describe("PostgreSQL Schema & RLS Security Verification", () => {
  const policiesSql = fs.readFileSync(
    path.join(process.cwd(), "supabase/policies.sql"),
    "utf8"
  );
  const triggersSql = fs.readFileSync(
    path.join(process.cwd(), "supabase/triggers.sql"),
    "utf8"
  );
  const schemaSql = fs.readFileSync(
    path.join(process.cwd(), "supabase/schema.sql"),
    "utf8"
  );

  it("enables RLS on all 16 application tables", () => {
    const tables = [
      "profiles",
      "customer_addresses",
      "devices",
      "service_categories",
      "services",
      "appointments",
      "appointment_services",
      "staff_assignments",
      "repair_status_history",
      "repair_quotes",
      "payments",
      "payment_refunds",
      "notifications",
      "audit_logs",
      "reviews",
      "business_settings",
    ];

    for (const tbl of tables) {
      expect(policiesSql).toContain(
        `ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`
      );
    }
  });

  it("hardcodes customer role in signup trigger (no metadata privilege escalation)", () => {
    expect(triggersSql).toContain("'customer'");
    expect(triggersSql).not.toContain("raw_user_meta_data->>'role'");
  });

  it("includes M:N junction table appointment_services with unique constraint", () => {
    expect(schemaSql).toContain("CREATE TABLE IF NOT EXISTS public.appointment_services");
    expect(schemaSql).toContain("UNIQUE (appointment_id, service_id)");
  });
});
