
-- Dynamic Skill-Cast
-- Migration 011: Institution join requests and secure TPO review.

CREATE TABLE IF NOT EXISTS public.institution_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  institution_id uuid NOT NULL
    REFERENCES public.institutions(id) ON DELETE CASCADE,

  student_id uuid NOT NULL
    REFERENCES public.profiles(id) ON DELETE CASCADE,

  batch_year integer NOT NULL
    CHECK (batch_year BETWEEN 2000 AND 2100),

  consented_at timestamptz NOT NULL DEFAULT now(),

  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),

  reviewed_by uuid
    REFERENCES public.profiles(id) ON DELETE SET NULL,

  reviewed_at timestamptz,

  rejection_reason text,

  created_at timestamptz NOT NULL DEFAULT now(),

  updated_at timestamptz NOT NULL DEFAULT now()
);

-- A student can have only one pending institution request at a time.
CREATE UNIQUE INDEX IF NOT EXISTS
  institution_join_requests_one_pending_per_student
ON public.institution_join_requests(student_id)
WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS
  institution_join_requests_institution_status_idx
ON public.institution_join_requests(institution_id, status, created_at DESC);

ALTER TABLE public.institution_join_requests ENABLE ROW LEVEL SECURITY;

-- Requests are accessed only through authenticated server-side API routes.
REVOKE ALL ON public.institution_join_requests FROM anon, authenticated;

GRANT ALL ON public.institution_join_requests TO service_role;


-- Atomically approve or reject an institution join request.
CREATE OR REPLACE FUNCTION public.review_institution_join_request(
  p_request_id uuid,
  p_reviewer_id uuid,
  p_decision text,
  p_rejection_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request record;
  v_decision text;
BEGIN
  v_decision := lower(trim(coalesce(p_decision, '')));

  IF v_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid review decision.';
  END IF;

  -- Lock the request so it cannot be reviewed twice concurrently.
  SELECT
    r.id,
    r.student_id,
    r.institution_id,
    r.batch_year,
    r.consented_at,
    r.status,
    i.owner_id
  INTO v_request
  FROM public.institution_join_requests r
  JOIN public.institutions i
    ON i.id = r.institution_id
  WHERE r.id = p_request_id
  FOR UPDATE OF r;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Join request not found.';
  END IF;

  -- The reviewer must be the active, approved owner of this institution.
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = p_reviewer_id
      AND p.id = v_request.owner_id
      AND p.role = 'college'
      AND p.account_status = 'approved'
      AND coalesce(p.is_suspended, false) = false
  ) THEN
    RAISE EXCEPTION 'You are not authorized to review this request.';
  END IF;

  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'This request has already been reviewed.';
  END IF;

  IF v_decision = 'approved' THEN

    -- A student may belong to only one institution.
    IF EXISTS (
      SELECT 1
      FROM public.institution_members m
      WHERE m.student_id = v_request.student_id
    ) THEN
      RAISE EXCEPTION 'This student already belongs to an institution.';
    END IF;

    -- Actual membership is created only after TPO approval.
    INSERT INTO public.institution_members (
      institution_id,
      student_id,
      batch_year,
      consented_at
    )
    VALUES (
      v_request.institution_id,
      v_request.student_id,
      v_request.batch_year,
      v_request.consented_at
    );

    -- Joining an institution never enables assessment sharing.
    UPDATE public.profiles
    SET is_analysis_public = false
    WHERE id = v_request.student_id;

    UPDATE public.institution_join_requests
    SET
      status = 'approved',
      reviewed_by = p_reviewer_id,
      reviewed_at = now(),
      rejection_reason = NULL,
      updated_at = now()
    WHERE id = p_request_id;

  ELSE

    UPDATE public.institution_join_requests
    SET
      status = 'rejected',
      reviewed_by = p_reviewer_id,
      reviewed_at = now(),
      rejection_reason = nullif(
        left(trim(coalesce(p_rejection_reason, '')), 500),
        ''
      ),
      updated_at = now()
    WHERE id = p_request_id;

  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'status', v_decision,
    'request_id', p_request_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_institution_join_request(
  uuid, uuid, text, text
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.review_institution_join_request(
  uuid, uuid, text, text
) TO service_role;
