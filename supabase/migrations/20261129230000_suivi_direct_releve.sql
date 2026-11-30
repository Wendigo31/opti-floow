-- 1. Suivi en direct : l'appli conducteur envoie sa position pendant une tournée en cours ;
--    l'exploitation voit ses conducteurs sur une carte (Planning › Suivi en direct).
create table if not exists public.driver_positions (
  license_id uuid not null references public.licenses(id) on delete cascade,
  driver_id text not null,
  lat double precision not null,
  lng double precision not null,
  speed_kmh integer,
  updated_at timestamptz not null default now(),
  primary key (license_id, driver_id)
);
alter table public.driver_positions enable row level security;
drop policy if exists driver_positions_office on public.driver_positions;
create policy driver_positions_office on public.driver_positions for select to authenticated
  using (coalesce(public._my_role_in(license_id), '') in ('direction', 'exploitation'));

create or replace function public.driver_position(p_token text, p_lat double precision, p_lng double precision, p_speed_kmh integer default null)
returns void language plpgsql security definer set search_path = public as $$
declare l public.driver_access_links;
begin
  if p_token is null or length(p_token) < 20 then raise exception 'Lien conducteur invalide' using errcode = '42501'; end if;
  select * into l from public.driver_access_links where token = p_token;
  if l.token is null then raise exception 'Lien conducteur invalide' using errcode = '42501'; end if;
  if p_lat is null or p_lng is null or abs(p_lat) > 90 or abs(p_lng) > 180 then return; end if;
  -- Seulement pendant une tournée en cours du jour (pas de suivi hors service).
  if not exists (select 1 from public.planning_entries
                  where license_id = l.license_id and (driver_id = l.driver_id or relay_driver_id = l.driver_id)
                    and status = 'in_progress' and planning_date = (now() at time zone 'Europe/Paris')::date) then
    return;
  end if;
  insert into public.driver_positions (license_id, driver_id, lat, lng, speed_kmh, updated_at)
  values (l.license_id, l.driver_id, p_lat, p_lng, p_speed_kmh, now())
  on conflict (license_id, driver_id) do update
    set lat = excluded.lat, lng = excluded.lng, speed_kmh = excluded.speed_kmh, updated_at = now();
end $$;
grant execute on function public.driver_position(text, double precision, double precision, integer) to anon, authenticated;

-- Heures réelles de début et de fin de tournée (ponctualité, relevé client).
alter table public.planning_entries add column if not exists started_at timestamptz;
alter table public.planning_entries add column if not exists completed_at timestamptz;

