-- BOBonajob app (Bob HQ): logins, roles, access rules and the tables for
-- the owner dashboard and the client portal.
-- Safe to run once on top of 001_schema.sql and the submit_lead migration.
-- It only adds tables, columns, functions and policies. Nothing is dropped.

-- ---------------------------------------------------------------------------
-- 1. People and access
-- ---------------------------------------------------------------------------

-- One row per login. Created automatically when someone signs in the first time.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  email text not null,
  full_name text,
  phone text,
  is_owner boolean not null default false     -- Radin (and later, BOBonajob staff with full access)
);

-- Which user belongs to which client business, and as what.
create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  role text not null default 'client_owner'
    check (role in ('client_owner','client_staff','team')),
  unique (user_id, client_id)
);

-- An invite waits here until the person signs in with that email.
create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null,
  client_id uuid not null references public.clients(id) on delete cascade,
  role text not null default 'client_owner'
    check (role in ('client_owner','client_staff','team')),
  accepted_at timestamptz,
  unique (email, client_id)
);

create index if not exists memberships_user_idx on public.memberships (user_id);
create index if not exists memberships_client_idx on public.memberships (client_id);
create index if not exists invitations_email_idx on public.invitations (lower(email));

-- Helper checks used by every policy. SECURITY DEFINER so they can read
-- profiles and memberships without tripping over their own policies.
create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_owner from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_member(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships where user_id = auth.uid() and client_id = cid);
$$;

create or replace function public.is_client_owner(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships
    where user_id = auth.uid() and client_id = cid and role = 'client_owner');
$$;

-- When a new login appears: create the profile, then turn any waiting
-- invitations for that email into memberships.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'))
  on conflict (id) do nothing;

  insert into public.memberships (user_id, client_id, role)
  select new.id, i.client_id, i.role
  from public.invitations i
  where lower(i.email) = lower(new.email) and i.accepted_at is null
  on conflict (user_id, client_id) do nothing;

  update public.invitations set accepted_at = now()
  where lower(email) = lower(new.email) and accepted_at is null;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. Client settings promised on the website
-- ---------------------------------------------------------------------------

alter table public.clients add column if not exists approval_mode text not null default 'manual';
alter table public.clients add column if not exists budget_cap_cad integer;          -- monthly ad budget cap
alter table public.clients add column if not exists area text;                       -- e.g. "Etobicoke and Mississauga"
alter table public.clients add column if not exists package text;                    -- found | leads | bob
alter table public.clients add column if not exists monthly_fee_cad integer;
alter table public.clients add column if not exists timezone text not null default 'America/Toronto';
do $$ begin
  alter table public.clients add constraint clients_approval_mode_chk check (approval_mode in ('manual','auto'));
exception when duplicate_object then null; end $$;

-- Sales leads: who is following up, and when.
alter table public.leads add column if not exists next_step text;
alter table public.leads add column if not exists next_step_at timestamptz;
alter table public.leads add column if not exists notes text;

-- ---------------------------------------------------------------------------
-- 3. Client work: leads, ad accounts, numbers, drafts, reports
-- ---------------------------------------------------------------------------

-- A client's own customers (homeowners who answered their ads).
create table if not exists public.client_leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text,
  phone text,
  email text,
  source text not null default 'manual',   -- meta_form | google | website | call | manual
  campaign text,
  message text,
  status text not null default 'new'
    check (status in ('new','contacted','booked','quoted','won','lost')),
  job_value_cad integer,
  rating text check (rating in ('good','junk')),
  first_contact_at timestamptz,             -- for the "speed to lead" timer
  external_id text,                         -- Meta lead id, for de-duplication
  unique (client_id, external_id)
);
create index if not exists client_leads_client_idx on public.client_leads (client_id, created_at desc);

create table if not exists public.ad_accounts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_id uuid not null references public.clients(id) on delete cascade,
  platform text not null check (platform in ('meta','google')),
  external_id text not null,               -- act_123... or Google customer id
  name text,
  status text not null default 'connected',
  last_synced_at timestamptz,
  unique (platform, external_id)
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  ad_account_id uuid not null references public.ad_accounts(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  external_id text not null,
  name text,
  status text,
  unique (ad_account_id, external_id)
);

create table if not exists public.metrics_daily (
  id bigint generated always as identity primary key,
  client_id uuid not null references public.clients(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete cascade,
  day date not null,
  platform text not null check (platform in ('meta','google','manual')),
  spend_cents integer not null default 0,
  impressions integer not null default 0,
  clicks integer not null default 0,
  leads integer not null default 0,
  calls integer not null default 0,
  unique (campaign_id, day)
);
create index if not exists metrics_daily_client_day_idx on public.metrics_daily (client_id, day);

-- Ads and posts waiting for a client's approval.
create table if not exists public.drafts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_id uuid not null references public.clients(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  kind text not null default 'ad' check (kind in ('ad','post','change')),
  platform text check (platform in ('meta','google','instagram','facebook')),
  title text not null,
  body text,                                -- ad or post text
  audience text,                            -- who sees it, in plain words
  budget_cad integer,                       -- daily or total budget, in dollars
  media_paths text[] not null default '{}', -- files in the "drafts" storage bucket
  status text not null default 'draft'
    check (status in ('draft','pending','approved','changes_requested','rejected','posted')),
  client_note text,
  posted_url text,
  sent_at timestamptz,
  decided_at timestamptz
);
create index if not exists drafts_client_idx on public.drafts (client_id, created_at desc);
create index if not exists drafts_status_idx on public.drafts (status);

create table if not exists public.draft_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  draft_id uuid not null references public.drafts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  action text not null,                     -- created | sent | approved | changes_requested | rejected | posted | comment
  note text
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_id uuid not null references public.clients(id) on delete cascade,
  month date not null,                      -- first day of the month
  leads integer,
  spend_cents integer,
  booked_jobs integer,
  revenue_cad integer,
  note text,                                -- Radin's plain-words summary
  status text not null default 'draft' check (status in ('draft','sent')),
  sent_at timestamptz,
  unique (client_id, month)
);

