-- Dynamic Skill-Cast
-- Migration 008: Restrict suspension helper execution.

REVOKE EXECUTE
ON FUNCTION public.dsc_is_not_suspended()
FROM PUBLIC, anon;

GRANT EXECUTE
ON FUNCTION public.dsc_is_not_suspended()
TO authenticated;