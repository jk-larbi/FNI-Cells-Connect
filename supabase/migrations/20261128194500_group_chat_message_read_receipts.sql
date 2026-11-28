create table if not exists public.group_chat_message_reads (
  message_id text not null references public.group_chat_messages(id) on delete cascade,
  group_id text not null references public.group_chats(id) on delete cascade,
  user_uid text not null,
  read_at timestamptz not null default now(),
  primary key (message_id, user_uid)
);

create index if not exists group_chat_message_reads_group_message_idx
  on public.group_chat_message_reads (group_id, message_id);

alter table public.group_chat_message_reads enable row level security;

grant select on public.group_chat_message_reads to authenticated;

drop policy if exists group_chat_message_reads_select_member on public.group_chat_message_reads;
create policy group_chat_message_reads_select_member
  on public.group_chat_message_reads
  for select
  to authenticated
  using (private.is_group_member(group_id));

revoke insert, update, delete on public.group_chat_message_reads from anon, authenticated;

create or replace function private.mark_fni_group_chat_messages_read(
  p_group_id text,
  p_message_ids text[]
)
returns integer
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Sign in before marking group messages as read.';
  end if;
  if p_group_id is null or length(trim(p_group_id)) = 0 then
    raise exception 'A valid group is required.';
  end if;
  if not private.is_group_member(p_group_id) then
    raise exception 'You are not a member of this group.';
  end if;
  if p_message_ids is null or cardinality(p_message_ids) = 0 then
    return 0;
  end if;
  if cardinality(p_message_ids) > 200 then
    raise exception 'A maximum of 200 messages can be marked as read at once.';
  end if;

  insert into public.group_chat_message_reads (message_id, group_id, user_uid, read_at)
  select m.id, m.group_id, v_uid, now()
  from public.group_chat_messages m
  where m.group_id = p_group_id
    and m.id = any(p_message_ids)
    and m.sender_uid <> v_uid
    and m.deleted_at is null
  on conflict (message_id, user_uid) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function private.mark_fni_group_chat_messages_read(text, text[]) from public, anon, authenticated;
grant execute on function private.mark_fni_group_chat_messages_read(text, text[]) to authenticated;

create or replace function public.mark_fni_group_chat_messages_read(
  p_group_id text,
  p_message_ids text[]
)
returns integer
language sql
security invoker
set search_path = public, private, pg_temp
as $$
  select private.mark_fni_group_chat_messages_read(p_group_id, p_message_ids);
$$;

revoke all on function public.mark_fni_group_chat_messages_read(text, text[]) from public, anon;
grant execute on function public.mark_fni_group_chat_messages_read(text, text[]) to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'group_chat_message_reads'
  ) then
    alter publication supabase_realtime add table public.group_chat_message_reads;
  end if;
end;
$$;
