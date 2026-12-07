-- Huguenot OS: one table for every module's records, plus private file storage.
-- Run in Supabase: SQL editor > New query > paste > Run.

create table if not exists public.records (
  coll       text        not null,
  id         text        not null,
  data       jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (coll, id)
);
create index if not exists records_coll_idx on public.records (coll);

-- Only signed-in team members can read or write. Sign-up is disabled in the
-- dashboard; invite people under Authentication > Users.
alter table public.records enable row level security;
drop policy if exists "team read"  on public.records;
drop policy if exists "team write" on public.records;
create policy "team read"  on public.records for select to authenticated using (true);
create policy "team write" on public.records for all    to authenticated using (true) with check (true);

-- Live updates for every open browser.
alter publication supabase_realtime add table public.records;

-- Private bucket for uploaded documents.
insert into storage.buckets (id, name, public) values ('files', 'files', false)
on conflict (id) do nothing;
drop policy if exists "team files read"   on storage.objects;
drop policy if exists "team files write"  on storage.objects;
drop policy if exists "team files delete" on storage.objects;
create policy "team files read"   on storage.objects for select to authenticated using (bucket_id = 'files');
create policy "team files write"  on storage.objects for insert to authenticated with check (bucket_id = 'files');
create policy "team files delete" on storage.objects for delete to authenticated using (bucket_id = 'files');
