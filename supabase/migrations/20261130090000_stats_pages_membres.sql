-- Statistiques de pages : seul un membre de la société peut compter une visite
-- (avant, n'importe qui, même non connecté, pouvait gonfler les chiffres d'une société).
create or replace function public.track_page_view(p_license_id uuid, p_path text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if p_license_id is null or p_path is null or p_path !~ '^/[A-Za-z0-9/_-]{0,80}$' then return; end if;
  if public._my_role_in(p_license_id) is null then return; end if;
  insert into public.page_usage (license_id, path, visits) values (p_license_id, p_path, 1)
  on conflict (license_id, path) do update set visits = page_usage.visits + 1, last_visited_at = now();
end;
$function$;

revoke execute on function public.track_page_view(uuid, text) from public, anon;
grant execute on function public.track_page_view(uuid, text) to authenticated;
