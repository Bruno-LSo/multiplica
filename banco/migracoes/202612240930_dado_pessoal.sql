-- Multiplica 34: quem não vê dado pessoal não recebe o dado, nem por atalho.
-- 1. O endereço do link pessoal sai do nome da pessoa. Sem "ver dados pessoais", a ficha e a árvore só trazem o link da
--    própria pessoa do login, e o link de entrada só quando não é de ninguém (link da campanha).
-- 2. A busca por nome ou celular e o filtro por link de alguém confirmam se a pessoa está na rede. Sem a permissão, o
--    filtro é recusado em toda visão e em toda planilha, com a mesma resposta para link que existe e que não existe.
-- 3. Gastos: o nome de quem recebe só sai com a permissão.
-- 4. Metas: sem a permissão, a ordem das metas de pessoa não segue o nome. A rede é lida 1 vez, não 1 por meta.

-- O link é da campanha (sem dono) ou da própria pessoa do login.
create or replace function multiplica.link_sem_dono_alheio(c multiplica.contexto, p_slug text)
returns boolean language sql stable
set search_path = multiplica, pg_temp
as $$
  select exists (select 1 from link l
                  where l.slug = p_slug and l.tipo <> 'pessoal' and l.dono_pessoa is null
                     or l.slug = p_slug and l.dono_pessoa = c.pessoa_id)
$$;

create or replace function multiplica.slug_da_pessoa(c multiplica.contexto, p_pessoa uuid)
returns text language sql stable
set search_path = multiplica, pg_temp
as $$ select slug from link where dono_pessoa = p_pessoa and tipo = 'pessoal' and (c.ver_dados or p_pessoa = c.pessoa_id) $$;

create or replace function multiplica.slug_de_entrada(c multiplica.contexto, p_slug text)
returns text language sql stable
set search_path = multiplica, pg_temp
as $$ select p_slug where c.ver_dados or link_sem_dono_alheio(c, p_slug) $$;

create or replace function multiplica.filtro_do_acesso(c multiplica.contexto, p_filtro jsonb)
returns jsonb language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  f jsonb := filtro_validar(p_filtro);
begin
  if not coalesce(c.ver_dados, false) then
    if btrim(coalesce(f ->> 'texto', '')) <> '' then
      perform erro('sem_permissao', 'Seu perfil não vê dados pessoais. A busca por nome ou celular pede essa permissão.');
    end if;
    if f ->> 'link' is not null and not link_sem_dono_alheio(c, f ->> 'link') then
      perform erro('sem_permissao', 'Seu perfil não vê dados pessoais. O filtro por convite aceita só o seu link e os links da candidatura.');
    end if;
  end if;
  return f;
end $$;

create or replace function multiplica.gasto_listar(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
                  'pessoa_id', g.pessoa_id,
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
                  || case when c.ver_dados then jsonb_build_object('pessoa', (select nome_mostrar(nome, nome_exibicao) from pessoa where id = g.pessoa_id))
                          else '{}' end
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
end $$;

create or replace function multiplica.meta_listar(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  reg uuid;
  restrito boolean;
  muns jsonb;
  redes jsonb;
begin
  perform exigir(c, 'campanha');
  reg := ctx_regiao(c);
  restrito := c.raiz is not null or reg is not null;
  -- 1 leitura da rede por município serve à meta da campanha, das regiões e dos municípios. Meta de pessoa conta a rede
  -- dela, por conjunto. Perfil que vê parte da rede só recebe meta de pessoa.
  if not restrito then
    select coalesce(jsonb_object_agg(y.municipio_cod, y.n), '{}') into muns
      from (select x.municipio_cod, count(*) as n
              from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x group by 1) y;
  end if;
  select jsonb_object_agg(d.id, d.rede) into redes
    from redes_de(c.campanha_id, array(select m.alvo_id::uuid from meta m
                                        where m.campanha_id = c.campanha_id and m.alvo_tipo = 'pessoa' and m.removido_em is null), reg) d;
  return coalesce((
    select jsonb_agg(x.linha order by x.ordem, x.nome, x.id)
      from (
        select jsonb_build_object('id', ca.id, 'alvo_tipo', 'campanha', 'alvo_id', null, 'alvo_nome', ca.nome_urna,
                                  'pessoas', ca.meta_pessoas, 'ate', ca.meta_ate,
                                  'atual', (select coalesce(sum(v::bigint), 0) from jsonb_each_text(muns) t (k, v)),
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
                                  'atual', case m.alvo_tipo
                                             when 'regiao' then (select coalesce(sum((muns ->> k)::bigint), 0) from regiao_municipios(r.id) k)
                                             when 'municipio' then coalesce((muns ->> m.alvo_id)::bigint, 0)
                                             else (redes ->> m.alvo_id)::bigint end,
                                  'filtro', meta_filtro(m.alvo_tipo, m.alvo_id)),
               case m.alvo_tipo when 'regiao' then 1 when 'municipio' then 2 else 3 end,
               coalesce(r.nome, mu.nome, case when c.ver_dados then pe.nome end), m.id
          from meta m
          left join regiao r on m.alvo_tipo = 'regiao' and r.id::text = m.alvo_id
          left join municipio mu on m.alvo_tipo = 'municipio' and mu.cod_ibge = m.alvo_id
          left join pessoa pe on pe.id = case when m.alvo_tipo = 'pessoa' then m.alvo_id::uuid end
         where m.campanha_id = c.campanha_id and m.removido_em is null and m.alvo_tipo <> 'campanha'
           and (m.alvo_tipo <> 'pessoa' or pe.removido_em is null)
           and (not restrito or (m.alvo_tipo = 'pessoa' and no_escopo(c, pe.id)))
      ) x), '[]'::jsonb);
end $$;

revoke execute on function multiplica.link_sem_dono_alheio(multiplica.contexto, text) from public, anon, authenticated;
