-- Server-authoritative attendance check-in/check-out using Asia/Jakarta time.
-- Also adds composite indexes for cursor-based pagination on attendance and leave requests.

create index if not exists attendance_records_user_date_created_idx
  on public.attendance_records (user_id, work_date desc, created_at desc, id desc);

create index if not exists leave_requests_created_at_id_idx
  on public.leave_requests (created_at desc, id desc);

create index if not exists leave_requests_user_created_at_id_idx
  on public.leave_requests (user_id, created_at desc, id desc);

create or replace function public.clock_in_attendance(
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy double precision,
  p_auth_method text
)
returns public.attendance_records
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
  v_local_now timestamp := v_now at time zone 'Asia/Jakarta';
  v_work_date date := v_local_now::date;
  v_status text;
  v_record public.attendance_records;
begin
  if v_user_id is null then
    raise exception 'Sesi login tidak ditemukan.'
      using errcode = '42501';
  end if;

  if p_latitude is null or p_longitude is null
    or p_latitude < -90 or p_latitude > 90
    or p_longitude < -180 or p_longitude > 180 then
    raise exception 'Koordinat GPS tidak valid.'
      using errcode = '22023';
  end if;

  if p_accuracy is not null and p_accuracy < 0 then
    raise exception 'Nilai akurasi GPS tidak valid.'
      using errcode = '22023';
  end if;

  if p_auth_method not in ('Face ID', 'Fingerprint') then
    raise exception 'Metode verifikasi biometrik tidak valid.'
      using errcode = '22023';
  end if;

  if v_local_now::time > time '08:30:00' then
    v_status := 'Terlambat';
  else
    v_status := 'Tepat Waktu';
  end if;

  insert into public.attendance_records (
    user_id,
    work_date,
    check_in,
    check_out,
    status,
    latitude,
    longitude,
    accuracy,
    auth_method
  )
  values (
    v_user_id,
    v_work_date,
    v_now,
    null,
    v_status,
    p_latitude,
    p_longitude,
    p_accuracy,
    p_auth_method
  )
  returning * into v_record;

  return v_record;
exception
  when unique_violation then
    raise exception 'Anda sudah melakukan check-in untuk tanggal %.', v_work_date
      using errcode = '23505';
end;
$$;

create or replace function public.clock_out_attendance(p_record_id uuid)
returns public.attendance_records
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_record public.attendance_records;
begin
  if v_user_id is null then
    raise exception 'Sesi login tidak ditemukan.'
      using errcode = '42501';
  end if;

  if p_record_id is null then
    raise exception 'ID presensi wajib diisi.'
      using errcode = '22023';
  end if;

  update public.attendance_records
  set check_out = now()
  where id = p_record_id
    and user_id = v_user_id
    and check_out is null
  returning * into v_record;

  if not found then
    raise exception 'Data presensi aktif tidak ditemukan.'
      using errcode = 'P0001';
  end if;

  return v_record;
end;
$$;

revoke all on function public.clock_in_attendance(
  double precision,
  double precision,
  double precision,
  text
) from public;
grant execute on function public.clock_in_attendance(
  double precision,
  double precision,
  double precision,
  text
) to authenticated;

revoke all on function public.clock_out_attendance(uuid) from public;
grant execute on function public.clock_out_attendance(uuid) to authenticated;

-- Revoke direct client INSERT/UPDATE so clients cannot forge check-in time, status, or work_date.
drop policy if exists "Users can create their own attendance"
  on public.attendance_records;
drop policy if exists "Users can update their own attendance"
  on public.attendance_records;
revoke insert, update on public.attendance_records from authenticated;
