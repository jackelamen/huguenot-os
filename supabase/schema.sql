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
create policy "team read"   on public.records for select to authenticated using (
  public.is_member() and (coll <> 'notifications' or data->>'to' = public.my_person() or data->>'from' = public.my_person()));
create policy "team insert" on public.records for insert to authenticated with check (public.can_write());
create policy "team update" on public.records for update to authenticated using (public.can_write()) with check (public.can_write());
create policy "team delete" on public.records for delete to authenticated using (public.can_write());

-- ---------------------------------------------------------------- who may change what
-- Mirrors blockedReason() in app/core.js: change both together.
--   Admins change anything. Members change rows they own (their person id is in owner,
--   assignee, createdBy, author, by, person, personId or attendees) and rows nobody owns.
--   Anyone may add comments. Giving a task to someone else is a proposal (proposedAssignee)
--   that only the person asked can accept or decline. Only admins change the team list.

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

-- A key result's owner may update its current value and add check-ins, nothing else on the goal.
create or replace function public.kr_owner_change_ok(a jsonb, b jsonb, me text) returns boolean
language plpgsql immutable as $$
declare
  ka jsonb := case when jsonb_typeof(a -> 'krs') = 'array' then a -> 'krs' else '[]'::jsonb end;
  kb jsonb := case when jsonb_typeof(b -> 'krs') = 'array' then b -> 'krs' else '[]'::jsonb end;
  ca jsonb := case when jsonb_typeof(a -> 'checkins') = 'array' then a -> 'checkins' else '[]'::jsonb end;
  cb jsonb := case when jsonb_typeof(b -> 'checkins') = 'array' then b -> 'checkins' else '[]'::jsonb end;
  i int;
begin
  if me is null or jsonb_array_length(ka) <> jsonb_array_length(kb) then return false; end if;
  if not exists (select 1 from jsonb_array_elements(ka) k where k ->> 'owner' = me) then return false; end if;
  for i in 0 .. jsonb_array_length(ka) - 1 loop
    continue when ka -> i = kb -> i;
    if ka -> i ->> 'owner' is distinct from me then return false; end if;
    if jsonb_typeof(ka -> i) <> 'object' or jsonb_typeof(kb -> i) <> 'object' then return false; end if;
    if (ka -> i) - 'current' <> (kb -> i) - 'current' then return false; end if;
  end loop;
  if jsonb_array_length(cb) < jsonb_array_length(ca) then return false; end if;
  for i in 0 .. jsonb_array_length(ca) - 1 loop
    if ca -> i <> cb -> i then return false; end if;
  end loop;
  for i in jsonb_array_length(ca) .. jsonb_array_length(cb) - 1 loop
    if jsonb_typeof(cb -> i) = 'object' and (cb -> i) ? 'by' and cb -> i ->> 'by' is distinct from me then return false; end if;
  end loop;
  return true;
end $$;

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
  if c = 'goals' and ch <@ array['krs', 'checkins'] and public.kr_owner_change_ok(old.data, new.data, me) then return new; end if;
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
insert into storage.buckets (id, name, public) values ('files', 'files', false)
on conflict (id) do nothing;
drop policy if exists "team files read"   on storage.objects;
drop policy if exists "team files write"  on storage.objects;
drop policy if exists "team files delete" on storage.objects;
create policy "team files read"   on storage.objects for select to authenticated using (bucket_id = 'files' and public.is_member());
create policy "team files write"  on storage.objects for insert to authenticated with check (bucket_id = 'files' and public.can_write());
create policy "team files delete" on storage.objects for delete to authenticated using (bucket_id = 'files' and public.can_write());

-- ---------------------------------------------------------------- bootstrap
-- Add the first admin (use your own email and person id), then add everyone else in the app:
-- insert into public.members (email, person_id, role) values ('you@example.com', 'jack', 'admin');
