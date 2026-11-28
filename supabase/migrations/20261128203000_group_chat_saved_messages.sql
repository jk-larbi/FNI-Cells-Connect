create table if not exists public.group_chat_saved_messages (
  id uuid primary key default gen_random_uuid(),
  user_uid text not null,
  source_message_id text not null,
  source_group_id text not null,
  group_name text not null,
  sender_uid text not null,
  sender_name text not null,
  message_snapshot jsonb not null,
  saved_at timestamptz not null default now(),
  constraint group_chat_saved_messages_user_message_unique unique (user_uid, source_message_id)
);

alter table public.group_chat_saved_messages enable row level security;

create index if not exists group_chat_saved_messages_user_saved_at_idx
  on public.group_chat_saved_messages (user_uid, saved_at desc);

create policy "Members can read their own saved group messages"
  on public.group_chat_saved_messages
  for select to authenticated
  using ((select auth.uid())::text = user_uid);

create policy "Members can save messages from groups they belong to"
  on public.group_chat_saved_messages
  for insert to authenticated
  with check (
    (select auth.uid())::text = user_uid
    and exists (
      select 1
      from public.group_chat_messages message
      where message.id = source_message_id
        and message.group_id = source_group_id
        and message.deleted_at is null
        and private.is_group_member(message.group_id)
    )
  );

create policy "Members can remove their own saved group messages"
  on public.group_chat_saved_messages
  for delete to authenticated
  using ((select auth.uid())::text = user_uid);

grant select, insert, delete on public.group_chat_saved_messages to authenticated;
revoke all on public.group_chat_saved_messages from anon;
