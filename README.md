# QR-Based Cafe Table Ordering & Kitchen Display System (KDS)

A production-ready full-stack ordering and kitchen display system built for a 2-floor cafe (ground-floor kitchen/counter + 1st-floor customer seating).

## Architecture Overview

- **Frontend (`frontend/`)**: Next.js 15 (App Router), TypeScript, Tailwind CSS, Lucide Icons, `socket.io-client`, `qrcode`.
  - `/order?table={tableNumber}` — Mobile-first customer menu, locked table banner, server-priced checkout, Mock UPI / Razorpay modal, and static "Order Confirmed" receipt screen.
  - `/kitchen` — PIN-protected Ground-Floor Kitchen Display System with real-time Socket.io `new_order` alerts, Web Audio chime, auto-reconnect + resync, and one-tap **Mark as Served**.
  - `/admin` — Credential-protected Menu Manager (CRUD + one-tap In Stock / Out of Stock toggle) and Table/QR Code Generator (PNG download + printable cards).
- **Backend (`backend/`)**: Node.js, Express, Socket.io (used strictly for real-time paid order pushes to `/kitchen`), Prisma ORM, PostgreSQL, Razorpay SDK, Zod.

## Quick Start (Local Development)

### 1. Environment Setup
Copy `.env.example` to `.env` at the project root (and optionally `frontend/.env.local`):
```bash
cp .env.example .env
cp frontend/.env.example frontend/.env.local
```

Ensure PostgreSQL is running and `DATABASE_URL` in `.env` points to your database. Keep `MOCK_PAYMENT_MODE="true"` for local testing without live Razorpay keys.

### 2. Install Dependencies
```bash
npm install
```

### 3. Push Schema & Seed Data
Creates the PostgreSQL tables (`Table`, `MenuItem`, `Order`, `OrderItem`, `Payment`) and seeds **Tables 1–15 (1st Floor)** and **10 cafe menu items**:
```bash
npm run db:generate
npm run db:migrate -- --name init
npm run db:seed
```

### 4. Start Backend & Frontend
```bash
npm run dev
```
- Frontend: `http://localhost:3000`
- Backend API + Socket.io: `http://localhost:4000`

## Testing End-to-End Flow Locally

1. Open **Kitchen Display** at `http://localhost:3000/kitchen` and unlock with PIN `1234` (default `KITCHEN_PIN`).
2. Open **Customer Menu** on a phone or browser tab at `http://localhost:3000/order?table=12`.
3. Add items and proceed to checkout -> pay via **Mock UPI Payment**.
   - **Simulate Failed Payment** marks the order `FAILED` and does **not** notify `/kitchen`.
   - **Simulate Successful Payment** verifies payment on the backend, shows the static **Order Confirmed** receipt, and pushes `new_order` via Socket.io to `/kitchen` with an audible bell chime.
4. Open **Admin Panel** at `http://localhost:3000/admin` (`admin` / `change-me-strong-password`) to toggle item stock or print QR codes for tables.

## Switching to Live Razorpay UPI

1. Set `MOCK_PAYMENT_MODE="false"` and `NEXT_PUBLIC_MOCK_PAYMENT_MODE="false"`.
2. Fill in `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
3. Point Razorpay Webhooks to `POST https://<your-api-domain>/api/payments/webhook/razorpay` for `payment.captured`, `order.paid`, and `payment.failed`.
   - Webhook idempotency is enforced atomically in PostgreSQL (`paymentStatus === 'PAID'` check + conditional update) so duplicate webhook deliveries never push duplicate orders to `/kitchen`.
