-- EJ Nexus Agent Core: private background jobs for anonymous or signed-in Supabase users.
create extension if not exists pgcrypto;

create table if not exists public.ej_agent_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  job_type text not null default 'task' check (job_type in ('task','research','reminder')),
  title text not null check (char_length(title) between 1 and 160),
  instructions text not null check (char_length(instructions) between 1 and 12000),
  due_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','running','completed','failed','cancelled')),
  result text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz
);

create index if not exists ej_agent_jobs_due_idx
  on public.ej_agent_jobs (due_at) where status = 'pending';
create index if not exists ej_agent_jobs_owner_idx
  on public.ej_agent_jobs (owner_id, created_at desc);

alter table public.ej_agent_jobs enable row level security;

drop policy if exists "Users can read their EJ agent jobs" on public.ej_agent_jobs;
create policy "Users can read their EJ agent jobs"
  on public.ej_agent_jobs for select to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Users can create their EJ agent jobs" on public.ej_agent_jobs;
create policy "Users can create their EJ agent jobs"
  on public.ej_agent_jobs for insert to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "Users can update their EJ agent jobs" on public.ej_agent_jobs;
create policy "Users can update their EJ agent jobs"
  on public.ej_agent_jobs for update to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "Users can cancel their EJ agent jobs" on public.ej_agent_jobs;
create policy "Users can cancel their EJ agent jobs"
  on public.ej_agent_jobs for delete to authenticated
  using (auth.uid() = owner_id);

create or replace function public.claim_ej_agent_jobs(batch_size integer default 5)
returns setof public.ej_agent_jobs
language sql
security definer
set search_path = public
as $$
  with picked as (
    select id from public.ej_agent_jobs
    where status = 'pending' and due_at <= now()
    order by due_at asc
    for update skip locked
    limit greatest(1, least(batch_size, 10))
  )
  update public.ej_agent_jobs j
  set status = 'running', started_at = now(), updated_at = now(), last_error = null
  from picked
  where j.id = picked.id
  returning j.*;
$$;

revoke all on function public.claim_ej_agent_jobs(integer) from public, anon, authenticated;
grant execute on function public.claim_ej_agent_jobs(integer) to service_role;
