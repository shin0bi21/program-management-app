-- One row per signed-in browser. The cookie holds the raw token; only its SHA-256 hash is stored.
CREATE TABLE public.user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_user_sessions_user_id ON public.user_sessions(user_id);

-- Signing in again creates a session, so the old tokens are not migrated.
DROP TABLE public.user_refresh_tokens;
DROP TABLE public.system_revoked_tokens;
