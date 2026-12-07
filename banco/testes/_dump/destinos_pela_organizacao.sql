CREATE OR REPLACE FUNCTION multiplica.destinos_pela_organizacao(p_perfil multiplica.perfil, p_campanha uuid)
 RETURNS text[]
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
  select coalesce(array(
    select x.d
      from perfil f cross join lateral unnest(f.destinos) with ordinality as x (d, i)
     where f.campanha_id = p_campanha and f.tipo = 'acesso_total' and f.fixo
       and (x.d <> 'gastos' or p_perfil.financeiro)
       and (p_perfil.tipo = 'acesso_total' or x.d not in ('equipe', 'ajustes', 'historico'))
     order by x.i), '{}')
$function$
;
