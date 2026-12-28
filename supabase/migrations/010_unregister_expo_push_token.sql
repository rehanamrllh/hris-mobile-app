-- Allow authenticated users to unregister their own Expo push token on logout.

create or replace function public.unregister_expo_push_token(p_token text)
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

  if p_token is null or length(btrim(p_token)) = 0 then
    return;
  end if;

  delete from public.expo_push_tokens
  where token = p_token
    and user_id = auth.uid();
end;
$$;

revoke all on function public.unregister_expo_push_token(text) from public;
grant execute on function public.unregister_expo_push_token(text)
  to authenticated;
