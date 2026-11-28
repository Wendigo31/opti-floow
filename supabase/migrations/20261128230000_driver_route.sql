-- Itinéraire poids lourd envoyé par l'exploitation au conducteur (tracé, manœuvres, gabarit, consigne).
-- Appliqué en production le 28/11/2026. Lu par l'appli conducteur via driver-auth (get-planning_entries).
alter table public.planning_entries add column if not exists driver_route jsonb;
comment on column public.planning_entries.driver_route is 'Itinéraire poids lourd envoyé par l''exploitation au conducteur (tracé, manœuvres, gabarit, consigne).';

CREATE OR REPLACE FUNCTION public.driver_day(p_token text, p_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l public.driver_access_links; v_day date := coalesce(p_date, (now() at time zone 'Europe/Paris')::date);
        v_name text; v_company text; v_tours jsonb;
begin
  if p_token is null or length(p_token) < 20 then return null; end if;
  select * into l from public.driver_access_links where token = p_token;
  if l.token is null then return null; end if;
  update public.driver_access_links set last_used_at = now() where token = p_token;
  select name into v_name from public.user_drivers where license_id = l.license_id and local_id = l.driver_id limit 1;
  select company_name into v_company from public.licenses where id = l.license_id;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', e.id, 'name', coalesce(e.tour_name, e.line_reference, 'Tournée'), 'status', e.status,
           'start', e.start_time, 'end', e.end_time, 'origin', e.origin_address, 'destination', e.destination_address,
           'stops', coalesce(e.stops, '[]'::jsonb), 'mission_order', e.mission_order, 'notes', e.notes,
           'relay', e.relay_driver_id = l.driver_id, 'relay_location', e.relay_location, 'relay_time', e.relay_time,
           'client', coalesce(nullif(c.company, ''), c.name), 'client_id', e.client_id,
           'driver_route', e.driver_route)
         order by e.start_time nulls last, e.created_at), '[]'::jsonb)
    into v_tours
    from public.planning_entries e
    left join public.clients c on c.id = e.client_id
   where e.license_id = l.license_id and e.planning_date = v_day and e.status <> 'cancelled'
     and (e.driver_id = l.driver_id or e.relay_driver_id = l.driver_id);
  return jsonb_build_object('driver', v_name, 'company', v_company, 'date', v_day, 'tours', v_tours);
end $function$;
