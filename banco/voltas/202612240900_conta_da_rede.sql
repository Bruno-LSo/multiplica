-- Volta da 31. Devolve a conta com a candidatura dentro, 7 e 14 dias em horas e 1 leitura por número.

CREATE OR REPLACE FUNCTION multiplica.inicio(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ca campanha;
  reg uuid;
  ctx text;
  nums jsonb;
  acoes jsonb := '[]';
  v bigint;
begin
  if c.organizacao_id is not null then
    return jsonb_build_object('contexto', 'organizacao') || organizacao_resumo(p_acesso);
  end if;
  select * into ca from campanha where id = c.campanha_id;
  reg := ctx_regiao(c);
  ctx := case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end;
  nums := numeros(c.campanha_id, c.raiz, reg, c.pessoa_id, ctx);
  if c.perfil_tipo <> 'acesso_total' then
    nums := (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(nums) x where x ->> 'chave' <> 'pedidos_abertos');
  end if;

  -- Próximas ações: até 3, cada uma abre a lista já filtrada.
  -- Primeiro, o pedido do titular com o prazo mais curto (Acesso total).
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'pedidos_abertos';
  if v > 0 then
    acoes := acoes || (select jsonb_build_object(
               'texto', format('Atenda o pedido de exclusão de um titular. Prazo até %s.',
                               to_char(t.prazo_em at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI')),
               'chave', 'pedidos_abertos', 'valor', v, 'pedido', t.id, 'prazo_em', t.prazo_em)
                         from pedido_titular t
                        where t.campanha_id = c.campanha_id and t.atendido_em is null
                        order by t.prazo_em, t.id limit 1);
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'sem_contato';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Chame %s %s sem contato registrado.', v,
                                         case when v = 1 then 'pessoa' else 'pessoas' end), 'chave', 'sem_contato', 'valor', v);
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'pendentes';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Confirme o celular de %s %s.', v,
                                         case when v = 1 then 'pessoa' else 'pessoas' end), 'chave', 'pendentes', 'valor', v);
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'novos_7d';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Dê boas-vindas a %s %s que %s em 7 dias.', v,
                                         case when v = 1 then 'pessoa' else 'pessoas' end,
                                         case when v = 1 then 'entrou' else 'entraram' end), 'chave', 'novos_7d', 'valor', v);
  end if;

  return jsonb_build_object(
    'contexto', 'campanha',
    'perfil', c.perfil_tipo,
    'candidatura', apresentacao(null, c.via_organizacao, c.campanha_id) -> 'candidatura',
    'meu_link', (select slug from link where dono_pessoa = c.pessoa_id and tipo = 'pessoal'),
    'acoes', (select coalesce(jsonb_agg(a), '[]') from (select a from jsonb_array_elements(acoes) a limit 3) t),
    'numeros', nums,
    'meta', case when ctx = 'acesso_total' and c.raiz is null and reg is null then
              jsonb_build_object('pessoas', ca.meta_pessoas,
                                 'valor', (select (x ->> 'valor')::bigint from jsonb_array_elements(nums) x
                                            where x ->> 'chave' = 'rede_total')) end,
    'crescimento', (select coalesce(jsonb_agg(jsonb_build_object('dia', g.dia::date, 'entradas', coalesce(e.n, 0)) order by g.dia), '[]')
                      from generate_series(dia_br(now()) - 29, dia_br(now()), interval '1 day') as g (dia)
                      left join (select (x.entrada_em at time zone 'America/Sao_Paulo')::date as dia, count(*) as n
                                   from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                                  where x.entrada_em >= now() - interval '31 days'
                                  group by 1) e on e.dia = g.dia::date),
    'ultimas', (select coalesce(jsonb_agg(pessoa_json(u, c.ver_dados) order by u.entrada_em desc), '[]')
                  from (select * from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                         order by x.entrada_em desc limit 5) u),
    'fontes', case when ctx = 'acesso_total' then
                (select coalesce(jsonb_agg(jsonb_build_object('pessoa_id', f.fonte_inicial,
                                                              'nome', case when c.ver_dados then nome_mostrar(fp.nome, fp.nome_exibicao) end,
                                                              'novos_14d', f.n,
                                                              'filtro', jsonb_build_object('fonte', f.fonte_inicial, 'chave', 'novos_14d'))
                                           order by f.n desc), '[]')
                   from (select x.fonte_inicial, count(*) as n
                           from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{"chave": "novos_14d"}') x
                          where x.fonte_inicial <> x.id
                          group by 1 order by 2 desc limit 5) f
                   join pessoa fp on fp.id = f.fonte_inicial) end);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.pessoa_abrir(p_acesso uuid, p_pessoa uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  p pessoa;
begin
  perform exigir(c, 'campanha');
  perform exigir_escopo(c, p_pessoa);
  select * into p from pessoa where id = p_pessoa;
  return pessoa_json(p, c.ver_dados) || jsonb_strip_nulls(jsonb_build_object(
    'nome_completo', case when c.ver_dados then p.nome end,
    'nome_exibicao', case when c.ver_dados then p.nome_exibicao end,
    'cpf_informado', case when c.ver_dados then p.cpf_hash is not null end,
    'nascimento', case when c.ver_dados then p.nascimento end,
    'segmento', (select nome from segmento where chave = p.segmento),
    'endereco', case when c.ver_dados and (p.cep is not null or p.logradouro is not null) then jsonb_strip_nulls(jsonb_build_object(
                  'cep', p.cep, 'logradouro', p.logradouro, 'numero', p.numero, 'sem_numero', p.sem_numero,
                  'complemento', p.complemento, 'bairro', p.bairro)) end,
    'titulo', case when c.ver_dados and p.titulo_eleitor is not null then
                jsonb_build_object('numero', p.titulo_eleitor, 'zona', p.zona, 'secao', p.secao) end,
    'canal', (select nome from canal where chave = p.canal),
    'entrou_pelo_link', p.link_slug,
    'meu_link', (select slug from link where dono_pessoa = p.id and tipo = 'pessoal'),
    'fonte_inicial', p.fonte_inicial,
    'trilha', (select jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then nome_mostrar(a.nome, a.nome_exibicao) end,
                                                   'nivel', a.nivel, 'papel', a.papel) order by a.nivel)
                 from pessoa a
                where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                  and (c.raiz is null or a.caminho <@ c.raiz)),
    'redes', case when c.ver_dados then (
               select jsonb_agg(norm_rede(r.rede, r.identificador) order by rs.ordem)
                 from pessoa_rede r join rede_social rs on rs.chave = r.rede where r.pessoa_id = p.id) end,
    'consentimentos', (select jsonb_agg(jsonb_build_object('tipo', k.tipo, 'versao', k.termo_versao, 'aceito_em', k.aceito_em,
                                                           'revogado_em', k.revogado_em) order by k.aceito_em)
                         from consentimento k where k.pessoa_id = p.id),
    'contatos', (select jsonb_agg(jsonb_build_object('tipo', k.tipo, 'resultado', k.resultado, 'quando', k.quando)
                                  order by k.quando desc)
                   from contato_feito k where k.pessoa_id = p.id),
    'rede', metrica_valor(p.campanha_id, p.caminho, ctx_regiao(c), p.id, 'rede_total')));
