-- 024: the admin can clear a free-trial lock so the same phone/number can start a trial again (testing, or a customer whose trial ran out unused).
create or replace function public.admin_clear_trial(p_phone text default null)
returns jsonb language plpgsql security definer set search_path to '' as $function$
declare ph text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'); d int := 0; a int := 0; l int := 0;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin only'; end if;
  if ph = '' then
    -- no number: clear every phone lock (testing)
    delete from public.trial_devices; get diagnostics d = row_count;
    delete from public.public_trial_log; get diagnostics l = row_count;
  else
    if length(ph) < 8 then raise exception 'Enter the full number with country code'; end if;
    delete from public.trial_devices where phone = ph; get diagnostics d = row_count;
    delete from public.public_trial_log where phone = ph; get diagnostics l = row_count;
    -- remove the old trial account of that number (only a trial or a never-approved request, never a paid account)
    delete from public.vpn_accounts where username = ph and (trial_ends_at is not null or status = 'pending'); get diagnostics a = row_count;
  end if;
  insert into public.activity_log (owner_id, message) values (auth.uid(), 'Trial lock cleared ' || case when ph = '' then '(all phones)' else 'for ' || ph end);
  return jsonb_build_object('phones', d, 'accounts', a, 'log', l);
end $function$;
revoke all on function public.admin_clear_trial(text) from public, anon;
grant execute on function public.admin_clear_trial(text) to authenticated;
