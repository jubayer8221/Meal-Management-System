/*
# Create profiles table

## Overview
Creates a profiles table that extends auth.users with display name information.
This allows members to see each other's names and emails within a hostel.

## New Table
- **profiles**
  - `id` (uuid, PK, matches auth.users.id)
  - `email` (text, the user's email from auth)
  - `full_name` (text, nullable, the user's display name)
  - `created_at` (timestamptz)

## Security
- RLS enabled
- Users can read all profiles (needed to display member names in a hostel)
- Users can only update their own profile
- A trigger auto-creates a profile row when a new auth user signs up
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- All authenticated users can read profiles (needed to show member names)
DROP POLICY IF EXISTS "users_select_profiles" ON profiles;
CREATE POLICY "users_select_profiles" ON profiles FOR SELECT
  TO authenticated USING (true);

-- Users can only update their own profile
DROP POLICY IF EXISTS "users_update_own_profile" ON profiles;
CREATE POLICY "users_update_own_profile" ON profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Users can insert their own profile
DROP POLICY IF EXISTS "users_insert_own_profile" ON profiles;
CREATE POLICY "users_insert_own_profile" ON profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = id);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NULL)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
