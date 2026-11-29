-- Compte unique (étape 1) : passer d'un logiciel OptiGroup à l'autre sans retaper son mot de passe.
-- OptiCentral vérifie la session du logiciel de départ, puis demande ici, par le pont, un code à
-- usage unique (60 s) pour le même compte (même email, même société / SIREN). La fonction serveur
-- « handoff » échange ce code contre une session. Aucun mot de passe ne circule.
create table if not exists public.auth_handoffs (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  user_id uuid not null,
  email text not null,
  license_id uuid,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.auth_handoffs enable row level security;
-- Aucune politique : table lue et écrite seulement par le serveur.

create or replace function public.central_handoff(p_secret text, p_action text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_lic uuid; v_siren text; v_active boolean; v_user uuid; v_email text; v_code text; v_target text;
begin
  if p_secret is null or length(p_secret) < 32
     or encode(extensions.digest(p_secret, 'sha256'), 'hex') is distinct from (select secret_hash from public.central_bridge where id = 1) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  if p_action = 'user_company' then
    -- Société du compte connecté dans ce logiciel (vérifié par OptiCentral).
    select c.license_id, regexp_replace(coalesce(nullif(l.siren, ''), left(l.siret, 9), ''), '\D', '', 'g'), coalesce(l.is_active, true) and coalesce(c.is_active, true)
      into v_lic, v_siren, v_active
      from public.company_users c join public.licenses l on l.id = c.license_id
     where c.user_id = (p_payload->>'user_id')::uuid
     order by coalesce(c.is_active, true) desc
     limit 1;
    if v_lic is null then return jsonb_build_object('found', false); end if;
    return jsonb_build_object('found', true, 'license_id', v_lic, 'siren', v_siren, 'active', v_active);

  elsif p_action = 'handoff_issue' then
    -- Même email, même SIREN, compte et société actifs : code à usage unique de 60 s.
    v_target := regexp_replace(coalesce(p_payload->>'siren', ''), '\D', '', 'g');
    if length(v_target) <> 9 then return jsonb_build_object('found', false); end if;
    select c.user_id, lower(c.email), c.license_id
      into v_user, v_email, v_lic
      from public.company_users c join public.licenses l on l.id = c.license_id
     where lower(c.email) = lower(p_payload->>'email')
       and coalesce(c.is_active, true) and coalesce(l.is_active, true)
       and c.user_id is not null
       and regexp_replace(coalesce(nullif(l.siren, ''), left(l.siret, 9), ''), '\D', '', 'g') = v_target
     limit 1;
    if v_user is null then return jsonb_build_object('found', false); end if;
    delete from public.auth_handoffs where expires_at < now() - interval '1 day';
    v_code := encode(extensions.gen_random_bytes(32), 'hex');
    insert into public.auth_handoffs (code_hash, user_id, email, license_id, expires_at)
    values (encode(extensions.digest(v_code, 'sha256'), 'hex'), v_user, v_email, v_lic, now() + interval '60 seconds');
    return jsonb_build_object('found', true, 'code', v_code);

  elsif p_action = 'has_account' then
    -- Le compte existe-t-il dans ce logiciel pour la même société ? (menu « Mes logiciels »)
    v_target := regexp_replace(coalesce(p_payload->>'siren', ''), '\D', '', 'g');
    return jsonb_build_object('found', exists (
      select 1 from public.company_users c join public.licenses l on l.id = c.license_id
       where lower(c.email) = lower(p_payload->>'email')
         and coalesce(c.is_active, true) and coalesce(l.is_active, true) and c.user_id is not null
         and regexp_replace(coalesce(nullif(l.siren, ''), left(l.siret, 9), ''), '\D', '', 'g') = v_target
         and length(v_target) = 9));
  end if;
  raise exception 'Action inconnue' using errcode = '22023';
end $$;

revoke all on function public.central_handoff(text, text, jsonb) from public, authenticated;
grant execute on function public.central_handoff(text, text, jsonb) to anon;
