-- Telegram-style broadcast channels for FNI Cells Connect.
-- Channel creation and publishing are restricted to FNI administrators/channel admins.
-- Active FNI members can discover public channels and follow them.

create table if not exists public.fni_channels (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 70),
  description text,
  avatar_url text,
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  created_by text not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.fni_channel_subscribers (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.fni_channels(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  role text not null default 'subscriber' check (role in ('subscriber', 'admin')),
  joined_at timestamptz not null default now(),
  unique (channel_id, user_id)
);

create table if not exists public.fni_channel_messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.fni_channels(id) on delete cascade,
  sender_uid text not null references public.profiles(id) on delete restrict,
  sender_name text not null,
  content text not null check (char_length(trim(content)) between 1 and 10000),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);

create index if not exists fni_channels_visibility_updated_idx
  on public.fni_channels (visibility, updated_at desc);
create index if not exists fni_channel_subscribers_channel_idx
  on public.fni_channel_subscribers (channel_id);
create index if not exists fni_channel_subscribers_user_idx
  on public.fni_channel_subscribers (user_id);
create index if not exists fni_channel_messages_channel_created_idx
  on public.fni_channel_messages (channel_id, created_at desc);

alter table public.fni_channels enable row level security;
alter table public.fni_channel_subscribers enable row level security;
alter table public.fni_channel_messages enable row level security;

grant select, insert, update, delete on public.fni_channels to authenticated;
grant select, insert, update, delete on public.fni_channel_subscribers to authenticated;
grant select, insert, update, delete on public.fni_channel_messages to authenticated;

-- Use narrowly scoped private SECURITY DEFINER helpers to avoid cross-table RLS recursion.
create or replace function private.is_fni_channel_member(p_channel_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'pg_catalog', 'public', 'auth'
as $function$
  select exists (
    select 1
    from public.fni_channel_subscribers s
    join public.profiles p on p.id = s.user_id
    where s.channel_id = p_channel_id
      and p.supabase_user_id = (select auth.uid())
      and p.is_active is true
      and coalesce(p.is_test_account, false) is false
  );
$function$;

create or replace function private.can_view_fni_channel_members(p_channel_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'pg_catalog', 'public', 'auth', 'private'
as $function$
  select exists (
    select 1
    from public.fni_channels c
    where c.id = p_channel_id
      and (
        c.visibility = 'public'
        or private.is_fni_admin()
        or c.created_by = (
          select p.id from public.profiles p
          where p.supabase_user_id = (select auth.uid())
        )
        or private.is_fni_channel_member(p_channel_id)
      )
  );
$function$;

grant execute on function private.is_fni_channel_member(uuid) to authenticated;
grant execute on function private.can_view_fni_channel_members(uuid) to authenticated;

drop policy if exists fni_channels_active_member_read on public.fni_channels;
create policy fni_channels_active_member_read
on public.fni_channels for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.supabase_user_id = (select auth.uid())
      and p.is_active is true and coalesce(p.is_test_account, false) is false
  )
  and (
    visibility = 'public'
    or private.is_fni_channel_member(fni_channels.id)
    or private.is_fni_admin()
  )
);

drop policy if exists fni_channels_admin_create on public.fni_channels;
create policy fni_channels_admin_create
on public.fni_channels for insert to authenticated
with check (
  private.is_fni_admin()
  and exists (
    select 1 from public.profiles p
    where p.id = created_by and p.supabase_user_id = (select auth.uid())
      and p.is_active is true and coalesce(p.is_test_account, false) is false
  )
);

drop policy if exists fni_channels_admin_update on public.fni_channels;
create policy fni_channels_admin_update
on public.fni_channels for update to authenticated
using (
  private.is_fni_admin()
  or exists (
    select 1 from public.profiles p
    where p.id = created_by and p.supabase_user_id = (select auth.uid())
  )
)
with check (
  private.is_fni_admin()
  or exists (
    select 1 from public.profiles p
    where p.id = created_by and p.supabase_user_id = (select auth.uid())
  )
);

drop policy if exists fni_channels_admin_delete on public.fni_channels;
create policy fni_channels_admin_delete
on public.fni_channels for delete to authenticated
using (private.is_fni_admin());

