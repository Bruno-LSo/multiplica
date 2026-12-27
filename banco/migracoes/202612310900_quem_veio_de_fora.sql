-- Multiplica 66: toda pessoa da área aparece em Quem trouxe quem.
-- Antes, quem foi trazido por pessoa de fora da área (ou por quem saiu da rede) contava em total de rede_abrir, no campo
-- fora, e não tinha ramo à vista: o número do topo e a árvore não fechavam.
-- rede_de_fora traz essas pessoas, para o ponto aberto da árvore. Só a mais alta de cada caminho vem: quem ela trouxe já
-- está no ramo dela. total é igual ao fora de rede_abrir, com os mesmos argumentos, e à soma de rede e combina das linhas.
-- Quem está fora não é identificado: a linha sai por linhas_na_area, sem indicado_por. sairam conta as que vieram por
-- pessoa da área que saiu da rede; as outras vieram por pessoa de fora.
-- Função à parte, chamada só com fora maior que 0: rede_abrir não muda e não fica mais lenta. Nenhuma tabela muda.

create or replace function multiplica.rede_de_fora(p_acesso uuid, p_pessoa uuid default null, p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := filtro_do_acesso(c, p_filtro) - 'campanha';
  -- Como em rede_abrir com p_raizes: quem só vê a própria rede abre nela.
  alvo uuid := coalesce(p_pessoa, case when c.raiz is not null then c.pessoa_id end);
  p pessoa;
  reg uuid := ctx_regiao(c);
  muns text[] := case when ctx_regiao(c) is not null then array(select regiao_municipios(ctx_regiao(c))) end;
  prof integer;
  d14 timestamptz := desde_dias(14);
  por_pagina constant integer := 50;
  pagina integer := greatest(1, coalesce(p_pagina, 1));
  saida jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir_destino(c, array['pessoas', 'minha_rede', 'mapa']);
  if alvo is not null then
    perform exigir_escopo(c, alvo);
    select * into p from pessoa where id = alvo;
  end if;
  prof := coalesce(nlevel(p.caminho), 0);
  with area as materialized (
    select x.id, x.seq, x.indicado_por, x.entrada_em, x.caminho, nlevel(x.caminho) as n
      from escopo_pessoas(c.campanha_id, coalesce(p.caminho, c.raiz), reg) x),
  -- Sem quem a trouxe à vista, e sem mais ninguém da área entre ela e o ponto aberto.
  soltas as materialized (
    select a.* from area a
     where a.n > prof + 1 and not exists (select 1 from area b where b.id = a.indicado_por)),
  topo as materialized (
    select s.* from soltas s
     where s.id not in (select k.id from soltas k
                         cross join lateral unnest(string_to_array(ltree2text(subpath(k.caminho, prof, -1)), '.')) z
                          join area b on b.seq = z::bigint)),
  -- Quem está no filtro e não tem à vista o 1º degrau abaixo do ponto aberto: o mesmo conjunto que rede_abrir conta em fora.
  gente as materialized (
    select y.id, y.entrada_em, y.caminho
      from conta_pessoas(c.campanha_id, coalesce(p.caminho, c.raiz), reg, c.pessoa_id, f) y
     where nlevel(y.caminho) > prof + 1
       and not exists (select 1 from area b where b.n = prof + 1 and b.seq = subpath(y.caminho, prof, 1)::text::bigint)),
  conta as (
    select t.id, count(*) filter (where g.id = t.id) as ela, count(*) filter (where g.id <> t.id) as rede,
           count(*) filter (where g.id <> t.id and g.entrada_em >= d14) as novos_14d
      from gente g
      cross join lateral unnest(string_to_array(ltree2text(subpath(g.caminho, prof)), '.')) z
      join topo t on t.seq = z::bigint
     group by 1),
  ramos as materialized (
    select t.id, t.entrada_em, k.ela, k.rede, k.novos_14d, i.id is not null as saiu
      from topo t join conta k on k.id = t.id
      left join pessoa i on i.id = t.indicado_por and i.removido_em is not null
                        and na_area(c.raiz, muns, c.pessoa_id, i.id, i.caminho, i.municipio_cod)),
  vista as materialized (
    select * from ramos order by entrada_em, id offset (pagina - 1)::bigint * por_pagina limit por_pagina)
  select jsonb_build_object(
           'filtro', f,
           'total', (select coalesce(sum(ela + rede), 0) from ramos),
           'sairam', (select coalesce(sum(ela + rede), 0) from ramos where saiu),
           'maior', (select coalesce(max(rede), 0) from ramos),
           'ramos', (select count(*) from ramos),
           'pagina', pagina,
           'por_pagina', por_pagina,
           'linhas', (select coalesce(jsonb_agg(l.linha || jsonb_build_object('rede', w.rede, 'novos_14d', w.novos_14d, 'combina', w.ela > 0)
                                                order by l.ordem), '[]')
                        from linhas_na_area(array(select id from vista order by entrada_em, id), c.ver_dados, reg, c.raiz, c.pessoa_id) l
                        join vista w on w.id = l.id))
    into saida;
  return saida;
end $$;

revoke execute on function multiplica.rede_de_fora(uuid, uuid, jsonb, integer) from public;
grant execute on function multiplica.rede_de_fora(uuid, uuid, jsonb, integer) to anon, authenticated;

notify pgrst, 'reload schema';
