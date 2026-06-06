-- Allow household admins to always read their own household.
-- Previously the SELECT policy only allowed members to read,
-- which blocked the INSERT...RETURNING result during creation
-- (user is not yet a member when the household row is inserted).
DROP POLICY IF EXISTS households_select_member ON public.households;
CREATE POLICY households_select_member ON public.households
  FOR SELECT USING (
    is_household_member(id) OR admin_user_id = auth.uid()
  );
