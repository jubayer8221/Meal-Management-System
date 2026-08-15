/*
# Hostel Meal Management System — Core Schema

## Overview
Creates the complete database schema for a hostel meal management app.
Users sign up, create or join hostels, log daily meals, record grocery purchases,
and the system automatically calculates cost-per-meal and member balances.

## New Tables

1. **hostels** — A shared living group (e.g., "Apartment 4B").
   - `id` (uuid, PK), `name`, `address`, `currency`, `cycle_start_day`,
     `timezone`, `guest_meal_rule`, `max_meals_per_type`, `created_by`, `created_at`

2. **memberships** — Links users to hostels with a role and active window.
   - `id` (uuid, PK), `hostel_id` (FK), `user_id` (FK), `role`,
     `join_date`, `leave_date`, `is_active`, `created_at`, UNIQUE(hostel_id, user_id)

3. **meal_logs** — Individual meal entries (one row per member per day per meal type).
   - `id` (uuid, PK), `hostel_id` (FK), `user_id` (FK), `meal_date`, `meal_type`,
     `count`, `is_guest`, `logged_by`, `note`, `created_at`

4. **purchases** — Grocery/expense records.
   - `id` (uuid, PK), `hostel_id` (FK), `payer_id` (FK), `purchase_date`,
     `amount` (CHECK > 0), `description`, `category`, `status`, `logged_by`, `created_at`

5. **settlements** — Records of who paid whom to settle balances.
   - `id` (uuid, PK), `hostel_id` (FK), `from_user_id` (FK), `to_user_id` (FK),
     `amount` (CHECK > 0), `settlement_date`, `note`, `status`, `created_by`, `created_at`

6. **invite_codes** — Single-use or capped-use invite codes for joining hostels.
   - `id` (uuid, PK), `hostel_id` (FK), `code` (unique), `max_uses`, `uses`,
     `expires_at`, `created_by`, `created_at`

## Security (RLS)
All tables have RLS enabled. Access is scoped to authenticated users who are
active members of the relevant hostel. Admins get elevated access (managing
members, settings). Policies use EXISTS checks against the memberships table
to verify hostel membership before allowing any operation.

## Important Notes
1. The `memberships` table is the central access-control pivot — all other
   table policies check membership via EXISTS subqueries.
2. Owner columns default to `auth.uid()` so inserts that omit the user ID
   still satisfy RLS WITH CHECK predicates.
3. `purchases.amount` and `settlements.amount` have CHECK constraints > 0
   to enforce server-side validation of positive amounts.
4. Indexes on frequently-filtered columns for query performance.
*/

-- ============================================================
-- STEP 1: Create all tables first (no policies yet)
-- ============================================================

-- Hostels table
CREATE TABLE IF NOT EXISTS hostels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text,
  currency text NOT NULL DEFAULT 'USD',
  cycle_start_day int NOT NULL DEFAULT 1,
  timezone text NOT NULL DEFAULT 'UTC',
  guest_meal_rule text NOT NULL DEFAULT 'host' CHECK (guest_meal_rule IN ('host', 'split')),
  max_meals_per_type int NOT NULL DEFAULT 4,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Memberships table
CREATE TABLE IF NOT EXISTS memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hostel_id uuid NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  join_date date NOT NULL DEFAULT CURRENT_DATE,
  leave_date date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (hostel_id, user_id)
);

-- Meal logs table
CREATE TABLE IF NOT EXISTS meal_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hostel_id uuid NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  meal_date date NOT NULL,
  meal_type text NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack')),
  count int NOT NULL DEFAULT 1 CHECK (count > 0),
  is_guest boolean NOT NULL DEFAULT false,
  logged_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Purchases table
CREATE TABLE IF NOT EXISTS purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hostel_id uuid NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  payer_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  purchase_date date NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  description text NOT NULL,
  category text NOT NULL DEFAULT 'groceries' CHECK (category IN ('groceries', 'utilities', 'supplies', 'other')),
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'rejected')),
  logged_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Settlements table
CREATE TABLE IF NOT EXISTS settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hostel_id uuid NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  from_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  to_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  settlement_date date NOT NULL,
  note text,
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('pending', 'paid')),
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Invite codes table
CREATE TABLE IF NOT EXISTS invite_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hostel_id uuid NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
  code text UNIQUE NOT NULL,
  max_uses int NOT NULL DEFAULT 1,
  uses int NOT NULL DEFAULT 0,
  expires_at timestamptz,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- STEP 2: Enable RLS on all tables
-- ============================================================

ALTER TABLE hostels ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE invite_codes ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- STEP 3: Create policies (all tables now exist)
-- ============================================================

-- Hostels policies
DROP POLICY IF EXISTS "members_select_hostels" ON hostels;
CREATE POLICY "members_select_hostels" ON hostels FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = hostels.id AND m.user_id = auth.uid() AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "users_insert_hostels" ON hostels;
CREATE POLICY "users_insert_hostels" ON hostels FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "admins_update_hostels" ON hostels;
CREATE POLICY "admins_update_hostels" ON hostels FOR UPDATE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = hostels.id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = hostels.id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "admins_delete_hostels" ON hostels;
CREATE POLICY "admins_delete_hostels" ON hostels FOR DELETE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = hostels.id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

