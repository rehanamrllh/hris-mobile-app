create or replace function public.get_registered_employees()
returns table (
  id uuid,
  full_name text,
  division text,
  role text,
  email text,
  access_role text,
  created_at timestamptz
)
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
    raise exception 'Hanya Manager ke atas yang dapat melihat direktori pegawai.'
      using errcode = '42501';
  end if;

  return query
  select
    u.id,
    coalesce(
      nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'Pegawai'
    )::text as full_name,
    coalesce(
      nullif(btrim(u.raw_user_meta_data ->> 'division'), ''),
      'Belum ditentukan'
    )::text as division,
    coalesce(
      nullif(btrim(u.raw_user_meta_data ->> 'role'), ''),
      'Pegawai'
    )::text as role,
    coalesce(u.email, '-')::text as email,
    coalesce(
      nullif(btrim(u.raw_app_meta_data ->> 'access_role'), ''),
      'employee'
    )::text as access_role,
    u.created_at
  from auth.users u
  order by u.created_at desc;
end;
$$;

revoke all on function public.get_registered_employees() from public;
grant execute on function public.get_registered_employees() to authenticated;
