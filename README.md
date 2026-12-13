# MicroFix — Smart Device Repair Management & Technician Dispatch Platform

> **"Don't Replace It. Revive It."**

MicroFix is a full-stack smart device repair management, appointment booking, technician dispatch, and financial analytics web application built with **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **Supabase PostgreSQL**.

- **Repository:** `https://github.com/Eldie02/macrofix`
- **Live Production URL (Vercel):** *(Update with your live `https://<your-app>.vercel.app` link after importing to Vercel)*

---

## Key Features & Role-Based Workflows

### 1. Customer Portal (`/customer`)
- **Authentication & Profile:** Self-registration (strictly provisioned as `customer` by PostgreSQL trigger), login, password reset, profile editing, and saved Home-Service address pins.
- **Device CRUD:** Register, edit, and remove smartphones, tablets, and supported smart devices.
- **5-Step Booking Wizard (`/customer/book`):** Multi-service selection (`appointment_services` M:N), Walk-In Hub vs. Home Service with interactive Leaflet/OpenStreetMap location pin, past-date prevention, and confirmation reference generation.
- **Live Repair Tracking & Quotations (`/customer/appointments`):** 7-stage milestone tracker with Supabase Realtime updates, quotation Approve / Decline / Ask Question actions, manual GCash proof upload to private Storage, and 5-star post-repair reviews.

### 2. Staff / Technician Portal (`/staff`)
- **Admin-Provisioned Access Only:** No public staff signup; technicians are created exclusively by administrators via server-side API.
- **Assigned-Job Isolation (`/staff/jobs`):** Row Level Security restricts visibility strictly to actively assigned jobs. Technicians must **Accept** an assignment before unlocking the repair workspace.
- **Repair Operations:** Authorized home-service map preview with 1-click Google Maps navigation, 7-stage status updates, versioned diagnosis & quotation builder, before/after photo evidence uploads, and physical Cash payment recording.

### 3. Administrator Command Center (`/admin`)
- **Live KPIs & Interactive Graphs (`/admin` & `/admin/finance`):** Recharts revenue area/bar charts (Cash vs. GCash in `Asia/Manila` timezone), Walk-In vs. Home Service breakdown, Appointment Pipeline chart, plus **CSV** and **PDF** report exports.
- **Approval-Gated Dispatch (`/admin/appointments`):** Admins must approve pending bookings before assigning technicians; PostgreSQL triggers prevent double-booking a technician in the same schedule slot.
- **Payment Center & GCash Verification (`/admin/payments`):** Inspect private GCash receipts via short-lived Signed URLs, approve or reject submissions, and issue immutable refunds via `payment_refunds`.
- **Users, Services, Audit Logs & Settings:** Server-side technician provisioning, full Category & Service CRUD, append-only `audit_logs`, and configurable shop & GCash instructions.

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React, Recharts, Leaflet (OpenStreetMap + Nominatim), React Hook Form, Zod, Sonner, jsPDF + jspdf-autotable
- **Backend & Database:** Supabase PostgreSQL, Supabase Auth (`@supabase/ssr`), Row Level Security (RLS), Triggers, SQL Views, Private Storage Buckets + Signed URLs, Realtime
- **Testing & Deployment:** Vitest, GitHub, Vercel

---

## Database & ERD Summary (3NF — 16 Tables)

Full Crow's Foot Mermaid ERD, UNF → 1NF → 2NF → 3NF proof, and complete Data Dictionary are available in [docs/ERD.md](./docs/ERD.md).

| Core Group | Tables | Key Relational & Security Highlights |
|---|---|---|
| **Identity & Access** | `profiles`, `customer_addresses`, `devices` | Linked 1:1 to `auth.users`; signup trigger hardcodes `'customer'`; role-escalation trigger blocks non-admin role edits |
| **Catalog & M:N Booking** | `service_categories`, `services`, `appointments`, `appointment_services` | True **M:N junction** (`appointment_services`) with `UNIQUE(appointment_id, service_id)` and `booked_price` historical snapshot |
| **Dispatch & Repair** | `staff_assignments`, `repair_status_history`, `repair_quotes`, `reviews` | Conflict-detection trigger prevents double-booked technicians; versioned quotes preserve full negotiation history |
| **Payments & Audit** | `payments`, `payment_refunds`, `notifications`, `audit_logs`, `business_settings` | Supports Cash, manual GCash, partial payments, and immutable refunds; RLS enabled on all 16 tables |

**Advanced SQL Objects:**
- **Triggers:** `on_auth_user_created` (auto-profile), `trg_prevent_profile_role_escalation`, `trg_validate_staff_assignment`, `trg_validate_payment_refund`, and automatic `audit_logs` triggers.
- **Views:** `v_appointment_payment_summary`, `v_daily_revenue_manila`, `v_admin_dashboard_summary`.

---

## Local Setup Guide

### 1. Clone & Install
```bash
git clone https://github.com/Eldie02/macrofix.git
cd macrofix
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` (never commit `.env.local`):
```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3. Initialize Supabase Database
Open **Supabase Dashboard → SQL Editor** and execute the files in `supabase/` in this exact order:
1. `supabase/schema.sql`
2. `supabase/functions.sql`
3. `supabase/triggers.sql`
4. `supabase/policies.sql`
5. `supabase/views.sql`
6. `supabase/seed.sql`

### 4. Create Demo Accounts
1. Register your admin account via `/register`, then promote it once in Supabase SQL Editor:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'admin@microfix.ph';
   ```
2. Log in as Admin (`/admin/users`) and create Technician accounts via **Create Technician Account**.
3. Register Customer accounts via `/register`.

### 5. Run & Verify
```bash
npm run dev
npm test
npm run typecheck
npm run build
```

---

## Documentation
- [Entity-Relationship Diagram, 3NF Normalization & Data Dictionary](./docs/ERD.md)
- [Academic Capstone Documentation (Chapters 1–5 & Appendices)](./docs/ACADEMIC_REPORT.md)

---

## Production Deployment (Vercel)
1. Import `https://github.com/Eldie02/macrofix` in [Vercel](https://vercel.com).
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_APP_URL` in **Vercel Project Settings → Environment Variables**.
3. In **Supabase → Authentication → URL Configuration**, set **Site URL** to your Vercel domain and add `https://<your-app>.vercel.app/**` to **Redirect URLs**.
4. Deploy and test Customer, Technician, and Admin workflows on both desktop and mobile.
