# NIGHTBITE Two-Website Production Architecture & Deployment Plan

## 1. Architectural Separation Overview

NIGHTBITE operates two completely independent web frontends inside the same pnpm/Turborepo monorepo, backed by a single unified API (`@nightbite/api`) and PostgreSQL database:

1. **Customer Storefront Website (`apps/web`)**
   - **Audience:** Campus hostel students (browse without registration; mandatory Google Sign-In + Hostel/Block/Room setup before checkout).
   - **Routes:** `/` (dual entry to Our Snacks & Order from Canteen), `/snacks`, `/fresh-meals`, `/categories/[slug]`, `/products/[slug]`, `/search`, `/cart`, `/checkout`, `/login`, `/dashboard`, `/orders`, `/orders/[orderId]`, `/account/*`, `/support`, and legal pages (`/privacy-policy`, `/terms`, etc.).
   - **Isolation:** Contains **zero** admin routes, **zero** staff management controls, and **zero** links to the internal Admin website.

2. **Dedicated Admin & Operations Website (`apps/admin`)**
   - **Audience:** Operations managers, canteen coordinators, inventory operators, finance staff, and super administrators.
   - **Capabilities:** Hostels & Blocks CRUD + kill switches, Orders grouped by Hostel with Block batching & status updates, SKU/Product CRUD, Analytics & operating hours configuration, Canteen Partner Kitchen management, FEFO Inventory Batches, Support Ticket queue & SLA resolution, and Finance Ledger / Audit Logs.
   - **Isolation:** Deployed as a separate Vercel project (`robots: noindex, nofollow`), isolated cookies/sessions, and strict role-based access enforcement (`ADMIN_ROLES`) on backend endpoints.

3. **Shared Backend API (`apps/api`) & Shared Packages (`packages/*`)**
   - Single PostgreSQL database (Supabase) serves both sites so hostel updates, product availability, stock adjustments, and customer orders stay synchronized immediately across domains.
   - Because browser `localStorage` is strictly isolated per domain (`nightbite-ashen.vercel.app` vs `nightbite-admin.vercel.app`), cross-website synchronization in production requires both frontends to configure `NEXT_PUBLIC_API_BASE_URL` pointing to the deployed `@nightbite/api` URL.

---

## 2. Shared Monorepo Package Structure

Both `apps/web` and `apps/admin` consume canonical workspace contracts:
- `@nightbite/api-client`: Typed HTTP client (`NightbiteApiClient`) with admin, storefront, order, and support ticket methods.
- `@nightbite/domain-types`: Shared TypeScript entity types (`Hostel`, `CatalogItem`, `Order`, etc.).
- `@nightbite/design-tokens`: Shared typography & semantic tokens.
- `@nightbite/web-ui`: Shared UI primitives.
- `@nightbite/validation`: Zod request/form schemas.

---

## 3. CORS & Environment Variable Configuration

### Backend (`apps/api`) Environment Variables
Set these on the hosted NestJS service (Render / Railway / Fly.io / VM):
- `DATABASE_URL` — PostgreSQL connection string
- `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` — Strong cryptographic signing secrets
- `WEB_BASE_URL` — Customer website origin, e.g. `https://nightbite-ashen.vercel.app`
- `ADMIN_BASE_URL` — Dedicated Admin website origin, e.g. `https://nightbite-admin.vercel.app`
- `CORS_ALLOWED_ORIGINS` — Optional comma-separated additional origins
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` — Managed Auth & DB keys

`apps/api/src/main.ts` dynamically constructs the CORS allowlist from `WEB_BASE_URL`, `ADMIN_BASE_URL`, and `CORS_ALLOWED_ORIGINS` with `credentials: true`.

### Customer Website (`apps/web`) Vercel Project
- **Root Directory:** `apps/web`
- **Build Config:** Uses `apps/web/vercel.json` (`pnpm turbo run build --filter=@nightbite/web`)
- **Environment Variables:**
  - `NEXT_PUBLIC_SITE_URL=https://nightbite-ashen.vercel.app`
  - `NEXT_PUBLIC_API_BASE_URL=https://<your-api-domain>/api/v1`
  - `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY` (for real Google OAuth)

### Admin Website (`apps/admin`) Vercel Project (Second Independent Vercel Project)
- **Root Directory:** `apps/admin`
- **Build Config:** Uses `apps/admin/vercel.json` (`pnpm turbo run build --filter=@nightbite/admin`)
- **Environment Variables:**
  - `NEXT_PUBLIC_API_BASE_URL=https://<your-api-domain>/api/v1`
  - `NEXT_PUBLIC_WEB_URL=https://nightbite-ashen.vercel.app`
- **Recommended Access Hardening:** Enable Vercel Authentication / Cloudflare Access (or IP allowlisting + staff MFA via Supabase Auth) in front of the Admin deployment domain before enabling live production operations.

---

## 4. Verification Before Production Cutover

1. Confirm `apps/web` contains no `/owner` routes or admin links.
2. Confirm `apps/admin` builds independently (`pnpm --filter @nightbite/admin build`) and healthcheck responds on `/api/health`.
3. Verify CORS preflight from both production origins against `apps/api`.
4. Verify an order placed on `apps/web` appears immediately in `apps/admin` under its selected Hostel & Block when both point to the live `apps/api` endpoint.
