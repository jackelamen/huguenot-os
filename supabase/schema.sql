-- Huguenot OS database: accounts, access rules, every module's records, file storage.
-- Run once in Supabase: SQL editor > New query > paste > Run. Safe to run again.
--
-- Access model
--   Anyone can request a sign-in email, but only addresses listed in public.members
--   can read or write anything. Admins add and remove members from Settings > Team.
--   Bootstrap: insert the first admin by hand (see the bottom of this file).

-- ---------------------------------------------------------------- members
create table if not exists public.members (
  email      text primary key check (email = lower(email)),
  person_id  text not null,
  role       text not null default 'member' check (role in ('admin', 'member', 'viewer')),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  created_by text
);

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.members
  where email = lower(coalesce(auth.jwt() ->> 'email', '')) and active
$$;
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$ select public.my_role() is not null $$;
create or replace function public.can_write() returns boolean
language sql stable security definer set search_path = public as $$ select public.my_role() in ('admin', 'member') $$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$ select public.my_role() = 'admin' $$;
revoke all on function public.my_role(), public.is_member(), public.can_write(), public.is_admin() from public, anon;
grant execute on function public.my_role(), public.is_member(), public.can_write(), public.is_admin() to authenticated;
create or replace function public.my_person() returns text
language sql stable security definer set search_path = public as $$
  select person_id from public.members where email = lower(coalesce(auth.jwt() ->> 'email', '')) and active
$$;
revoke all on function public.my_person() from public, anon;
grant execute on function public.my_person() to authenticated;

alter table public.members enable row level security;
drop policy if exists "members read" on public.members;
drop policy if exists "members admin" on public.members;
drop policy if exists "members self" on public.members;
-- Everyone signed in can see their own row (to learn whether they have access);
-- members see the whole team list; only admins change it.
create policy "members self"  on public.members for select to authenticated using (email = lower(auth.jwt() ->> 'email'));
create policy "members read"  on public.members for select to authenticated using (public.is_member());
create policy "members admin" on public.members for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- records
create table if not exists public.records (
  coll       text        not null,
  id         text        not null,
  data       jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text default lower(auth.jwt() ->> 'email'),
  primary key (coll, id)
);
create index if not exists records_coll_idx on public.records (coll);

create or replace function public.stamp_record() returns trigger language plpgsql as $$
begin new.updated_by := lower(auth.jwt() ->> 'email'); new.updated_at := now(); return new; end $$;
drop trigger if exists records_stamp on public.records;
create trigger records_stamp before insert or update on public.records for each row execute function public.stamp_record();

alter table public.records enable row level security;
drop policy if exists "team read"   on public.records;
drop policy if exists "team write"  on public.records;
drop policy if exists "team insert" on public.records;
drop policy if exists "team update" on public.records;
drop policy if exists "team delete" on public.records;
-- Notifications are private to the person they are for (and whoever sent them).
-- AI suggestions are seen by their reviewer (to) and admins; the AI usage log and the notes intake log by admins.
-- Insights are seen by the people they are for (to[]) and admins; a briefing by its person and admins.
-- Assistant requests between two people are seen only by those two. Reminders only by their person (admins too).
-- Private channels (chat_channels.private, invite only) and their messages and reactions are seen only by the
-- channel's members (members[]), admins included: being an admin does not open someone else's private channel.
create or replace function public.chat_visible(cid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(r.data ->> 'private', '') <> 'true' or coalesce(r.data -> 'members', '[]'::jsonb) ? public.my_person()
                   from public.records r where r.coll = 'chat_channels' and r.id = cid), false)
$$;
create policy "team read"   on public.records for select to authenticated using (
  public.is_member() and case
    when coll = 'notifications'  then data->>'to' = public.my_person() or data->>'from' = public.my_person()
    when coll = 'ai_suggestions' then data->>'to' = public.my_person() or public.is_admin()
    when coll in ('ai_runs', 'ai_intake') then public.is_admin()
    when coll = 'insights'       then coalesce(data -> 'to', '[]'::jsonb) ? public.my_person() or public.is_admin()
    when coll = 'ai_briefings'   then data->>'to' = public.my_person() or public.is_admin()
    when coll = 'asst_requests'  then data->>'to' = public.my_person() or data->>'from' = public.my_person()
    when coll = 'reminders'      then data->>'person' = public.my_person()
    when coll = 'chat_channels'  then coalesce(data->>'private', '') <> 'true' or coalesce(data->'members', '[]'::jsonb) ? public.my_person()
    when coll in ('chat_messages', 'chat_reactions') then public.chat_visible(data->>'channelId')
    else true end);
