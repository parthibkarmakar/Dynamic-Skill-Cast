-- Dynamic Skill-Cast
-- Migration 005: Student-controlled institution analysis sharing

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS is_analysis_public
boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.is_analysis_public
IS 'Allows a student to share repository assessment summaries with their joined institution administrators. Independent of recruiter profile visibility.';