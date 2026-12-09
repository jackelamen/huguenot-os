-- Huguenot OS: private reminders (collection reminders in public.records, modules/reminders.js).
-- A reminder belongs to one person (data->>'person'). Only that person sees it, changes it or deletes it,
-- admins included: a reminder is like a note to yourself.
-- Paste all of this into Supabase > SQL Editor > New query, then click Run. Safe to run more than once.

drop policy if exists "team read" on public.records;
create policy "team read"   on public.records for select to authenticated using (
  public.is_member() and case
    when coll = 'notifications'  then data->>'to' = public.my_person() or data->>'from' = public.my_person()
    when coll = 'ai_suggestions' then data->>'to' = public.my_person() or public.is_admin()
    when coll in ('ai_runs', 'ai_intake') then public.is_admin()
    when coll = 'insights'       then coalesce(data -> 'to', '[]'::jsonb) ? public.my_person() or public.is_admin()
    when coll = 'ai_briefings'   then data->>'to' = public.my_person() or public.is_admin()
    when coll = 'asst_requests'  then data->>'to' = public.my_person() or data->>'from' = public.my_person()
    when coll = 'reminders'      then data->>'person' = public.my_person()
    else true end);

-- Its own trigger, so records_guard stays as it is. The server (no signed-in user) may read and write
-- any reminder, for example the Google Calendar sync.
create or replace function public.reminders_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare me text := public.my_person();
begin
  if coalesce(new.coll, old.coll) <> 'reminders' or auth.uid() is null then return coalesce(new, old); end if;
  if tg_op = 'INSERT' and new.data ->> 'person' = me then return new; end if;
  if tg_op = 'UPDATE' and old.data ->> 'person' = me and new.data ->> 'person' = me then return new; end if;
  if tg_op = 'DELETE' and old.data ->> 'person' = me then return old; end if;
  raise exception 'Reminders are private to their person.' using errcode = '42501';
end $$;
drop trigger if exists records_reminders on public.records;
create trigger records_reminders before insert or update or delete on public.records for each row execute function public.reminders_guard();
