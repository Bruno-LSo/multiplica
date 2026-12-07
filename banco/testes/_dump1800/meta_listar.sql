CREATE OR REPLACE FUNCTION multiplica.meta_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  reg uuid;
  restrito boolean;
begin
  perform exigir(c, 'campanha');
  reg := ctx_regiao(c);
  restrito := c.raiz is not null or reg is not null;
  return coalesce((
    select jsonb_agg(x.linha order by x.ordem, x.nome, x.id)
      from (
        select jsonb_build_object('id', ca.id, 'alvo_tipo', 'campanha', 'alvo_id', null, 'alvo_nome', ca.nome_urna,
                                  'pessoas', ca.meta_pessoas, 'ate', ca.meta_ate,
                                  'atual', metrica_valor(ca.id, c.raiz, reg, c.pessoa_id, 'rede_total'),
                                  'filtro', '{}'::jsonb) as linha,
               0 as ordem, ca.nome_urna as nome, ca.id
          from campanha ca
         where ca.id = c.campanha_id and ca.meta_pessoas is not null and not restrito
        union all
        select jsonb_build_object('id', m.id, 'alvo_tipo', m.alvo_tipo, 'alvo_id', m.alvo_id,
                                  'alvo_nome', case m.alvo_tipo
                                                 when 'regiao' then r.nome
                                                 when 'municipio' then mu.nome || ' (' || mu.uf || ')'
                                                 when 'pessoa' then case when c.ver_dados then nome_mostrar(pe.nome, pe.nome_exibicao) end end,
                                  'pessoas', m.pessoas, 'ate', m.ate,
                                  'atual', metrica_valor(m.campanha_id, c.raiz, reg, c.pessoa_id, 'rede_total',
                                                         meta_filtro(m.alvo_tipo, m.alvo_id)),
                                  'filtro', meta_filtro(m.alvo_tipo, m.alvo_id)),
               case m.alvo_tipo when 'regiao' then 1 when 'municipio' then 2 else 3 end,
               coalesce(r.nome, mu.nome, pe.nome), m.id
          from meta m
          left join regiao r on m.alvo_tipo = 'regiao' and r.id::text = m.alvo_id
          left join municipio mu on m.alvo_tipo = 'municipio' and mu.cod_ibge = m.alvo_id
          left join pessoa pe on m.alvo_tipo = 'pessoa' and pe.id::text = m.alvo_id
         where m.campanha_id = c.campanha_id and m.removido_em is null and m.alvo_tipo <> 'campanha'
           and (m.alvo_tipo <> 'pessoa' or pe.removido_em is null)
           and (not restrito or (m.alvo_tipo = 'pessoa' and no_escopo(c, pe.id)))
      ) x), '[]'::jsonb);
end $function$
;
