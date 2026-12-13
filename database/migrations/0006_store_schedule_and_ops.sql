-- ============================================================================
-- NIGHTBITE — Migration 0006: Overnight Store Schedule, Operations & Riders
-- ============================================================================

-- 1. Allow overnight closing times (e.g. 18:30 -> 02:00 (+1d) or 09:00 -> 02:00 (+1d))
DO $$
DECLARE
  c_name TEXT;
BEGIN
  FOR c_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'operating_hours'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%closes_at%'
  LOOP
    EXECUTE format('ALTER TABLE operating_hours DROP CONSTRAINT IF EXISTS %I', c_name);
  END LOOP;
END $$;

ALTER TABLE operating_hours
  ADD CONSTRAINT operating_hours_open_close_diff CHECK (opens_at <> closes_at);

-- 2. Extend riders so Admin Delivery Staff management can onboard campus riders directly
ALTER TABLE riders ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE riders
  ADD COLUMN IF NOT EXISTS display_name TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS assigned_hostel_code TEXT DEFAULT 'ALL';

-- 3. Default store availability mode & schedule settings
INSERT INTO application_settings (key, value_json, description, is_public) VALUES
  (
    'store.operations',
    '{"availabilityMode":"AUTO","manualReason":"","timezone":"Asia/Kolkata"}'::jsonb,
    'Live store availability override mode (AUTO, MANUAL_OPEN, MANUAL_CLOSED)',
    TRUE
  )
ON CONFLICT (key) DO NOTHING;

-- 4. Seed default banners & coupons if none exist yet
INSERT INTO banners (campus_id, title, subtitle, cta_label, cta_href, image_url, theme_variant, sort_order, is_active)
SELECT c.id,
       'Midnight Pantry & Fresh Hostel Kitchen',
       'Snacks from our hostel store and hot meals from campus canteen — one checkout, room delivery.',
       'Explore Snacks',
       '/snacks',
       '/images/brand/banner-late-night.svg',
       'modern',
       1,
       TRUE
FROM campuses c
WHERE c.code = 'LPU-MAIN'
  AND NOT EXISTS (SELECT 1 FROM banners);

INSERT INTO coupons (code, discount_type, discount_value, max_discount_paise, min_order_paise, first_order_only, max_redemptions_total, max_redemptions_per_user, starts_at, ends_at, is_active)
VALUES
  ('WELCOME20', 'PERCENT_BPS', 2000, 4000, 9900, TRUE, 1000, 1, NOW() - INTERVAL '1 day', NOW() + INTERVAL '365 days', TRUE),
  ('STUDY50', 'FLAT_PAISE', 2500, 2500, 14900, FALSE, 1000, 5, NOW() - INTERVAL '1 day', NOW() + INTERVAL '365 days', TRUE)
ON CONFLICT (code) DO NOTHING;
