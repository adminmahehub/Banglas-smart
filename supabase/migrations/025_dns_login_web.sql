-- Website customer login (phone number and/or 6-digit customer ID), same as the app but WITHOUT touching the phone lock:
-- a browser login never registers a device, so the customer's own phone/app keeps working. The old link is replaced (like an app login).
create or replace function public.dns_login_web(p_phone text, p_code text, p_ip text)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  code text := upper(btrim(coalesce(p_code, '')));
  pk text; r record; tok text; fp int; fi int; fc int; cnt int; ipk text := coalesce(p_ip, '');
  has_phone boolean; has_code boolean;
begin
  has_phone := length(digits) >= 8;
  has_code := length(code) = 6;
  if (digits <> '' and not has_phone) or (code <> '' and not has_code) or not (has_phone or has_code) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  pk := case when has_phone then right(digits, 9) else 'c' || code end;
  delete from public.dns_login_attempts where at < now() - interval '2 days';
  select count(*) into fp from public.dns_login_attempts where phone_key = pk and not ok and at > now() - interval '30 minutes';
  select count(*) into fi from public.dns_login_attempts where ip = ipk and not ok and at > now() - interval '30 minutes';
  if fp >= 5 or fi >= 15 then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  if not has_phone then
    select count(*) into fc from public.dns_login_attempts where ip = ipk and phone_key like 'c%' and not ok and at > now() - interval '30 minutes';
    if fc >= 6 then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  end if;
  select count(*) into cnt from public.vpn_accounts a
   where a.service = 'dns'
     and (not has_phone or right(a.username, 9) = right(digits, 9))
     and (not has_code or upper(coalesce(a.customer_code, '')) = code);
  if cnt = 0 then
    insert into public.dns_login_attempts (phone_key, ip, ok) values (pk, ipk, false);
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if cnt > 1 then return jsonb_build_object('ok', false, 'error', 'need_id'); end if;
  select a.id, a.username, a.owner_id into r from public.vpn_accounts a
   where a.service = 'dns'
     and (not has_phone or right(a.username, 9) = right(digits, 9))
     and (not has_code or upper(coalesce(a.customer_code, '')) = code)
   limit 1;
  tok := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.dns_access (account_id, token_hash, server_id)
  values (r.id, encode(sha256(convert_to(tok, 'utf8')), 'hex'), public.pick_dns_server(r.username))
  on conflict (account_id) do update set token_hash = excluded.token_hash;
  insert into public.dns_login_attempts (phone_key, ip, ok) values (pk, ipk, true);
  insert into public.dns_access_log (account_id, event, ip, device_id) values (r.id, 'web_login', left(ipk, 64), null);
  insert into public.activity_log (owner_id, message) values (r.owner_id, 'Website login: ' || r.username);
  return jsonb_build_object('ok', true, 'token', tok);
end $function$;
revoke all on function public.dns_login_web(text, text, text) from public, anon, authenticated;
grant execute on function public.dns_login_web(text, text, text) to service_role;