create or replace function public.driver_update_tour(p_token text, p_entry uuid, p_status text, p_note text DEFAULT NULL::text, p_pallets_given integer DEFAULT 0, p_pallets_returned integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l public.driver_access_links; e public.planning_entries; v_note text;
begin
  if p_token is null or length(p_token) < 20 then raise exception 'Lien conducteur invalide' using errcode = '42501'; end if;
  select * into l from public.driver_access_links where token = p_token;
  if l.token is null then raise exception 'Lien conducteur invalide' using errcode = '42501'; end if;
  select * into e from public.planning_entries where id = p_entry and license_id = l.license_id
     and (driver_id = l.driver_id or relay_driver_id = l.driver_id)
   for update;
  if e.id is null then raise exception 'Tournée introuvable' using errcode = 'P0002'; end if;
  if e.status = 'completed' then raise exception 'Cette tournée est déjà terminée.' using errcode = '22023'; end if;
  if e.status = 'cancelled' then raise exception 'Cette tournée a été annulée.' using errcode = '22023'; end if;
  if p_status not in ('in_progress', 'completed') then raise exception 'Statut invalide' using errcode = '22023'; end if;
  v_note := nullif(left(trim(coalesce(p_note, '')), 500), '');
  update public.planning_entries
     set status = p_status,
         started_at = case when p_status = 'in_progress' then coalesce(started_at, now()) else coalesce(started_at, now()) end,
         completed_at = case when p_status = 'completed' then now() else completed_at end,
         notes = case when v_note is null then notes
                      else concat_ws(E'\n', nullif(notes, ''), format('[Conducteur %s] %s', to_char(now() at time zone 'Europe/Paris', 'DD/MM HH24:MI'), v_note)) end,
         updated_at = now()
   where id = e.id;
  if (coalesce(p_pallets_given, 0) > 0 or coalesce(p_pallets_returned, 0) > 0) and e.client_id is not null then
    insert into public.pallet_movements (license_id, client_id, movement_date, pallet_type, given, returned, reference, source, created_by)
    values (l.license_id, e.client_id::text, e.planning_date, 'EUR', greatest(coalesce(p_pallets_given, 0), 0),
            greatest(coalesce(p_pallets_returned, 0), 0), coalesce(e.tour_name, 'Tournée') || ' du ' || to_char(e.planning_date, 'DD/MM/YYYY'), 'conducteur', null);
  end if;
  if p_status = 'completed' then
    delete from public.driver_positions where license_id = l.license_id and driver_id = l.driver_id;
  end if;
  return jsonb_build_object('ok', true, 'status', p_status);
end $function$;

-- 2. Relevé mensuel à faire valider par le donneur d'ordre avant facturation :
--    lien public /releve?token=…, le client valide ou conteste (avec un commentaire).
create table if not exists public.client_statements (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.licenses(id) on delete cascade,
  client_id uuid,
  client_name text not null default '',
  period_start date not null,
  period_end date not null,
  lines jsonb not null default '[]',
  total_ht numeric(12,2) not null default 0,
  token text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  status text not null default 'sent' check (status in ('sent', 'validated', 'contested')),
  answer_name text,
  answer_comment text,
  answered_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists client_statements_license_idx on public.client_statements (license_id, created_at desc);
alter table public.client_statements enable row level security;
drop policy if exists client_statements_office on public.client_statements;
create policy client_statements_office on public.client_statements for all to authenticated
  using (public._my_role_in(license_id) is not null) with check (public._my_role_in(license_id) is not null);

-- Lecture publique d'un relevé par son lien (sans connexion).
create or replace function public.statement_view(p_token text)
returns jsonb language sql security definer set search_path = public stable as $$
  select jsonb_build_object(
    'company', coalesce(l.company_name, ''), 'client', s.client_name,
    'period_start', s.period_start, 'period_end', s.period_end,
    'lines', s.lines, 'total_ht', s.total_ht, 'status', s.status,
    'answer_name', s.answer_name, 'answer_comment', s.answer_comment, 'answered_at', s.answered_at)
  from public.client_statements s join public.licenses l on l.id = s.license_id
  where s.token = p_token and length(coalesce(p_token, '')) >= 20
$$;

-- Réponse du client : validé, ou contesté avec un commentaire. Une seule réponse.
create or replace function public.statement_answer(p_token text, p_decision text, p_name text, p_comment text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.client_statements;
begin
  select * into s from public.client_statements where token = p_token and length(coalesce(p_token, '')) >= 20 for update;
  if s.id is null then raise exception 'Relevé introuvable' using errcode = 'P0002'; end if;
  if s.status <> 'sent' then raise exception 'Ce relevé a déjà reçu une réponse.' using errcode = '22023'; end if;
  if p_decision not in ('validated', 'contested') then raise exception 'Réponse invalide' using errcode = '22023'; end if;
  if nullif(trim(coalesce(p_name, '')), '') is null then raise exception 'Indiquez votre nom' using errcode = '22023'; end if;
  if p_decision = 'contested' and nullif(trim(coalesce(p_comment, '')), '') is null then
    raise exception 'Précisez ce qui est contesté' using errcode = '22023';
  end if;
  update public.client_statements
     set status = p_decision, answer_name = left(trim(p_name), 120), answer_comment = left(nullif(trim(coalesce(p_comment, '')), ''), 2000), answered_at = now()
   where id = s.id;
  return jsonb_build_object('ok', true, 'status', p_decision);
end $$;
grant execute on function public.statement_view(text) to anon, authenticated;
grant execute on function public.statement_answer(text, text, text, text) to anon, authenticated;
