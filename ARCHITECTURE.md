# Architecture — Twiggy Genie

## High-Level Architecture

```text
+-------------------------------------------------------------------+
|                     Next.js 16 App Router UI                      |
|   / (Marketplace + Genie Chat)   /orders   /admin   /login        |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|                     API & MCP Route Handlers                      |
|  /api/restaurants  /api/dishes  /api/orders  /api/profile         |
|  /api/auth/login   /api/auth/logout  /api/eval/token              |
|  /api/genie (Genie Agent)       /mcp (Streamable HTTP MCP)        |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|               Prisma Client (./src/generated/prisma)              |
|               Configured via prisma.config.ts (v6)                |
+---------------------------------+---------------------------------+
                                  |
          +-----------------------+-----------------------+
          | Runtime Queries                               | Schema Push / Migrations
          v                                               v
+-------------------------+                     +-------------------------+
| Neon Pooled Connection  |                     | Neon Direct Connection  |
|     (DATABASE_URL)      |                     |      (DIRECT_URL)       |
+-------------------------+                     +-------------------------+
```

---

## Data Model Summary (`prisma/schema.prisma`)

- **`User`**: Stores `id`, `email`, `name`, `passwordHash`, `token` (unique bearer token), `address`, `city`, `lat`, `lng`, `diet` (`veg` | `nonveg` | `jain` | `eggetarian`), `allergens` (`String[]`), and `defaultBudget`. Owns one `Cart`, many `Order`s, and `OrderConfirmation`s.
- **`Restaurant`**: Stores `id`, `name`, `city`, `cuisine`, `description`, `lat`, `lng`, `rating`, `openHours`, `isOpen`, and `priceBand`. Has many `Dish`es.
- **`Dish`**: Stores `id`, `name`, `priceInr`, `isVeg`, `vegType`, `jainFriendly`, `spiceLevel`, `allergens` (`String[]`), `prepMinutes`, and `rating`, linked to `Restaurant`.
- **`Cart` & `CartItem`**: Per-user persistent shopping cart (`userId` unique on `Cart`, unique `[cartId, dishId]` on `CartItem` with `quantity`).
- **`OrderConfirmation`**: Short-lived confirmation token (`id`, `userId`, `totalInr`, `expiresAt`, `used`) required by `place_order` to prevent unconfirmed orders.
- **`Order` & `OrderItem`**: Persistent order records with `status` (`PLACED`, `ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`), `etaMinutes`, `totalInr`, and line items.

---

## Key Technical Trade-Offs & Production Notes

1. **Pooled `DATABASE_URL` vs. Unpooled `DIRECT_URL`**
   - **Runtime (`DATABASE_URL`)**: Uses Neon's connection pooler (`-pooler` endpoint) to handle serverless concurrency in Vercel without exhausting PostgreSQL connection limits.
   - **Migrations / Schema Push (`DIRECT_URL`)**: Uses Neon's direct (unpooled) connection for `prisma db push` and migrations, avoiding advisory-lock and prepared-statement issues common with transaction poolers.

2. **Prisma v6 Config Migration (`prisma.config.ts`)**
   - `prisma.config.ts` centralizes schema path (`prisma/schema.prisma`), migrations path (`prisma/migrations`), and `datasource.url` via `env("DATABASE_URL")`.
   - The Prisma Client is generated into `./src/generated/prisma` with `binaryTargets = ["native", "rhel-openssl-3.0.x"]` so both local Windows/macOS development and Vercel's Linux runtime work seamlessly.

3. **Non-Blocking Vercel NFT File-Tracing Warnings**
   - During `next build` on Vercel, Next.js File Tracing (NFT) may emit warnings around Prisma's generated client binaries or dynamic imports. These are non-blocking as long as `rhel-openssl-3.0.x` is included in `binaryTargets` and `./src/generated/prisma` is committed/generated at build time.
