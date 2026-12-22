-- Release 2 §3.6 migration 2: notification tracking for the contact and audit forms.
-- The Worker saves each row first, then sends its notification through the mail relay and
-- records the result here; a cron every 15 minutes retries rows still missing it (§5.3).
-- Rows that exist before this migration are marked as handled, so the retry job never
-- re-sends old mail.

alter table public.audit_requests
  add column if not exists notified_at timestamptz,
  add column if not exists notify_attempts int not null default 0,
  add column if not exists notify_error text;

update public.audit_requests set notified_at = created_at where notified_at is null;

alter table public.contact_messages
  add column if not exists notified_at timestamptz,
  add column if not exists notify_attempts int not null default 0,
  add column if not exists notify_error text;

update public.contact_messages set notified_at = created_at where notified_at is null;
