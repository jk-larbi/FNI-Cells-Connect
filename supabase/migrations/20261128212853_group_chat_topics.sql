-- Persist topic selection on every FNI group chat message.
-- Existing conversations are safely retained in General Discussion.
alter table public.group_chat_messages
  add column if not exists topic_key text not null default 'general';

alter table public.group_chat_messages
  drop constraint if exists group_chat_messages_topic_key_check;

alter table public.group_chat_messages
  add constraint group_chat_messages_topic_key_check
  check (topic_key in (
    'general',
    'announcements',
    'prayer_requests',
    'bible_study',
    'meeting_information',
    'testimonies'
  ));

create index if not exists group_chat_messages_group_topic_created_idx
  on public.group_chat_messages (group_id, topic_key, created_at asc, id);
