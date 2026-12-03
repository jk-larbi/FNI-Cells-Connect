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
