create or replace function public.b2b_renew_customer(p_partner uuid, p_phone text, p_months integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ph text := regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g'); rec public.vpn_accounts; bal int; new_exp date;
begin
  if p_months is null or p_months < 1 or p_months > 12 then raise exception 'invalid_months'; end if;
  select * into rec from public.vpn_accounts where username = ph and owner_id = p_partner for update;
  if not found then raise exception 'not_found'; end if;
  select credits into bal from public.profiles where id = p_partner for update;
  if bal is null or bal < p_months then raise exception 'insufficient_credits'; end if;
  new_exp := greatest(rec.expiry_date, current_date) + (p_months * 30);
  update public.profiles set credits = credits - p_months where id = p_partner;
  update public.vpn_accounts set expiry_date = new_exp,
    status = case when rec.bandwidth_type = 'Unlimited' or rec.used_mb < rec.bandwidth_gb * 1024.0 then 'active' else status end
   where id = rec.id;
  insert into public.activity_log (owner_id, message) values (p_partner, 'API: renewed ' || ph || ' for ' || p_months || ' month(s)');
  return jsonb_build_object('phone', ph, 'customer_id', rec.customer_code, 'expiry', new_exp, 'credits_left', bal - p_months);
end $$;

create or replace function public.b2b_list_customers(p_partner uuid, p_limit integer default 100, p_offset integer default 0)
returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select username as phone, customer_code as customer_id, status, expiry_date as expiry
    from public.vpn_accounts where owner_id = p_partner
    order by created_at desc nulls last
    limit least(greatest(coalesce(p_limit,100),1),500) offset greatest(coalesce(p_offset,0),0)
  ) x;
$$;

revoke all on function public.b2b_renew_customer(uuid,text,integer) from public, anon, authenticated;
revoke all on function public.b2b_list_customers(uuid,integer,integer) from public, anon, authenticated;
grant execute on function public.b2b_renew_customer(uuid,text,integer) to service_role;
grant execute on function public.b2b_list_customers(uuid,integer,integer) to service_role;
