-- Huguenot OS · push notifications to phones and computers (Web Push). Run once after schema.sql and
-- schedule.sql; safe to run again. Needs pg_net, pg_cron and the vault (all three come with Supabase) and
-- the ai_cron_secret from schedule.sql.
--
--   push_subscriptions  one row per device that turned push on. A person sees and removes only their own
--                       devices; rows are added through push_register() so nobody can register for someone else.
--   push_log            what was already pushed (reminders, meetings, notifications), so nothing goes twice.
--                       Only the edge function reads it.
--   vault 'push_vapid'  the OS's VAPID key pair, made by the push function the first time it runs.
--                       Never leaves the database and the function.
--   A trigger pings the push function for every new in-app notification; pg_cron pings it every minute
--   for reminders and meetings.

create table if not exists public.push_subscriptions (
  endpoint    text primary key check (endpoint like 'https://%' and length(endpoint) < 1000),
  person_id   text not null,
  email       text not null,
  p256dh      text not null check (length(p256dh) between 80 and 100),
  auth        text not null check (length(auth) between 16 and 30),
  device      text not null default '',
  lang        text not null default 'ko' check (lang in ('ko', 'en')),
  created_at  timestamptz not null default now(),
  last_ok_at  timestamptz,
  fails       int not null default 0
);
create index if not exists push_subscriptions_person_idx on public.push_subscriptions (person_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push own read" on public.push_subscriptions;
drop policy if exists "push own delete" on public.push_subscriptions;
create policy "push own read"   on public.push_subscriptions for select to authenticated using (email = lower(coalesce(auth.jwt() ->> 'email', '')));
create policy "push own delete" on public.push_subscriptions for delete to authenticated using (email = lower(coalesce(auth.jwt() ->> 'email', '')));

-- Adds (or moves to the signed-in person) this device. A shared computer that switches accounts moves the row.
create or replace function public.push_register(endpoint text, key_p256dh text, key_auth text, device text, lang text)
returns void language plpgsql security definer set search_path = public as $$
declare me text := public.my_person(); em text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if me is null then raise exception 'Only team members can turn on notifications.' using errcode = '42501'; end if;
  delete from public.push_subscriptions s where s.endpoint = push_register.endpoint;
  insert into public.push_subscriptions (endpoint, person_id, email, p256dh, auth, device, lang)
  values (push_register.endpoint, me, em, push_register.key_p256dh, push_register.key_auth, left(coalesce(push_register.device, ''), 80),
          case when push_register.lang = 'en' then 'en' else 'ko' end);
  -- Keep the 10 newest devices per person.
  delete from public.push_subscriptions s where s.person_id = me and s.endpoint in (
    select x.endpoint from public.push_subscriptions x where x.person_id = me order by x.created_at desc offset 10);
end $$;
create or replace function public.push_unregister(endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_subscriptions s where s.endpoint = push_unregister.endpoint and s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
$$;
-- The language pushes are written in follows the OS language on each device.
create or replace function public.push_set_lang(endpoint text, lang text) returns void
language sql security definer set search_path = public as $$
  update public.push_subscriptions s set lang = case when push_set_lang.lang = 'en' then 'en' else 'ko' end
  where s.endpoint = push_set_lang.endpoint and s.email = lower(coalesce(auth.jwt() ->> 'email', ''))
$$;
revoke all on function public.push_register(text, text, text, text, text), public.push_unregister(text), public.push_set_lang(text, text) from public, anon;
grant execute on function public.push_register(text, text, text, text, text), public.push_unregister(text), public.push_set_lang(text, text) to authenticated;

create table if not exists public.push_log (
  key  text primary key,
  at   timestamptz not null default now(),
  info jsonb
);
alter table public.push_log enable row level security; -- no policies: only the edge function (secret key) reads and writes

-- VAPID key pair in the vault. Only the edge function (service_role) can read or create it.
create or replace function public.push_vapid() returns text
language sql security definer set search_path = public, vault as $$
  select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'push_vapid' limit 1
$$;
create or replace function public.push_vapid_save(v text) returns text
language plpgsql security definer set search_path = public, vault as $$
begin
  if not exists (select 1 from vault.secrets s where s.name = 'push_vapid') then
    begin perform vault.create_secret(v, 'push_vapid', 'VAPID key pair for Huguenot OS push notifications');
    exception when unique_violation then null; end;
  end if;
  return public.push_vapid();
end $$;
revoke all on function public.push_vapid(), public.push_vapid_save(text) from public, anon, authenticated;
grant execute on function public.push_vapid(), public.push_vapid_save(text) to service_role;

-- Calls the push edge function with the cron secret (schedule.sql). pg_net queues it: the caller never waits.
create or replace function public.push_call(body jsonb) returns bigint
language sql security definer set search_path = public, vault as $$
  select net.http_post(
    url := 'https://hqqizsarsphtdzjtvggk.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'ai_cron_secret')),
    body := body,
    timeout_milliseconds := 30000)
$$;
revoke all on function public.push_call(jsonb) from public, anon, authenticated;

-- Every new in-app notification is pushed to its person's devices. A failure here never blocks the notification.
create or replace function public.push_on_notification() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin perform public.push_call(jsonb_build_object('action', 'notify', 'id', new.id));
  exception when others then raise warning 'push_call failed: %', sqlerrm; end;
  return null;
end $$;
drop trigger if exists records_push on public.records;
create trigger records_push after insert on public.records
  for each row when (new.coll = 'notifications' and coalesce(new.data ->> 'to', '') <> '')
  execute function public.push_on_notification();

-- Reminders and meetings: every minute.
do $$ begin
  if exists (select 1 from cron.job where jobname = 'hhos-push-tick') then perform cron.unschedule('hhos-push-tick'); end if;
end $$;
select cron.schedule('hhos-push-tick', '* * * * *', $$select public.push_call('{"action":"tick"}'::jsonb)$$);
