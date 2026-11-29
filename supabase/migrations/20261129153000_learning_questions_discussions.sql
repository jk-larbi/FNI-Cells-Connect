create table if not exists public.learning_discussions (
 id uuid primary key default gen_random_uuid(), title text not null, body text not null,
 visibility text not null default 'public' check (visibility in ('public','admin_private')),
 status text not null default 'open' check (status in ('open','answered','closed')),
 category text not null default 'general' check (category in ('general','assignment','quiz','ministry','scripture','technical')),
 author_id uuid not null references auth.users(id) on delete cascade, author_name text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.learning_discussion_replies (
 id uuid primary key default gen_random_uuid(), discussion_id uuid not null references public.learning_discussions(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade, author_name text not null, body text not null,
 is_admin_reply boolean not null default false, created_at timestamptz not null default now()
);
create index if not exists idx_learning_discussions_visibility_created on public.learning_discussions(visibility, created_at desc);
create index if not exists idx_learning_discussion_replies_thread on public.learning_discussion_replies(discussion_id, created_at);
alter table public.learning_discussions enable row level security;
alter table public.learning_discussion_replies enable row level security;
grant select, insert, update, delete on public.learning_discussions to authenticated;
grant select, insert on public.learning_discussion_replies to authenticated;
create policy "Learning discussions readable by audience" on public.learning_discussions for select to authenticated using (visibility = 'public' or author_id = (select auth.uid()) or (select public.is_admin()));
create policy "Tutors create own discussions" on public.learning_discussions for insert to authenticated with check (author_id = (select auth.uid()));
create policy "Authors and admins update discussions" on public.learning_discussions for update to authenticated using (author_id = (select auth.uid()) or (select public.is_admin())) with check (author_id = (select auth.uid()) or (select public.is_admin()));
create policy "Authors and admins delete discussions" on public.learning_discussions for delete to authenticated using (author_id = (select auth.uid()) or (select public.is_admin()));
create policy "Replies readable with parent discussion access" on public.learning_discussion_replies for select to authenticated using (exists (select 1 from public.learning_discussions d where d.id = discussion_id and (d.visibility = 'public' or d.author_id = (select auth.uid()) or (select public.is_admin()))));
create policy "Replies inserted by thread participants" on public.learning_discussion_replies for insert to authenticated with check (author_id = (select auth.uid()) and exists (select 1 from public.learning_discussions d where d.id = discussion_id and (d.visibility = 'public' or d.author_id = (select auth.uid()) or (select public.is_admin()))));
do $$ begin if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then alter publication supabase_realtime add table public.learning_discussions; alter publication supabase_realtime add table public.learning_discussion_replies; end if; exception when duplicate_object then null; end $$;

-- Prevent clients from impersonating administrator replies.
drop policy if exists "Replies inserted by thread participants" on public.learning_discussion_replies;
create policy "Replies inserted by thread participants" on public.learning_discussion_replies for insert to authenticated
with check (
  author_id = (select auth.uid())
  and is_admin_reply = (select public.is_admin())
  and exists (select 1 from public.learning_discussions d where d.id = discussion_id and (d.visibility = 'public' or d.author_id = (select auth.uid()) or (select public.is_admin())))
);
