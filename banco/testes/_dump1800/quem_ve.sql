CREATE OR REPLACE FUNCTION multiplica.quem_ve(p_slug text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  l link;
  c campanha;
  frente boolean;
  itens text[];
begin
  select * into l from link where slug = p_slug;
  if l.campanha_id is null then
    return null;
  end if;
  select * into c from campanha where id = l.campanha_id;
  frente := exists (select 1 from organizacao where id = l.organizacao_id and tipo = 'frente');
  select array_agg(distinct t.x order by t.x) into itens
    from (select case
                   when o.tipo = 'partido' and not frente and o.exibicao <> 'nada' then o.marca_nome
                   when o.tipo = 'frente' and o.exibicao = 'marca' then o.marca_nome
                   when o.tipo = 'frente' and o.exibicao = 'responsavel' then o.responsavel_nome
                   else 'a coordenação da candidatura' end as x
            from organizacao_campanha oc join organizacao o on o.id = oc.organizacao_id
           where oc.campanha_id = c.id and oc.situacao = 'ativa' and o.ativo) t;
  itens := array['a candidatura de ' || c.nome_urna] || coalesce(itens, '{}');
  return 'Quem guarda e vê o seu cadastro: '
      || case when cardinality(itens) = 1 then itens[1]
              else array_to_string(itens[1:cardinality(itens) - 1], ', ') || ' e ' || itens[cardinality(itens)] end
      || '.';
end $function$
;
