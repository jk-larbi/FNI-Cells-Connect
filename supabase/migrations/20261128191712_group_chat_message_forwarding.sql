alter table public.group_chat_messages
  add column if not exists forwarded_from jsonb;

comment on column public.group_chat_messages.forwarded_from is
  'Original message context when a group message is forwarded';

create or replace function private.forward_fni_group_chat_message(
  p_message_id text,
  p_target_group_ids text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_source public.group_chat_messages%rowtype;
  v_target_id text;
  v_target_name text;
  v_original_sender_name text;
  v_inserted public.group_chat_messages%rowtype;
  v_results jsonb := '[]'::jsonb;
  v_count integer;
begin
  if v_uid is null then raise exception 'Sign in before forwarding a group message.'; end if;
  if p_message_id is null or btrim(p_message_id) = '' then raise exception 'Choose a valid message to forward.'; end if;
  if p_target_group_ids is null or cardinality(p_target_group_ids) = 0 or cardinality(p_target_group_ids) > 10 then
    raise exception 'Choose between 1 and 10 destination groups.';
  end if;
  if exists (select 1 from unnest(p_target_group_ids) as x where x is null or btrim(x) = '') then
    raise exception 'Every destination must be a valid group.';
  end if;
  select count(distinct x) into v_count from unnest(p_target_group_ids) as x;
  if v_count <> cardinality(p_target_group_ids) then raise exception 'Remove duplicate destination groups.'; end if;

  select * into v_source from public.group_chat_messages where id = p_message_id for share;
  if not found then raise exception 'The original message could not be found.'; end if;
  if not private.is_group_member(v_source.group_id) then raise exception 'You cannot forward a message from a group you do not belong to.'; end if;
  if v_source.deleted_at is not null then raise exception 'Deleted messages cannot be forwarded.'; end if;
  if v_source.message_type = 'system' then raise exception 'System messages cannot be forwarded.'; end if;
  if coalesce(btrim(v_source.content), '') = '' and jsonb_array_length(coalesce(v_source.attachments, '[]'::jsonb)) = 0 then
    raise exception 'This message has no content or attachments to forward.';
  end if;

  select coalesce(p.full_name, 'FNI Member') into v_original_sender_name
  from public.profiles p where p.supabase_user_id::text = v_source.sender_uid limit 1;
  v_original_sender_name := coalesce(v_original_sender_name, 'FNI Member');

  foreach v_target_id in array p_target_group_ids loop
    if not private.is_group_member(v_target_id) then
      raise exception 'You are not a member of every selected destination group.';
    end if;
    select name into v_target_name from public.group_chats where id = v_target_id;
    if not found then raise exception 'A selected destination group no longer exists.'; end if;

    insert into public.group_chat_messages (
      group_id, sender_uid, content, message_type, reply_to, attachments, mentions, forwarded_from
    )
    values (
      v_target_id, v_uid, v_source.content, v_source.message_type, null,
      coalesce(v_source.attachments, '[]'::jsonb), '[]'::jsonb,
      jsonb_build_object(
        'message_id', v_source.id,
        'group_id', v_source.group_id,
        'group_name', (select name from public.group_chats where id = v_source.group_id),
        'sender_uid', v_source.sender_uid,
        'sender_name', v_original_sender_name,
        'created_at', v_source.created_at
      )
    )
    returning * into v_inserted;

    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'message_id', v_inserted.id, 'group_id', v_target_id,
      'group_name', v_target_name, 'created_at', v_inserted.created_at
    ));

    insert into public.audit_logs (id, user_id, action, entity_type, entity_id, details, legacy_data)
    values (
      gen_random_uuid()::text, v_uid, 'FORWARD_GROUP_CHAT_MESSAGE', 'group_chat_message', v_inserted.id,
      jsonb_build_object('source_message_id', v_source.id, 'source_group_id', v_source.group_id, 'destination_group_id', v_target_id),
      '{}'::jsonb
    );
  end loop;
  return jsonb_build_object('forwarded', v_results, 'count', v_count);
end;
$$;

create or replace function public.forward_fni_group_chat_message(
  p_message_id text,
  p_target_group_ids text[]
)
returns jsonb
language sql
security invoker
set search_path = public, private, pg_temp
as $$
  select private.forward_fni_group_chat_message(p_message_id, p_target_group_ids);
$$;

revoke all on function public.forward_fni_group_chat_message(text, text[]) from public, anon;
revoke all on function private.forward_fni_group_chat_message(text, text[]) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.forward_fni_group_chat_message(text, text[]) to authenticated;
grant execute on function public.forward_fni_group_chat_message(text, text[]) to authenticated;
