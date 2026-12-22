-- Release 2 §3.6 migration 1: job applications and the private bucket their resumes go to.
-- The Worker checks every field first (src/lib/careers-schema.ts, the same limits), uploads the
-- resume as <id>.pdf, then inserts the row. A daily cron deletes both after `delete_after`.

create table if not exists public.career_applications (
  id uuid primary key,
  created_at timestamptz not null default now(),
  delete_after timestamptz not null default (now() + interval '12 months'),
  role_slug text not null check (char_length(role_slug) between 1 and 80),
  role_title text not null check (char_length(role_title) between 1 and 120),
  area text check (area is null or char_length(area) <= 40),
  name text not null check (char_length(name) between 2 and 100),
  email text not null check (char_length(email) between 5 and 254),
  link text check (link is null or char_length(link) <= 300),
  resume_path text check (resume_path is null or resume_path ~ '^[0-9a-f-]{36}\.pdf$'),
  message text not null check (char_length(message) between 40 and 1500),
  consent_at timestamptz not null,
  ip_hash text not null,
  notified_at timestamptz,
  confirmed_at timestamptz,
  notify_attempts int not null default 0,
  notify_error text,
  constraint resume_or_link check (resume_path is not null or link is not null)
);

alter table public.career_applications enable row level security;
-- No policies on purpose: only the service role used by the Worker can read or write.

create index if not exists career_applications_email_role_idx
  on public.career_applications (lower(email), role_slug, created_at desc);
create index if not exists career_applications_ip_idx
  on public.career_applications (ip_hash, created_at desc);
create index if not exists career_applications_pending_idx
  on public.career_applications (created_at)
  where notified_at is null or confirmed_at is null;
create index if not exists career_applications_delete_idx
  on public.career_applications (delete_after);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 2097152, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = 2097152,
      allowed_mime_types = array['application/pdf'];
-- No storage policies: the bucket is reachable only with the service key and signed links.
