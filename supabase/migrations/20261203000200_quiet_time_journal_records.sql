-- Personal Quiet Time journal submissions and searchable archive.
create table if not exists public.quiet_time_journal_entries (
  id uuid primary key default gen_random_uuid(),
  tutor_id text not null references public.profiles(id) on delete cascade,
  tutor_name text not null,
  cell_name text,
  date_of_quiet_time date not null default (now() at time zone 'Africa/Accra')::date,
  topic text not null,
  scripture text not null,
  resource text not null default '',
  insight text not null,
  key_takeaways text not null default '',
  reflections text not null default '',
  prayer text not null default '',
  status text not null default 'submitted'
    check (status in ('submitted','responded','follow_up_received','archived')),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quiet_time_journal_replies (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.quiet_time_journal_entries(id) on delete cascade,
  sender_id text not null references public.profiles(id) on delete cascade,
  sender_name text not null,
  sender_role text not null check (sender_role in ('admin','tutor')),
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists quiet_time_journal_date_idx
  on public.quiet_time_journal_entries(date_of_quiet_time desc, submitted_at desc);
create index if not exists quiet_time_journal_tutor_idx
  on public.quiet_time_journal_entries(tutor_id, date_of_quiet_time desc);
create index if not exists quiet_time_journal_topic_search_idx
  on public.quiet_time_journal_entries using gin (to_tsvector('simple', topic || ' ' || scripture || ' ' || insight || ' ' || key_takeaways || ' ' || reflections));
create index if not exists quiet_time_journal_replies_entry_idx
  on public.quiet_time_journal_replies(entry_id, created_at);

alter table public.quiet_time_journal_entries enable row level security;
alter table public.quiet_time_journal_replies enable row level security;
grant select, insert, update on public.quiet_time_journal_entries to authenticated;
grant select, insert on public.quiet_time_journal_replies to authenticated;

drop policy if exists quiet_time_journal_admin_all on public.quiet_time_journal_entries;
create policy quiet_time_journal_admin_all on public.quiet_time_journal_entries
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists quiet_time_journal_tutor_read_own on public.quiet_time_journal_entries;
create policy quiet_time_journal_tutor_read_own on public.quiet_time_journal_entries
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = tutor_id and p.supabase_user_id = (select auth.uid())));

drop policy if exists quiet_time_journal_tutor_insert_own on public.quiet_time_journal_entries;
create policy quiet_time_journal_tutor_insert_own on public.quiet_time_journal_entries
  for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id = tutor_id and p.supabase_user_id = (select auth.uid())));

drop policy if exists quiet_time_journal_replies_admin_all on public.quiet_time_journal_replies;
create policy quiet_time_journal_replies_admin_all on public.quiet_time_journal_replies
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists quiet_time_journal_replies_tutor_read_own on public.quiet_time_journal_replies;
create policy quiet_time_journal_replies_tutor_read_own on public.quiet_time_journal_replies
  for select to authenticated
  using (exists (
    select 1 from public.quiet_time_journal_entries e join public.profiles p on p.id = e.tutor_id
    where e.id = entry_id and p.supabase_user_id = (select auth.uid())
  ));

drop policy if exists quiet_time_journal_replies_tutor_insert_after_admin on public.quiet_time_journal_replies;
create policy quiet_time_journal_replies_tutor_insert_after_admin on public.quiet_time_journal_replies
  for insert to authenticated
  with check (
    sender_role = 'tutor'
    and exists (select 1 from public.profiles p where p.id = sender_id and p.supabase_user_id = (select auth.uid()))
    and exists (
      select 1 from public.quiet_time_journal_entries e join public.profiles p on p.id = e.tutor_id
      where e.id = entry_id and p.supabase_user_id = (select auth.uid())
        and exists (select 1 from public.quiet_time_journal_replies r where r.entry_id = e.id and r.sender_role = 'admin')
    )
  );

do $quiet_time_journal_realtime$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.quiet_time_journal_entries; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.quiet_time_journal_replies; exception when duplicate_object then null; end;
  end if;
end;
$quiet_time_journal_realtime$;
