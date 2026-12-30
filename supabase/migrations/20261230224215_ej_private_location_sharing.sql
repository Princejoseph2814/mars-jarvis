create table if not exists public.ej_location_codes (
  owner_email text primary key,
  code_hash text not null unique,
  code_value text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ej_location_requests (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null,
  requester_email text not null,
  requester_name text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','denied','revoked','expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint ej_location_requests_pair_unique unique (owner_email, requester_email)
);
create index if not exists ej_location_requests_owner_status_idx on public.ej_location_requests(owner_email,status,created_at desc);
create table if not exists public.ej_location_shares (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null,
  viewer_email text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ej_location_shares_pair_unique unique (owner_email,viewer_email)
);
create index if not exists ej_location_shares_viewer_idx on public.ej_location_shares(viewer_email,active);
create table if not exists public.ej_live_locations (
  device_id uuid primary key references public.ej_link_devices(id) on delete cascade,
  owner_email text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m double precision check (accuracy_m is null or accuracy_m >= 0),
  captured_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ej_live_locations_owner_idx on public.ej_live_locations(owner_email,updated_at desc);
alter table public.ej_location_codes enable row level security;
alter table public.ej_location_requests enable row level security;
alter table public.ej_location_shares enable row level security;
alter table public.ej_live_locations enable row level security;
revoke all on public.ej_location_codes, public.ej_location_requests, public.ej_location_shares, public.ej_live_locations from anon, authenticated;
grant all on public.ej_location_codes, public.ej_location_requests, public.ej_location_shares, public.ej_live_locations to service_role;
