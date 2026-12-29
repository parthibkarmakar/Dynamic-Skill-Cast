-- Dynamic Skill-Cast
-- Migration 007: Allow students to update their own
-- institution assessment-sharing preference.

GRANT UPDATE (is_analysis_public)
ON public.profiles
TO authenticated;