
-- ============================================================
-- DYNAMIC SKILL-CAST
-- Migration 010: Student Academic Profiles
-- ============================================================

-- Keep student academic identifiers separate from public profiles.
CREATE TABLE IF NOT EXISTS public.student_academic_profiles (
    user_id UUID PRIMARY KEY
        REFERENCES public.profiles(id) ON DELETE CASCADE,

    institution_name TEXT,
    degree TEXT,
    department TEXT,
    university_roll_number TEXT,
    registration_number TEXT,

    graduation_year INTEGER
        CHECK (
            graduation_year IS NULL
            OR graduation_year BETWEEN 2000 AND 2100
        ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Academic identifiers must not be exposed to recruiters
-- or ordinary authenticated database queries.
ALTER TABLE public.student_academic_profiles
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.student_academic_profiles
FROM anon, authenticated;

GRANT ALL ON public.student_academic_profiles
TO service_role;


-- Update the account creation trigger.
-- Preserve existing student approval and organization application logic.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    requested_role TEXT;
    requested_name TEXT;
    requested_graduation_year INTEGER;
    raw_graduation_year TEXT;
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

    -- Create the main user profile.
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


    -- Store the private contact email.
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


    -- Save academic information only for student accounts.
    IF requested_role = 'student' THEN

        raw_graduation_year :=
            NULLIF(
                TRIM(
                    new.raw_user_meta_data->>'graduation_year'
                ),
                ''
            );

        -- Avoid unsafe casts of malformed metadata.
        IF raw_graduation_year ~ '^[0-9]{4}$' THEN
            requested_graduation_year :=
                raw_graduation_year::INTEGER;
        ELSE
            requested_graduation_year := NULL;
        END IF;

        INSERT INTO public.student_academic_profiles (
            user_id,
            institution_name,
            degree,
            department,
            university_roll_number,
            registration_number,
            graduation_year
        )
        VALUES (
            new.id,

            NULLIF(
                TRIM(new.raw_user_meta_data->>'institution_name'),
                ''
            ),

            NULLIF(
                TRIM(new.raw_user_meta_data->>'degree'),
                ''
            ),

            NULLIF(
                TRIM(new.raw_user_meta_data->>'department'),
                ''
            ),

            NULLIF(
                TRIM(new.raw_user_meta_data->>'university_roll_number'),
                ''
            ),

            NULLIF(
                TRIM(new.raw_user_meta_data->>'registration_number'),
                ''
            ),

            requested_graduation_year
        )
        ON CONFLICT (user_id) DO NOTHING;

    END IF;


    -- Preserve the existing recruiter / college verification flow.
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
                NULLIF(
                    TRIM(new.raw_user_meta_data->>'organization_name'),
                    ''
                ),
                NULLIF(
                    TRIM(new.raw_user_meta_data->>'institution_name'),
                    ''
                )
            ),

            NULLIF(
                TRIM(new.raw_user_meta_data->>'website_url'),
                ''
            ),

            NULLIF(
                TRIM(new.raw_user_meta_data->>'linkedin_company_url'),
                ''
            ),

            NULLIF(
                TRIM(new.raw_user_meta_data->>'applicant_linkedin_url'),
                ''
            ),

            NULLIF(
                TRIM(new.raw_user_meta_data->>'designation'),
                ''
            ),

            NULLIF(
                TRIM(new.raw_user_meta_data->>'location'),
                ''
            ),

            'pending'
        )
        ON CONFLICT (user_id) DO NOTHING;

    END IF;

    RETURN new;

END;
$$;


-- Reattach the updated trigger.
DROP TRIGGER IF EXISTS on_auth_user_created_dsc
ON auth.users;

CREATE TRIGGER on_auth_user_created_dsc
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE PROCEDURE public.handle_new_user();


-- ============================================================
-- END MIGRATION 010
-- ============================================================
