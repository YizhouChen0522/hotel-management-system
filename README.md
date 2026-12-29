# Hotel Management System (Hotel PMS V1)

> Projected by **Yizhou (Johnny) Chen**

An enterprise-oriented, full-stack Hotel Property Management System (PMS) built with a **Spring Boot backend**, a **Staff Admin operations portal**, and a **Customer Public Web storefront & self-service portal**. The system covers end-to-end hotel operations—reservations, stays, room board and timeline, housekeeping and work orders, multi-ledger accounting, business date and night audit, HR/attendance/payroll, visual CMS publishing, and full bilingual (`zh-CN` / `en`) internationalization.

---

## Table of Contents

- [1. Background & Scope](#1-background--scope)
- [2. Architecture & Tech Stack](#2-architecture--tech-stack)
- [3. Core Modules](#3-core-modules)
- [4. Core Business Logic & Domain Invariants](#4-core-business-logic--domain-invariants)
- [5. Repository Structure](#5-repository-structure)
- [6. Local Development Setup](#6-local-development-setup)
- [7. Environment Variables](#7-environment-variables)
- [8. Automated Testing & Quality Checks](#8-automated-testing--quality-checks)
- [9. Production Deployment & Security Notes](#9-production-deployment--security-notes)

---

## 1. Background & Scope

Many simplified hotel prototypes stop at basic room and order CRUD, conflating reservation contracts with in-house stays and financial postings while omitting business-date accounting, concurrency safeguards, ledger immutability, and strict role boundaries.

Designed around realistic mid-to-large single-property hotel operations and accounting semantics, **V1** establishes the following engineering foundations:

- **Strict Domain Separation**: `Booking`, `Stay`, and `Folio` are modeled as independent entities with clear lifecycle and accounting boundaries.
- **Financial & Inventory Integrity**: Core financial ledgers follow append-only semantics with database-level `BEFORE DELETE` guards, pessimistic locking, idempotency keys, and dual-control approvals to prevent overselling, double posting, and over-collection/over-refund.
- **Dual-Surface Security & RBAC**: Staff operations and customer self-service run on isolated authentication surfaces with fine-grained RBAC, Redis-backed login rate limiting, and fail-closed JWT revocation.
- **Full Bilingual Internationalization**: Both frontends support seamless `zh-CN` / `en` switching while the backend exposes a locale-agnostic API contract with stable error, reason, and event codes.

---

## 2. Architecture & Tech Stack

```mermaid
flowchart LR
    subgraph Clients["Dual Frontend Applications"]
        Staff["Staff Admin (Vite + React)<br/>Port 5173"]
        Public["Customer Public Web (Next.js SSR/BFF)<br/>Port 3000"]
    end

    subgraph Backend["Core Backend Service"]
        API["Spring Boot 4.0.6 REST API<br/>JWT + RBAC + Domain Services<br/>Port 8080"]
    end

    subgraph Infra["Data & Infrastructure"]
        MySQL["MySQL 8.0+<br/>Flyway V1–V71 + Ledger Triggers<br/>Port 3306"]
        Redis["Redis<br/>Rate Limit / JWT Revocation / Cache<br/>Port 6379"]
        Media["CMS Local Media Storage"]
    end

    Staff -- "/api Proxy / REST" --> API
    Public -- "Server-side BFF (/api/[...path])" --> API
    API --> MySQL
    API --> Redis
    API --> Media
```

### Technology Stack

| Layer | Core Technologies & Versions | Notes |
| :--- | :--- | :--- |
| **Backend** | Java 17+ (JDK 21 runtime recommended), Spring Boot `4.0.6`, MyBatis `4.0.1`, Spring Security, JJWT `0.12.5`, Flyway | Domain services, REST API, transaction & concurrency control, scheduled reconciliation |
| **Database & Cache** | MySQL `8.0+`, Redis | 71 versioned Flyway migrations (`V1–V71`), trigger-enforced ledger immutability, Redis rate limiting / revocation / read caches |
| **Staff Admin** | React `19.2.8`, TypeScript `6.0`, Vite `8.3`, React Router `7`, `react-i18next` / `i18next`, `@puckeditor/core` | Front desk, housekeeping, finance, HR/payroll, and visual CMS workbench |
| **Customer Web** | Next.js `16.3.7` (App Router / Turbopack), React `19.2.8`, TypeScript `5`, Tailwind CSS `4`, `next-intl` | Public hotel site, room availability & booking, customer wallet, bookings/folios/invoices portal |

---

## 3. Core Modules

### Reservations & Front Desk
- **Full Reservation Lifecycle**: Customer self-service booking, staff direct booking, walk-in check-in, and group reservations with room blocks and rooming lists.
- **Dynamic Pricing & Cancellation Policies**: Date-based dynamic rates, booking-time price-lock snapshots, and configurable tiered cancellation refund policies.
- **In-House Stay & Checkout**: Primary guest registration checks, room assignment and room moves, single-night staff-confirmed stay extensions, early and standard checkout settlement.
- **Operational Visibility**: Room Board, Room Timeline, Staff exact search (by Booking ID / Stay ID / Room Number), and Front Desk Dashboard with actionable attention indicators.

### Housekeeping & Internal Operations
- **Room Turnover & Cleaning**: Checkout dirty-room turnover, stayover cleaning requests, and inspection release eligibility checks.
- **Work Orders & Task Inbox**: Maintenance work orders, cross-department task routing, assignments, and operational todos.

### Finance, Accounting & Night Audit
- **Wallet & Deposit Accounts**: Customer wallet (dual-control top-up approval and status controls), full reservation deposit payment/transfer/refund, and deposit settlement.
- **Folio & Invoicing**: Room and ancillary charge posting, adjustments/reversals, multi-channel payments, and invoice generation.
- **Cashier & Accounts Receivable**: Cash drawers, shift open/close and cash handover reconciliation, corporate/direct-bill AR accounts and cash collections, and hotel expense tracking.
- **Payment Recovery & Gateway Reconciliation**: Signed development Mock payment adapter, automated recovery polling, and gateway settlement batch reconciliation.
- **Business Date & Night Audit**: Independent hotel business date state machine, pre-audit blocker checks, nightly room revenue recognition, and daily financial summaries.

### Organization, HR & Payroll
- **Identity & Access Control**: User directory, employee onboarding approval, and role-based access (`CUSTOMER`, `STAFF`, `HR_ADMIN`, `FINANCE`, `MANAGER`, `OWNER`, `SUPER_ADMIN`).
- **Attendance & Leave**: Clock-in/clock-out, missing clock-out detection and retroactive correction, and leave approval workflows.
- **Payroll**: Pay-period calculation, earnings/deduction adjustments, uniform payout blocking on unresolved missing clock-outs, payslip approval, and payout records.

### Visual CMS & Internationalization
- **Visual Page Builder**: Puck-powered editor for creating, previewing, publishing, and unpublishing dynamic hotel pages; validated media upload and bilingual directory titles (`zh-CN` / `en` titles with selectable page body language).
- **Site-Wide Localization**: Persisted via the `hotel.locale` cookie (`zh-CN` / `en`) without changing business URLs or discarding unsaved form/CMS drafts.

---

## 4. Core Business Logic & Domain Invariants

The domain layer and MySQL schema enforce the following core rules:

1. **Booking / Stay / Folio Separation**
   - `Booking` governs reservation contracts and inventory allocation; `Stay` tracks physical occupancy; `Folio` records all financial receivables and settlements.
2. **Full Deposit & Nightly Pricing Snapshot**
   - Reservations require the full prescribed deposit to establish the booking and lock its nightly pricing snapshot. Subsequent market rate changes never retroactively alter locked reservation rates.
3. **Single-Night Staff-Confirmed Stay Extensions**
   - Extending an active stay requires guest request and staff confirmation, adding one night at a time at the active rate effective at confirmation rather than inheriting the original booking rate. Chained pre-confirmations cannot bypass multi-night price-lock rules, and Night Audit never auto-creates unconfirmed extensions or room charges.
4. **Independent Business Date & Night Audit Semantics**
   - The hotel Business Date runs independently of the OS clock in the configured hotel IANA timezone (default `America/New_York`). Overstaying guests trigger front-desk attention alerts without generating unconfirmed automatic charges or falsely blocking valid night audits; genuine accounting and arrival blockers remain enforced.
5. **Immutable Financial Ledgers & Concurrency Safety**
   - Append-only financial tables (`folio_item`, `payment`, `wallet_transaction`, `refund`, `deposit_payment`, `deposit_transfer`, `deposit_refund`, `ar_ledger_entry`, `cash_drawer_movement`, `payroll_payment`, etc.) are protected by database-level `BEFORE DELETE` triggers (completed in Flyway `V71`).
   - Critical money and inventory write endpoints require idempotency keys (`requestKey` / `Idempotency-Key`). Under high write contention (`409 DATA_CONFLICT`), clients can safely retry with the original idempotency key without duplicate postings.
6. **Authentication Surface Isolation & Fail-Closed Revocation**
   - Internal staff tokens and public customer tokens carry distinct `surface` claims to prevent cross-portal reuse; customer resource lookups enforce strict ownership and return `404` to prevent cross-account enumeration.
   - Read-only display caches degrade gracefully (fail-soft) if Redis is unavailable, whereas **JWT logout revocation is fail-closed**, rejecting tokens when revocation status cannot be verified.
7. **Locale-Agnostic API Contract**
   - Backend APIs emit stable `errorCode`, `errorParams`, enums, and event codes; `staff-admin` (`react-i18next`) and `public-web` (`next-intl`) handle all user-facing localization and parameter interpolation.

---

## 5. Repository Structure

```text
hotel management system/
├── README.md                          # Project overview, setup, and deployment guide
├── hotel-backend/                     # Spring Boot backend service
│   ├── pom.xml                        # Maven dependencies and build configuration
│   ├── mvnw / mvnw.cmd                # Maven Wrapper
│   ├── src/main/java/com/johnny/hotel/# Domain packages (ar, booking, businessdate, cashier,
│   │                                  # cms, finance, guest, hr, invoice, payment, payroll,
│   │                                  # room, security, stay, task, wallet, etc.)
│   ├── src/main/resources/
│   │   ├── application.yml            # Primary Spring Boot configuration
│   │   ├── mapper/                    # MyBatis XML mappers
│   │   └── db/migration/              # Flyway SQL migrations (V1__*.sql – V71__*.sql)
│   └── src/test/java/                 # Unit, isolated DB integration, concurrency & security tests
└── hotel-frontend/
    ├── i18n-tools/                    # Cross-frontend i18n resource & interpolation validators
    ├── staff-admin/                   # Staff portal (Vite + React + react-i18next + Puck)
    │   └── src/i18n/resources/        # Staff zh-CN / en translation bundles
    └── public-web/                    # Customer portal (Next.js + next-intl)
        └── src/i18n/resources/        # Customer zh-CN / en translation bundles
```

---

## 6. Local Development Setup

### 6.1 Prerequisites

- **JDK**: Java 17 or newer (compiled with `--release 17`; JDK 21 runtime recommended)
- **MySQL**: 8.0+ (default local port `3306`, `utf8mb4`)
- **Redis**: 5.0 / 6.0+ (default local port `6379`)
- **Node.js**: 20 LTS or newer (with npm)

### 6.2 Create the Local Database

Create an empty schema in MySQL. Flyway automatically applies all migrations (`V1–V71`) on first backend startup:

```sql
CREATE DATABASE hotel_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 6.3 Run the Backend Service (Port `8080`)

Set the required environment variables and start Spring Boot (PowerShell example; replace placeholders with local values):

```powershell
cd hotel-backend

$env:DB_URL = "jdbc:mysql://localhost:3306/hotel_management"
$env:DB_USERNAME = "<your-mysql-user>"
$env:DB_PASSWORD = "<your-mysql-password>"
$env:REDIS_HOST = "localhost"
$env:REDIS_PORT = "6379"
$env:REDIS_PASSWORD = "<your-redis-password>"
$env:JWT_SECRET = "<unique-random-key-of-at-least-32-bytes>"
$env:HOTEL_TIME_ZONE = "America/New_York"

# Option 1: Run via Maven
.\mvnw.cmd spring-boot:run

# Option 2: Package and run the executable JAR (use ./mvnw on Unix)
.\mvnw.cmd -DskipTests package
java -jar target/hotel-backend-0.0.1-SNAPSHOT.jar
```

Verify readiness with `GET http://localhost:8080/api/health/ready` (expects HTTP `200`).

### 6.4 Run Staff Admin (Port `5173`)

```powershell
cd hotel-frontend/staff-admin
npm ci
npm run dev
```

- Default URL: `http://localhost:5173`
- The Vite dev server proxies `/api` requests to `http://127.0.0.1:8080` by default (override with `STAFF_API_PROXY_TARGET` if needed).

### 6.5 Run Customer Public Web (Port `3000`)

```powershell
cd hotel-frontend/public-web
npm ci

# Development mode (hot reload)
npm run dev

# Or production mode (BACKEND_BASE_URL is required)
npm run build
$env:BACKEND_BASE_URL = "http://127.0.0.1:8080"
npm run start
```

- Default URL: `http://localhost:3000`
- Primary static navigation routes: `/hotel`, `/rooms`, `/booking`, `/dynamic`.

---

## 7. Environment Variables

> All example values below are placeholders, not usable credentials. Never reuse development keys or passwords in production, and never place server-side secrets in `VITE_*` or `NEXT_PUBLIC_*` variables.

### 7.1 Backend Variables

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `DB_URL` | Yes | — | Base MySQL JDBC URL, e.g. `jdbc:mysql://localhost:3306/hotel_management` (UTF-8 and UTC session timezone parameters are appended automatically) |
| `DB_USERNAME` | Yes | — | MySQL username |
| `DB_PASSWORD` | Yes | — | MySQL password |
| `JWT_SECRET` | Yes | — | HMAC signing secret (**minimum 32 bytes**) |
| `REDIS_HOST` | No | `localhost` | Redis host |
| `REDIS_PORT` | No | `6379` | Redis port |
| `REDIS_PASSWORD` | Yes | — | Redis password (set to empty string if local Redis has no password) |
| `SPRING_PROFILES_ACTIVE` | Prod | `default` | Set to `prod` in production environments |
| `HOTEL_TIME_ZONE` | No | `America/New_York` | IANA timezone governing hotel business date and wall clock |
| `JWT_EXPIRATION_MS` | No | `86400000` | JWT lifetime in milliseconds (default 24 hours) |
| `INTERNAL_ALLOWED_ORIGINS` | Prod | empty | Allowed CORS origins for Staff Admin (e.g. `https://<staff-host>`) |
| `PUBLIC_ALLOWED_ORIGINS` | Optional | empty | Set only if browsers call the backend directly; normally the Customer BFF proxies requests server-side |
| `CMS_MEDIA_LOCAL_ROOT` | No | `./data/cms-media` | Local directory for uploaded CMS media files |
| `CMS_MEDIA_MAX_BYTES` | No | `52428800` | Maximum uploaded CMS media file size in bytes (default 50 MB) |
| `MOCK_PAYMENT_WEBHOOK_SECRET` | Dev only | empty | Webhook signing secret for the development Mock payment adapter (disabled under `prod`) |
| `DB_POOL_MAX_SIZE` / `DB_POOL_MIN_IDLE` | No | Hikari defaults | Connection pool sizing overrides |
| `HOTEL_LOG_LEVEL` | No | `INFO` | Application log level for `com.johnny.hotel` (do not enable `DEBUG` in production) |

### 7.2 Frontend Variables

| Service | Variable | Description |
| :--- | :--- | :--- |
| **Customer (`public-web`)** | `BACKEND_BASE_URL` | **Required in production**, server-only (never prefix with `NEXT_PUBLIC_`), e.g. `http://<private-backend-host>:8080` |
| **Staff (`staff-admin`)** | `STAFF_API_PROXY_TARGET` | Local Vite dev proxy target (default `http://127.0.0.1:8080`) |
| **Staff (`staff-admin`)** | `VITE_BACKEND_BASE_URL` | Build-time backend base URL if the static Staff bundle calls the backend directly (configure matching `INTERNAL_ALLOWED_ORIGINS` on the backend) |

---

## 8. Automated Testing & Quality Checks

### 8.1 Backend Test Suites

Integration and concurrency suites automatically provision isolated temporary MySQL schemas and isolated Redis prefixes/ports so local development data in `hotel_management` is never modified:

```powershell
cd hotel-backend

# 1. Default unit tests
.\mvnw.cmd test

# 2. Unit + isolated MySQL integration/concurrency/security suites
#    (start a dedicated test Redis on port 16379 to run Redis integration tests as well)
.\mvnw.cmd test "-Dhotel.mysql.tests=true"

# 3. Full isolated-database domain suites (wallet, reservations, stays, folios,
#    finance, housekeeping, HR/payroll, CMS, and V1 release sign-off tests)
.\mvnw.cmd test "-Dhotel.wallet.dev.tests=true"
```

### 8.2 Frontend Verification

```powershell
# Staff Admin
cd hotel-frontend/staff-admin
npm run i18n:check
npm run lint
npm run build

# Customer Public Web
cd hotel-frontend/public-web
npm run i18n:check
npm run lint
npm run build
```

---

## 9. Production Deployment & Security Notes

1. **Private Networking & TLS Termination**
   - Keep MySQL, Redis, and the Spring Boot backend on private networks.
   - Terminate HTTPS at a trusted reverse proxy and forward only the intended public and staff routes.
2. **Build & Startup Sequence**
   - Start MySQL and Redis, then build the backend with `hotel-backend/mvnw.cmd -DskipTests package` (or `./mvnw -DskipTests package` on Unix).
   - Launch `java -jar hotel-backend/target/hotel-backend-0.0.1-SNAPSHOT.jar` with `SPRING_PROFILES_ACTIVE=prod` and production secrets. Flyway migrations run before the server accepts traffic.
   - Verify `GET /api/health/ready` returns HTTP `200`.
   - In `hotel-frontend/staff-admin`, run `npm ci && npm run build` and serve `dist/` with SPA fallback to `index.html`.
   - In `hotel-frontend/public-web`, run `npm ci && npm run build`, set `BACKEND_BASE_URL` at runtime, and run `npm run start`.
3. **Health & Readiness Probes**
   - `GET /api/health` checks only process liveness.
   - `GET /api/health/ready` verifies both MySQL and Redis connectivity. A `503` indicates a required dependency is unavailable. While display caches can fail soft, authentication rate limiting and fail-closed JWT revocation depend on Redis—treat readiness failures as deployment incidents and enable Redis persistence (e.g. AOF) in production.
4. **Flyway Production Policy**
   - The `prod` profile disables automatic Flyway baseline on a non-empty unmanaged schema. Review `db/migration/` history and take a full database backup before upgrading; do not point an initial production startup at an unversioned legacy database without a dedicated migration plan.
5. **Online Payment Provider Notice**
   - The only built-in online payment adapter in V1 is the signed development **MOCK** provider, which (along with its refund endpoint) is excluded from the `prod` profile.
   - Accepting live customer online payments requires integrating and independently verifying a production payment gateway; do not use a Mock webhook secret as a substitute for a real provider.
