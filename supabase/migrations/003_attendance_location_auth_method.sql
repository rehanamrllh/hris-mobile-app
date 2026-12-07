alter table public.attendance_records
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists accuracy double precision,
  add column if not exists auth_method text;

notify pgrst, 'reload schema';
