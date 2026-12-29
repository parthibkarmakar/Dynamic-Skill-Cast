
-- Dynamic Skill-Cast
-- Migration 006: Enforce student-controlled assessment sharing at RLS level

-- Replace the previous assessment read policy.
DROP POLICY IF EXISTS analyses_read_owner_or_recruiter
ON public.repository_analyses;

CREATE POLICY analyses_read_owner_recruiter_or_shared_institution
ON public.repository_analyses
FOR SELECT
TO authenticated
USING (
  -- Students can always read their own assessments.
  user_id = auth.uid()

  OR

  -- Approved recruiters can read assessments of public,
  -- approved and non-suspended student profiles.
  (
    public.dsc_is_approved('recruiter')
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = repository_analyses.user_id
        AND p.role = 'student'
        AND p.account_status = 'approved'
        AND p.is_profile_public = true
        AND p.is_suspended = false
    )
  )

  OR

  -- An institution owner can read assessments only when
  -- the student explicitly enables institution sharing.
  (
    public.dsc_is_approved('college')
    AND public.dsc_student_belongs_to_owner(
      repository_analyses.user_id
    )
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = repository_analyses.user_id
        AND p.role = 'student'
        AND p.account_status = 'approved'
        AND p.is_suspended = false
        AND p.is_analysis_public = true
    )
  )
);

-- Preserve read-only access for authenticated users,
-- with actual row access controlled by RLS.
GRANT SELECT ON public.repository_analyses TO authenticated;

-- Keep direct client-side writes disabled.
REVOKE INSERT, UPDATE, DELETE
ON public.repository_analyses
FROM anon, authenticated;
