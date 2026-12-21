drop policy if exists "IT department can read all leave requests"
  on public.leave_requests;
create policy "IT department can read all leave requests"
  on public.leave_requests
  for select
  to authenticated
  using (
    lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'division', '')) = 'it'
  );

create or replace function public.update_pending_leave_request(
  p_request_id uuid,
  p_type text,
  p_start_date date,
  p_end_date date,
  p_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_role text :=
    lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'access_role', ''));
  assigned_division text :=
    lower(coalesce(auth.jwt() -> 'app_metadata' ->> 'division', ''));
begin
  if auth.uid() is null then
    raise exception 'Sesi login tidak ditemukan.'
      using errcode = '42501';
  end if;

  if assigned_role not in ('manager', 'director', 'admin')
    and assigned_division <> 'it' then
    raise exception 'Hanya Manager ke atas atau divisi IT yang dapat mengubah pengajuan cuti.'
      using errcode = '42501';
  end if;

  if length(btrim(p_type)) = 0 or length(btrim(p_reason)) = 0 then
    raise exception 'Jenis cuti dan alasan wajib diisi.'
      using errcode = '22023';
  end if;

  if p_end_date < p_start_date then
    raise exception 'Tanggal selesai harus sama atau setelah tanggal mulai.'
      using errcode = '22023';
  end if;

  update public.leave_requests
  set
    type = btrim(p_type),
    start_date = p_start_date,
    end_date = p_end_date,
    reason = btrim(p_reason)
  where id = p_request_id
    and status = 'Pending';

  if not found then
    raise exception 'Pengajuan tidak ditemukan atau sudah tidak berstatus Pending.'
      using errcode = 'P0001';
  end if;

  return true;
end;
$$;

revoke all on function public.update_pending_leave_request(
  uuid,
  text,
  date,
  date,
  text
) from public;
grant execute on function public.update_pending_leave_request(
  uuid,
  text,
  date,
  date,
  text
) to authenticated;

drop function if exists public.update_pending_leave_request_as_manager(
  uuid,
  text,
  date,
  date,
  text
);