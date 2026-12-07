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
create policy "team read"   on public.records for select to authenticated using (public.is_member());
create policy "team insert" on public.records for insert to authenticated with check (public.can_write());
create policy "team update" on public.records for update to authenticated using (public.can_write()) with check (public.can_write());
create policy "team delete" on public.records for delete to authenticated using (public.can_write());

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
