-- Volta da 34. Atenção: com a volta, perfil sem "ver dados pessoais" recebe de novo o link com o nome, a busca e o nome em Gastos.

CREATE OR REPLACE FUNCTION multiplica.filtro_do_acesso(c multiplica.contexto, p_filtro jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  return filtro_validar(p_filtro);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.gasto_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  return (
    with g as (
      select g.*, t.nome as tipo_nome,
             (select coalesce(sum(pg.valor), 0) from pagamento pg where pg.gasto_id = g.id) as pago
        from gasto g join tipo_gasto t on t.chave = g.tipo_gasto
       where g.campanha_id = c.campanha_id)
    select jsonb_build_object(
      'gastos', coalesce(jsonb_agg(jsonb_build_object(
                  'id', g.id, 'tipo_gasto', g.tipo_gasto, 'tipo_nome', g.tipo_nome,
                  'pessoa_id', g.pessoa_id, 'pessoa', (select nome_mostrar(nome, nome_exibicao) from pessoa where id = g.pessoa_id),
                  'valor_combinado', g.valor_combinado,
                  'pago', g.pago,
                  'saldo', g.valor_combinado - g.pago,
                  'contrato_arquivo', g.contrato_arquivo, 'lancado_spce', g.lancado_spce,
                  'registrado_por', g.registrado_por, 'aprovado_por', g.aprovado_por, 'aprovado_em', g.aprovado_em,
                  'criado_em', g.criado_em,
                  'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('id', pg.id, 'data', pg.data, 'valor', pg.valor,
                                                                             'forma', pg.forma, 'comprovante_arquivo', pg.comprovante_arquivo)
                                                          order by pg.data, pg.criado_em), '[]')
                                   from pagamento pg where pg.gasto_id = g.id))
                order by g.criado_em desc, g.id), '[]'),
      'totais', jsonb_build_object(
                  'gastos', count(g.id),
                  'combinado', coalesce(sum(g.valor_combinado), 0),
                  'pago', coalesce(sum(g.pago), 0),
                  'saldo', coalesce(sum(g.valor_combinado - g.pago), 0),
                  'aprovados', count(g.id) filter (where g.aprovado_por is not null),
                  'combinado_aprovado', coalesce(sum(g.valor_combinado) filter (where g.aprovado_por is not null), 0),
                  'a_aprovar', count(g.id) filter (where g.aprovado_por is null),
                  'combinado_a_aprovar', coalesce(sum(g.valor_combinado) filter (where g.aprovado_por is null), 0)))
      from g);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.meta_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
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
end $function$;

CREATE OR REPLACE FUNCTION multiplica.slug_da_pessoa(c multiplica.contexto, p_pessoa uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$ select slug from link where dono_pessoa = p_pessoa and tipo = 'pessoal' $function$;

CREATE OR REPLACE FUNCTION multiplica.slug_de_entrada(c multiplica.contexto, p_slug text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$ select p_slug $function$;

drop function multiplica.link_sem_dono_alheio(multiplica.contexto,text);
