-- Remplissage : le conducteur indique à la fin de sa tournée à combien son camion était
-- chargé au départ (¼, ½, ¾, plein) → indicateur « remplissage » du tableau de bord.
alter table public.planning_entries add column if not exists load_ratio numeric(4,3)
  check (load_ratio is null or (load_ratio > 0 and load_ratio <= 1));

create or replace function public.driver_set_load(p_token text, p_entry uuid, p_ratio numeric)
returns void language plpgsql security definer set search_path = public as $$
declare l public.driver_access_links;
begin
  if p_token is null or length(p_token) < 20 then raise exception 'Lien conducteur invalide' using errcode = '42501'; end if;
  select * into l from public.driver_access_links where token = p_token;
  if l.token is null then raise exception 'Lien conducteur invalide' using errcode = '42501'; end if;
  if p_ratio is null or p_ratio <= 0 or p_ratio > 1 then raise exception 'Remplissage invalide' using errcode = '22023'; end if;
  update public.planning_entries set load_ratio = round(p_ratio, 3), updated_at = now()
   where id = p_entry and license_id = l.license_id and (driver_id = l.driver_id or relay_driver_id = l.driver_id)
     and planning_date >= (now() at time zone 'Europe/Paris')::date - 1;
end $$;
revoke all on function public.driver_set_load(text, uuid, numeric) from public;
grant execute on function public.driver_set_load(text, uuid, numeric) to anon, authenticated;