-- Memberships policies
DROP POLICY IF EXISTS "members_select_memberships" ON memberships;
CREATE POLICY "members_select_memberships" ON memberships FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = memberships.hostel_id AND m.user_id = auth.uid() AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "admins_insert_memberships" ON memberships;
CREATE POLICY "admins_insert_memberships" ON memberships FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = memberships.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "admins_update_memberships" ON memberships;
CREATE POLICY "admins_update_memberships" ON memberships FOR UPDATE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = memberships.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = memberships.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "admins_delete_memberships" ON memberships;
CREATE POLICY "admins_delete_memberships" ON memberships FOR DELETE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = memberships.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

-- Meal logs policies
DROP POLICY IF EXISTS "members_select_meal_logs" ON meal_logs;
CREATE POLICY "members_select_meal_logs" ON meal_logs FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = meal_logs.hostel_id AND m.user_id = auth.uid() AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "members_insert_meal_logs" ON meal_logs;
CREATE POLICY "members_insert_meal_logs" ON meal_logs FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = meal_logs.hostel_id AND m.user_id = auth.uid() AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "members_update_meal_logs" ON meal_logs;
CREATE POLICY "members_update_meal_logs" ON meal_logs FOR UPDATE
  TO authenticated USING (
    meal_logs.user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = meal_logs.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = meal_logs.hostel_id AND m.user_id = auth.uid() AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "members_delete_meal_logs" ON meal_logs;
CREATE POLICY "members_delete_meal_logs" ON meal_logs FOR DELETE
  TO authenticated USING (
    meal_logs.user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = meal_logs.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

-- Purchases policies
DROP POLICY IF EXISTS "members_select_purchases" ON purchases;
CREATE POLICY "members_select_purchases" ON purchases FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = purchases.hostel_id AND m.user_id = auth.uid() AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "members_insert_purchases" ON purchases;
CREATE POLICY "members_insert_purchases" ON purchases FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = purchases.hostel_id AND m.user_id = auth.uid() AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "members_update_purchases" ON purchases;
CREATE POLICY "members_update_purchases" ON purchases FOR UPDATE
  TO authenticated USING (
    purchases.logged_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = purchases.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = purchases.hostel_id AND m.user_id = auth.uid() AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "members_delete_purchases" ON purchases;
CREATE POLICY "members_delete_purchases" ON purchases FOR DELETE
  TO authenticated USING (
    purchases.logged_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = purchases.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

-- Settlements policies
DROP POLICY IF EXISTS "members_select_settlements" ON settlements;
CREATE POLICY "members_select_settlements" ON settlements FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = settlements.hostel_id AND m.user_id = auth.uid() AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "members_insert_settlements" ON settlements;
CREATE POLICY "members_insert_settlements" ON settlements FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = settlements.hostel_id AND m.user_id = auth.uid() AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "admins_update_settlements" ON settlements;
CREATE POLICY "admins_update_settlements" ON settlements FOR UPDATE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = settlements.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = settlements.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "admins_delete_settlements" ON settlements;
CREATE POLICY "admins_delete_settlements" ON settlements FOR DELETE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = settlements.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

-- Invite codes policies
DROP POLICY IF EXISTS "members_select_invite_codes" ON invite_codes;
CREATE POLICY "members_select_invite_codes" ON invite_codes FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = invite_codes.hostel_id AND m.user_id = auth.uid() AND m.is_active = true
    )
  );

DROP POLICY IF EXISTS "admins_insert_invite_codes" ON invite_codes;
CREATE POLICY "admins_insert_invite_codes" ON invite_codes FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = invite_codes.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "admins_delete_invite_codes" ON invite_codes;
CREATE POLICY "admins_delete_invite_codes" ON invite_codes FOR DELETE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = invite_codes.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "admins_update_invite_codes" ON invite_codes;
CREATE POLICY "admins_update_invite_codes" ON invite_codes FOR UPDATE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = invite_codes.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM memberships m
      WHERE m.hostel_id = invite_codes.hostel_id AND m.user_id = auth.uid() AND m.is_active = true AND m.role = 'admin'
    )
  );

-- ============================================================
-- STEP 4: Indexes for frequently-filtered columns
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_memberships_hostel_id ON memberships(hostel_id);
CREATE INDEX IF NOT EXISTS idx_memberships_user_id ON memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_meal_logs_hostel_id ON meal_logs(hostel_id);
CREATE INDEX IF NOT EXISTS idx_meal_logs_user_id ON meal_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_meal_logs_meal_date ON meal_logs(meal_date);
CREATE INDEX IF NOT EXISTS idx_purchases_hostel_id ON purchases(hostel_id);
CREATE INDEX IF NOT EXISTS idx_purchases_payer_id ON purchases(payer_id);
CREATE INDEX IF NOT EXISTS idx_purchases_purchase_date ON purchases(purchase_date);
CREATE INDEX IF NOT EXISTS idx_settlements_hostel_id ON settlements(hostel_id);
CREATE INDEX IF NOT EXISTS idx_invite_codes_hostel_id ON invite_codes(hostel_id);
CREATE INDEX IF NOT EXISTS idx_invite_codes_code ON invite_codes(code);
