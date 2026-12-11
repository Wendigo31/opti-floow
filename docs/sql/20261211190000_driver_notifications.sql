-- APPLIQUÉ DIRECTEMENT EN BASE LE 11/12/2026 (hors migrations Lovable). Ne pas remettre dans supabase/migrations.
-- Notifications de l'appli conducteur vers le bureau (11/12/2026, accord de Yanis).
-- Quand un conducteur démarre ou termine une tournée, indique un chargement, pointe son début
-- ou sa fin de journée, signale une panne ou ajoute un ticket, chaque membre actif de la société
-- reçoit une notification (cloche en haut à droite, en direct).
-- Seules les actions faites depuis l'appli conducteur (sans compte connecté) déclenchent une
-- notification : une modification faite au bureau n'en crée pas.
-- Une erreur ici ne bloque jamais l'action du conducteur.

create or replace function public._notify_office_driver(
  p_license uuid, p_driver text, p_event text, p_title text, p_message text, p_link text, p_entity text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_name text;
begin
  if p_license is null then return; end if;
  select coalesce(nullif(trim(d.name), ''), 'Conducteur') into v_name
    from public.user_drivers d
   where d.license_id = p_license and (d.local_id = p_driver or d.id::text = p_driver)
   limit 1;
  v_name := coalesce(v_name, 'Conducteur');
  insert into public.notifications (license_id, recipient_user_id, actor_user_id, actor_name, event_type, title, message, link_url, entity_id)
  select p_license, cu.user_id, null, v_name, p_event, v_name || ' — ' || p_title, nullif(p_message, ''), p_link, p_entity
    from public.company_users cu
   where cu.license_id = p_license and cu.is_active and cu.user_id is not null;
exception when others then
  raise warning 'notification conducteur ignorée : %', sqlerrm;
end $$;
revoke all on function public._notify_office_driver(uuid, text, text, text, text, text, text) from public, anon, authenticated;

-- Tournées : démarrage, fin, chargement.
create or replace function public._trg_driver_tour_notify() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_tour text := coalesce(nullif(new.tour_name, ''), 'Tournée') || ' du ' || to_char(new.planning_date, 'DD/MM');
begin
  if auth.uid() is not null then return new; end if; -- action faite au bureau
  if new.status is distinct from old.status and new.status = 'in_progress' then
    perform public._notify_office_driver(new.license_id, new.driver_id, 'driver_tour_started', 'a démarré sa tournée', v_tour, '/planning', new.id::text);
  elsif new.status is distinct from old.status and new.status = 'completed' then
    perform public._notify_office_driver(new.license_id, new.driver_id, 'driver_tour_completed', 'a terminé sa tournée', v_tour, '/planning', new.id::text);
  end if;
  if new.load_ratio is distinct from old.load_ratio and new.load_ratio is not null then
    perform public._notify_office_driver(new.license_id, new.driver_id, 'driver_loaded',
      'a chargé (' || round(new.load_ratio * 100) || ' % du camion)', v_tour, '/planning', new.id::text);
  end if;
  return new;
end $$;
drop trigger if exists driver_tour_notify on public.planning_entries;
create trigger driver_tour_notify after update on public.planning_entries
  for each row execute function public._trg_driver_tour_notify();

-- Pannes et tickets (carburant, péage, frais).
create or replace function public._trg_driver_log_notify() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_amount text := case when new.amount is not null then ' : ' || replace(to_char(new.amount, 'FM999990.00'), '.', ',') || ' €' else '' end;
begin
  if auth.uid() is not null then return new; end if;
  if new.kind = 'breakdown' then
    perform public._notify_office_driver(new.license_id, new.driver_id, 'driver_anomaly', 'signale une panne',
      coalesce(new.data->>'note', new.data->>'description', ''), '/drivers', new.id::text);
  else
    perform public._notify_office_driver(new.license_id, new.driver_id, 'driver_expense',
      'a ajouté un ticket ' || case new.kind when 'fuel' then 'carburant' when 'toll' then 'péage' else 'de frais' end || v_amount,
      null, '/drivers', new.id::text);
  end if;
  return new;
end $$;
drop trigger if exists driver_log_notify on public.driver_logs;
create trigger driver_log_notify after insert on public.driver_logs
  for each row execute function public._trg_driver_log_notify();

-- Début et fin de journée.
create or replace function public._trg_driver_clock_notify() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then return new; end if;
  if new.kind = 'start' then
    perform public._notify_office_driver(new.license_id, new.driver_id, 'driver_shift', 'a commencé sa journée', null, '/drivers', new.id::text);
  elsif new.kind = 'end' then
    perform public._notify_office_driver(new.license_id, new.driver_id, 'driver_shift', 'a fini sa journée', null, '/drivers', new.id::text);
  end if;
  return new;
end $$;
drop trigger if exists driver_clock_notify on public.driver_time_entries;
create trigger driver_clock_notify after insert on public.driver_time_entries
  for each row execute function public._trg_driver_clock_notify();
