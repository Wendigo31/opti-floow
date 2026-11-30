-- Connexion Pennylane : clé d'API de la société (lue uniquement par la fonction serveur
-- « pennylane », jamais par le navigateur) et documents déjà envoyés.
create table if not exists public.pennylane_connections (
  license_id uuid primary key references public.licenses(id) on delete cascade,
  api_token text not null,
  company_label text,
  connected_at timestamptz not null default now(),
  connected_by uuid,
  last_sent_at timestamptz,
  last_error text
);
alter table public.pennylane_connections enable row level security;
revoke all on public.pennylane_connections from anon, authenticated;

create table if not exists public.pennylane_sent (
  license_id uuid not null references public.licenses(id) on delete cascade,
  doc_name text not null,
  pennylane_id text,
  sent_at timestamptz not null default now(),
  primary key (license_id, doc_name)
);
alter table public.pennylane_sent enable row level security;
revoke all on public.pennylane_sent from anon, authenticated;

-- Direction et Comptabilité de la société.
create or replace function public.pennylane_can_manage(p_license_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public._my_role_in(p_license_id), '') in ('direction', 'comptabilite')
$$;
revoke all on function public.pennylane_can_manage(uuid) from public, anon;
grant execute on function public.pennylane_can_manage(uuid) to authenticated;

-- État de la connexion, sans la clé.
create or replace function public.pennylane_status(p_license_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.pennylane_connections;
begin
  if not public.pennylane_can_manage(p_license_id) then return null; end if;
  select * into c from public.pennylane_connections where license_id = p_license_id;
  return jsonb_build_object(
    'connected', c.license_id is not null, 'label', c.company_label, 'connected_at', c.connected_at,
    'last_sent_at', c.last_sent_at, 'last_error', c.last_error,
    'sent_count', (select count(*) from public.pennylane_sent s where s.license_id = p_license_id));
end $$;
revoke all on function public.pennylane_status(uuid) from public, anon;
grant execute on function public.pennylane_status(uuid) to authenticated;
