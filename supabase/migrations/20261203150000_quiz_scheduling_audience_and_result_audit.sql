-- Quiz scheduling, audience targeting, question metadata and result audit trail.
alter table public.learning_quizzes
  add column if not exists audience_scope text not null default 'all_tutors',
  add column if not exists target_cell_ids text[] not null default '{}',
  add column if not exists scheduled_at timestamptz;

alter table public.learning_quizzes
  drop constraint if exists learning_quizzes_status_check;
alter table public.learning_quizzes
  add constraint learning_quizzes_status_check
  check (status in ('draft','scheduled','published','archived'));

alter table public.learning_quizzes
  drop constraint if exists learning_quizzes_audience_scope_check;
alter table public.learning_quizzes
  add constraint learning_quizzes_audience_scope_check
  check (audience_scope in ('all_tutors','selected_cells'));

alter table public.learning_quiz_attempts
  add column if not exists released_at timestamptz;

alter table public.learning_quiz_questions
  add column if not exists instructions text,
  add column if not exists attachments jsonb not null default '[]'::jsonb;

create index if not exists learning_quizzes_scheduled_idx
  on public.learning_quizzes(scheduled_at) where status = 'scheduled';
create index if not exists learning_quizzes_audience_cells_idx
  on public.learning_quizzes using gin(target_cell_ids);

drop policy if exists learning_quizzes_tutor_published_read on public.learning_quizzes;
create policy learning_quizzes_tutor_published_read on public.learning_quizzes
for select to authenticated
using (
  status in ('scheduled','published')
  and exists (
    select 1 from public.profiles p
    where p.supabase_user_id = (select auth.uid())
      and p.is_active = true
      and p.role = 'tutor'
      and (
        audience_scope = 'all_tutors'
        or p.cell_id = any(target_cell_ids)
      )
  )
);

drop policy if exists learning_quiz_questions_published_read on public.learning_quiz_questions;
create policy learning_quiz_questions_published_read on public.learning_quiz_questions
for select to authenticated
using (
  is_active = true
  and exists (
    select 1
    from public.learning_quizzes q
    join public.profiles p on p.supabase_user_id = (select auth.uid())
    where q.id = learning_quiz_questions.quiz_id
      and q.status = 'published'
      and p.role = 'tutor'
      and p.is_active = true
      and (
        q.audience_scope = 'all_tutors'
        or p.cell_id = any(q.target_cell_ids)
      )
  )
);

create table if not exists public.learning_quiz_result_audit (
  id uuid primary key default gen_random_uuid(),
  quiz_id text not null references public.learning_quizzes(id) on delete cascade,
  attempt_id text references public.learning_quiz_attempts(id) on delete set null,
  tutor_id text references public.profiles(id) on delete set null,
  changed_by text references public.profiles(id) on delete set null,
  action text not null check (action in ('graded','score_corrected','released','release_reverted')),
  previous_score numeric,
  new_score numeric,
  previous_total numeric,
  new_total numeric,
  previous_feedback text,
  new_feedback text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists learning_quiz_result_audit_quiz_idx
  on public.learning_quiz_result_audit(quiz_id,created_at desc);
create index if not exists learning_quiz_result_audit_attempt_idx
  on public.learning_quiz_result_audit(attempt_id,created_at desc);

alter table public.learning_quiz_result_audit enable row level security;
revoke all on public.learning_quiz_result_audit from anon, authenticated, public;
grant all on public.learning_quiz_result_audit to service_role;

grant select on public.learning_quizzes to authenticated;
grant select on public.learning_quiz_questions to authenticated;


-- Background lifecycle notifications use the existing notifications table and
-- deterministic IDs, so the five-minute worker cannot create duplicate notices.
create schema if not exists private;

create or replace function private.emit_quiz_lifecycle_notifications()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  quiz_row record;
  open_at timestamptz;
  close_at timestamptz;
begin
  for quiz_row in
    select id,title,status,scheduled_at,timing_settings,audience_scope,target_cell_ids
    from public.learning_quizzes
    where status in ('scheduled','published')
  loop
    open_at := coalesce(quiz_row.scheduled_at, nullif(quiz_row.timing_settings->>'opens_at','')::timestamptz);
    close_at := nullif(quiz_row.timing_settings->>'closes_at','')::timestamptz;

    if open_at is not null
      and open_at between now() + interval '23 hours 55 minutes' and now() + interval '24 hours 5 minutes'
    then
      insert into public.notifications (id,user_id,title,message,type,channel,target_tab,metadata,is_read,created_at)
      select
        'quiz-reminder-' || quiz_row.id || '-' || extract(epoch from open_at)::bigint || '-' || p.id,
        p.id,
        'Quiz Reminder: ' || quiz_row.title,
        'Your quiz is scheduled for tomorrow. Open Upcoming Quizzes to review the instructions and availability.',
        'announcement','in_app','learning-portal',
        jsonb_build_object('category','quizzes','targetTab','learning-portal','section','quizzes','quizId',quiz_row.id,'quizEvent','reminder'),
        false,now()
      from public.profiles p
      where p.role = 'tutor' and p.is_active = true
        and (quiz_row.audience_scope = 'all_tutors' or p.cell_id = any(quiz_row.target_cell_ids))
      on conflict (id) do nothing;
    end if;

    if quiz_row.status = 'published'
      and close_at is not null
      and close_at between now() - interval '15 minutes' and now()
    then
      insert into public.notifications (id,user_id,title,message,type,channel,target_tab,metadata,is_read,created_at)
      select
        'quiz-completed-' || quiz_row.id || '-' || extract(epoch from close_at)::bigint || '-' || a.tutor_id,
        a.tutor_id,
        'Quiz Completed: ' || quiz_row.title,
        'The quiz period has ended. Your submitted attempt is saved; results will appear after they are released.',
        'announcement','in_app','learning-portal',
        jsonb_build_object('category','quizzes','targetTab','learning-portal','section','grades','quizId',quiz_row.id,'quizEvent','completed'),
        false,now()
      from (
        select distinct tutor_id
        from public.learning_quiz_attempts
        where quiz_id = quiz_row.id
      ) a
      on conflict (id) do nothing;
    end if;
  end loop;
end;
$$;

revoke all on function private.emit_quiz_lifecycle_notifications() from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.emit_quiz_lifecycle_notifications() to service_role;

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'fni-quiz-lifecycle-notifications') then
    perform cron.schedule(
      'fni-quiz-lifecycle-notifications',
      '*/5 * * * *',
      'select private.emit_quiz_lifecycle_notifications();'
    );
  end if;
end $$;
