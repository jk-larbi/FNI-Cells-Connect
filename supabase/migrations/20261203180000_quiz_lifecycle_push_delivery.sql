-- Secure server-to-server dispatch for cron-generated quiz reminders and
-- completion notices. The shared token is stored in Vault, never in source.
create extension if not exists pg_net;

do $$
begin
  if not exists (
    select 1 from vault.decrypted_secrets where name = 'fni_quiz_push_cron_token'
  ) then
    perform vault.create_secret(
      gen_random_uuid()::text || gen_random_uuid()::text,
      'fni_quiz_push_cron_token',
      'Internal authentication token for scheduled FNI quiz push dispatch'
    );
  end if;
end $$;

create or replace function public.get_quiz_push_cron_token()
returns text
language sql
security definer
set search_path = pg_catalog, vault
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = 'fni_quiz_push_cron_token'
  limit 1;
$$;
revoke all on function public.get_quiz_push_cron_token() from public, anon, authenticated;
grant execute on function public.get_quiz_push_cron_token() to service_role;

create table if not exists private.quiz_push_dispatch_log (
  notification_id text primary key references public.notifications(id) on delete cascade,
  request_id bigint not null,
  queued_at timestamptz not null default now()
);
revoke all on private.quiz_push_dispatch_log from public, anon, authenticated;

create or replace function private.dispatch_quiz_lifecycle_push_notifications()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, private, vault, net
as $$
declare
  notification_row record;
  cron_token text;
  request_id bigint;
  queued_count integer := 0;
begin
  select decrypted_secret into cron_token
  from vault.decrypted_secrets
  where name = 'fni_quiz_push_cron_token'
  limit 1;

  if cron_token is null or length(cron_token) < 40 then
    raise exception 'Quiz push cron token is not configured';
  end if;

  for notification_row in
    select n.id,n.user_id,n.title,n.message,n.type,n.channel,n.metadata,n.created_at
    from public.notifications n
    where n.metadata->>'category' = 'quizzes'
      and n.metadata->>'quizEvent' in ('reminder','completed')
      and n.created_at >= now() - interval '10 minutes'
      and not exists (
        select 1 from private.quiz_push_dispatch_log d where d.notification_id = n.id
      )
    order by n.created_at asc
    limit 500
  loop
    select net.http_post(
      url := 'https://cjskjazsrrbfyjepwyxa.supabase.co/functions/v1/fni-web-push',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'x-fni-quiz-cron-token',cron_token
      ),
      body := jsonb_build_object(
        'action','send_notification',
        'notification',jsonb_build_object(
          'id',notification_row.id,
          'user_id',notification_row.user_id,
          'title',notification_row.title,
          'message',notification_row.message,
          'type',notification_row.type,
          'channel',notification_row.channel,
          'metadata',notification_row.metadata,
          'created_at',notification_row.created_at
        )
      ),
      timeout_milliseconds := 10000
    ) into request_id;

    if request_id is not null then
      insert into private.quiz_push_dispatch_log(notification_id,request_id)
      values (notification_row.id,request_id)
      on conflict (notification_id) do nothing;
      queued_count := queued_count + 1;
    end if;
  end loop;

  return queued_count;
end;
$$;
revoke all on function private.dispatch_quiz_lifecycle_push_notifications() from public, anon, authenticated;
grant execute on function private.dispatch_quiz_lifecycle_push_notifications() to service_role;

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'fni-quiz-push-dispatch') then
    perform cron.schedule(
      'fni-quiz-push-dispatch',
      '*/5 * * * *',
      'select private.dispatch_quiz_lifecycle_push_notifications();'
    );
  end if;
end $$;