create policy "team insert" on public.records for insert to authenticated with check (public.can_write());
create policy "team update" on public.records for update to authenticated using (public.can_write()) with check (public.can_write());
create policy "team delete" on public.records for delete to authenticated using (public.can_write());

-- ---------------------------------------------------------------- who may change what
-- Mirrors blockedReason() in app/core.js: change both together.
--   Admins change anything. Members change rows they own (their person id is in owner,
--   assignee, createdBy, author, by, person, personId or attendees) and rows nobody owns.
--   Anyone may add comments. Giving a task to someone else is a proposal (proposedAssignee)
--   that only the person asked can accept or decline. Only admins change the team list,
--   company goals (goals), the roles chart (roles_*) and AI settings (ai_settings).
--   AI writes only from the server; a person answers each suggestion (ai_suggestions).

create or replace function public.row_owners(d jsonb) returns text[]
language sql immutable as $$
  select coalesce(array_agg(distinct v) filter (where v is not null and v <> ''), '{}'::text[]) from (
    select d ->> k as v from unnest(array['owner','assignee','createdBy','author','by','person','personId']) as k
    union all
    select jsonb_array_elements_text(case when jsonb_typeof(d -> 'attendees') = 'array' then d -> 'attendees' else '[]'::jsonb end)
  ) s
$$;

create or replace function public.changed_keys(a jsonb, b jsonb) returns text[]
language sql immutable as $$
  select coalesce(array_agg(k), '{}'::text[]) from (select jsonb_object_keys(a) as k union select jsonb_object_keys(b)) s
  where (a -> k) is distinct from (b -> k) and k <> 'updatedAt'
$$;

drop function if exists public.kr_owner_change_ok(jsonb, jsonb, text);

create or replace function public.records_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  me  text := public.my_person();
  c   text := coalesce(new.coll, old.coll);
  o   text[];
  ch  text[];
