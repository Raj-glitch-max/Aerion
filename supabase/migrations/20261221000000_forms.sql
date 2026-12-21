-- §17.1 / §17.2 / §17.5 AERION form storage (Supabase, Mumbai region).
-- RLS is on with no policies: anon and authenticated roles can neither read nor write.
-- Only the Worker writes, with the service-role key from a Worker secret.

create extension if not exists pgcrypto;

create table if not exists audit_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  biz text not null check (char_length(biz) between 2 and 120),
  type text not null check (type in ('Clinic', 'Coaching institute', 'Restaurant', 'Other')),
  city text not null check (char_length(city) between 2 and 60),
  maps text,
  wa text not null check (wa ~ '^\+91[6-9][0-9]{9}$'),
  consent boolean not null check (consent),
  interest text,
  source_page text,
  utm jsonb,
  status text not null default 'new' check (status in ('new', 'unverified', 'done')),
  delete_after timestamptz -- created_at + [retention period]
);

create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 80),
  reach text not null check (char_length(reach) <= 120),
  message text not null check (char_length(message) between 1 and 1000),
  topic text,
  consent boolean not null check (consent),
  source_page text,
  utm jsonb,
  status text not null default 'new' check (status in ('new', 'unverified', 'done')),
  delete_after timestamptz
);

-- §17.5 events: no personal data, no IP, no cookies
create table if not exists events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null,
  props jsonb not null default '{}'::jsonb,
  path text,
  delete_after timestamptz
);

alter table audit_requests enable row level security;
alter table contact_messages enable row level security;
alter table events enable row level security;
revoke all on audit_requests, contact_messages, events from anon, authenticated;

create index if not exists audit_requests_delete_after on audit_requests (delete_after);
create index if not exists contact_messages_delete_after on contact_messages (delete_after);
create index if not exists events_delete_after on events (delete_after);