drop policy if exists fni_channel_subscribers_read on public.fni_channel_subscribers;
create policy fni_channel_subscribers_read
on public.fni_channel_subscribers for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.supabase_user_id = (select auth.uid())
      and p.is_active is true and coalesce(p.is_test_account, false) is false
  )
  and private.can_view_fni_channel_members(channel_id)
);

drop policy if exists fni_channel_subscribers_join_public on public.fni_channel_subscribers;
create policy fni_channel_subscribers_join_public
on public.fni_channel_subscribers for insert to authenticated
with check (
  role = 'subscriber'
  and exists (
    select 1 from public.profiles p
    where p.id = user_id and p.supabase_user_id = (select auth.uid())
      and p.is_active is true and coalesce(p.is_test_account, false) is false
  )
  and exists (
    select 1 from public.fni_channels c
    where c.id = channel_id and c.visibility = 'public'
  )
);

drop policy if exists fni_channel_subscribers_admin_manage on public.fni_channel_subscribers;
create policy fni_channel_subscribers_admin_manage
on public.fni_channel_subscribers for all to authenticated
using (
  private.is_fni_admin()
  or exists (
    select 1 from public.fni_channels c
    join public.profiles p on p.id = c.created_by
    where c.id = channel_id and p.supabase_user_id = (select auth.uid())
  )
)
with check (
  private.is_fni_admin()
  or exists (
    select 1 from public.fni_channels c
    join public.profiles p on p.id = c.created_by
    where c.id = channel_id and p.supabase_user_id = (select auth.uid())
  )
);

drop policy if exists fni_channel_subscribers_leave_self on public.fni_channel_subscribers;
create policy fni_channel_subscribers_leave_self
on public.fni_channel_subscribers for delete to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = user_id and p.supabase_user_id = (select auth.uid())
  )
);

drop policy if exists fni_channel_messages_read_subscribers on public.fni_channel_messages;
create policy fni_channel_messages_read_subscribers
on public.fni_channel_messages for select to authenticated
using (
  exists (
    select 1 from public.fni_channel_subscribers s
    join public.profiles p on p.id = s.user_id
    where s.channel_id = fni_channel_messages.channel_id
      and p.supabase_user_id = (select auth.uid())
      and p.is_active is true and coalesce(p.is_test_account, false) is false
  )
  or private.is_fni_admin()
);

drop policy if exists fni_channel_messages_admin_publish on public.fni_channel_messages;
create policy fni_channel_messages_admin_publish
on public.fni_channel_messages for insert to authenticated
with check (
  exists (
    select 1 from public.profiles p
    where p.id = sender_uid and p.supabase_user_id = (select auth.uid())
      and p.is_active is true and coalesce(p.is_test_account, false) is false
  )
  and (
    private.is_fni_admin()
    or exists (
      select 1 from public.fni_channel_subscribers s
      where s.channel_id = fni_channel_messages.channel_id
        and s.user_id = sender_uid and s.role = 'admin'
    )
  )
);

drop policy if exists fni_channel_messages_admin_update on public.fni_channel_messages;
create policy fni_channel_messages_admin_update
on public.fni_channel_messages for update to authenticated
using (
  private.is_fni_admin()
  or sender_uid = (select p.id from public.profiles p where p.supabase_user_id = (select auth.uid()))
  or exists (
    select 1 from public.fni_channel_subscribers s
    where s.channel_id = fni_channel_messages.channel_id
      and s.user_id = (select p.id from public.profiles p where p.supabase_user_id = (select auth.uid()))
      and s.role = 'admin'
  )
)
with check (
  private.is_fni_admin()
  or sender_uid = (select p.id from public.profiles p where p.supabase_user_id = (select auth.uid()))
  or exists (
    select 1 from public.fni_channel_subscribers s
    where s.channel_id = fni_channel_messages.channel_id
      and s.user_id = (select p.id from public.profiles p where p.supabase_user_id = (select auth.uid()))
      and s.role = 'admin'
  )
);

drop policy if exists fni_channel_messages_admin_delete on public.fni_channel_messages;
create policy fni_channel_messages_admin_delete
on public.fni_channel_messages for delete to authenticated
using (private.is_fni_admin());

do $$
begin
  alter publication supabase_realtime add table public.fni_channels;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.fni_channel_subscribers;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.fni_channel_messages;
exception when duplicate_object then null;
end $$;