begin
  if auth.uid() is null or public.is_admin() then return coalesce(new, old); end if;
  -- An upsert of an existing row fires the insert trigger first; let the update check decide.
  if tg_op = 'INSERT' and exists (select 1 from public.records r where r.coll = new.coll and r.id = new.id) then return new; end if;

  if c = 'notifications' then
    if tg_op = 'INSERT' and new.data ->> 'from' = me then return new; end if;
    if tg_op <> 'INSERT' and (old.data ->> 'to' = me or old.data ->> 'from' = me) then return coalesce(new, old); end if;
    raise exception 'That notification is not yours.' using errcode = '42501';
  end if;
  if c = 'activity' then
    if tg_op = 'INSERT' and new.data ->> 'by' = me then return new; end if;
    raise exception 'The activity log cannot be edited.' using errcode = '42501';
  end if;
  if c = 'people' then
    if tg_op = 'UPDATE' and old.id = me and new.id = me then return new; end if;
    raise exception 'Only admins change the team list.' using errcode = '42501';
  end if;
  if c = 'teams' then
    raise exception 'Only admins change teams.' using errcode = '42501';
  end if;
  -- Company goals and the roles chart are set by admins; everyone reads them.
  if c = 'goals' then
    raise exception 'Only admins change company goals.' using errcode = '42501';
  end if;
  if c like 'roles\_%' then
    raise exception 'Only admins change roles and duties.' using errcode = '42501';
  end if;
  -- AI (supabase/functions): only the server adds suggestions, usage and intake rows (it signs in with the
  -- secret key, so auth.uid() is null and the first line above lets it through). The reviewer a suggestion
  -- is addressed to (to) may only record their answer; accepting creates the real task as them.
  if c = 'ai_suggestions' then
    if tg_op = 'UPDATE' and old.data ->> 'to' = me and new.data ->> 'to' = me
       and public.changed_keys(old.data, new.data) <@ array['status', 'reviewedBy', 'reviewedAt', 'reason', 'result'] then
      return new;
    end if;
    raise exception 'Only the person an AI suggestion is for can answer it.' using errcode = '42501';
  end if;
  -- OS Insights (supabase/functions/ai-insights) come only from the server. A person an insight is for may
  -- snooze it, dismiss it or mark it not useful, for themselves only (their own key in each map).
  if c = 'insights' then
    if tg_op = 'UPDATE' and coalesce(old.data -> 'to', '[]'::jsonb) ? me and new.data -> 'to' = old.data -> 'to'
       and public.changed_keys(old.data, new.data) <@ array['snoozed', 'dismissed', 'notUseful']
       and coalesce(new.data -> 'snoozed', '{}'::jsonb) - me = coalesce(old.data -> 'snoozed', '{}'::jsonb) - me
       and coalesce(new.data -> 'dismissed', '{}'::jsonb) - me = coalesce(old.data -> 'dismissed', '{}'::jsonb) - me
       and coalesce(new.data -> 'notUseful', '{}'::jsonb) - me = coalesce(old.data -> 'notUseful', '{}'::jsonb) - me then
      return new;
    end if;
    raise exception 'Only the people an insight is for can snooze or dismiss it, each for themselves.' using errcode = '42501';
  end if;
  -- Morning briefings (supabase/functions/ai-insights): the person it is for may only rate it.
  if c = 'ai_briefings' then
    if tg_op = 'UPDATE' and old.data ->> 'to' = me and new.data ->> 'to' = me
       and public.changed_keys(old.data, new.data) <@ array['rating'] then
      return new;
    end if;
    raise exception 'Briefings are written by the OS. You can rate yours.' using errcode = '42501';
  end if;
  -- Assistant requests (modules/assistant.js, AI v2.3): one person's assistant asks another person.
  -- Sent in your own name; only the person asked answers (status, answer, answeredAt, taskId, seenByFrom);
  -- the sender may withdraw or mark the answer seen, or delete their own request.
  if c = 'asst_requests' then
    if tg_op = 'INSERT' and new.data ->> 'from' = me and coalesce(new.data ->> 'to', '') not in ('', me)
       and new.data ->> 'status' = 'open' then
      return new;
    end if;
    if tg_op = 'UPDATE' and old.data ->> 'to' = me and new.data ->> 'to' = me and new.data ->> 'from' = old.data ->> 'from'
       and public.changed_keys(old.data, new.data) <@ array['status', 'answer', 'answeredAt', 'taskId', 'seenByFrom'] then
      return new;
    end if;
    if tg_op = 'UPDATE' and old.data ->> 'from' = me and new.data ->> 'from' = me and new.data ->> 'to' = old.data ->> 'to'
       and public.changed_keys(old.data, new.data) <@ array['status', 'seenByFrom']
       and coalesce(new.data ->> 'status', '') in ('open', 'withdrawn', coalesce(old.data ->> 'status', '')) then
      return new;
    end if;
    if tg_op = 'DELETE' and old.data ->> 'from' = me then return old; end if;
    raise exception 'Only the person asked can answer this request.' using errcode = '42501';
  end if;
  if c in ('ai_runs', 'ai_settings', 'ai_intake') then
    raise exception 'Only admins change AI settings.' using errcode = '42501';
  end if;

  -- Channels (modules/chat.js). A private channel is invite only: its members (members[]) change it, for example
  -- to invite someone; only the person who made it (createdBy) removes others or deletes it; anyone may leave.
  -- Only members post or react in it. Whoever made a channel may clear its messages and reactions to delete it.
  if c = 'chat_channels' and (coalesce(old.data ->> 'private', '') = 'true' or coalesce(new.data ->> 'private', '') = 'true') then
    if tg_op = 'INSERT' and coalesce(new.data -> 'members', '[]'::jsonb) ? me then return new; end if;
    if tg_op = 'UPDATE' and coalesce(old.data -> 'members', '[]'::jsonb) ? me and new.data ->> 'private' = 'true'
       and new.data ->> 'createdBy' is not distinct from old.data ->> 'createdBy'
       and (old.data ->> 'createdBy' = me or not exists (
         select 1 from jsonb_array_elements_text(coalesce(old.data -> 'members', '[]'::jsonb)) x(p)
         where x.p <> me and not coalesce(new.data -> 'members', '[]'::jsonb) ? x.p)) then
      return new;
    end if;
    if tg_op = 'DELETE' and old.data ->> 'createdBy' = me then return old; end if;
    raise exception 'Only members of a private channel can change it.' using errcode = '42501';
  end if;
  if c in ('chat_messages', 'chat_reactions') then
    if tg_op = 'INSERT' and not public.chat_visible(new.data ->> 'channelId') then
      raise exception 'Only members can post in a private channel.' using errcode = '42501';
    end if;
    if tg_op = 'DELETE' and exists (select 1 from public.records r where r.coll = 'chat_channels'
                                     and r.id = old.data ->> 'channelId' and r.data ->> 'createdBy' = me) then
      return old;
    end if;
  end if;

  -- Task files (app/attachments.js): the uploader (by) owns the row. Anyone may clear the files of a task
  -- that no longer exists, so deleting a task takes its files with it.
  if c = 'task_files' then
    if tg_op = 'INSERT' and coalesce(new.data ->> 'by', '') <> me then
      raise exception 'Files are added in your own name.' using errcode = '42501';
    end if;
    if tg_op = 'DELETE' and not exists (select 1 from public.records r where r.coll = 'tasks' and r.id = old.data ->> 'taskId') then
      return old;
    end if;
  end if;

  if tg_op = 'INSERT' then
    -- Checklist steps (tasks with a run id, modules/playbooks.js) go straight to the owner the Roles chart names.
    if c = 'tasks' and coalesce(new.data ->> 'run', '') <> '' then return new; end if;
    if coalesce(new.data ->> 'assignee', '') not in ('', me) then
      raise exception 'Giving work to someone else needs their acceptance.' using errcode = '42501';
    end if;
    return new;
  end if;

  o := public.row_owners(old.data);
  if tg_op = 'DELETE' then
    if cardinality(o) = 0 or me = any(o) then return old; end if;
    raise exception 'Only the owner or an admin can delete this.' using errcode = '42501';
  end if;

  ch := public.changed_keys(old.data, new.data);
  if cardinality(ch) = 0 then return new; end if;
  if cardinality(o) = 0 or me = any(o) then
    if 'createdBy' = any(ch) then raise exception 'Who created an item cannot be changed.' using errcode = '42501'; end if;
    if 'assignee' = any(ch) and coalesce(new.data ->> 'assignee', '') not in ('', me) then
      raise exception 'Giving work to someone else needs their acceptance.' using errcode = '42501';
    end if;
    return new;
  end if;
  if ch <@ array['comments'] then return new; end if;
  if old.data ->> 'proposedAssignee' = me
     and ch <@ array['assignee', 'proposedAssignee', 'proposedBy', 'proposedAt']
     and coalesce(new.data ->> 'assignee', '') in (me, coalesce(old.data ->> 'assignee', ''))
     and coalesce(new.data ->> 'proposedAssignee', '') = '' then
    return new;
  end if;
  raise exception 'This belongs to someone else. Only they or an admin can change it.' using errcode = '42501';
