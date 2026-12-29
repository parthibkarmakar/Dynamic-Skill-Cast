-- Dynamic Skill-Cast
-- Migration 004: Profile suspension support

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.is_suspended
IS 'Indicates whether the platform administrator has suspended this account.';