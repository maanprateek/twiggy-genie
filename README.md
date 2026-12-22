# Twiggy Genie — AI Food Ordering & MCP Server

An AI-powered full-stack food ordering and MCP platform built with **Next.js 16 (App Router + Turbopack)**, **Prisma**, **Neon PostgreSQL**, and **Tailwind CSS** for the AccioJob India AI Open submission.

- **Live Deployment**: https://twiggy-genie-sage.vercel.app
- **Repository**: https://github.com/maanprateek/twiggy-genie

---

## Project Overview

Twiggy Genie exposes a full-stack food commerce backend, a remote Streamable HTTP **MCP server** (`POST /mcp`), and **Genie** (`POST /api/genie`), a multi-turn AI ordering assistant that enforces dietary, allergen, and budget guardrails in code.

---

## Local Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/maanprateek/twiggy-genie.git
   cd twiggy-genie
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your Neon PostgreSQL and auth values:
   ```bash
   cp .env.example .env
   ```

4. **Generate Prisma Client, push schema, and seed data**
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```

5. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## `.env.example`

Use placeholders only — never commit real credentials:

```env
DATABASE_URL="postgresql://USER:PASSWORD@POOLER_HOST/DATABASE?sslmode=require"
DIRECT_URL="postgresql://USER:PASSWORD@DIRECT_HOST/DATABASE?sslmode=require"
ADMIN_PASSWORD="your-admin-password"
SESSION_SECRET="your-random-session-secret"
```

---

## Test Logins & Access Notes

- **Customer Routes (Public)**:
  - `/` — 2-column POS/Marketplace UI with search, veg/cuisine filters, cart panel, and floating Genie assistant.
  - `/orders` — Order history and live order-status tracking (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
  - `/login` — Sign-in page for user and admin sessions.
- **Admin Route (Env-Protected)**:
  - `/admin` — Protected by `twiggy_admin` cookie authentication validated against `ADMIN_PASSWORD` and `SESSION_SECRET` from `.env`.
- **MCP Bearer Token (Automated / Eval Testing)**:
  ```bash
  curl -X POST http://localhost:3000/api/eval/token \
    -H "Content-Type: application/json" \
    -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
  ```
  Pass the returned `token` as `Authorization: Bearer <token>` when calling `POST /mcp`.

---

## Feature Status

| Area | Status | Notes |
| --- | --- | --- |
| **Catalog Scale** | Complete | 120 restaurants & 3,000 dishes across 6 cities (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`) |
| **Genie Assistant (`/api/genie`)** | Complete | Multi-turn natural-language ordering, budget/diet/allergen guardrails in code, cart sync & tool-call traces |
| **MCP Server (`POST /mcp`)** | Complete | Streamable HTTP JSON-RPC 2.0 with `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order` |
| **Persistent Orders** | Complete | PostgreSQL-backed `Cart`, `CartItem`, `OrderConfirmation`, `Order`, and `OrderItem` with status simulator |
| **Auth & Admin** | Complete | Per-user token isolation + cookie-protected `/admin` console and write endpoints |
| **Deployment** | Live | Deployed on Vercel (`https://twiggy-genie-sage.vercel.app`) with Neon PostgreSQL |

---

## Evaluation Results (`scripts/run-evals.ts`)

| Metric | Result |
| --- | --- |
| Intents Run | 25 |
| Task Success | 25 / 25 (100.0%) |
| Constraint Violations | 0 |
| Avg Tool Calls | 2.52 |
| Avg Latency | 3181.8 ms |
| Estimated LLM Cost | \$0.0000 (code-enforced guardrails) |

---

## AI Usage Log

- **AI Assistance**: Used AI coding assistance to scaffold the Next.js 16 App Router UI, design the Prisma schema, implement the `/api/genie` and `/mcp` endpoints, and generate the seed and evaluation scripts.
- **Manual Verification**: Verified TypeScript compilation (`npx tsc --noEmit`), production build (`npm run build`), database seeding (`npm run db:seed`), and end-to-end evaluation intents (`npx tsx scripts/run-evals.ts`) locally and on Vercel.
