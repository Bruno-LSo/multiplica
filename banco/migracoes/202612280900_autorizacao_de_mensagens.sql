-- Multiplica 60: quem não autorizou mensagens não recebe oferta de mensagem.
-- 1. autorizam_mensagens é a regra única: a autorização dada no cadastro e não retirada. Parar as mensagens em Meus dados
--    retira a autorização, e a pessoa sai daqui na hora.
-- 2. O filtro consentimento ganha "sem_mensagens" e recusa valor desconhecido. As opções da tela saem de listas_cadastro.
-- 3. Cada linha de pessoa e as planilhas dizem se a pessoa autorizou ("mensagens").
-- 4. pessoa_acao recusa o registro de contato por mensagem com quem não autorizou.
-- 5. O número sem_contato passa a se chamar "Sem contato": ele soma também quem não autorizou mensagens.

create or replace function multiplica.autorizam_mensagens()
returns setof uuid language sql stable
as $$ select k.pessoa_id from multiplica.consentimento k where k.tipo = 'mensagens' and k.revogado_em is null $$;
revoke execute on function multiplica.autorizam_mensagens() from public, anon, authenticated;
-- A regra lê só este índice: contar quem autorizou numa rede de 30.000 pessoas não passa pela tabela.
create index if not exists consentimento_mensagens on multiplica.consentimento (pessoa_id) where tipo = 'mensagens' and revogado_em is null;

create or replace function multiplica.conta_pessoas(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid,
                                                    p_eu uuid, p_filtro jsonb)
