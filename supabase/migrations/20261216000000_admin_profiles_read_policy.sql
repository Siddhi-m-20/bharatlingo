-- Allow verified administrators (JWT app_metadata.role = 'admin') to read all
-- learner profiles for the /admin dashboard while keeping regular learners
-- strictly isolated to their own profile row via RLS.

DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
CREATE POLICY "Admins can read all profiles"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
);