end $function$;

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
  if p_ids is null or cardinality(p_ids) = 0 then
    perform erro('nada_escolhido', 'Escolha 1 pessoa ou mais.');
  end if;
  if cardinality(p_ids) > 5000 then
    perform erro('escolha_demais', 'Escolha até 5.000 pessoas por vez.');
  end if;
  select array_agg(distinct x.id) into ids
    from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x
   where x.id = any (p_ids);
  if coalesce(cardinality(ids), 0) <> (select count(distinct i) from unnest(p_ids) i) then
    perform erro('fora_do_escopo', 'Uma ou mais pessoas não estão na sua área.');
  end if;

  case p_acao
    when 'registrar_contato' then
      if coalesce(v ->> 'tipo', '') not in ('mensagem', 'ligacao', 'visita', 'evento')
         or coalesce(v ->> 'resultado', '') not in ('respondeu', 'sem_resposta', 'confirmou_apoio', 'numero_errado', 'pediu_para_sair') then
        perform erro('contato_invalido', 'Escolha o tipo e o resultado do contato na lista.');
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
      select jsonb_agg(pessoa_json(x, c.ver_dados) order by x.entrada_em desc) into linhas
        from pessoa x where x.id = any (ids);
      n := cardinality(ids);
    else
      perform erro('acao_invalida', 'Ação desconhecida.');
  end case;

  perform auditar(c.membro_id, c.campanha_id, null, 'pessoa_' || p_acao, 'pessoa', null,
                  jsonb_build_object('pessoas', to_jsonb(ids), 'afetadas', n, 'valor', v));
  return jsonb_strip_nulls(jsonb_build_object('acao', p_acao, 'afetadas', n, 'linhas', linhas));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.pessoas_listar(p_acesso uuid, p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := filtro_validar(p_filtro);
  camp uuid;
  raiz ltree;
  reg uuid;
  eu uuid;
  ver boolean;
  pg integer := greatest(coalesce(p_pagina, 1), 1);
  total bigint;
begin
  if c.organizacao_id is not null then
    -- Organização: todas as pessoas da campanha ligada, sem depender de consentimento.
    -- O perfil "Organização (só números)" não recebe a lista.
    camp := (f ->> 'campanha')::uuid;
    perform exigir_campanha_da_organizacao(c, camp);
    perform exigir(c, 'dados');
    f := f - 'campanha';
    ver := true;
  else
    camp := c.campanha_id;
    raiz := c.raiz;
    reg := ctx_regiao(c);
    eu := c.pessoa_id;
    ver := c.ver_dados;
    f := f - 'campanha';
  end if;
  select count(*) into total from pessoas_filtradas(camp, raiz, reg, eu, f);
  return jsonb_build_object(
    'total', total,
    'pagina', pg,
    'por_pagina', 50,
    'filtro', f,
    'linhas', (select coalesce(jsonb_agg(
                 pessoa_json(x, ver)
                 order by x.entrada_em desc, x.id), '[]')
                 from (select * from pessoas_filtradas(camp, raiz, reg, eu, f) y
                        order by y.entrada_em desc, y.id offset (pg - 1) * 50 limit 50) x));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.rede_abrir(p_acesso uuid, p_pessoa uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  alvo uuid := coalesce(p_pessoa, c.pessoa_id);
  p pessoa;
  reg uuid := ctx_regiao(c);
begin
  perform exigir(c, 'campanha');
  if alvo is null then
    return jsonb_build_object('pessoa', null,
      'diretas', (select coalesce(jsonb_agg(pessoa_json(x, c.ver_dados) || jsonb_build_object(
                    'rede', (n ->> 'rede')::bigint, 'novos_14d', (n ->> 'novos_14d')::bigint) order by x.entrada_em), '[]')
                    from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                    cross join lateral rede_numeros(c.campanha_id, x.caminho, reg, x.id) n
                   where x.nivel = 0));
  end if;
  perform exigir_escopo(c, alvo);
  select * into p from pessoa where id = alvo;
  return jsonb_build_object(
    'pessoa', pessoa_json(p, c.ver_dados),
    'meu_link', (select slug from link where dono_pessoa = p.id and tipo = 'pessoal'),
    'numeros', rede_numeros(c.campanha_id, p.caminho, reg, p.id),
    'diretas', (select coalesce(jsonb_agg(pessoa_json(x, c.ver_dados) || jsonb_build_object(
                  'rede', s.rede, 'novos_14d', s.novos_14d) order by x.entrada_em), '[]')
                  from pessoa x
                  cross join lateral (
                    select count(*) as rede, count(*) filter (where d.entrada_em >= now() - interval '14 days') as novos_14d
                      from pessoa d where d.campanha_id = x.campanha_id and d.caminho <@ x.caminho
                       and d.id <> x.id and d.removido_em is null
                       and (reg is null or d.municipio_cod in (select regiao_municipios(reg)))) s
                 where x.indicado_por = p.id and x.removido_em is null
                   and (reg is null or x.municipio_cod in (select regiao_municipios(reg)))),
    'trilha', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then nome_mostrar(a.nome, a.nome_exibicao) end,
                                                            'nivel', a.nivel) order by a.nivel), '[]')
                 from pessoa a
                where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                  and (c.raiz is null or a.caminho <@ c.raiz)));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.regiao_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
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
end $function$;

