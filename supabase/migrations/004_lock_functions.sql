-- Lock down SECURITY DEFINER helpers flagged by the Supabase security advisor.
alter function public.protect_owner_flag() set search_path = public;
alter function public.storage_client_id(text) set search_path = public;

-- The auth trigger should never be callable over the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- RLS helpers: signed-in users need them (policies call them), anonymous visitors do not.
revoke execute on function public.is_owner() from public, anon;
revoke execute on function public.is_member(uuid) from public, anon;
revoke execute on function public.is_client_owner(uuid) from public, anon;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.is_client_owner(uuid) to authenticated;
-- submit_lead stays public on purpose: the website's lead form calls it.
