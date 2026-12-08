-- Realt AI Work: agencies sign in with name, access code and a password.
-- Only a salted scrypt hash is stored ("scrypt$salt$hash"). An agency
-- without a password can't sign in until it gets one. Safe to re-run.
alter table public.broker_offices add column if not exists password_hash text;
