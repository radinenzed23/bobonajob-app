-- BOBonajob core schema: leads, clients, subscriptions, payments, call notes.
-- All tables have RLS on and no public policies: only server code (service role) reads/writes.

create extension if not exists pgcrypto;

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text,
  email text,
  phone text,
  business_name text,
  trade text,
  package_interest text check (package_interest in ('found','leads','bob')),
  message text,
  source text not null default 'website',          -- website | phone_agent | referral | manual
  status text not null default 'new'
    check (status in ('new','contacted','call_booked','won','lost')),
  utm jsonb,
  hubspot_contact_id text
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  lead_id uuid references public.leads(id) on delete set null,
  name text,
  email text not null,
  phone text,
  business_name text,
  trade text,
  stripe_customer_id text unique,
  status text not null default 'onboarding'
    check (status in ('onboarding','active','paused','cancelled')),
  notes text
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_id uuid not null references public.clients(id) on delete cascade,
  stripe_subscription_id text unique not null,
  package text not null check (package in ('found','leads','bob')),
  status text not null,                 -- mirrors Stripe: active, past_due, canceled, ...
  amount_cad integer,                   -- monthly price in dollars
  current_period_end timestamptz,
  cancel_at_period_end boolean default false
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_id uuid references public.clients(id) on delete set null,
  stripe_invoice_id text unique,
  stripe_payment_intent_id text,
  amount_cents integer not null,
  currency text not null default 'cad',
  status text not null,                 -- paid | failed
  description text
);

create table public.call_notes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  lead_id uuid references public.leads(id) on delete cascade,
  client_id uuid references public.clients(id) on delete cascade,
  source text not null,                 -- granola | elevenlabs | manual
  external_id text,                     -- Granola meeting id / ElevenLabs conversation id
  meeting_at timestamptz,
  title text,
  summary text,
  action_items text,
  unique (source, external_id)
);

create table public.stripe_events (     -- webhook idempotency
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);

create index on public.leads (email);
create index on public.leads (status);
create index on public.clients (email);
create index on public.subscriptions (client_id);
create index on public.payments (client_id);
create index on public.call_notes (lead_id);
create index on public.call_notes (client_id);
create index on public.clients (lead_id);

alter table public.leads enable row level security;
alter table public.clients enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.call_notes enable row level security;
alter table public.stripe_events enable row level security;