CREATE OR REPLACE FUNCTION multiplica.dia_br(p timestamp with time zone)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $function$ select (p at time zone 'America/Sao_Paulo')::date $function$;

CREATE OR REPLACE FUNCTION multiplica.metrica_valor(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid, p_chave text, p_filtro jsonb DEFAULT '{}'::jsonb)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select case
           when p_chave = 'pedidos_abertos' then
             (select count(*) from pedido_titular t where t.campanha_id = p_campanha and t.atendido_em is null)
           else
             (select case when p_chave = 'cidades' then count(distinct municipio_cod) else count(*) end
                from pessoas_filtradas(p_campanha, p_raiz, p_regiao, p_eu,
                                       coalesce(p_filtro, '{}') || jsonb_build_object('chave', p_chave)))
         end
$function$;

CREATE OR REPLACE FUNCTION multiplica.no_escopo(c multiplica.contexto, p_pessoa uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select coalesce(p_pessoa = c.pessoa_id, false)
      or exists (select 1 from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x
                  where x.id = p_pessoa)
$function$;

CREATE OR REPLACE FUNCTION multiplica.numeros(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid, p_contexto text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'chave', m.chave, 'rotulo', m.rotulo, 'medida', m.medida, 'cor', m.cor, 'lista', m.lista,
           'valor', metrica_valor(p_campanha, p_raiz, p_regiao, p_eu, m.chave))
         order by m.ordem), '[]')
    from metrica m
   where p_contexto = any (m.contextos)
     and (m.chave <> 'diretas' or p_eu is not null)
