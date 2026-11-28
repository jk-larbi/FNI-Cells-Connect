create or replace function private.toggle_fni_group_chat_reaction(
  p_message_id text,
  p_emoji text
)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $function$
declare
  v_actor_uid text := (select auth.uid())::text;
  v_group_id text;
  v_reactions jsonb;
  v_user_ids jsonb;
  v_already_reacted boolean;
begin
  if v_actor_uid is null then
    raise exception 'Sign in before reacting to a group message.';
  end if;
  if coalesce(btrim(p_message_id), '') = '' then
    raise exception 'Choose a valid group message.';
  end if;
  if p_emoji not in ('👍', '❤️', '🙏', '😂', '🎉', '🔥', '👏', '😍') then
    raise exception 'This reaction is not supported.';
  end if;

  select m.group_id, coalesce(m.reactions, '{}'::jsonb)
    into v_group_id, v_reactions
  from public.group_chat_messages m
  where m.id = p_message_id and m.deleted_at is null
  for update;
  if not found then
    raise exception 'This message is no longer available.';
  end if;

  if not exists (
    select 1 from public.group_chat_members gm
    where gm.group_id = v_group_id and gm.user_id = v_actor_uid
  ) then
    raise exception 'Only members of this group can react to its messages.';
  end if;

  v_user_ids := v_reactions -> p_emoji;
  if jsonb_typeof(v_user_ids) <> 'array' then
    v_user_ids := '[]'::jsonb;
  end if;

  select exists (
    select 1 from jsonb_array_elements_text(v_user_ids) as reaction_user(user_id)
    where reaction_user.user_id = v_actor_uid
  ) into v_already_reacted;

  if v_already_reacted then
    select coalesce(jsonb_agg(to_jsonb(reaction_user.user_id)), '[]'::jsonb)
      into v_user_ids
    from jsonb_array_elements_text(v_user_ids) as reaction_user(user_id)
    where reaction_user.user_id <> v_actor_uid;
  else
    v_user_ids := v_user_ids || jsonb_build_array(v_actor_uid);
  end if;

  if jsonb_array_length(v_user_ids) = 0 then
    v_reactions := v_reactions - p_emoji;
  else
    v_reactions := jsonb_set(v_reactions, array[p_emoji], v_user_ids, true);
  end if;

  update public.group_chat_messages set reactions = v_reactions where id = p_message_id;

  return jsonb_build_object('message_id', p_message_id, 'group_id', v_group_id,
    'emoji', p_emoji, 'reactions', v_reactions, 'reacted', not v_already_reacted);
end;
$function$;

revoke all on function private.toggle_fni_group_chat_reaction(text, text) from public, anon;
grant execute on function private.toggle_fni_group_chat_reaction(text, text) to authenticated;

create or replace function public.toggle_fni_group_chat_reaction(
  p_message_id text,
  p_emoji text
)
returns jsonb
language sql
security invoker
set search_path = public, private, pg_temp
as $function$
  select private.toggle_fni_group_chat_reaction(p_message_id, p_emoji);
$function$;

revoke all on function public.toggle_fni_group_chat_reaction(text, text) from public, anon;
grant execute on function public.toggle_fni_group_chat_reaction(text, text) to authenticated;
