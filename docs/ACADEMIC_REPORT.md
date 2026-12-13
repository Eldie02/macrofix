# MICROFIX: Smart Device Repair Management, Appointment Booking, Technician Dispatch & Business Analytics Platform

**Academic Capstone Documentation (Web Development & Database Management)**

---

## Chapter 1 — Introduction

### 1.1 Background of the Project
Independent smartphone and tablet repair shops in the Philippines typically rely on manual paper job orders, fragmented social media messages, and unverified payment screenshots. This leads to missed appointments, technician scheduling conflicts, unclear repair pricing, and inaccurate financial records. **MicroFix** ("Don't Replace It. Revive It.") is a full-stack web application designed to modernize cellphone repair operations across both **Walk-In Shop** and **On-Demand Home Service** workflows.

### 1.2 Problem Statement
1. Customers lack visibility into repair progress, upfront quotations, and verified payment balances.
2. Administrators struggle to prevent double-booked technicians and manually reconcile Cash and GCash receipts.
3. Unprotected customer addresses and unstructured spreadsheets create data privacy and financial integrity risks.

### 1.3 General Objective
To design, develop, test, and deploy a secure, responsive, role-based smart device repair management and technician dispatch platform backed by a normalized 3NF PostgreSQL database with Row Level Security (RLS).

### 1.4 Specific Objectives
- Implement strict three-role RBAC (`admin`, `staff`, `customer`) enforced at both Next.js Middleware and PostgreSQL RLS layers.
- Build a 5-step mobile-friendly booking wizard supporting multi-service selection (`appointment_services` M:N) and interactive map pinning for Home Service.
- Implement a diagnosis and versioned quotation approval workflow (`repair_quotes`) prior to chargeable repairs.
- Support Cash and manual GCash Transfer payments with partial payments, immutable refunds (`payment_refunds`), and Asia/Manila financial analytics with CSV/PDF exports.

### 1.5 Scope and Limitations
- **Included:** Walk-In and Home Service booking, OpenStreetMap/Leaflet geocoding and Google Maps navigation links, Cash and manual GCash proof verification, partial payments, refunds, audit logs, and CSV/PDF reporting.
- **Excluded (Deferred):** Automated online credit card / GCash API checkout gateways and continuous live GPS technician tracking (intentionally omitted for privacy and academic scope).

---

## Chapter 2 — System Analysis and Database Design

### 2.1 Functional Requirements
- **Customer:** Self-registration, device CRUD, saved addresses, 5-step booking, live tracking, quote approve/decline, GCash proof upload, payment history, and completed repair reviews.
- **Technician (Staff):** Admin-provisioned login only, view assigned jobs only, accept/decline assignments, open Google Maps navigation for home service, update 7-stage repair status, submit versioned quotations, upload before/after photos, and record received cash.
- **Administrator:** Full KPI command center, server-side technician provisioning, customer/staff activation, service/category CRUD, conflict-free technician dispatch, GCash verification/rejection with private signed receipt URLs, refund authorization, Asia/Manila revenue charts + CSV/PDF export, and audit logs.

### 2.2 Non-Functional Requirements
- **Security:** RLS enabled on all 16 tables; non-recursive `SECURITY DEFINER` role helpers; server-only service-role key; private Storage buckets with short-lived signed URLs; no role escalation via signup metadata.
- **Responsiveness:** Fully usable across 375px mobile, 768px tablet, 1280px laptop, and 1440px desktop viewports.

### 2.3 Database Architecture, ERD & Normalization
See [docs/ERD.md](./ERD.md) for the complete Crow's Foot ERD, UNF → 1NF → 2NF → 3NF derivation, and 16-table Data Dictionary.

---

## Chapter 3 — System Development

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts, Leaflet (OpenStreetMap + Nominatim), React Hook Form, Zod, Sonner, jsPDF + jspdf-autotable.
- **Backend & Database:** Supabase PostgreSQL, Supabase Auth (`@supabase/ssr`), PostgreSQL RLS, Triggers, Views, Private Storage Buckets, and Realtime subscriptions.
- **Dark SaaS Design System:** Primary `#050D15`, Surface `#0B1723`, Card `#101F2D`, Electric Lime Accent `#B7FF2A`, Cyan Accent `#24C8F5`.

---

## Chapter 4 — Testing and Results

Automated verification is implemented in `tests/finance-and-security.test.ts` (Vitest) covering:
1. Partial payment ledger arithmetic (`₱2,500 → ₱1,000 → ₱1,500 → ₱0`).
2. Exclusion of `pending_verification` and `rejected` GCash transactions from collected revenue.
3. Refund calculation and remaining refundable cap enforcement.
4. Conditional Zod validation for Walk-In vs Home Service map coordinates.
5. Static verification that all 16 tables enable RLS, signup trigger hardcodes `'customer'`, and M:N junction `appointment_services` enforces `UNIQUE(appointment_id, service_id)`.

---

## Chapter 5 — Conclusion and Recommendations

MicroFix successfully unifies Web Development and Database Management principles into a production-ready platform. Future enhancements may include automated PayMongo/GCash webhooks, SMS dispatch alerts, and opt-in technician ETA tracking.

---

## Appendices
- **Appendix A:** Complete SQL scripts in `supabase/` (`schema.sql`, `functions.sql`, `triggers.sql`, `policies.sql`, `views.sql`, `seed.sql`).
- **Appendix B:** Live application routes (`/`, `/services`, `/login`, `/register`, `/customer/*`, `/staff/*`, `/admin/*`).
- **Appendix C:** Demo Account Setup Instructions (see `README.md`).
- **Appendix D:** Role-Based User Manual (Customer, Technician, Administrator workflows).
- **Appendix E:** Automated Test Suite (`npm test`).
- **Appendix F:** AI-Use Declaration — AI engineering assistance was used during architecture planning, boilerplate generation, SQL policy review, and documentation formatting; all database design, business rules, and testing were reviewed and verified by the student developer.
