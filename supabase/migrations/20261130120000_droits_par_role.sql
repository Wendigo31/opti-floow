-- Contrôle de sécurité du 30/11 : fiches de paie et réglages de paie réservés à la Direction,
-- aux RH et à la Comptabilité (comme l'écran). Avant, tout membre pouvait les lire, les modifier
-- et les marquer « validées ».
drop policy if exists payslips_rw on public.payslips;
drop policy if exists payslips_insert on public.payslips;
drop policy if exists payslips_update on public.payslips;
drop policy if exists payslips_delete_draft on public.payslips;
create policy payslips_select_payroll on public.payslips for select to authenticated
  using (public._my_role_in(license_id) in ('direction', 'rh', 'comptabilite'));
create policy payslips_insert_payroll on public.payslips for insert to authenticated
  with check (public._my_role_in(license_id) in ('direction', 'rh', 'comptabilite'));
create policy payslips_update_payroll on public.payslips for update to authenticated
  using (public._my_role_in(license_id) in ('direction', 'rh', 'comptabilite'))
  with check (public._my_role_in(license_id) in ('direction', 'rh', 'comptabilite'));
create policy payslips_delete_payroll on public.payslips for delete to authenticated
  using (public._my_role_in(license_id) in ('direction', 'rh', 'comptabilite') and status = 'draft');

drop policy if exists payroll_settings_rw on public.payroll_settings;
create policy payroll_settings_payroll on public.payroll_settings for all to authenticated
  using (public._my_role_in(license_id) in ('direction', 'rh', 'comptabilite'))
  with check (public._my_role_in(license_id) in ('direction', 'rh', 'comptabilite'));

-- Les règles ci-dessus appellent _my_role_in : les utilisateurs connectés doivent pouvoir l’exécuter
-- (elle ne renvoie que le rôle de la personne connectée dans la société demandée).
grant execute on function public._my_role_in(uuid) to authenticated;
