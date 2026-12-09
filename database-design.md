# Rafiki WasteOS — Database Design Documentation

> **Engine:** Neon Serverless PostgreSQL  
> **ORM:** Drizzle ORM (`server/db/schema/`)  
> **Environments:** Separate standalone Neon databases for Development (`rafikiWasteOS_dev`) and Production (`rafikiWasteOS`).

---

## 1. Core Design Principles

- **Audit Columns:** Primary business tables include `id` (UUID PK), `created_at`, `updated_at`, `is_deleted` (soft delete), and `deleted_at`.
- **Financial Precision:** All monetary values use `DECIMAL(12,2)` or `DECIMAL(14,2)`. Floating-point types are never used for currency or weights.
- **Historical Preservation:** Financial inflows (such as donor grant disbursements) are stored as **append-only transaction records** rather than overwriting previous balances.
- **Auditability:** Status transitions, financial receipts, and edits are logged in dedicated audit tables linked to the performing staff user (`users.id`).

---

## 2. Finance & NGO Donor Grant Management Schema (`server/db/schema/finance.ts`)

### 2.1 `projects` (NGO Donor Grants)
Stores donor-funded environmental grants and community recovery initiatives. Reused across **Donor Grant Management** (`/finance/grants`), **Finance Overview** (`/finance/overview`), **Income Streams** (`/finance/income`), and **NGO Donor Grant Audits** (`/finance/reports`).

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, defaultRandom | Unique grant identifier |
| `project_code` | `varchar(32)` | UNIQUE, NOT NULL | Human-readable grant reference (e.g., `GRT-2026-0041`) |
| `name` | `text` | NOT NULL | Grant title / initiative name |
| `donor_partner` | `varchar(128)` | NOT NULL | Funding NGO / donor organization name |
| `description` | `text` | Nullable | Detailed grant scope, objectives, and milestones |
| `donor_contact_email` | `text` | Nullable | Primary donor contact email |
| `donor_contact_phone` | `varchar(32)` | Nullable | Primary donor contact phone |
| `currency` | `varchar(8)` | NOT NULL, default `'KES'` | Grant currency (`KES`, `USD`, `EUR`, `GBP`) |
| `budget_amount` | `decimal(14,2)` | NOT NULL | Total budgeted grant commitment |
| `received_amount` | `decimal(14,2)` | NOT NULL, default `0.00` | Cumulative funds received (recomputed from `grant_disbursements`) |
| `spent_amount` | `decimal(14,2)` | NOT NULL, default `0.00` | Disbursed/utilized grant total |
| `target_tonnage` | `decimal(10,2)` | NOT NULL, default `0.00` | Environmental recovery target (tonnes) |
| `recovered_tonnage` | `decimal(10,2)` | NOT NULL, default `0.00` | Actual recovered tonnage (tonnes) |
| `start_date` | `date` | NOT NULL | Grant start date |
| `end_date` | `date` | NOT NULL | Expected grant end date |
| `status` | `project_status` enum | NOT NULL, default `'active'` | `active`, `completed`, `planning`, `on_hold`, `pending` |
| `beneficiaries_count` | `varchar(64)` | Nullable | Target community beneficiaries description |
| `notes` | `text` | Nullable | Operational or compliance notes |
| `created_by_user_id` | `uuid` | FK → `users.id` (`SET NULL`) | Staff member who registered the grant |
| `created_at` / `updated_at` | `timestamptz` | NOT NULL | Record lifecycle timestamps |
| `is_deleted` / `deleted_at` | `boolean` / `timestamptz` | NOT NULL (`false`) / Nullable | Soft-deletion audit columns |

---

### 2.2 `grant_disbursements` (Historical Grant Fund Receipts)
Maintains an **append-only financial transaction log** of every tranche/receipt received against a donor grant. Each insert atomically updates `projects.received_amount` without overwriting prior receipts.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, defaultRandom | Unique receipt ID |
| `project_id` | `uuid` | FK → `projects.id` (`CASCADE`), NOT NULL | Parent donor grant |
| `receipt_number` | `varchar(32)` | UNIQUE, NOT NULL | Auto-generated receipt code (e.g., `RCT-2026-48219`) |
| `amount` | `decimal(14,2)` | NOT NULL | Amount received in this tranche |
| `currency` | `varchar(8)` | NOT NULL, default `'KES'` | Currency of receipt |
| `received_date` | `date` | NOT NULL | Date funds were received |
| `payment_method` | `varchar(64)` | NOT NULL | Channel (`Bank Wire / SWIFT`, `M-Pesa Business Till`, etc.) |
| `payment_reference` | `varchar(128)` | Nullable | External SWIFT / bank / voucher reference |
| `notes` | `text` | Nullable | Tranche or milestone notes |
| `recorded_by_user_id` | `uuid` | FK → `users.id` (`SET NULL`) | Staff member who recorded the receipt |
| `recorded_by_name` | `varchar(128)` | Nullable | Snapshot of recorder's full name for audit permanence |
| `created_at` / `updated_at` | `timestamptz` | NOT NULL | Timestamps |
| `is_deleted` / `deleted_at` | `boolean` / `timestamptz` | NOT NULL (`false`) / Nullable | Soft deletion |

