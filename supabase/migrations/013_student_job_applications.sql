
-- Dynamic Skill-Cast
-- Migration 013: Student Job Applications

CREATE TABLE IF NOT EXISTS public.job_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    job_id UUID NOT NULL
        REFERENCES public.jobs(id) ON DELETE CASCADE,

    student_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE CASCADE,

    cover_letter TEXT,

    status TEXT NOT NULL DEFAULT 'submitted'
        CHECK (
            status IN (
                'submitted',
                'reviewing',
                'shortlisted',
                'interviewed',
                'selected',
                'rejected'
            )
        ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_student_job_application
        UNIQUE (job_id, student_id)
);

CREATE INDEX IF NOT EXISTS
    job_applications_student_idx
ON public.job_applications(student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS
    job_applications_job_idx
ON public.job_applications(job_id, status, created_at DESC);

ALTER TABLE public.job_applications
ENABLE ROW LEVEL SECURITY;

-- Access will be controlled by authenticated server-side API routes.
REVOKE ALL ON public.job_applications
FROM anon, authenticated;

GRANT ALL ON public.job_applications
TO service_role;

-- Automatically update updated_at.
CREATE OR REPLACE FUNCTION public.update_job_application_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS
    job_application_updated_at
ON public.job_applications;

CREATE TRIGGER job_application_updated_at
BEFORE UPDATE ON public.job_applications
FOR EACH ROW
EXECUTE FUNCTION public.update_job_application_timestamp();
