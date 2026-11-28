do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'group_chat_saved_messages'
  ) then
    alter publication supabase_realtime add table public.group_chat_saved_messages;
  end if;
end;
$$;
