alter table public.ej_daily_briefing_schedules
  add column if not exists attempt_count integer not null default 0 check (attempt_count >= 0),
  add column if not exists last_error text;
