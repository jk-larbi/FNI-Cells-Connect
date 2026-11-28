-- Notify only actual members tagged in a newly-created group message.
create or replace function private.notify_group_chat_message_mentions()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_group_name text;
  v_recipient_uid text;
  v_sender_name text;
  v_preview text;
begin
  if new.deleted_at is not null or jsonb_typeof(coalesce(new.mentions, '[]'::jsonb)) <> 'array' then
    return new;
  end if;

  if jsonb_array_length(coalesce(new.mentions, '[]'::jsonb)) = 0 then
    return new;
  end if;

  select gc.name into v_group_name
  from public.group_chats gc
  where gc.id = new.group_id;

  select coalesce(p.full_name, 'FNI Member') into v_sender_name
  from public.profiles p
  where p.supabase_user_id::text = new.sender_uid
     or p.id = new.sender_uid
  limit 1;
  v_sender_name := coalesce(v_sender_name, 'FNI Member');
  v_preview := left(nullif(btrim(new.content), ''), 180);
  if v_preview is null then
    v_preview := 'Open the group to view the shared message.';
  end if;

  for v_recipient_uid in
    select distinct jsonb_array_elements_text(new.mentions)
  loop
    if v_recipient_uid = new.sender_uid then
      continue;
    end if;

    if not exists (
      select 1
      from public.group_chat_members gm
      where gm.group_id = new.group_id
        and gm.user_id = v_recipient_uid
    ) then
      continue;
    end if;

    insert into public.notifications (
      id, user_id, title, message, type, channel, target_tab,
      metadata, is_read, created_at
    ) values (
      'group-mention-' || md5(new.id || ':' || v_recipient_uid),
      v_recipient_uid,
      'You were mentioned in ' || coalesce(v_group_name, 'a group'),
      v_sender_name || ': ' || v_preview,
      'group_chat_mention',
      'in_app',
      'messages',
      jsonb_build_object(
        'groupId', new.group_id,
        'groupName', coalesce(v_group_name, 'FNI Group'),
        'messageId', new.id,
        'senderUid', new.sender_uid,
        'senderName', v_sender_name,
        'targetTab', 'messages',
        'category', 'communication'
      ),
      false,
      new.created_at
    )
    on conflict (id) do nothing;
  end loop;

  return new;
end;
$$;

revoke all on function private.notify_group_chat_message_mentions() from public, anon, authenticated;

drop trigger if exists group_chat_message_mentions_notification on public.group_chat_messages;
create trigger group_chat_message_mentions_notification
after insert on public.group_chat_messages
for each row
execute function private.notify_group_chat_message_mentions();
