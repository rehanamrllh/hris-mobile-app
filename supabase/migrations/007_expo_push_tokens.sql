create table if not exists public.expo_push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);

alter table public.expo_push_tokens enable row level security;

revoke all on table public.expo_push_tokens from anon, authenticated;

create or replace function public.register_expo_push_token(
  p_token text,
  p_platform text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sesi login tidak ditemukan.'
      using errcode = '42501';
  end if;

  if p_platform not in ('ios', 'android') then
    raise exception 'Platform perangkat tidak valid.'
      using errcode = '22023';
  end if;

  if not (
    (
      p_token like 'ExpoPushToken[%]'
      or p_token like 'ExponentPushToken[%]'
    )
    and right(p_token, 1) = ']'
    and length(p_token) > 16
  ) then
    raise exception 'Format Expo push token tidak valid.'
      using errcode = '22023';
  end if;

  insert into public.expo_push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), p_platform, now())
  on conflict (token) do update
  set
    user_id = excluded.user_id,
    platform = excluded.platform,
    updated_at = excluded.updated_at;
end;
$$;

revoke all on function public.register_expo_push_token(text, text) from public;
grant execute on function public.register_expo_push_token(text, text)
  to authenticated;
