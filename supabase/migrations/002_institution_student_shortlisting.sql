
-- Institution-level student shortlisting for recruiter eligibility.

ALTER TABLE public.institution_members
ADD COLUMN IF NOT EXISTS is_shortlisted boolean NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS shortlisted_at timestamptz,
ADD COLUMN IF NOT EXISTS shortlisted_by uuid
  REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS institution_members_shortlisted_idx
ON public.institution_members(institution_id, is_shortlisted);

-- Only the owning, approved College/TPO can change shortlist status.
-- Actual updates will be performed through a server-side API.
