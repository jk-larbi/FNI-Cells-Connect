-- Private one-to-one Realtime channels for typing and media-upload indicators.
-- Topic format: fni-chat-activity:<profile-id-a>:<profile-id-b>
-- Both participants must be active, non-test accounts. No other member can join.

drop policy if exists "fni_chat_activity_participants_can_read" on realtime.messages;
create policy "fni_chat_activity_participants_can_read"
on realtime.messages
for select
to authenticated
using (
  extension = 'broadcast'
  and split_part(realtime.topic(), ':', 1) = 'fni-chat-activity'
  and exists (
    select 1
    from public.profiles p
    where p.supabase_user_id = (select auth.uid())
      and p.id in (
        split_part(realtime.topic(), ':', 2),
        split_part(realtime.topic(), ':', 3)
      )
      and p.is_active is true
      and coalesce(p.is_test_account, false) is false
  )
);

drop policy if exists "fni_chat_activity_participants_can_write" on realtime.messages;
create policy "fni_chat_activity_participants_can_write"
on realtime.messages
for insert
to authenticated
with check (
  extension = 'broadcast'
  and split_part(realtime.topic(), ':', 1) = 'fni-chat-activity'
  and exists (
    select 1
    from public.profiles p
    where p.supabase_user_id = (select auth.uid())
      and p.id in (
        split_part(realtime.topic(), ':', 2),
        split_part(realtime.topic(), ':', 3)
      )
      and p.is_active is true
      and coalesce(p.is_test_account, false) is false
  )
);