---

### 2.3 `grant_audit_logs` (Grant Lifecycle & Audit History)
Tracks every creation, edit, status transition, fund receipt, and archive action on a grant.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, defaultRandom | Unique audit entry ID |
| `project_id` | `uuid` | FK → `projects.id` (`CASCADE`), NOT NULL | Parent donor grant |
| `action` | `varchar(64)` | NOT NULL | `grant_created`, `grant_updated`, `status_changed`, `funds_received`, `grant_deleted` |
| `previous_status` | `varchar(32)` | Nullable | Status before transition (for `status_changed`) |
| `new_status` | `varchar(32)` | Nullable | Status after transition |
| `amount_delta` | `decimal(14,2)` | Nullable | Amount received (for `funds_received`) |
| `summary` | `text` | NOT NULL | Human-readable audit description |
| `performed_by_user_id` | `uuid` | FK → `users.id` (`SET NULL`) | Staff user who performed the action |
| `performed_by_name` | `varchar(128)` | Nullable | Snapshot of user's full name |
| `created_at` | `timestamptz` | NOT NULL | Event timestamp |

---

### 2.4 Related Finance Tables
- **`invoices`:** Accounts Receivable linked to `clients.id` (`CASCADE`). Tracks `invoice_number`, `amount`, `status` (`draft`, `pending`, `paid`, `overdue`, `cancelled`), `billing_period`, `issue_date`, `due_date`, `paid_date`, `payment_method`, `payment_reference`.
- **`expenses`:** Operating Expenditures (OPEX) optionally linked to `vehicles.id` (`SET NULL`) and `projects.id` (`SET NULL`) so project-specific spend rolls up cleanly into Grant Details.
- **`recyclable_inventory` (`server/db/schema/inventory.ts`):** Supplies live scrap sales revenue (`total_revenue > 0`) to Finance Overview, Income Streams, and P&L Reports.

---

## 3. Entity Relationships

```text
users (1) ──────────< projects (N)                  [created_by_user_id]
projects (1) ───────< grant_disbursements (N)       [project_id, CASCADE]
projects (1) ───────< grant_audit_logs (N)          [project_id, CASCADE]
projects (1) ───────< expenses (N)                  [project_id, SET NULL]
users (1) ──────────< grant_disbursements (N)       [recorded_by_user_id]
users (1) ──────────< grant_audit_logs (N)          [performed_by_user_id]
clients (1) ────────< invoices (N)                  [client_id, CASCADE]
vehicles (1) ───────< expenses (N)                  [vehicle_id, SET NULL]
```

---

## 4. Modular SaaS Architecture & Cross-Module Dependency Matrix

Rafiki WasteOS is architected so each core module (**Customers**, **Waste Management**, **Finance**, **Fleet Management**, and **Asset Management**) can operate independently or combine seamlessly when a tenant subscribes to multiple modules.

