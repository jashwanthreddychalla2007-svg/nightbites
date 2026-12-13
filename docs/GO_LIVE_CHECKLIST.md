# NIGHTBITE — Production Market Go-Live Checklist

This checklist captures every external service, credential, and regulatory prerequisite needed before opening `https://nightbite-ashen.vercel.app/` for paid live student orders.

---

## 1. Google Login Linking (Customer Auth)
Because customer login is restricted to **Google Sign-In ONLY**, connect one of the following in **Vercel → Project Settings → Environment Variables**:
- **Option A — Direct Google OAuth 2.0:**
  - Create a Google Cloud Console **OAuth 2.0 Client ID** (Web application).
  - Authorized JavaScript origins: `https://nightbite-ashen.vercel.app`
  - Authorized Redirect URI: `https://nightbite-ashen.vercel.app/login`
  - Set `NEXT_PUBLIC_GOOGLE_CLIENT_ID=<your-client-id>.apps.googleusercontent.com`
- **Option B — Supabase Auth Google Provider:**
  - Enable Google under **Supabase → Authentication → Providers**.
  - Set Redirect URL to `https://nightbite-ashen.vercel.app/login`.
  - Set `NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co` (and `SUPABASE_URL`, `SUPABASE_JWT_SECRET` on the backend API).

## 2. Multi-Device Backend & Database Persistence
Vercel deploys `@nightbite/web` cleanly as the frontend. To synchronize Admin changes (Hostels, Blocks, Products, Stock) and customer Orders/Tickets across multiple phones and computers:
1. Provision managed PostgreSQL (e.g., Supabase Postgres) and run migrations in `database/migrations/` + `database/functions/` + `database/policies/` + initial seeds.
2. Host `apps/api` (NestJS REST backend) and `apps/worker` on a long-running Node service (e.g., Railway / Render / Fly.io) using `infrastructure/docker/`.
3. Set `NEXT_PUBLIC_API_BASE_URL=https://<your-api-domain>/api/v1` in Vercel.

## 3. Payments (COD vs Online UPI)
- **Pay at Room Door (COD / Cash or Runner UPI QR):** Ready for immediate hostel operations once hostel operations are authorized.
- **Automated Online UPI / Cards:** Enable `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and signed `RAZORPAY_WEBHOOK_SECRET` (or Cashfree equivalents) only after merchant KYC verification. Never set live keys without server-side signature verification.

## 4. Legal, Campus & Food Safety Pre-Launch Sign-Offs
- Written University authorization for each serviced hostel/block (`BH-13`, `BH-14`, etc.).
- Incorporated legal entity GSTIN & verified FSSAI licenses (replacing `[LEGAL_ENTITY_PENDING]` / placeholder numbers in `apps/web/src/data/catalog.ts` and footer).
- Verified grievance officer contact details (`Legal / Support / DPDP` pages).
- Production staff authentication (`MFA aal2`) enabled for the standalone Admin website (`apps/admin` / `ADMIN_BASE_URL`, replacing development credentials with verified Supabase RBAC sessions).
