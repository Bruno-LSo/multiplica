CREATE OR REPLACE FUNCTION multiplica.mapa_dados(p_acesso uuid, p_indicador text DEFAULT 'rede_total'::text, p_campanha uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  camp uuid;
  raiz ltree;
  reg uuid;
  eu uuid;
  ind text := coalesce(p_indicador, 'rede_total');
begin
  perform filtro_validar(jsonb_build_object('chave', ind));
  if c.organizacao_id is not null then
    perform exigir_campanha_da_organizacao(c, p_campanha);
    camp := p_campanha;
  else
    camp := c.campanha_id; raiz := c.raiz; reg := ctx_regiao(c); eu := c.pessoa_id;
  end if;
  return jsonb_build_object(
    'indicador', ind,
    'total', metrica_valor(camp, raiz, reg, eu, ind),
    'municipios', (select coalesce(jsonb_agg(jsonb_build_object('cod', m.cod_ibge, 'nome', m.nome, 'uf', m.uf, 'valor', x.n)
                                             order by x.n desc, m.nome), '[]')
                     from (select y.municipio_cod, case when ind = 'cidades' then 1 else count(*) end as n
                             from pessoas_filtradas(camp, raiz, reg, eu, jsonb_build_object('chave', ind)) y
                            group by 1) x
                     join municipio m on m.cod_ibge = x.municipio_cod));
end $function$
;
