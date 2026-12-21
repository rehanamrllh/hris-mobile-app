drop policy if exists "Managers can read all leave requests"
  on public.leave_requests;
create policy "Managers can read all leave requests"
  on public.leave_requests
  for select
  to authenticated
  using (
    lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'access_role', ''))
      in ('manager', 'director', 'admin')
  );

drop policy if exists "Users can create their own leave requests"
  on public.leave_requests;
drop policy if exists "Users can create their own pending leave requests"
  on public.leave_requests;
create policy "Users can create their own pending leave requests"
  on public.leave_requests
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'Pending'
  );

drop policy if exists "Users can update their own leave requests"
  on public.leave_requests;
drop policy if exists "Users can update their own pending leave requests"
  on public.leave_requests;
create policy "Users can update their own pending leave requests"
  on public.leave_requests
  for update
  to authenticated
  using (
    user_id = (select auth.uid())
    and status = 'Pending'
  )
  with check (
    user_id = (select auth.uid())
    and status = 'Pending'
  );

drop policy if exists "Users can delete their own leave requests"
  on public.leave_requests;
drop policy if exists "Users can delete their own pending leave requests"
  on public.leave_requests;
create policy "Users can delete their own pending leave requests"
  on public.leave_requests
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    and status = 'Pending'
  );

create or replace function public.accept_leave_request(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sesi login tidak ditemukan.'
      using errcode = '42501';
  end if;

  if lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'access_role', ''))
    not in ('manager', 'director', 'admin') then
    raise exception 'Hanya Manager ke atas yang dapat menerima pengajuan cuti.'
      using errcode = '42501';
  end if;

  update public.leave_requests
  set status = 'Accepted'
  where id = p_request_id
    and status = 'Pending';

  if not found then
    raise exception 'Pengajuan tidak ditemukan atau sudah tidak berstatus Pending.'
      using errcode = 'P0001';
  end if;

  return true;
end;
$$;

revoke all on function public.accept_leave_request(uuid) from public;
grant execute on function public.accept_leave_request(uuid) to authenticated;
