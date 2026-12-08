-- Huguenot OS · schedules for OS Insights and the morning briefing (v2.1). Run once after schema.sql;
-- safe to run again. Needs the pg_cron and pg_net extensions (both come with Supabase).
-- Both go to the edge function ai-insights:
--   action scan   every 15 minutes. Plain rules, no AI, no cost.
--   action brief  07:50 KST Monday to Friday (22:50 UTC Sunday to Thursday). The function itself
--                     skips public holidays, company closed days and anyone away all day.
-- The calls carry a random secret kept in the vault; the functions ask public.ai_cron_ok() to check it,
-- so no secret has to be copied anywhere by hand.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$ begin
  if not exists (select 1 from vault.secrets where name = 'ai_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'ai_cron_secret', 'x-cron-secret for the ai-insights function');
  end if;
end $$;

create or replace function public.ai_cron_ok(secret text) returns boolean
language sql security definer set search_path = public, vault as $$
  select exists (select 1 from vault.decrypted_secrets s where s.name = 'ai_cron_secret' and s.decrypted_secret = $1)
$$;
revoke all on function public.ai_cron_ok(text) from public, anon, authenticated;
grant execute on function public.ai_cron_ok(text) to service_role;

-- Calls an edge function with the cron secret. Only pg_cron (the postgres role) runs it.
drop function if exists public.ai_cron_call(text);
create or replace function public.ai_cron_call(action text) returns bigint
language sql security definer set search_path = public, vault as $$
  select net.http_post(
    url := 'https://hqqizsarsphtdzjtvggk.supabase.co/functions/v1/ai-insights',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ai_cron_secret')),
    body := jsonb_build_object('action', action),
    timeout_milliseconds := 120000)
$$;
revoke all on function public.ai_cron_call(text) from public, anon, authenticated;

select cron.schedule('hhos-insights-scan', '*/15 * * * *', $$select public.ai_cron_call('scan')$$);
select cron.schedule('hhos-morning-brief', '50 22 * * 0-4', $$select public.ai_cron_call('brief')$$);