returns setof multiplica.pessoa language sql stable
as $$
  select p.*
    from multiplica.escopo_pessoas(p_campanha, p_raiz, p_regiao) p
   where p.papel <> 'candidato'
     and (p_filtro ->> 'regiao' is null or p.municipio_cod in (select multiplica.regiao_municipios((p_filtro ->> 'regiao')::uuid)))
     and (p_filtro ->> 'municipio' is null or p.municipio_cod = p_filtro ->> 'municipio')
     and (p_filtro ->> 'uf' is null or p.uf = p_filtro ->> 'uf')
     and (p_filtro ->> 'papel' is null or p.papel = p_filtro ->> 'papel')
     and (p_filtro ->> 'situacao' is null or p.situacao = p_filtro ->> 'situacao')
     -- A fonte não conta a si mesma: só quem veio pela rede dela.
     and (p_filtro ->> 'fonte' is null or (p.fonte_inicial = (p_filtro ->> 'fonte')::uuid and p.id <> (p_filtro ->> 'fonte')::uuid))
     and (p_filtro ->> 'indicado_por' is null or p.indicado_por = (p_filtro ->> 'indicado_por')::uuid)
     and (p_filtro ->> 'link' is null or p.link_slug = p_filtro ->> 'link')
     -- Dia de entrada no fuso de São Paulo, o mesmo de dia_br e do crescimento do Início.
     and (p_filtro ->> 'entrada_de' is null
          or p.entrada_em >= ((p_filtro ->> 'entrada_de')::date)::timestamp at time zone 'America/Sao_Paulo')
     and (p_filtro ->> 'entrada_ate' is null
          or p.entrada_em < ((p_filtro ->> 'entrada_ate')::date + 1)::timestamp at time zone 'America/Sao_Paulo')
     -- Rede abaixo de uma pessoa da campanha, sem ela.
     and (p_filtro ->> 'sub_rede_de' is null
          or (p.id <> (p_filtro ->> 'sub_rede_de')::uuid
              and p.caminho operator(extensions.<@) (select s.caminho from multiplica.pessoa s
                                 where s.id = (p_filtro ->> 'sub_rede_de')::uuid and s.campanha_id = p_campanha)))
     and (p_filtro ->> 'rede' is null or exists (
            select 1 from multiplica.pessoa_rede r where r.pessoa_id = p.id and r.rede = p_filtro ->> 'rede'))
     and (coalesce(p_filtro ->> 'texto', '') = ''
          or p.nome_busca like '%' || multiplica.like_seguro(multiplica.sem_acento(p_filtro ->> 'texto')) || '%'
          or (length(multiplica.digitos(p_filtro ->> 'texto')) >= 4
              and p.celular_e164 like '%' || multiplica.digitos(p_filtro ->> 'texto') || '%'))
     -- Sem o filtro, a 1ª pergunta resolve a linha. sem_mensagens: quem não autorizou, ou autorizou e retirou.
     and (p_filtro ->> 'consentimento' is null or case when p_filtro ->> 'consentimento' = 'sem_mensagens'
            then p.id not in (select x from multiplica.autorizam_mensagens() x)
            else exists (select 1 from multiplica.consentimento k where k.pessoa_id = p.id and k.tipo = p_filtro ->> 'consentimento'
                            and k.revogado_em is null) end)
     -- Grupos: "chave" (1) e "chaves" (vários). A pessoa precisa estar em todos os pedidos.
     -- A pergunta "o filtro pede este grupo?" fica escrita por extenso: uma função aqui dobra o tempo de planejar.
     and (p_filtro ->> 'chave' is null or p_filtro ->> 'chave' = any (array['rede_total', 'cidades', 'diretas', 'confirmados',
            'pendentes', 'novos_7d', 'novos_14d', 'liderancas', 'liderancas_ativas', 'sem_contato']))
     and (not (coalesce(p_filtro ->> 'chave' = 'diretas', false) or coalesce(p_filtro -> 'chaves' ? 'diretas', false)) or multiplica.pessoa_no_grupo('diretas', p.situacao, p.entrada_em, p.indicado_por, p_eu))
     and (not (coalesce(p_filtro ->> 'chave' = 'confirmados', false) or coalesce(p_filtro -> 'chaves' ? 'confirmados', false)) or multiplica.pessoa_no_grupo('confirmados', p.situacao, p.entrada_em, p.indicado_por, p_eu))
     and (not (coalesce(p_filtro ->> 'chave' = 'pendentes', false) or coalesce(p_filtro -> 'chaves' ? 'pendentes', false)) or multiplica.pessoa_no_grupo('pendentes', p.situacao, p.entrada_em, p.indicado_por, p_eu))
     and (not (coalesce(p_filtro ->> 'chave' = 'novos_7d', false) or coalesce(p_filtro -> 'chaves' ? 'novos_7d', false)) or multiplica.pessoa_no_grupo('novos_7d', p.situacao, p.entrada_em, p.indicado_por, p_eu, multiplica.desde_dias(7)))
     and (not (coalesce(p_filtro ->> 'chave' = 'novos_14d', false) or coalesce(p_filtro -> 'chaves' ? 'novos_14d', false)) or multiplica.pessoa_no_grupo('novos_14d', p.situacao, p.entrada_em, p.indicado_por, p_eu, multiplica.desde_dias(14)))
     -- Subconsultas sem correlação: o banco calcula o conjunto 1 vez e confere cada pessoa nele.
     and (not ((coalesce(p_filtro ->> 'chave' = 'liderancas', false) or coalesce(p_filtro -> 'chaves' ? 'liderancas', false)) or (coalesce(p_filtro ->> 'chave' = 'liderancas_ativas', false) or coalesce(p_filtro -> 'chaves' ? 'liderancas_ativas', false)))
          or p.papel = 'lideranca' or p.id in (select x from multiplica.lideranca_por_indicacao(p_campanha) x))
     and (not (coalesce(p_filtro ->> 'chave' = 'liderancas_ativas', false) or coalesce(p_filtro -> 'chaves' ? 'liderancas_ativas', false)) or p.seq in (select x from multiplica.acima_de_entrada_14d(p_campanha) x))
     and (not (coalesce(p_filtro ->> 'chave' = 'sem_contato', false) or coalesce(p_filtro -> 'chaves' ? 'sem_contato', false)) or p.id not in (select x from multiplica.com_contato(p_campanha) x))
$$;

create or replace function multiplica.filtro_validar(p_filtro jsonb)
returns jsonb language plpgsql stable
set search_path = multiplica, pg_temp
as $$
declare
  f jsonb := coalesce(p_filtro, '{}');
  k text;