create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  client_id uuid references public.clients(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  action text not null,
  detail jsonb
);
create index if not exists activity_log_client_idx on public.activity_log (client_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 4. Row-level security
-- Owners see and change everything. Client members see only their client.
-- Server code with the service role key bypasses these rules.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.client_leads enable row level security;
alter table public.ad_accounts enable row level security;
alter table public.campaigns enable row level security;
alter table public.metrics_daily enable row level security;
alter table public.drafts enable row level security;
alter table public.draft_events enable row level security;
alter table public.reports enable row level security;
alter table public.activity_log enable row level security;

-- Owner: full access to every table (old and new).
do $$
declare t text;
begin
  foreach t in array array['leads','clients','subscriptions','payments','call_notes','profiles','memberships',
    'invitations','client_leads','ad_accounts','campaigns','metrics_daily','drafts','draft_events','reports','activity_log']
  loop
    execute format('drop policy if exists owner_all on public.%I', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())', t);
  end loop;
end $$;

-- Everyone can read and edit their own profile (but not make themselves owner: see trigger below).
drop policy if exists profile_self_read on public.profiles;
create policy profile_self_read on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists profile_self_update on public.profiles;
create policy profile_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create or replace function public.protect_owner_flag()
returns trigger language plpgsql set search_path = public as $$
begin
  -- Signed-in users who are not owners cannot flip the flag. The service role and
  -- the SQL editor (no signed-in user) can, which is how the first owner is set.
  if new.is_owner is distinct from old.is_owner and auth.uid() is not null
     and not public.is_owner() then
    raise exception 'Only an owner can change is_owner';
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect_owner on public.profiles;
create trigger profiles_protect_owner before update on public.profiles
  for each row execute function public.protect_owner_flag();

-- Members: read their own memberships.
drop policy if exists membership_self_read on public.memberships;
create policy membership_self_read on public.memberships for select to authenticated using (user_id = auth.uid());

-- Members: read their client row; client owners can change only the approval settings (enforced in the app's server action).
drop policy if exists client_member_read on public.clients;
create policy client_member_read on public.clients for select to authenticated using (public.is_member(id));

drop policy if exists sub_member_read on public.subscriptions;
create policy sub_member_read on public.subscriptions for select to authenticated using (public.is_client_owner(client_id));
drop policy if exists pay_member_read on public.payments;
create policy pay_member_read on public.payments for select to authenticated using (public.is_client_owner(client_id));

-- Client leads: members read, add and update their own.
drop policy if exists cl_member_read on public.client_leads;
create policy cl_member_read on public.client_leads for select to authenticated using (public.is_member(client_id));
drop policy if exists cl_member_insert on public.client_leads;
create policy cl_member_insert on public.client_leads for insert to authenticated with check (public.is_member(client_id));
drop policy if exists cl_member_update on public.client_leads;
create policy cl_member_update on public.client_leads for update to authenticated
  using (public.is_member(client_id)) with check (public.is_member(client_id));

-- Numbers and accounts: members read.
drop policy if exists aa_member_read on public.ad_accounts;
create policy aa_member_read on public.ad_accounts for select to authenticated using (public.is_member(client_id));
drop policy if exists camp_member_read on public.campaigns;
create policy camp_member_read on public.campaigns for select to authenticated using (public.is_member(client_id));
drop policy if exists md_member_read on public.metrics_daily;
create policy md_member_read on public.metrics_daily for select to authenticated using (public.is_member(client_id));

-- Drafts: members see everything except Radin's unsent drafts. Answers go through the app's server action.
drop policy if exists drafts_member_read on public.drafts;
create policy drafts_member_read on public.drafts for select to authenticated
  using (public.is_member(client_id) and status <> 'draft');
drop policy if exists de_member_read on public.draft_events;
create policy de_member_read on public.draft_events for select to authenticated
  using (exists (select 1 from public.drafts d where d.id = draft_id and public.is_member(d.client_id) and d.status <> 'draft'));

-- Reports: members see sent reports.
drop policy if exists reports_member_read on public.reports;
create policy reports_member_read on public.reports for select to authenticated
  using (public.is_member(client_id) and status = 'sent');

-- ---------------------------------------------------------------------------
-- 5. File storage for draft images and videos (private bucket, one folder per client id)
-- ---------------------------------------------------------------------------

-- First folder of an object path as a client id, or null when it is not a uuid.
create or replace function public.storage_client_id(path text)
returns uuid language sql immutable set search_path = public as $$
  select case when split_part(path, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(path, '/', 1)::uuid end;
$$;

insert into storage.buckets (id, name, public, file_size_limit)
values ('drafts', 'drafts', false, 52428800)
on conflict (id) do nothing;

drop policy if exists drafts_owner_all on storage.objects;
create policy drafts_owner_all on storage.objects for all to authenticated
  using (bucket_id = 'drafts' and public.is_owner())
  with check (bucket_id = 'drafts' and public.is_owner());

drop policy if exists drafts_member_read on storage.objects;
create policy drafts_member_read on storage.objects for select to authenticated
  using (bucket_id = 'drafts' and public.is_member(public.storage_client_id(name)));

-- ---------------------------------------------------------------------------
-- 6. Make Radin the owner. Run after Radin has signed in once:
--   update public.profiles set is_owner = true where email = '<radin's email>';
-- ---------------------------------------------------------------------------
