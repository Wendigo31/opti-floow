-- Retrait de l'ancien code de licence (13/12/2026, décidé par Yanis) — partie commune aux 3 logiciels.
-- Les fonctions du pont OptiCentral (central_admin, central_admin_ext) n'utilisent plus la colonne du code :
-- la société est désignée par son identifiant (company_identifier). Chaque remplacement est vérifié :
-- si un texte attendu manque, tout est annulé.
create or replace function pg_temp.rep(d text, a text, b text) returns text language plpgsql as $f$
begin
  if position(a in d) = 0 then raise exception 'Texte introuvable : %', left(a, 90); end if;
  return replace(d, a, b);
end $f$;

do $mig$
declare d text;
begin
  d := pg_get_functiondef('public.central_admin'::regproc);
  d := pg_temp.rep(d, $a$  code_col text := cfg->>'code_col';
$a$, '');
  d := pg_temp.rep(d, $a$'last_stripe_sync_at', cfg->>'code_col'];$a$, $a$'last_stripe_sync_at'];$a$);
  d := pg_temp.rep(d, $a$'_code', l.%1$I, '_plan', l.%2$I,$a$, $a$'_plan', l.%2$I,$a$);
  d := pg_temp.rep(d, $a$or l.siren = $1 or l.%1$I ilike $1 or l.company_identifier ilike $1$a$, $a$or l.siren = $1 or l.company_identifier ilike $1$a$);
  d := pg_temp.rep(d, $a$) s$q$, code_col, plan_col, cfg->>'login_table', cfg->>'login_at')$a$, $a$) s$q$, 'company_identifier', plan_col, cfg->>'login_table', cfg->>'login_at')$a$);
  d := pg_temp.rep(d, $a$execute format('select to_jsonb(l) || jsonb_build_object(''_code'', l.%I, ''_plan'', l.%I) from licenses l where id = $1', code_col, plan_col)$a$,
                      $a$execute format('select to_jsonb(l) || jsonb_build_object(''_plan'', l.%I) from licenses l where id = $1', plan_col)$a$);
  d := pg_temp.rep(d, $a$    loop
      v_code := public._central_code(cfg->>'code_chars');
      execute format('select not exists (select 1 from licenses where %I = $1)', code_col) into v_free using v_code;
      exit when v_free;
    end loop;
$a$, '');
  d := pg_temp.rep(d, $a$|| jsonb_build_object(code_col, v_code, 'company_identifier', v_ident,$a$, $a$|| jsonb_build_object('company_identifier', v_ident,$a$);
  d := pg_temp.rep(d, $a$'code', l.%3$I, 'success'$a$, $a$'company_identifier', l.company_identifier, 'success'$a$);
  d := pg_temp.rep(d, $a$cfg->>'login_table', cfg->>'login_at', code_col)$a$, $a$cfg->>'login_table', cfg->>'login_at', 'company_identifier')$a$);
  if d ~ '\mcode_col\M|''_code''|code_chars' then raise exception 'central_admin : reste du code de licence'; end if;
  execute d;

  d := pg_get_functiondef('public.central_admin_ext'::regproc);
  d := pg_temp.rep(d, $a$  code_col text := cfg->>'code_col';
$a$, '');
  d := pg_temp.rep(d, $a$'id', l.id, 'code', l.%1$I, 'company_name'$a$, $a$'id', l.id, 'company_identifier', l.company_identifier, 'company_name'$a$);
  d := pg_temp.rep(d, $a$as x from licenses l) s$q$, code_col, cfg->>'login_table'$a$, $a$as x from licenses l) s$q$, 'company_identifier', cfg->>'login_table'$a$);
  d := pg_temp.rep(d, $a$        from licenses l) s$q$, code_col,$a$, $a$        from licenses l) s$q$, 'company_identifier',$a$);
  d := pg_temp.rep(d, $a$execute format('select %I from licenses where id = $1', code_col) into v_code using v_id;$a$, $a$select company_identifier into v_code from licenses where id = v_id;$a$);
  d := pg_temp.rep(d, $a$saisir le code de licence exact$a$, $a$saisir l''identifiant de la société exact$a$);
  d := pg_temp.rep(d, $a$'central_delete_company', v_id, jsonb_build_object('code', v_code)$a$, $a$'central_delete_company', v_id, jsonb_build_object('company_identifier', v_code)$a$);
  if d ~ '\mcode_col\M' then raise exception 'central_admin_ext : reste du code de licence'; end if;
  execute d;
end $mig$;

update public.central_bridge set config = config - 'code_col' - 'code_chars' where id = 1;
-- OptiFlow : fonctions du compte sans le code, puis retrait de la colonne licenses.license_code.
do $mig$
declare d text;
begin
  d := pg_temp.rep(pg_get_functiondef('public.flow_license_payload'::regproc), $a$'id', l.id, 'code', l.license_code, 'email'$a$, $a$'id', l.id, 'email'$a$);
  execute d;
  d := pg_temp.rep(pg_get_functiondef('public.my_companies'::regproc), $a$'code', l.license_code, 'company_identifier'$a$, $a$'company_identifier'$a$);
  execute d;
end $mig$;

alter table public.licenses drop column license_code;
