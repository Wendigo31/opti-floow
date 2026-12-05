-- Sécurité (scan Lovable, 05/12) — OptiFlow
-- 1) Un membre retiré de la société ne voit plus les lignes qu'il avait créées.
alter policy "user_vehicles_select_own_or_company" on public.user_vehicles using (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or (license_id = get_user_license_id(auth.uid())));
alter policy "user_trailers_select_own_or_company" on public.user_trailers using (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or (license_id = get_user_license_id(auth.uid())));
alter policy "user_charges_select_own_or_company" on public.user_charges using (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or (license_id = get_user_license_id(auth.uid())));
alter policy "search_history_select_own_or_company" on public.search_history using (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or (license_id = get_user_license_id(auth.uid())));
alter policy "user_drivers_select_direction_only" on public.user_drivers using (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or is_company_owner(license_id, auth.uid()));
alter policy "trips_select_direction_only" on public.trips using (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or is_company_owner(license_id, auth.uid()));
alter policy "quotes_select_direction_only" on public.quotes using (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or is_company_owner(license_id, auth.uid()));
alter policy "Financial write scope on trips" on public.trips
  using (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or is_company_owner(license_id, auth.uid()) or is_company_financial(license_id, auth.uid()))
  with check (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or is_company_owner(license_id, auth.uid()) or is_company_financial(license_id, auth.uid()));
alter policy "Financial write scope on quotes" on public.quotes
  using (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or is_company_owner(license_id, auth.uid()) or is_company_financial(license_id, auth.uid()))
  with check (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or is_company_owner(license_id, auth.uid()) or is_company_financial(license_id, auth.uid()));
alter policy "Financial write scope on user_drivers" on public.user_drivers
  using (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or is_company_owner(license_id, auth.uid()) or is_company_financial(license_id, auth.uid()))
  with check (((user_id = auth.uid()) and (license_id is null or license_id = get_user_license_id(auth.uid()))) or is_company_owner(license_id, auth.uid()) or is_company_financial(license_id, auth.uid()));
-- 2) Codes PIN conducteur tirés au hasard cryptographique (plus random()).
create or replace function public._driver_new_pin() returns text language plpgsql set search_path to 'public', 'extensions' as $$
declare v text;
begin
  loop
    v := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
    exit when not exists (select 1 from public.driver_access_links where pin_code = v);
  end loop;
  return v;
end $$;
