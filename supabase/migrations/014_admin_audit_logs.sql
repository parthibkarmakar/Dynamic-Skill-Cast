CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  admin_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id UUID,

  details JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Recent activity lookup
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
ON public.admin_audit_logs (created_at DESC);

-- Filter by administrator
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_admin_id
ON public.admin_audit_logs (admin_id);

-- Filter by action
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action
ON public.admin_audit_logs (action);

-- Filter by affected account
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_target_id
ON public.admin_audit_logs (target_id);

-- Enable Row Level Security
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Only server-side service role can access audit logs.
REVOKE ALL ON public.admin_audit_logs FROM anon, authenticated;
GRANT ALL ON public.admin_audit_logs TO service_role;