begin
  if jsonb_typeof(f) <> 'object' then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end if;
  for k in select jsonb_object_keys(f) loop
    if k not in ('chave', 'chaves', 'regiao', 'municipio', 'uf', 'papel', 'situacao', 'fonte', 'indicado_por', 'link', 'rede',
                 'texto', 'consentimento', 'campanha', 'entrada_de', 'entrada_ate', 'sub_rede_de') then
      perform erro('filtro_invalido', 'Filtro desconhecido: ' || k || '.');
    end if;
  end loop;
  if f ? 'chaves' and (jsonb_typeof(f -> 'chaves') <> 'array' or jsonb_array_length(f -> 'chaves') > 10
                       or exists (select 1 from jsonb_array_elements(f -> 'chaves') x where jsonb_typeof(x) <> 'string')) then
    perform erro('filtro_invalido', 'Os grupos do filtro vêm numa lista de até 10 chaves.');
  end if;
  for k in select f ->> 'chave' where f ? 'chave' union all select jsonb_array_elements_text(f -> 'chaves') where f ? 'chaves' loop
    if not exists (select 1 from metrica where chave = k) then
      perform erro('chave_invalida', 'Este número não existe.');
    end if;
    if exists (select 1 from metrica where chave = k and lista = 'pedidos') then
      perform erro('chave_de_outra_lista', 'Este número abre a lista de pedidos do titular, não a de pessoas.');
    end if;
  end loop;
  if f ->> 'consentimento' not in ('cadastro', 'mensagens', 'organizacao', 'sem_mensagens') then
    perform erro('filtro_invalido', 'Autorização desconhecida no filtro.');
  end if;
  begin
    perform (f ->> 'regiao')::uuid, (f ->> 'fonte')::uuid, (f ->> 'indicado_por')::uuid, (f ->> 'campanha')::uuid,
            (f ->> 'sub_rede_de')::uuid;
  exception when invalid_text_representation then
    perform erro('filtro_invalido', 'Identificador inválido no filtro.');
  end;
  begin
    perform (f ->> 'entrada_de')::date, (f ->> 'entrada_ate')::date;
  exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
    perform erro('filtro_invalido', 'Data inválida no filtro. Use AAAA-MM-DD.');
  end;
  return f;
end $$;

create or replace function multiplica.pessoas_linhas(p_ids uuid[], p_ver_dados boolean, p_regiao uuid)
returns table (id uuid, ordem bigint, linha jsonb) language plpgsql stable
set search_path = multiplica, extensions, pg_temp
set plan_cache_mode = force_generic_plan
as $$
#variable_conflict use_column
declare
  muns text[] := case when p_regiao is not null then array(select regiao_municipios(p_regiao)) end;
begin
  return query
  select p.id, u.ordem, jsonb_strip_nulls(jsonb_build_object(
           'id', p.id,
           'nome', case when p_ver_dados then nome_mostrar(p.nome, p.nome_exibicao) end,
           'celular', case when p_ver_dados then p.celular_e164 end,
           'email', case when p_ver_dados then p.email end,
           'municipio_cod', p.municipio_cod,
           'municipio', m.nome,
           'uf', p.uf,
           'papel', p.papel,
           'situacao', p.situacao,
           'nivel', p.nivel,
           'entrada_em', p.entrada_em,
           'mensagens', g.id is not null,
           'indicado_por', p.indicado_por,
           'indicado_por_nome', case when p_ver_dados then nome_mostrar(i.nome, i.nome_exibicao) end,
           'diretas', (select count(*) from pessoa f where f.indicado_por = p.id and f.removido_em is null
                          and (muns is null or f.municipio_cod = any (muns)))))
    from unnest(p_ids) with ordinality as u (id, ordem)
    join pessoa p on p.id = u.id
    join municipio m on m.cod_ibge = p.municipio_cod
    left join pessoa i on i.id = p.indicado_por
    left join autorizam_mensagens() g (id) on g.id = p.id;
end $$;

create or replace function multiplica.planilha_linhas(p_qual text, p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid,
  p_filtro jsonb, p_ver boolean, p_depois_em timestamptz, p_depois_id uuid, p_quantas integer)
returns table (linha jsonb, entrada_em timestamptz, id uuid) language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
#variable_conflict use_column
declare
  muns text[] := case when p_regiao is not null then array(select regiao_municipios(p_regiao)) end;
