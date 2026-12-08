-- Task files (8 Dec 2026). Same as the matching parts of schema.sql; run once in the Supabase SQL editor.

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
  if c in ('ai_runs', 'ai_settings', 'ai_intake') then
    raise exception 'Only admins change AI settings.' using errcode = '42501';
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

-- Private bucket: files open only through links signed for a signed-in member. 25 MB per file.
insert into storage.buckets (id, name, public, file_size_limit) values ('files', 'files', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;
drop policy if exists "team files read"   on storage.objects;
drop policy if exists "team files write"  on storage.objects;
drop policy if exists "team files delete" on storage.objects;
create policy "team files read"   on storage.objects for select to authenticated using (bucket_id = 'files' and public.is_member());
create policy "team files write"  on storage.objects for insert to authenticated with check (bucket_id = 'files' and public.can_write());
-- A file is removed by whoever uploaded it or an admin. Task files (tasks/<taskId>/...) may also be removed
-- by anyone once their task is deleted, so the task's files go with it.
create policy "team files delete" on storage.objects for delete to authenticated using (
  bucket_id = 'files' and public.can_write() and (
    owner_id = auth.uid()::text or public.is_admin()
    or (name like 'tasks/%' and not exists (select 1 from public.records r where r.coll = 'tasks' and r.id = split_part(name, '/', 2)))
  )
);

