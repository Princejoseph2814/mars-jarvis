create table if not exists public.ej_daily_briefing_schedules (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  local_time text not null default '08:00' check (local_time ~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'),
  time_zone text not null default 'Africa/Lagos',
  snapshot jsonb not null default '{}'::jsonb,
  next_run_at timestamptz,
  last_sent_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists ej_daily_briefing_due_idx
  on public.ej_daily_briefing_schedules (next_run_at)
  where enabled = true and next_run_at is not null;
alter table public.ej_daily_briefing_schedules enable row level security;
revoke all on table public.ej_daily_briefing_schedules from anon, authenticated;
grant select, insert, update, delete on table public.ej_daily_briefing_schedules to service_role;