The canonical module registry and entitlement helpers live in [`lib/modules/registry.ts`](file:///c:/Users/HomePC/Desktop/my%20things/Antigravity/rafikiWasteOS/my-app/lib/modules/registry.ts).

| Module (`ModuleKey`) | Owned Tables | Standalone Capability | Optional Integrations (When Paired) |
| :--- | :--- | :--- | :--- |
| **Customers** (`customers`) | `clients`, `service_requests`, `complaints` | Full CRM, contracts, schedules, portal access, and support tickets without requiring Finance or Fleet. | Links to `collection_jobs` (Operations), `invoices` (Finance), and `assets` (Asset Management). |
| **Waste Management** (`waste`) | `waste_materials`, `recyclable_inventory` | Standalone material catalog, intake/sorting batches, stock tracking, and scrap sales (`intake_job_id` is nullable). | Auto-ingests completed `collection_jobs` (Operations) and feeds scrap sales revenue into Finance Overview, Income, and P&L Reports. |
| **Finance** (`finance`) | `invoices`, `expenses`, `projects`, `grant_disbursements`, `grant_audit_logs` | Invoices (QR + PDF), payments, OPEX expenses, donor grants, and period-based P&L (`expenses.vehicle_id` and `expenses.project_id` are nullable). | Joins `clients` (Customers) for billing details, `recyclable_inventory` (Waste) for scrap revenue, and `vehicles` (Fleet) for vehicle-attributed OPEX. |
| **Fleet Management** (`fleet`) | `vehicles` | Standalone light/heavy vehicle registry (tuk-tuks, motorbikes, pickups, trucks), driver assignments, and compliance renewals. | Optional `vehicle_id` (`SET NULL`) on `collection_jobs`, `routes`, and `expenses`. |
| **Asset Management** (`assets`) | `container_types`, `assets` | Standalone bin/skip inventory and depot machinery registry (`assigned_client_id` is nullable). | Computes client bin allocations when paired with `clients` (Customers). |

### Controlled Dependency Rules
1. **Cross-module Foreign Keys MUST be nullable (`ON DELETE SET NULL`)** unless one entity cannot exist without the other (e.g., `grant_disbursements.project_id` within the same Finance module).
2. **Never hardcode fallback counts or static data** when a companion module is empty or unsubscribed; always degrade gracefully to `0` or an explicit empty state.
3. **Use shared query services (`server/db/queries.ts`)** rather than duplicating SQL or business calculations across pages.

---

## 5. Multi-Tenant Isolation & Subscription Entitlements Blueprint

To support multiple independent SaaS organizations (tenants) without disrupting current single-tenant operations, the schema is designed for a progressive rollout:

1. **Tenant Registry (`tenants` — Planned):** `id (uuid PK)`, `slug (unique)`, `name`, `country_code`, `default_currency`, `status`, `created_at`.
2. **Module Subscriptions (`tenant_module_subscriptions` — Planned):** `id`, `tenant_id (FK -> tenants.id)`, `module_key (varchar)`, `is_enabled (boolean)`, `plan_tier`, `starts_at`, `expires_at`.
3. **Tenant Data Isolation:** Add `tenant_id (uuid NOT NULL, indexed)` to root tables (`users`, `clients`, `vehicles`, `assets`, `container_types`, `waste_materials`, `recyclable_inventory`, `routes`, `collection_jobs`, `invoices`, `expenses`, `projects`) and enforce `eq(table.tenantId, currentUser.tenantId)` in all server queries and Server Actions (backed by PostgreSQL Row-Level Security where appropriate).
4. **Runtime Module Gating:** [`lib/modules/registry.ts`](file:///c:/Users/HomePC/Desktop/my%20things/Antigravity/rafikiWasteOS/my-app/lib/modules/registry.ts) already provides `resolveEnabledModules()` and `isModuleEnabled()` so navigation, route guards, and cross-module UI widgets can toggle cleanly per tenant subscription.

---

## 6. Workspace Module Entitlements (`server/db/schema/entitlements.ts`)

Supports dedicated single-tenant deployments where Rafiki WasteOS Platform Owners privately assign, toggle, or schedule expiration for individual modules via `/platform-admin`.

### `workspace_module_entitlements`

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, defaultRandom | Unique entitlement row ID |
| `module_key` | `varchar(32)` | UNIQUE, NOT NULL | Canonical `ModuleKey` (`operations`, `customers`, `waste`, `finance`, `fleet`, `assets`, `reports`, `settings`) |
| `is_enabled` | `boolean` | NOT NULL, default `true` | Whether the module is active for this client workspace |
| `plan_tier` | `varchar(32)` | NOT NULL, default `'standard'` | Subscription tier (`starter`, `standard`, `enterprise`, `custom`) |
| `expires_at` | `date` | Nullable | Optional module expiration date (automatically disables module when passed) |
| `notes` | `text` | Nullable | Internal owner-only licensing/billing notes |
| `updated_by_email` | `varchar(255)` | Nullable | Platform owner email who last updated the entitlement |
| `created_at` / `updated_at` | `timestamptz` | NOT NULL | Audit timestamps |

- **Access Control:** `/platform-admin` and `server/actions/entitlements.ts` enforce `RAFIKI_PLATFORM_OWNER_EMAILS` (fail-closed in production; returns 404 to non-owners including client `super_admin`s).
