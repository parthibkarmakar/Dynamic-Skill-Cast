
-- Dynamic Skill-Cast
-- Migration 009: Suspension-aware approval and RLS policies.

-- 1. Make the central approval helper suspension-aware.
CREATE OR REPLACE FUNCTION public.dsc_is_approved(
  required_role text DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.account_status = 'approved'
      AND p.is_suspended = FALSE
      AND (
        required_role IS NULL
        OR p.role = required_role
      )
  );
$$;

REVOKE EXECUTE
ON FUNCTION public.dsc_is_approved(text)
FROM PUBLIC, anon;

GRANT EXECUTE
ON FUNCTION public.dsc_is_approved(text)
TO authenticated, service_role;


-- 2. Profiles:
-- Users can still read their own profile.
-- Recruiters and college administrators can only see
-- eligible, non-suspended student profiles.
DROP POLICY IF EXISTS profiles_read_self_or_public_student
ON public.profiles;

CREATE POLICY profiles_read_self_or_public_student
ON public.profiles
FOR SELECT
TO authenticated
USING (
  id = auth.uid()

  OR (
    role = 'student'
    AND account_status = 'approved'
    AND is_profile_public = TRUE
    AND is_suspended = FALSE
    AND public.dsc_is_approved('recruiter')
  )

  OR (
    role = 'student'
    AND account_status = 'approved'
    AND is_suspended = FALSE
    AND public.dsc_is_approved('college')
    AND public.dsc_student_belongs_to_owner(id)
  )
);


-- 3. Repository assessments:
-- Students can read their own assessments only while
-- their student account is approved and not suspended.
-- Recruiter access follows public profile visibility.
-- Institution access requires explicit student sharing.
DROP POLICY IF EXISTS analyses_read_owner_recruiter_or_shared_institution
ON public.repository_analyses;

CREATE POLICY analyses_read_owner_recruiter_or_shared_institution
ON public.repository_analyses
FOR SELECT
TO authenticated
USING (
  (
    user_id = auth.uid()
    AND public.dsc_is_approved('student')
  )

  OR (
    public.dsc_is_approved('recruiter')
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = repository_analyses.user_id
        AND p.role = 'student'
        AND p.account_status = 'approved'
        AND p.is_profile_public = TRUE
        AND p.is_suspended = FALSE
    )
  )

  OR (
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
        AND p.is_suspended = FALSE
        AND p.is_analysis_public = TRUE
    )
  )
);


-- 4. Jobs:
-- Active jobs are visible only to active approved accounts.
-- Recruiters can access their own jobs only while approved
-- and not suspended.
DROP POLICY IF EXISTS jobs_read_active
ON public.jobs;

CREATE POLICY jobs_read_active
ON public.jobs
FOR SELECT
TO authenticated
USING (
  (
    is_active = TRUE
    AND public.dsc_is_approved()
  )
  OR (
    recruiter_id = auth.uid()
    AND public.dsc_is_approved('recruiter')
  )
);


-- 5. Institutions:
-- Institution owners must be active approved college accounts.
-- Active approved students can access institutions they joined.
DROP POLICY IF EXISTS institutions_owner_read
ON public.institutions;

CREATE POLICY institutions_owner_read
ON public.institutions
FOR SELECT
TO authenticated
USING (
  (
    owner_id = auth.uid()
    AND public.dsc_is_approved('college')
  )
  OR (
    public.dsc_is_approved('student')
    AND public.dsc_is_institution_member(id)
  )
);


-- 6. Institution memberships:
-- Students can read their own membership while active
-- and approved. College owners can read memberships
-- while active and approved.
DROP POLICY IF EXISTS members_owner_or_student_read
ON public.institution_members;

CREATE POLICY members_owner_or_student_read
ON public.institution_members
FOR SELECT
TO authenticated
USING (
  (
    student_id = auth.uid()
    AND public.dsc_is_approved('student')
  )
  OR (
    public.dsc_is_approved('college')
    AND public.dsc_owns_institution(institution_id)
  )
);


-- 7. Job matches:
-- Recruiters can read their matches only while active
-- and approved.
DROP POLICY IF EXISTS job_matches_recruiter_read
ON public.job_matches;

CREATE POLICY job_matches_recruiter_read
ON public.job_matches
FOR SELECT
TO authenticated
USING (
  recruiter_id = auth.uid()
  AND public.dsc_is_approved('recruiter')
);


-- 8. Recruiter shortlists:
-- Suspended recruiters cannot read their saved candidates.
DROP POLICY IF EXISTS shortlists_recruiter_read
ON public.shortlists;

CREATE POLICY shortlists_recruiter_read
ON public.shortlists
FOR SELECT
TO authenticated
USING (
  recruiter_id = auth.uid()
  AND public.dsc_is_approved('recruiter')
);


-- 9. Shortlist insertion:
-- Only active approved recruiters can save candidates
-- against jobs they own.
DROP POLICY IF EXISTS shortlists_recruiter_insert
ON public.shortlists;

CREATE POLICY shortlists_recruiter_insert
ON public.shortlists
FOR INSERT
TO authenticated
WITH CHECK (
  recruiter_id = auth.uid()
  AND public.dsc_is_approved('recruiter')
  AND EXISTS (
    SELECT 1
    FROM public.jobs j
    WHERE j.id = job_id
      AND j.recruiter_id = auth.uid()
  )
);
