create or replace function private.manage_fni_group_chat_message(
  p_message_id text,
  p_action text,
  p_content text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_message public.group_chat_messages%rowtype;
  v_member_role text;
  v_content text;
begin
  if v_uid is null then raise exception 'Sign in before managing a group message.'; end if;
  if p_message_id is null or btrim(p_message_id) = '' then raise exception 'A valid message is required.'; end if;
  if p_action is null or p_action not in ('edit', 'delete') then raise exception 'Unsupported group message action.'; end if;
  select * into v_message from public.group_chat_messages where id = p_message_id for update;
  if not found then raise exception 'This group message no longer exists.'; end if;
  if not private.is_group_member(v_message.group_id) then raise exception 'You are not a member of this group.'; end if;
  select member_role into v_member_role from public.group_chat_members where group_id = v_message.group_id and user_id = v_uid;

  if p_action = 'edit' then
    if v_message.sender_uid <> v_uid then raise exception 'You can only edit your own messages.'; end if;
    if v_message.deleted_at is not null then raise exception 'A deleted message cannot be edited.'; end if;
    v_content := btrim(coalesce(p_content, ''));
    if v_content = '' or length(v_content) > 4000 then raise exception 'Edited message must contain 1 to 4000 characters.'; end if;
    update public.group_chat_messages set content = v_content, edited_at = now() where id = p_message_id;
    insert into public.audit_logs (id, user_id, action, entity_type, entity_id, details, legacy_data)
    values (gen_random_uuid()::text, v_uid, 'EDIT_GROUP_CHAT_MESSAGE', 'group_chat_message', p_message_id,
      jsonb_build_object('group_id', v_message.group_id), '{}'::jsonb);
    return jsonb_build_object('message_id', p_message_id, 'group_id', v_message.group_id, 'action', 'edit',
      'content', v_content, 'edited_at', now(), 'deleted_at', null);
  end if;

  if v_message.deleted_at is not null then raise exception 'This message has already been deleted.'; end if;
  if v_message.sender_uid <> v_uid and coalesce(v_member_role, 'member') not in ('owner', 'moderator') then
    raise exception 'Only the message author, group owner or moderator can delete this message.';
  end if;
  update public.group_chat_messages
  set content = 'This message was deleted', attachments = '[]'::jsonb, mentions = '[]'::jsonb,
      reply_to = null, reactions = '{}'::jsonb, deleted_at = now(), deleted_by = v_uid,
      is_pinned = false, pinned_at = null, pinned_by = null
  where id = p_message_id;
  insert into public.audit_logs (id, user_id, action, entity_type, entity_id, details, legacy_data)
  values (gen_random_uuid()::text, v_uid, 'DELETE_GROUP_CHAT_MESSAGE', 'group_chat_message', p_message_id,
    jsonb_build_object('group_id', v_message.group_id, 'deleted_sender_uid', v_message.sender_uid), '{}'::jsonb);
  return jsonb_build_object('message_id', p_message_id, 'group_id', v_message.group_id, 'action', 'delete',
    'content', 'This message was deleted', 'edited_at', v_message.edited_at, 'deleted_at', now());
end;
$$;

create or replace function public.manage_fni_group_chat_message(
  p_message_id text,
  p_action text,
  p_content text default null
)
returns jsonb
language sql
security invoker
set search_path = public, private, pg_temp
as $$
  select private.manage_fni_group_chat_message(p_message_id, p_action, p_content);
$$;

revoke all on function public.manage_fni_group_chat_message(text, text, text) from public, anon;
grant usage on schema private to authenticated;
revoke all on function private.manage_fni_group_chat_message(text, text, text) from public, anon;
grant execute on function private.manage_fni_group_chat_message(text, text, text) to authenticated;
grant execute on function public.manage_fni_group_chat_message(text, text, text) to authenticated;