$function$;

CREATE OR REPLACE FUNCTION multiplica.pessoa_json(p multiplica.pessoa, p_ver_dados boolean)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p.id,
    'nome', case when p_ver_dados then nome_mostrar(p.nome, p.nome_exibicao) end,
    'celular', case when p_ver_dados then p.celular_e164 end,
    'email', case when p_ver_dados then p.email end,
    'municipio_cod', p.municipio_cod,
    'municipio', (select nome from municipio where cod_ibge = p.municipio_cod),
    'uf', p.uf,
    'papel', p.papel,
    'situacao', p.situacao,
    'nivel', p.nivel,
    'entrada_em', p.entrada_em,
    'indicado_por', p.indicado_por,
    'indicado_por_nome', case when p_ver_dados then (select nome_mostrar(i.nome, i.nome_exibicao) from pessoa i where i.id = p.indicado_por) end,
    'diretas', (select count(*) from pessoa f where f.indicado_por = p.id and f.removido_em is null)))
$function$;

CREATE OR REPLACE FUNCTION multiplica.pessoas_filtradas(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid, p_filtro jsonb)
 RETURNS SETOF multiplica.pessoa
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select p.*
    from pessoa p
   where p.campanha_id = p_campanha
     and p.removido_em is null
     and (p_raiz is null or (p.caminho <@ p_raiz and p.caminho <> p_raiz))
     and (p_regiao is null or p.municipio_cod in (select regiao_municipios(p_regiao)))
     and (p_filtro ->> 'regiao' is null or p.municipio_cod in (select regiao_municipios((p_filtro ->> 'regiao')::uuid)))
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
              and p.caminho <@ (select s.caminho from pessoa s
                                 where s.id = (p_filtro ->> 'sub_rede_de')::uuid and s.campanha_id = p_campanha)))
     and (p_filtro ->> 'rede' is null or exists (
            select 1 from pessoa_rede r where r.pessoa_id = p.id and r.rede = p_filtro ->> 'rede'))
     and (coalesce(p_filtro ->> 'texto', '') = '' or p.nome_busca like '%' || like_seguro(sem_acento(p_filtro ->> 'texto')) || '%'
          or (length(digitos(p_filtro ->> 'texto')) >= 4 and p.celular_e164 like '%' || digitos(p_filtro ->> 'texto') || '%'))
     and (p_filtro ->> 'consentimento' is null or exists (
            select 1 from consentimento k where k.pessoa_id = p.id and k.tipo = p_filtro ->> 'consentimento'
               and k.revogado_em is null))
     and case coalesce(p_filtro ->> 'chave', 'rede_total')
           when 'rede_total' then true
           when 'cidades' then true
           when 'diretas' then p.indicado_por = p_eu
           when 'confirmados' then p.situacao = 'confirmado'
           when 'pendentes' then p.situacao = 'pendente'
           when 'novos_7d' then p.entrada_em >= now() - interval '7 days'
           when 'novos_14d' then p.entrada_em >= now() - interval '14 days'
           -- Subconsultas sem correlação: o banco calcula o conjunto 1 vez e confere cada pessoa nele.
           when 'liderancas' then p.papel <> 'candidato' and (p.papel = 'lideranca' or p.id in (
             select f.indicado_por from pessoa f
              where f.campanha_id = p_campanha and f.removido_em is null and f.indicado_por is not null
              group by f.indicado_por having count(*) >= 3))
           -- Ativa: está no caminho, acima, de alguém que entrou em 14 dias.
           when 'liderancas_ativas' then p.papel <> 'candidato' and (p.papel = 'lideranca' or p.id in (
             select f.indicado_por from pessoa f
              where f.campanha_id = p_campanha and f.removido_em is null and f.indicado_por is not null
              group by f.indicado_por having count(*) >= 3))
             and p.seq in (
               select a::bigint
                 from pessoa d
                 cross join lateral unnest(string_to_array(
                   case when nlevel(d.caminho) > 1 then ltree2text(subpath(d.caminho, 0, nlevel(d.caminho) - 1)) end, '.')) a
                where d.campanha_id = p_campanha and d.removido_em is null
                  and d.entrada_em >= now() - interval '14 days')
           when 'sem_contato' then not exists (select 1 from contato_feito k where k.pessoa_id = p.id)
           else false
         end
