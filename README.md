# RailLine

An intercity rail e-ticketing web application built with Next.js (App Router), TypeScript, Tailwind CSS v4, and Node's built-in `node:sqlite`.

## Features

- **Journey Search & Rolling Schedule**: Search intercity trains across a 10-day advance booking window (`today` through `+10` days in UTC+6) with per-class live segment seat counts.
- **Segment-Level Seat Locking**: Atomic SQLite transactions (`seat_segment_locks`) track occupancy per route leg, allowing disjoint segments on the same seat while blocking overlapping legs.
- **5-Minute Seat Holds & Quotas**: Interactive coach seat maps (`2x2`, `2x3`, `cabin_4`, `cabin_2`) lock up to 4 seats for 5 minutes and enforce daily/peak anti-hoarding booking limits (`2` transactions and `8` seats per day; `1` transaction during peak windows).
- **Fare & Refund Engine**: Computes class multipliers, extra-coach surcharges (`20%` for `SHOVAN`/`SHULOV`/`S_CHAIR`, `30%` for upper classes), `15%` VAT, BDT `20.00`/seat non-refundable service charge, and time-tiered domestic/international refund deductions.
- **Authentication & Verification**:
  - Sign in, NID registration with SMS OTP, Birth Certificate / Foreign Passport registration with 2 MB magic-byte-validated JPG/PNG uploads, and OTP password reset.
  - HMAC-SHA256 signed `HttpOnly` session cookies with token revocation (`revoked_tokens`), `scrypt` password hashing, and sliding-window rate limiting.
- **Payments, E-Tickets & Refunds**:
  - Idempotent checkout supporting 9 payment providers (`bKash`, `Nagad`, `Rocket`, `Upay`, `Tap`, `Visa`, `MasterCard`, `AMEX`, `DBBL Nexus`) plus an HMAC-SHA256 webhook handler (`/api/payments/webhook`).
  - Streamed PDF 1.4 e-ticket downloads (`GET /api/bookings/[pnr]/ticket`) restricted to `issued` bookings.
  - Purchase history with OTP-verified online cancellation/refunds and counter-printed ticket guards.
- **Public Info & Support**: Public train schedule & route stop timeline (`/train-information`), online & counter ticket verification (`/verify-ticket`), support dispute intake (`/contact-us`), Terms & Conditions, and Privacy Policy.

## Tech Stack

- **Framework**: Next.js 16 (`^16.0.0`), React 19 (`^19.1.0`), TypeScript (`^5.8.3`)
- **Styling & Icons**: Tailwind CSS v4 (`@tailwindcss/postcss`), `lucide-react`
- **Database**: `node:sqlite` (WAL mode, foreign keys enabled, 3NF schema in `src/db/client.ts`)
- **Validation**: Zod (`^4.6.7`)
- **Testing**: Vitest (`^5.1.2`), Playwright (`^1.52.0`), `@axe-core/playwright`

## Getting Started

### Prerequisites

- Node.js 22+ (with `node:sqlite` and `--experimental-strip-types` support; verified on `v26.13.1`)
- npm

### Installation & Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` from `.env.example` and set required environment variables:

   ```bash
   cp .env.example .env.local
   ```

   Environment variables defined in `.env.example`:

   | Variable | Purpose |
   | --- | --- |
   | `SQLITE_PATH` | Local SQLite database file path (defaults to `./data/railline.db`) |
   | `DATABASE_URL` | Optional Postgres connection string for production deployments |
   | `SESSION_SECRET` | Secret key (16+ chars) for signing session tokens and OTP hashes |
   | `PAYMENT_WEBHOOK_SECRET` | HMAC-SHA256 secret for verifying `/api/payments/webhook` payloads |
   | `ALLOW_TEST_OTP_ECHO` | Set `"true"` in local/test runs to return `devOtp` in API responses |
   | `ALLOW_DEMO_PAYMENT_SIMULATION` | Set `"true"` in local/test runs to allow simulated checkout outcomes |
   | `NEXT_PUBLIC_APP_URL` | Base application URL (e.g., `http://localhost:3000`) |
   | `BKASH_RECEIVER_NUMBER` | Receiver wallet number shown for bKash checkout |

3. Seed the local SQLite database:

   ```bash
   npm run db:seed
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server on port `3000` |
| `npm run build` | Create optimized production build |
| `npm run start` | Start production server from `.next/` |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run test:unit` | Run Vitest unit and repository integration tests |
| `npm run test:e2e` | Run Playwright end-to-end and accessibility tests |
| `npm run db:seed` | Initialize and seed the local SQLite database |

## Seeded Demo Data

When initialized, `src/db/seed.ts` populates 12 stations, 10 seat classes, 7 trains (`SUBORNO EXPRESS` 701/702, `SONAR BANGLA EXPRESS` 787, `PARABAT EXPRESS` 717, `SILKCITY EXPRESS` 753, `COXS BAZAR EXPRESS` 813, `INTERNATIONAL EXPRESS` 801), and rolling trip instances:

- **Demo Accounts** (password: `DemoPass#2026`):
  - `01700000001` — Amina Rahman
  - `01700000002` — Tariq Hasan
- **Sample Online PNRs** (owned by `01700000001`):
  - `RL900101` — Upcoming issued online ticket (eligible for online refund)
  - `RL900102` — Upcoming counter-printed ticket (blocked from online refund)
  - `RL900103` — Past journey ticket
- **Sample Counter Ticket**:
  - `CT800501` — `SUBORNO EXPRESS` (`702`), Dhaka to Chattogram (`S_CHAIR`)

## Project Structure

```text
├── e2e/                     # Playwright E2E and axe accessibility specs
├── scripts/                 # Node seed CLI wrapper (run-seed.mjs)
├── src/
│   ├── __tests__/           # Vitest domain & repository integration tests
│   ├── app/
│   │   ├── api/             # REST route handlers (auth, trips, holds, bookings, payments, support)
│   │   ├── book/[tripId]/   # Interactive seat selection, passenger manifest & checkout flow
│   │   ├── contact-us/      # Support hotlines, refund policy modal & dispute submission
│   │   ├── login/           # Standalone sign-in, password recovery & help modal
│   │   ├── privacy-policy/  # Privacy policy page
│   │   ├── purchase-history/# Ticket history, PDF downloads & OTP refund flow
│   │   ├── register/        # NID & Birth Certificate/Passport registration pages
│   │   ├── search/          # Live train availability results
│   │   ├── terms-and-conditions/
│   │   ├── train-information/
│   │   └── verify-ticket/   # Online & counter ticket verification
│   ├── components/          # Client components, PortalShell, LocaleContext & UI primitives
│   ├── db/                  # SQLite connection, schema creation & seed data
│   ├── domain/              # Pure booking rules, fare/refund pricing, types & PDF 1.4 generator
│   ├── lib/                 # Auth cookies/tokens, OTP, rate limiter, captcha & HTTP helpers
│   └── repositories/        # Auth, catalog & booking transactional database operations
├── .env.example
├── next.config.ts
├── playwright.config.ts
├── tsconfig.json
└── vitest.config.ts
```
