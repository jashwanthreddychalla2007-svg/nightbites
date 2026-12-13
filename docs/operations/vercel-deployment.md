# NIGHTBITE — Vercel Deployment Guide (Frontend Storefront & Portals)

## 1. Architecture Split (Frontend on Vercel + Backend on Container Hosting)
- **Vercel (Next.js Apps):** Deploy the customer storefront (`apps/web`) and optionally each staff/partner portal (`apps/partner`, `apps/rider`, `apps/operations`, `apps/finance`, `apps/admin`) as separate Vercel projects from this monorepo.
- **Backend (`apps/api`) & Worker (`apps/worker`):** Continue hosting on persistent Docker container infrastructure (e.g., Render via [render.yaml](file:///../../render.yaml) or managed container service in `ap-south-1` Mumbai) so webhook raw-body verification, database pooling, and background outbox polling remain reliable.

---

## 2. Step-by-Step Vercel Setup for `apps/web`
1. Go to **Vercel → Add New Project** and import `jashwanthreddychalla2007-svg/nightbites`.
2. Under **Root Directory**, click **Edit** and select:
   ```text
   apps/web
   ```
3. Vercel automatically picks up `apps/web/vercel.json`:
   - **Framework Preset:** Next.js
   - **Install Command:** `cd ../.. && pnpm install --frozen-lockfile`
   - **Build Command:** `cd ../.. && pnpm turbo run build --filter=@nightbite/web`
4. Set **Node.js Version** to **22.x** in Project Settings → General.
5. Add Environment Variable (optional until live backend is deployed; storefront falls back gracefully to sandbox catalog when omitted):
   - `NEXT_PUBLIC_API_BASE_URL=https://your-nightbite-api.example/api/v1`
6. Click **Deploy**.

---

## 3. Deploying Staff & Partner Portals (Optional Separate Vercel Projects)
Repeat the import flow for each portal using its respective Root Directory (`apps/partner`, `apps/rider`, `apps/operations`, `apps/finance`, `apps/admin`). Each portal contains its own `vercel.json` and sets `robots: noindex, nofollow`. Protect staging/production portal domains behind Vercel Deployment Protection or VPN/SSO before live pilot operations.
