-- Immobilisations de véhicules et remorques (Gestion de parc › Immobilisations), liées au planning.
create table if not exists public.vehicle_downtimes (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null,
  asset_type text not null default 'vehicle' check (asset_type in ('vehicle', 'trailer')),
  asset_id text not null,
  asset_label text,
  reason text not null default 'panne' check (reason in ('entretien', 'panne', 'accident', 'concession', 'controle_technique', 'pneumatiques', 'carrosserie', 'expertise', 'administratif', 'autre')),
  info text,
  start_date date not null,
  end_date date,
  declared_by text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index if not exists vehicle_downtimes_license_idx on public.vehicle_downtimes (license_id, start_date desc);
alter table public.vehicle_downtimes enable row level security;
grant select, insert, update, delete on public.vehicle_downtimes to authenticated;
drop policy if exists vehicle_downtimes_read on public.vehicle_downtimes;
drop policy if exists vehicle_downtimes_write on public.vehicle_downtimes;
-- Lecture : tous les membres de la société ; saisie : Direction et Exploitation.
create policy vehicle_downtimes_read on public.vehicle_downtimes for select to authenticated
  using (public._my_role_in(license_id) is not null);
create policy vehicle_downtimes_write on public.vehicle_downtimes for all to authenticated
  using (public._my_role_in(license_id) in ('direction', 'exploitation'))
  with check (public._my_role_in(license_id) in ('direction', 'exploitation'));
