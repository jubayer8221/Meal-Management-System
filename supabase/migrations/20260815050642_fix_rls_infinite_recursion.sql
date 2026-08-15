/*
# Fix infinite recursion in RLS policies

## Problem
The RLS policies on the `memberships` table reference the `memberships` table
itself in their EXISTS subqueries. When Postgres evaluates a SELECT policy on
`memberships`, it queries `memberships`, which triggers the RLS policy again,
which queries `memberships` again — infinite recursion.

This same pattern affects every other table whose policies use
`EXISTS (SELECT 1 FROM memberships ...)` — they work, but only because
the memberships SELECT policy itself doesn't recurse for those tables.
However, the memberships table's own policies are broken.

## Fix
1. Create two SECURITY DEFINER functions that bypass RLS:
   - `is_hostel_member(p_user_id uuid, p_hostel_id uuid)` — returns true if
     the user is an active member of the hostel.
   - `is_hostel_admin(p_user_id uuid, p_hostel_id uuid)` — returns true if
     the user is an active admin of the hostel.
2. Rewrite ALL policies across ALL tables to use these functions instead of
   direct EXISTS subqueries on `memberships`.

## Security
- The SECURITY DEFINER functions are owned by the postgres user and run with
  the owner's privileges, bypassing RLS. They are read-only (SELECT only) and
  only return a boolean, so they cannot be used to modify data.
- All existing policies are dropped and recreated with the new function calls.
- No data is modified or lost.
*/

-- ============================================================
-- STEP 1: Create SECURITY DEFINER helper functions
-- ============================================================

