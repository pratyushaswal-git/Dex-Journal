-- Lockout state for the PIN.
--
-- This has to be server-side and durable. A 4-digit PIN is 10,000
-- combinations — an in-memory counter on serverless resets on every cold
-- start, and a cookie-based counter is controlled by whoever is guessing.
-- Neither actually rate-limits anything.
--
-- Exactly one row, enforced by the primary key check.

create table if not exists auth_attempts (
  id           smallint primary key default 1 check (id = 1),
  failed_count integer not null default 0,
  locked_until timestamptz,
  last_failed_at timestamptz,
  updated_at   timestamptz not null default now()
);

insert into auth_attempts (id) values (1) on conflict (id) do nothing;

create trigger auth_attempts_set_updated_at
  before update on auth_attempts
  for each row execute function set_updated_at();

alter table auth_attempts enable row level security;
revoke all on auth_attempts from anon, authenticated;