end $$;
drop trigger if exists records_guard on public.records;
create trigger records_guard before insert or update or delete on public.records for each row execute function public.records_guard();

-- Leaving a private channel hides it from you, so the changed row cannot pass the read rule and a plain update is
-- refused. This removes only you from the channel's members[]; records_guard still checks the change.
create or replace function public.chat_leave(cid text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := public.my_person();
begin
  if not public.can_write() then raise exception 'Your account is read-only.' using errcode = '42501'; end if;
  update public.records
     set data = jsonb_set(data, '{members}', coalesce((select jsonb_agg(p) from jsonb_array_elements_text(data -> 'members') p where p <> me), '[]'::jsonb))
   where coll = 'chat_channels' and id = cid and coalesce(data -> 'members', '[]'::jsonb) ? me;
end $$;
revoke all on function public.chat_leave(text) from public, anon;
grant execute on function public.chat_leave(text) to authenticated;

-- Reminders (modules/reminders.js): private to their person (data->>'person').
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

-- Admins clear whole collections from Settings > Data (people and sign-in access are never touched).
create or replace function public.admin_clear(colls text[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Only admins can delete data' using errcode = '42501'; end if;
  delete from public.records where coll = any(colls) and coll <> 'people';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.admin_clear(text[]) from public, anon;
grant execute on function public.admin_clear(text[]) to authenticated;

-- Live updates for every open browser (realtime respects the read policy).
do $$ begin
  alter publication supabase_realtime add table public.records;
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- files
-- Private bucket: files open only through links signed for a signed-in member. 25 MB per file.
insert into storage.buckets (id, name, public, file_size_limit) values ('files', 'files', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;
drop policy if exists "team files read"   on storage.objects;
drop policy if exists "team files write"  on storage.objects;
drop policy if exists "team files delete" on storage.objects;
-- Files sent in a private channel (chat/<channelId>/...) open only for that channel's members.
create policy "team files read"   on storage.objects for select to authenticated using (
  bucket_id = 'files' and public.is_member() and (name not like 'chat/%' or public.chat_visible(split_part(name, '/', 2))));
create policy "team files write"  on storage.objects for insert to authenticated with check (bucket_id = 'files' and public.can_write());
-- A file is removed by whoever uploaded it or an admin. Task files (tasks/<taskId>/...) may also be removed
-- by anyone once their task is deleted, so the task's files go with it.
create policy "team files delete" on storage.objects for delete to authenticated using (
  bucket_id = 'files' and public.can_write() and (
    owner_id = auth.uid()::text or public.is_admin()
    or (name like 'tasks/%' and not exists (select 1 from public.records r where r.coll = 'tasks' and r.id = split_part(name, '/', 2)))
  )
);

-- ---------------------------------------------------------------- bootstrap
-- Add the first admin (use your own email and person id), then add everyone else in the app:
-- insert into public.members (email, person_id, role) values ('you@example.com', 'jack', 'admin');
