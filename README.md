# Twiggy Genie — AI Food Ordering & MCP Server

An AI-powered full-stack food ordering & MCP platform built with **Next.js 16 (App Router + Turbopack)**, **Prisma**, **Neon PostgreSQL**, and **Tailwind CSS**.

## Architecture Overview

- **Commerce Engine (`src/lib/commerce.ts`)**: Shared business logic & code-enforced guardrails for 120 restaurants and 3,000 dishes across 6 cities (`Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`).
- **MCP Server (`POST /mcp`)**: Streamable HTTP JSON-RPC 2.0 endpoint authenticated per user via `Authorization: Bearer <token>`, exposing:
  - `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`
- **Eval Token API (`POST /api/eval/token`)**: Creates a fresh user with `{ diet, allergens, city, budget }` and returns `{ token }` for automated MCP testing.
- **Genie Web Agent (`POST /api/genie`)**: Multi-turn ordering assistant using the same commerce guardrails, with visible tool-call traces and cart sync.
- **Frontend (`/`, `/orders`, `/admin`, `/login`)**: 2-column POS/Marketplace UI, live order tracking simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`), and cookie-protected Admin Console.

## Getting a Test Token (MCP Bearer Auth)

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Use the returned `token` as `Authorization: Bearer <token>` when calling `POST /mcp`.

## Evaluation Results (`scripts/run-evals.ts`)

| Metric | Result |
| --- | --- |
| Intents Run | 25 |
| Task Success | 25 / 25 (100.0%) |
| Constraint Violations | 0 |
| Avg Tool Calls | 2.52 |
| Avg Latency | 3181.8 ms |
| Estimated LLM Cost | \$0.0000 (code-enforced guardrails) |

## Local Setup

1. Configure `.env`:
   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
   ADMIN_PASSWORD="your-strong-admin-password"
   SESSION_SECRET="your-random-session-secret"
   ```
2. Install, push schema, and seed the 120 restaurants + 3,000 dishes:
   ```bash
   npm install
   npx prisma db push
   npx prisma generate
   npm run db:seed
   ```
3. Run the app or evals:
   ```bash
   npm run dev
   npx tsx scripts/run-evals.ts
   ```