CREATE OR REPLACE FUNCTION public.is_hostel_member(p_user_id uuid, p_hostel_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM memberships
    WHERE memberships.user_id = p_user_id
      AND memberships.hostel_id = p_hostel_id
      AND memberships.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_hostel_admin(p_user_id uuid, p_hostel_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM memberships
    WHERE memberships.user_id = p_user_id
      AND memberships.hostel_id = p_hostel_id
      AND memberships.is_active = true
      AND memberships.role = 'admin'
  );
$$;

-- ============================================================
-- STEP 2: Rewrite hostels policies
-- ============================================================

DROP POLICY IF EXISTS "members_select_hostels" ON hostels;
CREATE POLICY "members_select_hostels" ON hostels FOR SELECT
  TO authenticated USING (is_hostel_member(auth.uid(), hostels.id));

DROP POLICY IF EXISTS "users_insert_hostels" ON hostels;
CREATE POLICY "users_insert_hostels" ON hostels FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "admins_update_hostels" ON hostels;
CREATE POLICY "admins_update_hostels" ON hostels FOR UPDATE
  TO authenticated
  USING (is_hostel_admin(auth.uid(), hostels.id))
  WITH CHECK (is_hostel_admin(auth.uid(), hostels.id));

DROP POLICY IF EXISTS "admins_delete_hostels" ON hostels;
CREATE POLICY "admins_delete_hostels" ON hostels FOR DELETE
  TO authenticated USING (is_hostel_admin(auth.uid(), hostels.id));

-- ============================================================
-- STEP 3: Rewrite memberships policies (the recursion source)
-- ============================================================

DROP POLICY IF EXISTS "members_select_memberships" ON memberships;
CREATE POLICY "members_select_memberships" ON memberships FOR SELECT
  TO authenticated USING (is_hostel_member(auth.uid(), memberships.hostel_id));

DROP POLICY IF EXISTS "admins_insert_memberships" ON memberships;
CREATE POLICY "admins_insert_memberships" ON memberships FOR INSERT
  TO authenticated WITH CHECK (is_hostel_admin(auth.uid(), memberships.hostel_id));

DROP POLICY IF EXISTS "admins_update_memberships" ON memberships;
CREATE POLICY "admins_update_memberships" ON memberships FOR UPDATE
  TO authenticated
  USING (is_hostel_admin(auth.uid(), memberships.hostel_id))
  WITH CHECK (is_hostel_admin(auth.uid(), memberships.hostel_id));

DROP POLICY IF EXISTS "admins_delete_memberships" ON memberships;
CREATE POLICY "admins_delete_memberships" ON memberships FOR DELETE
  TO authenticated USING (is_hostel_admin(auth.uid(), memberships.hostel_id));

-- ============================================================
-- STEP 4: Rewrite meal_logs policies
-- ============================================================

DROP POLICY IF EXISTS "members_select_meal_logs" ON meal_logs;
CREATE POLICY "members_select_meal_logs" ON meal_logs FOR SELECT
  TO authenticated USING (is_hostel_member(auth.uid(), meal_logs.hostel_id));

DROP POLICY IF EXISTS "members_insert_meal_logs" ON meal_logs;
CREATE POLICY "members_insert_meal_logs" ON meal_logs FOR INSERT
  TO authenticated WITH CHECK (is_hostel_member(auth.uid(), meal_logs.hostel_id));

DROP POLICY IF EXISTS "members_update_meal_logs" ON meal_logs;
CREATE POLICY "members_update_meal_logs" ON meal_logs FOR UPDATE
  TO authenticated
  USING (
    meal_logs.user_id = auth.uid()
    OR is_hostel_admin(auth.uid(), meal_logs.hostel_id)
  )
  WITH CHECK (is_hostel_member(auth.uid(), meal_logs.hostel_id));

DROP POLICY IF EXISTS "members_delete_meal_logs" ON meal_logs;
CREATE POLICY "members_delete_meal_logs" ON meal_logs FOR DELETE
  TO authenticated USING (
    meal_logs.user_id = auth.uid()
    OR is_hostel_admin(auth.uid(), meal_logs.hostel_id)
  );

-- ============================================================
-- STEP 5: Rewrite purchases policies
-- ============================================================

DROP POLICY IF EXISTS "members_select_purchases" ON purchases;
CREATE POLICY "members_select_purchases" ON purchases FOR SELECT
  TO authenticated USING (is_hostel_member(auth.uid(), purchases.hostel_id));

DROP POLICY IF EXISTS "members_insert_purchases" ON purchases;
CREATE POLICY "members_insert_purchases" ON purchases FOR INSERT
  TO authenticated WITH CHECK (is_hostel_member(auth.uid(), purchases.hostel_id));

DROP POLICY IF EXISTS "members_update_purchases" ON purchases;
CREATE POLICY "members_update_purchases" ON purchases FOR UPDATE
  TO authenticated
  USING (
    purchases.logged_by = auth.uid()
    OR is_hostel_admin(auth.uid(), purchases.hostel_id)
  )
  WITH CHECK (is_hostel_member(auth.uid(), purchases.hostel_id));

DROP POLICY IF EXISTS "members_delete_purchases" ON purchases;
CREATE POLICY "members_delete_purchases" ON purchases FOR DELETE
  TO authenticated USING (
    purchases.logged_by = auth.uid()
    OR is_hostel_admin(auth.uid(), purchases.hostel_id)
  );

-- ============================================================
-- STEP 6: Rewrite settlements policies
-- ============================================================

DROP POLICY IF EXISTS "members_select_settlements" ON settlements;
CREATE POLICY "members_select_settlements" ON settlements FOR SELECT
  TO authenticated USING (is_hostel_member(auth.uid(), settlements.hostel_id));

DROP POLICY IF EXISTS "members_insert_settlements" ON settlements;
CREATE POLICY "members_insert_settlements" ON settlements FOR INSERT
  TO authenticated WITH CHECK (is_hostel_member(auth.uid(), settlements.hostel_id));

DROP POLICY IF EXISTS "admins_update_settlements" ON settlements;
CREATE POLICY "admins_update_settlements" ON settlements FOR UPDATE
  TO authenticated
  USING (is_hostel_admin(auth.uid(), settlements.hostel_id))
  WITH CHECK (is_hostel_admin(auth.uid(), settlements.hostel_id));

DROP POLICY IF EXISTS "admins_delete_settlements" ON settlements;
CREATE POLICY "admins_delete_settlements" ON settlements FOR DELETE
  TO authenticated USING (is_hostel_admin(auth.uid(), settlements.hostel_id));

-- ============================================================
-- STEP 7: Rewrite invite_codes policies
-- ============================================================

DROP POLICY IF EXISTS "members_select_invite_codes" ON invite_codes;
CREATE POLICY "members_select_invite_codes" ON invite_codes FOR SELECT
  TO authenticated USING (is_hostel_member(auth.uid(), invite_codes.hostel_id));

DROP POLICY IF EXISTS "admins_insert_invite_codes" ON invite_codes;
CREATE POLICY "admins_insert_invite_codes" ON invite_codes FOR INSERT
  TO authenticated WITH CHECK (is_hostel_admin(auth.uid(), invite_codes.hostel_id));

DROP POLICY IF EXISTS "admins_delete_invite_codes" ON invite_codes;
CREATE POLICY "admins_delete_invite_codes" ON invite_codes FOR DELETE
  TO authenticated USING (is_hostel_admin(auth.uid(), invite_codes.hostel_id));

DROP POLICY IF EXISTS "admins_update_invite_codes" ON invite_codes;
CREATE POLICY "admins_update_invite_codes" ON invite_codes FOR UPDATE
  TO authenticated
  USING (is_hostel_admin(auth.uid(), invite_codes.hostel_id))
  WITH CHECK (is_hostel_admin(auth.uid(), invite_codes.hostel_id));
