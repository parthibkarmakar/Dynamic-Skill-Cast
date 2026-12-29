
-- ============================================================
-- DYNAMIC SKILL-CAST
-- Migration 002: Organization Verification
-- ============================================================

CREATE TABLE IF NOT EXISTS public.organization_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL UNIQUE
        REFERENCES public.profiles(id) ON DELETE CASCADE,

    role TEXT NOT NULL
        CHECK (role IN ('college', 'recruiter')),

    organization_name TEXT,

    website_url TEXT,

    linkedin_company_url TEXT,

    applicant_linkedin_url TEXT,

    designation TEXT,

    location TEXT,

    application_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            application_status IN (
                'pending',
                'under_review',
                'approved',
                'rejected',
                'resubmission_required'
            )
        ),

    rejection_reason TEXT,

    admin_notes TEXT,

    reviewed_by UUID REFERENCES public.profiles(id),

    reviewed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for administrator review
CREATE INDEX IF NOT EXISTS
    organization_applications_status_idx
ON public.organization_applications(application_status);

CREATE INDEX IF NOT EXISTS
    organization_applications_role_idx
ON public.organization_applications(role);

CREATE INDEX IF NOT EXISTS
    organization_applications_created_idx
ON public.organization_applications(created_at DESC);

-- Protect organization application information.
ALTER TABLE public.organization_applications
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.organization_applications
FROM anon, authenticated;

GRANT ALL ON public.organization_applications
TO service_role;

-- ============================================================
-- UPDATE EXISTING ACCOUNT CREATION TRIGGER
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    requested_role TEXT;
    requested_name TEXT;
BEGIN

    requested_role :=
        COALESCE(new.raw_user_meta_data->>'role', 'student');

    IF requested_role NOT IN ('student', 'recruiter', 'college') THEN
        requested_role := 'student';
    END IF;

    requested_name :=
        COALESCE(
            NULLIF(TRIM(new.raw_user_meta_data->>'full_name'), ''),
            SPLIT_PART(COALESCE(new.email, ''), '@', 1)
        );

    -- Create the existing user profile.
    INSERT INTO public.profiles (
        id,
        full_name,
        role,
        account_status
    )
    VALUES (
        new.id,
        requested_name,
        requested_role,
        CASE
            WHEN requested_role = 'student' THEN 'approved'
            ELSE 'pending'
        END
    )
    ON CONFLICT (id) DO NOTHING;

    -- Save the private contact email.
    INSERT INTO public.profile_contacts (
        user_id,
        email
    )
    VALUES (
        new.id,
        COALESCE(new.email, '')
    )
    ON CONFLICT (user_id)
    DO UPDATE SET
        email = EXCLUDED.email,
        updated_at = NOW();

    -- Save organization verification information.
    -- Students do not need an organization application.
    IF requested_role IN ('college', 'recruiter') THEN

        INSERT INTO public.organization_applications (
            user_id,
            role,
            organization_name,
            website_url,
            linkedin_company_url,
            applicant_linkedin_url,
            designation,
            location,
            application_status
        )
        VALUES (
            new.id,
            requested_role,

            COALESCE(
                NULLIF(TRIM(new.raw_user_meta_data->>'organization_name'), ''),
                NULLIF(TRIM(new.raw_user_meta_data->>'institution_name'), '')
            ),

            NULLIF(TRIM(new.raw_user_meta_data->>'website_url'), ''),

            NULLIF(TRIM(new.raw_user_meta_data->>'linkedin_company_url'), ''),

            NULLIF(TRIM(new.raw_user_meta_data->>'applicant_linkedin_url'), ''),

            NULLIF(TRIM(new.raw_user_meta_data->>'designation'), ''),

            NULLIF(TRIM(new.raw_user_meta_data->>'location'), ''),

            'pending'
        )
        ON CONFLICT (user_id) DO NOTHING;

    END IF;

    RETURN new;

END;
$$;

-- Ensure the existing trigger uses the updated function.
DROP TRIGGER IF EXISTS on_auth_user_created_dsc
ON auth.users;

CREATE TRIGGER on_auth_user_created_dsc
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE PROCEDURE public.handle_new_user();

-- ============================================================
-- END MIGRATION 002
-- ============================================================
