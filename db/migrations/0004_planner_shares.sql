-- 0004: public, revocable snapshots of a to-do list, timetable or today's plan.
-- A share stores a copy of only what the person chose to share, keyed by an unguessable code,
-- so opening the link never requires an account and never exposes the rest of the planner.

create table if not exists planner_shares (
  code text primary key,
  user_id uuid not null references users (id) on delete cascade,
  kind text not null check (kind in ('list', 'timetable', 'today')),
  title text not null,
  snapshot jsonb not null,
  expires_at timestamptz,
  revoked_at timestamptz,
  view_count integer not null default 0,
  created_at timestamptz not null default now(),
  last_viewed_at timestamptz,
  constraint planner_shares_code_shape check (code ~ '^[A-Za-z0-9_-]{8,32}$'),
  constraint planner_shares_title_length check (char_length(title) between 1 and 80),
  constraint planner_shares_view_count_positive check (view_count >= 0)
);

create index if not exists planner_shares_user_idx on planner_shares (user_id, created_at desc);
create index if not exists planner_shares_user_active_idx on planner_shares (user_id) where revoked_at is null;
