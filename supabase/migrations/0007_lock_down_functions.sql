-- SECURITY DEFINER functions are executable by PUBLIC by default, which exposes
-- them to anon/authenticated via PostgREST RPC. Restrict to service_role only.
revoke execute on function public.find_orders_eligible_for_asset_purge() from public, anon, authenticated;
grant execute on function public.find_orders_eligible_for_asset_purge() to service_role;

-- Pin search_path for the SECURITY DEFINER function (prevents search_path hijacking).
alter function public.find_orders_eligible_for_asset_purge() set search_path = public, pg_temp;
