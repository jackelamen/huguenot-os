-- Huguenot OS AI v2.3: personal assistants. Each person's assistant "soul" (name, voice, how it works)
-- and memory (facts and preferences the person chose to save) live here, private to that person.
-- Paste all of this into Supabase > SQL Editor > New query, then click Run. Safe to run more than once.
--
-- Privacy: this is a separate table, not public.records, so the company-wide read rule, the admin
-- override in records_guard and live updates never touch it. Only the person it belongs to can read or
-- change their rows, admins included. The ai-ask function reads it with the asker's own sign-in.
--
-- Later (assistant to assistant, step 2): a request from one person's assistant to another person goes
-- through the normal propose-and-accept flow in public.records (a task with proposedAssignee, or a
-- notification the other person answers). Nothing from this table is ever shared with that person.

create table if not exists public.assistant_notes (
  id         text        primary key default gen_random_uuid()::text,
  person_id  text        not null default public.my_person(),
  kind       text        not null check (kind in ('soul', 'memory')),
  data       jsonb       not null default '{}'::jsonb check (octet_length(data::text) < 12000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists assistant_notes_person_idx on public.assistant_notes (person_id);
create unique index if not exists assistant_notes_one_soul on public.assistant_notes (person_id) where kind = 'soul';

create or replace function public.assistant_notes_stamp() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then new.person_id := old.person_id; new.created_at := old.created_at; end if;
  return new;
end $$;
drop trigger if exists assistant_notes_stamp on public.assistant_notes;
create trigger assistant_notes_stamp before insert or update on public.assistant_notes for each row execute function public.assistant_notes_stamp();

-- At most 200 memories per person.
create or replace function public.assistant_notes_cap() returns trigger language plpgsql as $$
begin
  if new.kind = 'memory' and (select count(*) from public.assistant_notes where person_id = new.person_id and kind = 'memory') >= 200 then
    raise exception 'Your assistant can keep 200 memories. Delete some in Settings > My assistant first.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists assistant_notes_cap on public.assistant_notes;
create trigger assistant_notes_cap before insert on public.assistant_notes for each row execute function public.assistant_notes_cap();

alter table public.assistant_notes enable row level security;
drop policy if exists "own assistant" on public.assistant_notes;
create policy "own assistant" on public.assistant_notes for all to authenticated
  using (public.is_member() and person_id = public.my_person())
  with check (public.is_member() and person_id = public.my_person());
revoke all on public.assistant_notes from anon;
grant select, insert, update, delete on public.assistant_notes to authenticated;

-- Check: should list one policy, "own assistant".
select policyname, cmd from pg_policies where tablename = 'assistant_notes';
