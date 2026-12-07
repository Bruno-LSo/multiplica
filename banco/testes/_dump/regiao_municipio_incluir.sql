CREATE OR REPLACE FUNCTION multiplica.regiao_municipio_incluir(p_acesso uuid, p_regiao uuid, p_municipios text[], p_excecao boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ufs text[];
  n integer;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if not exists (select 1 from regiao where id = p_regiao and campanha_id = c.campanha_id) then
    perform erro('fora_do_escopo', 'Esta região não é da campanha.');
  end if;
  select campanha.ufs into ufs from campanha where id = c.campanha_id;
  if exists (select 1 from unnest(p_municipios) x left join municipio m on m.cod_ibge = x
              where m.cod_ibge is null or (cardinality(ufs) > 0 and not (m.uf = any (ufs)))) then
    perform erro('municipio_fora_da_campanha', 'Um ou mais municípios não existem ou ficam fora da área da candidatura.');
  end if;
  insert into regiao_municipio (regiao_id, municipio_cod, excecao)
  select p_regiao, x, coalesce(p_excecao, false) from unnest(p_municipios) x
  on conflict (regiao_id, municipio_cod) do update set excecao = excluded.excecao;
  get diagnostics n = row_count;
  perform auditar(c.membro_id, c.campanha_id, null, 'regiao_municipio_incluir', 'regiao', p_regiao::text,
                  jsonb_build_object('municipios', to_jsonb(p_municipios)));
  return n;
end $function$
;
