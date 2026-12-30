-- ============================================================
-- DYNAMIC SKILL-CAST
-- Migration 012: College / Recruiter Profile Change Requests
-- ============================================================

CREATE TABLE IF NOT EXISTS public.profile_change_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE CASCADE,

    role TEXT NOT NULL
        CHECK (role IN ('college', 'recruiter')),

    proposed_data JSONB NOT NULL DEFAULT '{}'::jsonb,

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),

    rejection_reason TEXT,

    reviewed_by UUID
        REFERENCES public.profiles(id),

    reviewed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Efficiently load requests belonging to an account.
CREATE INDEX IF NOT EXISTS
    profile_change_requests_user_id_idx
ON public.profile_change_requests(user_id);

-- Efficiently load the administrator review queue.
CREATE INDEX IF NOT EXISTS
    profile_change_requests_status_idx
ON public.profile_change_requests(status, created_at);

-- Protect all profile-change requests.
-- Only secure server-side service-role operations will access this table.
ALTER TABLE public.profile_change_requests
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.profile_change_requests
FROM anon, authenticated;

GRANT ALL ON public.profile_change_requests
TO service_role;

-- ============================================================
-- END MIGRATION 012
-- ============================================================