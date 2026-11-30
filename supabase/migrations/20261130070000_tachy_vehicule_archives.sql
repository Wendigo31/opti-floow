-- Relevés tachy : fichiers véhicule (unité embarquée) et archivage des fichiers .ddd d'origine.
-- Le transporteur doit conserver les données téléchargées au moins 12 mois
-- (règlement UE 165/2014, art. 33 ; Code des transports, R. 3313-…).
-- Lecture : membres de la société ; écriture : Direction et RH (comme tacho_days).

create or replace function public.tacho_can_read(p_license_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_license_id = public.get_user_license_id(auth.uid())
$$;
create or replace function public.tacho_can_write(p_license_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_license_id = public.get_user_license_id(auth.uid()) and (
    exists (select 1 from public.licenses l where l.id = p_license_id and lower(l.email) = lower(auth.jwt() ->> 'email'))
    or exists (select 1 from public.company_users cu where cu.license_id = p_license_id and cu.user_id = auth.uid()
               and coalesce(cu.is_active, true) and cu.role::text in ('direction', 'rh')))
$$;
revoke all on function public.tacho_can_read(uuid) from public, anon;
revoke all on function public.tacho_can_write(uuid) from public, anon;
grant execute on function public.tacho_can_read(uuid) to authenticated;
grant execute on function public.tacho_can_write(uuid) to authenticated;

-- Journées lues dans les fichiers véhicule.
create table if not exists public.tacho_vehicle_days (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.licenses(id) on delete cascade,
  registration text not null,
  vin text,
  day date not null,
  distance_km integer not null default 0,
  odometer_km integer,
  sessions jsonb not null default '[]',
  slots jsonb not null default '[[],[]]',
  driving_without_card_min integer not null default 0,
  source text,
  created_at timestamptz not null default now(),
  unique (license_id, registration, day)
);
create index if not exists tacho_vehicle_days_month on public.tacho_vehicle_days (license_id, day);
alter table public.tacho_vehicle_days enable row level security;
drop policy if exists tacho_vehicle_days_read on public.tacho_vehicle_days;
create policy tacho_vehicle_days_read on public.tacho_vehicle_days for select to authenticated using (public.tacho_can_read(license_id));
drop policy if exists tacho_vehicle_days_write on public.tacho_vehicle_days;
create policy tacho_vehicle_days_write on public.tacho_vehicle_days for all to authenticated
  using (public.tacho_can_write(license_id)) with check (public.tacho_can_write(license_id));

-- Fichiers d'origine archivés (stockage privé « tacho-files », dossier = société).
create table if not exists public.tacho_files (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.licenses(id) on delete cascade,
  kind text not null check (kind in ('card', 'vehicle')),
  file_name text not null,
  path text not null,
  size integer not null default 0,
  sha256 text not null,
  label text,
  period_start date,
  period_end date,
  keep_until date not null,
  uploaded_by uuid default auth.uid(),
  uploaded_at timestamptz not null default now(),
  unique (license_id, sha256)
);
alter table public.tacho_files enable row level security;
drop policy if exists tacho_files_read on public.tacho_files;
create policy tacho_files_read on public.tacho_files for select to authenticated using (public.tacho_can_read(license_id));
drop policy if exists tacho_files_insert on public.tacho_files;
create policy tacho_files_insert on public.tacho_files for insert to authenticated with check (public.tacho_can_write(license_id));
-- Pas de suppression ni de modification depuis l'appli : l'archive est conservée.

insert into storage.buckets (id, name, public) values ('tacho-files', 'tacho-files', false) on conflict (id) do nothing;
drop policy if exists tacho_files_obj_read on storage.objects;
create policy tacho_files_obj_read on storage.objects for select to authenticated
  using (case when bucket_id = 'tacho-files' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
              then public.tacho_can_read(((storage.foldername(name))[1])::uuid) else false end);
drop policy if exists tacho_files_obj_insert on storage.objects;
create policy tacho_files_obj_insert on storage.objects for insert to authenticated
  with check (case when bucket_id = 'tacho-files' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
              then public.tacho_can_write(((storage.foldername(name))[1])::uuid) else false end);
