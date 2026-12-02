-- PipraPay gateway settings can live in the encrypted Supabase Vault (secrets named piprapay_base_url and piprapay_api_key).
-- Edge functions piprapay-create / piprapay-webhook read them through this service-role-only function when the function secrets are not set.
create or replace function public.get_piprapay_cfg() returns jsonb language sql security definer set search_path to '' as $$
  select jsonb_build_object(
    'base', (select decrypted_secret from vault.decrypted_secrets where name='piprapay_base_url' limit 1),
    'key',  (select decrypted_secret from vault.decrypted_secrets where name='piprapay_api_key' limit 1));
$$;
revoke all on function public.get_piprapay_cfg() from public, anon, authenticated;
grant execute on function public.get_piprapay_cfg() to service_role;
