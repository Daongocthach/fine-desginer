-- "Remember me" on sign-in: false = browser-session refresh cookie and a short server TTL.
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS persistent BOOLEAN NOT NULL DEFAULT true;
