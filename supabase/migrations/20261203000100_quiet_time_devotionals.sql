-- FNI Quiet Time: structured devotionals and private tutor/admin conversations.
create table if not exists public.quiet_time_notes (
  id uuid primary key default gen_random_uuid(),
  topic text not null,
  scripture text not null,
  resource text not null default '',
  insight text not null,
  key_takeaways text not null default '',
  prayer text not null default '',
  status text not null default 'draft' check (status in ('draft','scheduled','published','archived')),
  scheduled_at timestamptz,
  published_at timestamptz,
  created_by text references public.profiles(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quiet_time_schedule_required check (status <> 'scheduled' or scheduled_at is not null)
);

create table if not exists public.quiet_time_questions (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.quiet_time_notes(id) on delete cascade,
  question text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.quiet_time_submissions (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.quiet_time_notes(id) on delete cascade,
  question_id uuid not null references public.quiet_time_questions(id) on delete cascade,
  tutor_id text not null references public.profiles(id) on delete cascade,
  tutor_name text not null,
  cell_name text,
  answer text not null,
  status text not null default 'awaiting_admin_response'
    check (status in ('awaiting_admin_response','admin_responded','follow_up_received','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quiet_time_replies (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.quiet_time_submissions(id) on delete cascade,
  sender_id text not null references public.profiles(id) on delete cascade,
  sender_name text not null,
  sender_role text not null check (sender_role in ('admin','tutor')),
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.quiet_time_reading_progress (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.quiet_time_notes(id) on delete cascade,
  tutor_id text not null references public.profiles(id) on delete cascade,
  completed_at timestamptz,
  last_opened_at timestamptz not null default now(),
  unique(note_id,tutor_id)
);

create index if not exists quiet_time_notes_status_schedule_idx on public.quiet_time_notes(status, scheduled_at);
create index if not exists quiet_time_questions_note_idx on public.quiet_time_questions(note_id, sort_order);
create index if not exists quiet_time_submissions_tutor_idx on public.quiet_time_submissions(tutor_id, created_at desc);
create index if not exists quiet_time_submissions_note_idx on public.quiet_time_submissions(note_id, status);
create index if not exists quiet_time_replies_submission_idx on public.quiet_time_replies(submission_id, created_at);

alter table public.quiet_time_notes enable row level security;
alter table public.quiet_time_questions enable row level security;
alter table public.quiet_time_submissions enable row level security;
alter table public.quiet_time_replies enable row level security;
alter table public.quiet_time_reading_progress enable row level security;

grant select, insert, update, delete on public.quiet_time_notes to authenticated;
grant select, insert, update, delete on public.quiet_time_questions to authenticated;
grant select, insert, update, delete on public.quiet_time_submissions to authenticated;
grant select, insert, update, delete on public.quiet_time_replies to authenticated;
grant select, insert, update, delete on public.quiet_time_reading_progress to authenticated;

drop policy if exists quiet_time_notes_admin_all on public.quiet_time_notes;
create policy quiet_time_notes_admin_all on public.quiet_time_notes for all to authenticated
using (public.is_admin()) with check (public.is_admin());
drop policy if exists quiet_time_notes_published_read on public.quiet_time_notes;
create policy quiet_time_notes_published_read on public.quiet_time_notes for select to authenticated
using (status = 'published' and (published_at is null or published_at <= now()));

drop policy if exists quiet_time_questions_admin_all on public.quiet_time_questions;
create policy quiet_time_questions_admin_all on public.quiet_time_questions for all to authenticated
using (public.is_admin()) with check (public.is_admin());
drop policy if exists quiet_time_questions_published_read on public.quiet_time_questions;
create policy quiet_time_questions_published_read on public.quiet_time_questions for select to authenticated
using (exists (select 1 from public.quiet_time_notes n where n.id = note_id and n.status = 'published' and (n.published_at is null or n.published_at <= now())));

drop policy if exists quiet_time_submissions_admin_all on public.quiet_time_submissions;
create policy quiet_time_submissions_admin_all on public.quiet_time_submissions for all to authenticated
using (public.is_admin()) with check (public.is_admin());
drop policy if exists quiet_time_submissions_tutor_read_own on public.quiet_time_submissions;
create policy quiet_time_submissions_tutor_read_own on public.quiet_time_submissions for select to authenticated
using (exists (select 1 from public.profiles p where p.id = tutor_id and p.supabase_user_id = (select auth.uid())));
drop policy if exists quiet_time_submissions_tutor_insert_own on public.quiet_time_submissions;
create policy quiet_time_submissions_tutor_insert_own on public.quiet_time_submissions for insert to authenticated
with check (exists (select 1 from public.profiles p where p.id = tutor_id and p.supabase_user_id = (select auth.uid()))
  and exists (select 1 from public.quiet_time_notes n where n.id = note_id and n.status = 'published')
  and exists (select 1 from public.quiet_time_questions q where q.id = question_id and q.note_id = note_id));

drop policy if exists quiet_time_replies_admin_all on public.quiet_time_replies;
create policy quiet_time_replies_admin_all on public.quiet_time_replies for all to authenticated
using (public.is_admin()) with check (public.is_admin());
drop policy if exists quiet_time_replies_participant_read on public.quiet_time_replies;
create policy quiet_time_replies_participant_read on public.quiet_time_replies for select to authenticated
using (exists (select 1 from public.quiet_time_submissions s join public.profiles p on p.id = s.tutor_id
  where s.id = submission_id and p.supabase_user_id = (select auth.uid())));
drop policy if exists quiet_time_replies_tutor_insert on public.quiet_time_replies;
create policy quiet_time_replies_tutor_insert on public.quiet_time_replies for insert to authenticated
with check (sender_role = 'tutor'
  and exists (select 1 from public.profiles p where p.id = sender_id and p.supabase_user_id = (select auth.uid()))
  and exists (select 1 from public.quiet_time_submissions s join public.profiles p on p.id = s.tutor_id
    where s.id = submission_id and p.supabase_user_id = (select auth.uid())
      and exists (select 1 from public.quiet_time_replies r where r.submission_id = s.id and r.sender_role = 'admin')));

drop policy if exists quiet_time_progress_admin_all on public.quiet_time_reading_progress;
create policy quiet_time_progress_admin_all on public.quiet_time_reading_progress for all to authenticated
using (public.is_admin()) with check (public.is_admin());
drop policy if exists quiet_time_progress_tutor_own on public.quiet_time_reading_progress;
create policy quiet_time_progress_tutor_own on public.quiet_time_reading_progress for all to authenticated
using (exists (select 1 from public.profiles p where p.id = tutor_id and p.supabase_user_id = (select auth.uid())))
with check (exists (select 1 from public.profiles p where p.id = tutor_id and p.supabase_user_id = (select auth.uid())));

-- Publish scheduled devotionals automatically and announce each release to all portals.
create extension if not exists pg_cron;

create or replace function public.publish_due_quiet_time_notes()
returns integer
language plpgsql
security invoker
set search_path = public
as $quiet_time$
declare
  published_count integer := 0;
begin
  with due as (
    update public.quiet_time_notes
       set status = 'published',
           published_at = coalesce(published_at, now()),
           updated_at = now()
     where status = 'scheduled'
       and scheduled_at <= now()
     returning id, topic
  )
  insert into public.notifications
    (id, user_id, title, message, type, channel, target_tab, metadata, created_at)
  select
    'quiet-time-published-' || due.id::text,
    'all',
    'New Quiet Time: ' || due.topic,
    'A scheduled Quiet Time devotional is now available. Open Quiet Time to read and reflect.',
    'learning_announcement',
    'in_app',
    'quiet-time',
    jsonb_build_object('category','learning','targetTab','quiet-time','quietTimeId',due.id,'publication','scheduled'),
    now()
  from due
  on conflict (id) do nothing;

  get diagnostics published_count = row_count;
  return published_count;
end;
$quiet_time$;

revoke all on function public.publish_due_quiet_time_notes() from public, anon, authenticated;

select cron.schedule(
  'fni-quiet-time-auto-publish',
  '* * * * *',
  'select public.publish_due_quiet_time_notes();'
);

do $quiet_time_pub$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.quiet_time_notes; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.quiet_time_submissions; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.quiet_time_replies; exception when duplicate_object then null; end;
  end if;
end $quiet_time_pub$;
