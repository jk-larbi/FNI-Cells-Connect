-- Account deletion requests require administrator approval.
-- Preserve the decision record after the member profile is deleted.
alter table public.account_deactivation_requests
  add column if not exists request_type text not null default 'deletion'
  check (request_type in ('deactivation','deletion'));

alter table public.account_deactivation_requests
  alter column user_id drop not null;

alter table public.account_deactivation_requests
  drop constraint if exists account_deactivation_requests_user_id_fkey;

alter table public.account_deactivation_requests
  add constraint account_deactivation_requests_user_id_fkey
  foreign key (user_id) references public.profiles(id) on delete set null;

create index if not exists idx_account_deletion_history
  on public.account_deactivation_requests(status, reviewed_at desc nulls last, created_at desc);

-- Members may only cancel their own pending request. All review decisions are admin-only.
drop policy if exists "Admins and users update deactivation requests" on public.account_deactivation_requests;
drop policy if exists "Members cancel own pending account request" on public.account_deactivation_requests;
drop policy if exists "Administrators review account requests" on public.account_deactivation_requests;

create policy "Members cancel own pending account request"
on public.account_deactivation_requests
for update to authenticated
using (
  status = 'pending'
  and user_id in (
    select p.id from public.profiles p where p.supabase_user_id = (select auth.uid())
  )
)
with check (
  status = 'cancelled'
  and reviewed_by is null
  and reviewed_at is null
  and admin_notes is null
  and user_id in (
    select p.id from public.profiles p where p.supabase_user_id = (select auth.uid())
  )
);

create policy "Administrators review account requests"
on public.account_deactivation_requests
for update to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.supabase_user_id = (select auth.uid())
      and p.role in ('admin','super_admin','national_admin')
  )
)
with check (
  exists (
    select 1 from public.profiles p
    where p.supabase_user_id = (select auth.uid())
      and p.role in ('admin','super_admin','national_admin')
  )
);

comment on table public.account_deactivation_requests is
  'Account deactivation/deletion request history. user_id is nulled on profile deletion so administrator decisions remain auditable.';
