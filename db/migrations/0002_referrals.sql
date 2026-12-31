-- 0002: referral attribution and an idempotent reward ledger. Additive only.

alter table users add column if not exists referral_code text;
create unique index if not exists users_referral_code_idx on users (referral_code) where referral_code is not null;

create table if not exists referrals (
  id uuid primary key,
  code text not null,
  referrer_user_id uuid not null references users (id) on delete cascade,
  referred_user_id uuid references users (id) on delete set null,
  status text not null check (status in ('joined', 'qualified', 'rejected')),
  landing_path text,
  joined_at timestamptz not null default now(),
  qualified_at timestamptz,
  created_at timestamptz not null default now(),
  -- A person can never refer themselves, and one account is attributed at most once (first touch).
  constraint referrals_no_self check (referred_user_id is null or referred_user_id <> referrer_user_id)
);
create unique index if not exists referrals_referred_idx
  on referrals (referred_user_id) where referred_user_id is not null and status <> 'rejected';
create index if not exists referrals_referrer_idx on referrals (referrer_user_id, status);

-- One ledger row per (referral, beneficiary, reward type): repeated or concurrent qualification can
-- never mint the same reward twice.
create table if not exists reward_ledger (
  id uuid primary key,
  referral_id uuid not null references referrals (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  reward_type text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists reward_ledger_unique
  on reward_ledger (referral_id, user_id, reward_type);
create index if not exists reward_ledger_user_idx on reward_ledger (user_id);
