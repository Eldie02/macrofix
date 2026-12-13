# MicroFix — Crow's Foot ERD, Normalization (UNF → 3NF) & Data Dictionary

## 1. Crow's Foot Entity-Relationship Diagram (Matches `supabase/schema.sql`)

```mermaid
erDiagram
    PROFILES ||--o{ CUSTOMER_ADDRESSES : "owns"
    PROFILES ||--o{ DEVICES : "registers"
    PROFILES ||--o{ APPOINTMENTS : "books"
    PROFILES ||--o{ STAFF_ASSIGNMENTS : "assigned_as_technician"
    PROFILES ||--o{ STAFF_ASSIGNMENTS : "dispatched_by_admin"
    PROFILES ||--o{ REPAIR_STATUS_HISTORY : "updates"
    PROFILES ||--o{ REPAIR_QUOTES : "prepares"
    PROFILES ||--o{ PAYMENTS : "records_or_verifies"
    PROFILES ||--o{ PAYMENT_REFUNDS : "authorizes"
    PROFILES ||--o{ NOTIFICATIONS : "receives"
    PROFILES ||--o{ AUDIT_LOGS : "performs"
    PROFILES ||--o{ REVIEWS : "writes"

    DEVICES ||--o{ APPOINTMENTS : "serviced_in"
    SERVICE_CATEGORIES ||--o{ SERVICES : "groups"
    APPOINTMENTS ||--|{ APPOINTMENT_SERVICES : "includes"
    SERVICES ||--o{ APPOINTMENT_SERVICES : "selected_in"

    APPOINTMENTS ||--o{ STAFF_ASSIGNMENTS : "dispatched_via"
    APPOINTMENTS ||--o{ REPAIR_STATUS_HISTORY : "tracks"
    APPOINTMENTS ||--o{ REPAIR_QUOTES : "quoted_by"
    APPOINTMENTS ||--o{ PAYMENTS : "paid_via"
    APPOINTMENTS ||--o{ NOTIFICATIONS : "triggers"
    APPOINTMENTS ||--o| REVIEWS : "rated_by"

    PAYMENTS ||--o{ PAYMENT_REFUNDS : "refunded_by"

    PROFILES {
        uuid id PK "FK -> auth.users(id)"
        text role "admin | staff | customer"
        text full_name
        text email UK
        text phone
        text avatar_url
        text specialization
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    CUSTOMER_ADDRESSES {
        uuid id PK
        uuid customer_id FK
        text label
        text formatted_address
        double latitude
        double longitude
        text landmarks
        boolean is_default
    }

    DEVICES {
        uuid id PK
        uuid customer_id FK
        text brand
        text model
        text device_type
        text color
        text description
    }

    SERVICE_CATEGORIES {
        uuid id PK
        text name UK
        text slug UK
        text description
        boolean is_active
        integer sort_order
    }

    SERVICES {
        uuid id PK
        uuid category_id FK
        text name
        text description
        numeric estimated_price
        integer estimated_duration_minutes
        boolean is_available
    }

    APPOINTMENTS {
        uuid id PK
        text reference_number UK
        uuid customer_id FK
        uuid device_id FK
        text service_type "walk_in | home_service"
        date preferred_date
        text preferred_time_slot
        text service_address
        double latitude
        double longitude
        text appointment_status
        text repair_status
        numeric estimated_total
        numeric final_total
    }

    APPOINTMENT_SERVICES {
        uuid id PK
        uuid appointment_id FK
        uuid service_id FK
        numeric booked_price
        integer estimated_duration_minutes
    }

    STAFF_ASSIGNMENTS {
        uuid id PK
        uuid appointment_id FK
        uuid technician_id FK
        uuid assigned_by FK
        text assignment_status
        boolean is_active
        timestamptz assigned_at
    }

    REPAIR_STATUS_HISTORY {
        uuid id PK
        uuid appointment_id FK
        text previous_status
        text new_status
        uuid updated_by FK
        text notes
        timestamptz created_at
    }

    REPAIR_QUOTES {
        uuid id PK
        uuid appointment_id FK
        uuid technician_id FK
        integer version
        text diagnosis
        text recommended_solution
        numeric estimated_amount
        text approval_status
    }

    PAYMENTS {
        uuid id PK
        uuid appointment_id FK
        uuid recorded_by FK
        text method "cash | gcash"
        numeric amount
        text status "pending_verification | completed | rejected"
        text transaction_reference UK
        text proof_path
        uuid verified_by FK
    }

    PAYMENT_REFUNDS {
        uuid id PK
        uuid payment_id FK
        uuid authorized_by FK
        numeric amount
        text reason
        text status "pending | completed | rejected"
    }

    NOTIFICATIONS {
        uuid id PK
        uuid recipient_id FK
        text title
        text message
        text type
        uuid appointment_id FK
        boolean is_read
    }

    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        text action
        text entity_type
        text entity_id
        jsonb previous_values
        jsonb new_values
    }

    REVIEWS {
        uuid id PK
        uuid appointment_id UK
        uuid customer_id FK
        uuid technician_id FK
        integer rating
        text comment
    }
```

