-- Private quiz question attachments. Files are visible only to admins and
-- active tutors who are eligible for the published quiz in the object path.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'fni-quiz-attachments',
  'fni-quiz-attachments',
  false,
  20971520,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "FNI admins upload quiz attachments" on storage.objects;
create policy "FNI admins upload quiz attachments"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'fni-quiz-attachments'
  and exists (
    select 1 from public.profiles p
    where (p.supabase_user_id = (select auth.uid()) or p.id = (select auth.uid())::text)
      and p.is_active = true
      and p.role in ('admin','super_admin','national_admin')
  )
);

drop policy if exists "Eligible FNI users read quiz attachments" on storage.objects;
create policy "Eligible FNI users read quiz attachments"
on storage.objects for select to authenticated
using (
  bucket_id = 'fni-quiz-attachments'
  and exists (
    select 1
    from public.profiles p
    where (p.supabase_user_id = (select auth.uid()) or p.id = (select auth.uid())::text)
      and p.is_active = true
      and (
        p.role in ('admin','super_admin','national_admin')
        or (
          p.role = 'tutor'
          and exists (
            select 1
            from public.learning_quizzes q
            where q.id = split_part(storage.objects.name, '/', 1)
              and q.status = 'published'
              and (
                q.audience_scope = 'all_tutors'
                or p.cell_id = any(q.target_cell_ids)
              )
          )
        )
      )
  )
);

drop policy if exists "FNI admins delete quiz attachments" on storage.objects;
create policy "FNI admins delete quiz attachments"
on storage.objects for delete to authenticated
using (
  bucket_id = 'fni-quiz-attachments'
  and exists (
    select 1 from public.profiles p
    where (p.supabase_user_id = (select auth.uid()) or p.id = (select auth.uid())::text)
      and p.is_active = true
      and p.role in ('admin','super_admin','national_admin')
  )
);
