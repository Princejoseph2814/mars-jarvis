create table if not exists public.ej_feature_entitlements (
  google_sub text primary key,
  unlocked_at timestamptz not null default now(),
  source_user_id uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.ej_feature_entitlements enable row level security;
revoke all on table public.ej_feature_entitlements from anon, authenticated;
grant select, insert, update, delete on table public.ej_feature_entitlements to service_role;
