CREATE OR REPLACE FUNCTION multiplica.regiao_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'nome', r.nome, 'nivel', r.nivel, 'pai', r.pai, 'cor', r.cor,
             'municipios', (select coalesce(jsonb_agg(jsonb_build_object('cod', rm.municipio_cod, 'excecao', rm.excecao)), '[]')
                              from regiao_municipio rm where rm.regiao_id = r.id),
             'pessoas', x.atual,
             'atual', x.atual,
             'meta', (select jsonb_build_object('id', m.id, 'pessoas', m.pessoas, 'ate', m.ate)
                        from meta m where m.campanha_id = r.campanha_id and m.alvo_tipo = 'regiao'
                         and m.alvo_id = r.id::text and m.removido_em is null),
             'filtro', meta_filtro('regiao', r.id::text))
           order by r.nivel, r.nome)
      from regiao r
      -- offset 0: o banco não achata a subconsulta e conta 1 vez por região, não 1 vez por chave da saída.
      cross join lateral (select metrica_valor(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, 'rede_total',
                                               jsonb_build_object('regiao', r.id)) as atual offset 0) x
     where r.campanha_id = c.campanha_id), '[]'::jsonb);
end $function$
;
