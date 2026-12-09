-- Huguenot OS: private channels (invite only) for Channels (modules/chat.js), 9 Dec 2026.
-- A channel with private = true is seen only by its members (members[]), admins included. Its messages, thread
-- replies, reactions (new collection chat_reactions) and files (Storage chat/<channelId>/...) follow the channel.
-- Paste all of this into Supabase > SQL Editor > New query, then click Run. Safe to run more than once.

create or replace function public.chat_visible(cid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(r.data ->> 'private', '') <> 'true' or coalesce(r.data -> 'members', '[]'::jsonb) ? public.my_person()
                   from public.records r where r.coll = 'chat_channels' and r.id = cid), false)
$$;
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
    when coll = 'chat_channels'  then coalesce(data->>'private', '') <> 'true' or coalesce(data->'members', '[]'::jsonb) ? public.my_person()
    when coll in ('chat_messages', 'chat_reactions') then public.chat_visible(data->>'channelId')
    else true end);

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

drop policy if exists "team files read"   on storage.objects;
-- Files sent in a private channel (chat/<channelId>/...) open only for that channel's members.
create policy "team files read"   on storage.objects for select to authenticated using (
  bucket_id = 'files' and public.is_member() and (name not like 'chat/%' or public.chat_visible(split_part(name, '/', 2))));
