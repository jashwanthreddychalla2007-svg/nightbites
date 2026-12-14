-- ============================================================================
-- NIGHTBITE — Migration 0007: Hostel-Scoped Rider Credentials & Auth Handles
-- ============================================================================

ALTER TABLE riders
  ADD COLUMN IF NOT EXISTS username TEXT,
  ADD COLUMN IF NOT EXISTS staff_code TEXT,
  ADD COLUMN IF NOT EXISTS passcode_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_riders_username_lower
  ON riders (LOWER(username))
  WHERE username IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_riders_staff_code_upper
  ON riders (UPPER(staff_code))
  WHERE staff_code IS NOT NULL;