---

## 2. Database Normalization (UNF → 1NF → 2NF → 3NF)

### Unnormalized Form (UNF) — Raw Paper Repair Slip
`RepairOrder(RefNo, CustomerName, CustomerPhone, CustomerEmail, DeviceBrand, DeviceModel, ServiceList["OLED Screen - 4800", "Battery - 1500"], CategoryList["Screen", "Battery"], ServiceType, Address, TechName, TechPhone, Payments["Cash 1000", "GCash 5300 Ref#9012"])`

**Problems:** Repeating groups (`ServiceList`, `Payments`), update anomalies, insertion anomalies, and deletion anomalies.

### First Normal Form (1NF)
- Eliminate repeating groups and ensure atomic values.
- Split multi-valued services into rows keyed by `(AppointmentID, ServiceID)` and split multiple payments into individual transaction rows.

### Second Normal Form (2NF)
- Remove partial dependencies on composite keys.
- In `(AppointmentID, ServiceID)`: `ServiceName` and `CategoryID` depend only on `ServiceID`, while `CustomerID`, `DeviceID`, and `PreferredDate` depend only on `AppointmentID`.
- Resulting separation: `appointments`, `services`, and the M:N junction table `appointment_services(id, appointment_id, service_id, booked_price, estimated_duration_minutes)` which preserves the historical price snapshot at booking time.

### Third Normal Form (3NF)
- Remove transitive dependencies (non-key attributes depending on other non-key attributes).
- `CategoryName` depends on `CategoryID` (not `ServiceID`) → extracted to `service_categories`.
- `CustomerName`, `CustomerPhone`, `TechName` depend on `ProfileID` → stored once in `profiles`.
- `DeviceBrand`, `DeviceModel` depend on `DeviceID` → stored in `devices`.
- `RefundAmount`, `RefundReason` depend on `RefundID` referencing `PaymentID` → separated into `payment_refunds` so original `payments` remain immutable.
- Derived balances (`net_collected`, `outstanding_balance`) are computed dynamically via `v_appointment_payment_summary` view rather than stored redundantly.

---

## 3. Data Dictionary Summary (16 Tables)

| # | Table | Primary Key | Key Foreign Keys | Purpose |
|---|---|---|---|---|
| 1 | `profiles` | `id (UUID)` | `auth.users(id)` | Stores Admin, Staff, and Customer identities & active state |
| 2 | `customer_addresses` | `id (UUID)` | `customer_id -> profiles(id)` | Saved customer home-service pins & landmarks |
| 3 | `devices` | `id (UUID)` | `customer_id -> profiles(id)` | Customer-registered smartphones, tablets, and devices |
| 4 | `service_categories` | `id (UUID)` | — | 10 repair categories (Screen, Battery, Water Damage, etc.) |
| 5 | `services` | `id (UUID)` | `category_id -> service_categories(id)` | Repair service catalog with estimated price & duration |
| 6 | `appointments` | `id (UUID)` | `customer_id`, `device_id` | Core walk-in & home-service repair bookings |
| 7 | `appointment_services` | `id (UUID)` | `appointment_id`, `service_id` | **M:N Junction** linking appointments to multiple services |
| 8 | `staff_assignments` | `id (UUID)` | `appointment_id`, `technician_id`, `assigned_by` | Dispatch history & active technician assignment |
| 9 | `repair_status_history` | `id (UUID)` | `appointment_id`, `updated_by` | Chronological repair milestone timeline |
| 10 | `repair_quotes` | `id (UUID)` | `appointment_id`, `technician_id` | Versioned technical diagnosis & customer approval quotes |
| 11 | `payments` | `id (UUID)` | `appointment_id`, `recorded_by`, `verified_by` | Cash & manual GCash payment transactions (supports partials) |
| 12 | `payment_refunds` | `id (UUID)` | `payment_id`, `authorized_by` | Immutable refund ledger linked to verified payments |
| 13 | `notifications` | `id (UUID)` | `recipient_id`, `appointment_id` | Realtime user notifications for bookings, quotes, payments |
| 14 | `audit_logs` | `id (UUID)` | `actor_id` | Append-only PostgreSQL security & financial audit trail |
| 15 | `reviews` | `id (UUID)` | `appointment_id`, `customer_id` | 1–5 star customer ratings for completed repairs |
| 16 | `business_settings` | `id (TEXT)` | — | Singleton shop info, hours, and official GCash instructions |