begin
  return query
  with pagina as materialized (
    select y.* from conta_pessoas(p_campanha, p_raiz, p_regiao, p_eu, p_filtro) y
     where p_depois_em is null or y.entrada_em < p_depois_em or (y.entrada_em = p_depois_em and y.id > p_depois_id)
     order by y.entrada_em desc, y.id
     limit p_quantas),
  diretas as (
    select f.indicado_por as id, count(*) as n
      from pessoa f
     where f.campanha_id = p_campanha and f.removido_em is null and f.indicado_por is not null
       and (muns is null or f.municipio_cod = any (muns))
     group by 1),
  -- Soma por quem trouxe antes de abrir o caminho: menos linhas do que 1 por pessoa e por nível.
  redes as (
    select s::bigint as seq, sum(x.n)::bigint as n
      from (select ltree2text(subpath(d.caminho, 0, -1)) as acima, count(*) as n
              from conta_pessoas(p_campanha, null, p_regiao, null, '{}') d
             where p_qual = 'liderancas' and nlevel(d.caminho) > 1
             group by 1) x
      cross join lateral unnest(string_to_array(x.acima, '.')) s
     group by 1)
  select jsonb_strip_nulls(jsonb_build_object(
           'id', p.id,
           'nome', case when p_ver then nome_mostrar(p.nome, p.nome_exibicao) end,
           'nome_completo', case when p_ver and p_qual = 'pessoas' then p.nome end,
           'celular', case when p_ver then p.celular_e164 end,
           'email', case when p_ver then p.email end,
           'municipio_cod', p.municipio_cod,
           'municipio', m.nome,
           'uf', p.uf,
           'papel', p.papel,
           'situacao', p.situacao,
           'nivel', p.nivel,
           'entrada_em', p.entrada_em,
           'mensagens', p.id in (select x from autorizam_mensagens() x),
           'indicado_por', p.indicado_por,
           'indicado_por_nome', case when p_ver then nome_mostrar(i.nome, i.nome_exibicao) end,
           'diretas', coalesce(k.n, 0),
           'rede', case when p_qual = 'liderancas' then coalesce(r.n, 0) end)),
         p.entrada_em, p.id
    from pagina p
    join municipio m on m.cod_ibge = p.municipio_cod
    left join pessoa i on i.id = p.indicado_por
    left join diretas k on k.id = p.id
    left join redes r on r.seq = p.seq
   order by p.entrada_em desc, p.id;
end $$;

