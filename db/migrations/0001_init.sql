-- 0001: core identity, sessions, email consent, email outbox, rate limits and per-account app state.
-- Target: Neon Postgres 15+. Additive only: never edit a migration that has already been applied.

create table if not exists users (
  id uuid primary key,
  provider text not null check (provider in ('google', 'email', 'guest')),
  provider_subject text,
  email text,
  email_verified boolean not null default false,
  password_hash text,
  display_name text,
  display_name_set_at timestamptz,
  email_prefs_completed_at timestamptz,
  weekly_recap boolean not null default false,
  goal_reminders boolean not null default false,
  monthly_summary boolean not null default false,
  product_updates boolean not null default false,
  timezone text,
  created_at timestamptz not null default now(),
  last_sign_in_at timestamptz,
  constraint users_provider_shape check (
    (provider = 'google' and provider_subject is not null)
    or (provider = 'email' and provider_subject is not null and password_hash is not null and email is not null)
    or (provider = 'guest' and email is null and password_hash is null and provider_subject is null)
  ),
  constraint users_display_name_length check (display_name is null or char_length(display_name) between 1 and 40),
  constraint users_email_length check (email is null or char_length(email) between 3 and 320)
);

-- The provider identity (provider + subject) is the only account key. An email address never
-- merges two providers, so a Google account and an email/password account can share an address.
create unique index if not exists users_identity_idx
  on users (provider, provider_subject) where provider_subject is not null;

create unique index if not exists users_email_identity_idx
  on users (email) where provider = 'email';

create table if not exists sessions (
  id text primary key,
  user_id uuid not null references users (id) on delete cascade,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  last_seen_at timestamptz not null,
  user_agent text
);
create index if not exists sessions_user_idx on sessions (user_id);
create index if not exists sessions_expires_idx on sessions (expires_at);

create table if not exists oauth_states (
  state_hash text primary key,
  nonce text not null,
  code_verifier text not null,
  next_path text not null default '/',
  guest_user_id uuid references users (id) on delete set null,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  consumed_at timestamptz
);
create index if not exists oauth_states_expires_idx on oauth_states (expires_at);

create table if not exists email_consent_events (
  id bigserial primary key,
  user_id uuid not null references users (id) on delete cascade,
  category text not null,
  granted boolean not null,
  source text not null,
  created_at timestamptz not null default now()
);
create index if not exists email_consent_user_idx on email_consent_events (user_id, id desc);

create table if not exists app_states (
  user_id uuid primary key references users (id) on delete cascade,
  data jsonb not null,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists email_jobs (
  id bigserial primary key,
  user_id uuid not null references users (id) on delete cascade,
  category text not null,
  template text not null,
  payload jsonb not null default '{}'::jsonb,
  scheduled_for timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'cancelled', 'failed')),
  dedupe_key text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create unique index if not exists email_jobs_dedupe_idx on email_jobs (dedupe_key) where dedupe_key is not null;
create index if not exists email_jobs_user_idx on email_jobs (user_id, status);
create index if not exists email_jobs_due_idx on email_jobs (scheduled_for) where status = 'pending';

create table if not exists rate_limits (
  key text primary key,
  window_start bigint not null,
  count integer not null
);
