# MicroFix — Smart Device Repair Management & Technician Dispatch Platform

> **"Don't Replace It. Revive It."**

MicroFix is a full-stack smart device repair management, appointment booking, technician dispatch, and financial analytics web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase PostgreSQL**.

---

## Key Features

- **Three Strict User Roles (RBAC + PostgreSQL RLS):**
  - **Customer:** Device management, saved addresses, 5-step Walk-In / Home Service booking wizard with interactive map pinning, live repair tracking, quotation approval/decline, manual GCash proof upload, payment history, and completed repair reviews.
  - **Staff / Technician:** Admin-provisioned accounts only, assigned-job isolation, Google Maps navigation links for authorized home-service jobs, 7-stage repair status progression, versioned diagnosis & quotation builder, before/after photo evidence uploads, and cash payment collection.
  - **Administrator:** Command center KPIs, server-side technician provisioning, customer & service catalog CRUD, conflict-free technician dispatch, manual GCash receipt verification via signed URLs, immutable refund management, Asia/Manila revenue analytics (Recharts) with CSV/PDF export, audit logs, and business settings.
- **Normalized 3NF PostgreSQL Schema (16 Tables):** Includes the M:N `appointment_services` junction table with historical price snapshots, `payment_refunds` ledger, triggers preventing privilege escalation & double-booking, SQL reporting views, and Row Level Security on every table.

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts, Leaflet (OpenStreetMap), React Hook Form, Zod, jsPDF
- **Backend & Database:** Supabase PostgreSQL, Supabase Auth, Row Level Security, Storage (Private Buckets + Signed URLs), Realtime
- **Testing & Deployment:** Vitest, GitHub, Vercel

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your Supabase project keys:
```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3. Initialize Supabase Database
Open your Supabase Dashboard → **SQL Editor** and execute the files in `supabase/` in this exact order:
1. `supabase/schema.sql`
2. `supabase/functions.sql`
3. `supabase/triggers.sql`
4. `supabase/policies.sql`
5. `supabase/views.sql`
6. `supabase/seed.sql`

### 4. Create Your First Administrator Account
1. Register a user via `/register` (the signup trigger creates a `customer` profile safely).
2. In Supabase SQL Editor, promote that account to `admin`:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'admin@microfix.ph';
   ```
3. Log in as Admin and create Technician accounts from **Admin → Users & Technicians → Create Technician Account**.

### 5. Run Locally & Test
```bash
npm run dev
npm test
npm run typecheck
npm run build
```

---

## Documentation
- [Entity-Relationship Diagram, 3NF Normalization & Data Dictionary](./docs/ERD.md)
- [Complete Academic Capstone Report (Chapters 1–5 & Appendices)](./docs/ACADEMIC_REPORT.md)

---

## Production Deployment (Vercel)
1. Push the repository to GitHub (`.env.local` is gitignored).
2. Import the repository into [Vercel](https://vercel.com).
3. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_APP_URL` in Vercel Project Settings → Environment Variables.
4. In Supabase Auth → URL Configuration, add your Vercel production domain (`https://your-app.vercel.app/auth/callback`) to Redirect URLs.
5. Deploy and verify login, booking, dispatch, payment verification, and report exports.