$function$;

CREATE OR REPLACE FUNCTION multiplica.rede_numeros(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select jsonb_build_object(
           'rede', count(*),
           'diretas', count(*) filter (where x.indicado_por = p_eu),
           'novos_7d', count(*) filter (where x.entrada_em >= now() - interval '7 days'),
           'novos_14d', count(*) filter (where x.entrada_em >= now() - interval '14 days'),
           'cidades', count(distinct x.municipio_cod))
    from pessoas_filtradas(p_campanha, p_raiz, p_regiao, p_eu, '{}') x
$function$;

drop function multiplica.pessoa_no_grupo(text,text,timestamp with time zone,uuid,uuid,timestamp with time zone);
drop function multiplica.desde_dias(integer);
drop function multiplica.escopo_pessoas(uuid,extensions.ltree,uuid);
drop function multiplica.lideranca_por_indicacao(uuid);
drop function multiplica.com_contato(uuid);
drop function multiplica.conta_pessoas(uuid,extensions.ltree,uuid,uuid,jsonb);
drop function multiplica.acima_de_entrada_14d(uuid);
drop function multiplica.pessoas_linhas(uuid[],boolean,uuid);
drop function multiplica.pedidos_do_acesso(multiplica.contexto);
drop function multiplica.numeros_do_acesso(multiplica.contexto);
drop function multiplica.slug_da_pessoa(multiplica.contexto,uuid);
drop function multiplica.slug_de_entrada(multiplica.contexto,text);

update multiplica.metrica set descricao = 'Pessoas ativas na rede. Na liderança, a sub-rede abaixo dela.' where chave = 'rede_total';
update multiplica.metrica set descricao = 'Pessoas que entraram nos últimos 7 dias.' where chave = 'novos_7d';
update multiplica.metrica set descricao = 'Pessoas que entraram nos últimos 14 dias.' where chave = 'novos_14d';
update multiplica.metrica set descricao = 'Lideranças com 1 entrada ou mais na sub-rede nos últimos 14 dias.' where chave = 'liderancas_ativas';