CREATE OR REPLACE FUNCTION multiplica.pessoa_acao(p_acesso uuid, p_ids uuid[], p_acao text, p_valor jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ids uuid[];
  n integer := 0;
  v jsonb := coalesce(p_valor, '{}');
  linhas jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir_destino(c, array['inicio', 'pessoas', 'minha_rede', 'mapa', 'convites', 'ajustes']);
  if p_ids is null or cardinality(p_ids) = 0 then
    perform erro('nada_escolhido', 'Escolha 1 pessoa ou mais.');
  end if;
  if cardinality(p_ids) > 5000 then
    perform erro('escolha_demais', 'Escolha até 5.000 pessoas por vez.');
  end if;
  select array_agg(distinct x.id) into ids
    from escopo_pessoas(c.campanha_id, c.raiz, ctx_regiao(c)) x
   where x.id = any (p_ids);
  if coalesce(cardinality(ids), 0) <> (select count(distinct i) from unnest(p_ids) i) then
    perform erro('fora_do_escopo', 'Uma ou mais pessoas não estão na sua área.');
  end if;

  case p_acao
    when 'registrar_contato' then
      if c.perfil_tipo <> 'lideranca' then
        perform exigir(c, 'editar');
      end if;
      if coalesce(v ->> 'tipo', '') not in ('mensagem', 'ligacao', 'visita', 'evento')
         or coalesce(v ->> 'resultado', '') not in ('respondeu', 'sem_resposta', 'confirmou_apoio', 'numero_errado', 'pediu_para_sair') then
        perform erro('contato_invalido', 'Escolha o tipo e o resultado do contato na lista.');
      end if;
      -- Mensagem só para quem autorizou. Ligação, visita e evento continuam valendo para todos.
      if v ->> 'tipo' = 'mensagem' then
        select count(*) into n from unnest(ids) i where not exists (select 1 from autorizam_mensagens() x (id) where x.id = i);
        if n > 0 then
          perform erro('mensagem_sem_autorizacao', format('%s não %s mensagens. Tire da escolha ou registre outro tipo de contato.',
                       milhar(n) || case when n = 1 then ' pessoa' else ' pessoas' end, case when n = 1 then 'autorizou' else 'autorizaram' end));
        end if;
      end if;
      insert into contato_feito (campanha_id, pessoa_id, por_membro, tipo, resultado)
      select c.campanha_id, i, c.membro_id, v ->> 'tipo', v ->> 'resultado' from unnest(ids) i;
      get diagnostics n = row_count;
    when 'marcar_confirmado' then
      perform exigir(c, 'editar');
      update pessoa set situacao = 'confirmado', celular_confirmado_em = now()
       where id = any (ids) and situacao <> 'confirmado';
      get diagnostics n = row_count;
    when 'marcar_pendente' then
      perform exigir(c, 'editar');
      update pessoa set situacao = 'pendente', celular_confirmado_em = null
       where id = any (ids) and situacao <> 'pendente';
      get diagnostics n = row_count;
    when 'mudar_papel' then
      perform exigir(c, 'acesso_total');
      perform exigir(c, 'editar');
      if coalesce(v ->> 'papel', '') not in ('lideranca', 'apoiador', 'coordenacao') then
        perform erro('papel_invalido', 'Escolha o papel na lista: liderança, apoiador ou coordenação.');
      end if;
      update pessoa set papel = v ->> 'papel' where id = any (ids) and papel <> 'candidato' and papel <> v ->> 'papel';
      get diagnostics n = row_count;
    when 'remover' then
      perform exigir(c, 'acesso_total');
      perform exigir(c, 'editar');
      update pessoa set removido_em = now() where id = any (ids) and papel <> 'candidato' and removido_em is null;
      get diagnostics n = row_count;
    when 'nome_exibicao' then
      -- Nome que aparece (D22): 1 pessoa por vez; vazio ou nulo volta ao nome completo.
      perform exigir(c, 'editar');
      perform exigir(c, 'dados');
      if cardinality(ids) <> 1 then
        perform erro('escolha_uma', 'Escolha 1 pessoa para mudar o nome que aparece.');
      end if;
      if not v ? 'nome_exibicao' then
        perform erro('nome_exibicao_invalido', 'Informe o nome que aparece em "nome_exibicao". Vazio volta ao nome completo.');
      end if;
      update pessoa set nome_exibicao = v ->> 'nome_exibicao'
       where id = any (ids) and nome_exibicao is distinct from norm_nome_exibicao(v ->> 'nome_exibicao');
      get diagnostics n = row_count;
    when 'baixar_planilha' then
      select jsonb_agg(l.linha order by x.entrada_em desc) into linhas
        from pessoas_linhas(ids, c.ver_dados, ctx_regiao(c)) l join pessoa x on x.id = l.id;
      n := cardinality(ids);
    else
      perform erro('acao_invalida', 'Ação desconhecida.');
  end case;

  perform auditar(c.membro_id, c.campanha_id, null, 'pessoa_' || p_acao, 'pessoa', null,
                  jsonb_build_object('pessoas', to_jsonb(ids), 'afetadas', n, 'valor', case when p_acao = 'nome_exibicao' then '{}' else v end));
  return jsonb_strip_nulls(jsonb_build_object('acao', p_acao, 'afetadas', n, 'linhas', linhas));
end $function$;

create or replace function multiplica.listas_cadastro()
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
begin
  if not limite('listas_cadastro', 60) then
    return falha_muitas();
  end if;
  return jsonb_build_object(
    'ok', true,
    'paises', (select jsonb_agg(jsonb_build_object('iso2', iso2, 'nome', nome, 'ddi', ddi) order by ordem, nome) from pais),
    'ddds', (select jsonb_agg(jsonb_build_object('ddd', ddd, 'uf', uf) order by ddd) from ddd),
    'ufs', (select jsonb_agg(jsonb_build_object('sigla', sigla, 'nome', nome) order by nome) from uf),
    'redes', (select jsonb_agg(jsonb_build_object('chave', chave, 'nome', nome, 'prefixo', prefixo, 'dica', dica,
                                                  'exemplo', exemplo, 'regra', regra_texto) order by ordem)
                from rede_social where ativa),
    'segmentos', (select jsonb_agg(jsonb_build_object('chave', chave, 'nome', nome) order by ordem) from segmento),
    -- Valores do filtro consentimento da Rede.
    'autorizacoes', jsonb_build_array(jsonb_build_object('chave', 'mensagens', 'nome', 'Autorizou'),
                                      jsonb_build_object('chave', 'sem_mensagens', 'nome', 'Não autorizou')));
end $$;

update multiplica.metrica set rotulo = 'Sem contato',
       descricao = 'Pessoas da rede sem contato registrado. Conta também quem não autorizou mensagens.' where chave = 'sem_contato';
