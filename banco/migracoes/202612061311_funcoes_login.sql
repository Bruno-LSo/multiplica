-- Multiplica 12: funções com login. Cada uma confere membro e perfil (acesso_contexto) antes de responder.
-- p_acesso é o id da linha em membro (vem de meus_acessos). Erro: exceção com código estável na mensagem
-- e o texto em português no detail (o PostgREST devolve em "message" e "details").
-- Liderança só enxerga a própria sub-rede. Organização só vê números; dado pessoal só com consentimento "organizacao".

-- ---------- apoio ----------

-- Região do perfil preso a região (ou nula).
create or replace function multiplica.ctx_regiao(c multiplica.contexto)
returns uuid language sql immutable
set search_path = multiplica, pg_temp
as $$ select case when c.preso_regiao then c.regiao_id end $$;

-- Linha de pessoa para lista e planilha. Sem ver_dados, sai sem nome, celular e e-mail.
create or replace function multiplica.pessoa_json(p multiplica.pessoa, p_ver_dados boolean)
returns jsonb language sql stable
set search_path = multiplica, pg_temp
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p.id,
    'nome', case when p_ver_dados then p.nome end,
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
    'indicado_por_nome', case when p_ver_dados then (select i.nome from pessoa i where i.id = p.indicado_por) end,
    'diretas', (select count(*) from pessoa f where f.indicado_por = p.id and f.removido_em is null)))
$$;

-- A pessoa está no escopo do login? A própria pessoa do login também vale.
create or replace function multiplica.no_escopo(c multiplica.contexto, p_pessoa uuid)
returns boolean language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select p_pessoa = c.pessoa_id
      or exists (select 1 from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x
                  where x.id = p_pessoa)
$$;

create or replace function multiplica.exigir_escopo(c multiplica.contexto, p_pessoa uuid)
returns void language plpgsql stable
set search_path = multiplica, pg_temp
as $$
begin
  if p_pessoa is null or not no_escopo(c, p_pessoa) then
    perform erro('fora_do_escopo', 'Esta pessoa não está na sua área.');
  end if;
end $$;

-- Campanha ligada à organização do login (para os números da organização).
create or replace function multiplica.exigir_campanha_da_organizacao(c multiplica.contexto, p_campanha uuid)
returns void language plpgsql stable
set search_path = multiplica, pg_temp
as $$
begin
  if p_campanha is null or not exists (
    select 1 from organizacao_campanha where organizacao_id = c.organizacao_id and campanha_id = p_campanha
       and situacao = 'ativa') then
    perform erro('fora_do_escopo', 'Esta candidatura não está na sua organização.');
  end if;
end $$;

-- Soma dos pagamentos nunca passa do combinado.
create or replace function multiplica.pagamento_limite()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
declare
  g gasto;
  pago numeric;
begin
  select * into g from gasto where id = new.gasto_id for update;
  select coalesce(sum(valor), 0) into pago from pagamento where gasto_id = new.gasto_id and id <> new.id;
  if pago + new.valor > g.valor_combinado then
    perform erro('pagamento_acima_do_combinado',
                 format('A soma dos pagamentos passaria do valor combinado. Falta pagar R$ %s.',
                        to_char(g.valor_combinado - pago, 'FM999G999G990D00')));
  end if;
  return new;
end $$;

create trigger pagamento_limite before insert or update on multiplica.pagamento
  for each row execute function multiplica.pagamento_limite();

-- ---------- meus_acessos ----------
create or replace function multiplica.meus_acessos()
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := auth.uid();
begin
  if u is null then
    perform erro('sem_login', 'Entre com o seu login para ver esta área.');
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'acesso', m.id,
             'tipo', case when m.campanha_id is not null then 'campanha' else 'organizacao' end,
             'campanha_id', m.campanha_id,
             'organizacao_id', m.organizacao_id,
             'nome', coalesce(ca.nome_urna, o.nome),
             'cargo', (select nome from cargo where chave = ca.cargo),
             'perfil', pf.nome,
             'perfil_tipo', pf.tipo,
             'destinos', to_jsonb(pf.destinos))
           order by coalesce(ca.nome_urna, o.nome))
      from membro m
      join perfil pf on pf.id = m.perfil_id
      left join campanha ca on ca.id = m.campanha_id
      left join organizacao o on o.id = m.organizacao_id
     where m.usuario = u and m.ativo
       and (ca.id is null or ca.situacao <> 'encerrada')
       and (o.id is null or o.ativo)), '[]'::jsonb);
end $$;

-- ---------- organizacao_resumo ----------
-- Uma linha por campanha ligada, com os mesmos números de inicio. Nunca nomes de apoiadores.
create or replace function multiplica.organizacao_resumo(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'organizacao');
  return jsonb_build_object(
    'organizacao', apresentacao(null, c.organizacao_id, null),
    'candidaturas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'campanha_id', oc.campanha_id,
               'desde', oc.desde,
               'apresentacao', apresentacao(null, c.organizacao_id, oc.campanha_id) -> 'candidatura',
               'numeros', numeros(oc.campanha_id, null, null, null, 'organizacao'))
             order by ca.nome_urna)
        from organizacao_campanha oc join campanha ca on ca.id = oc.campanha_id
       where oc.organizacao_id = c.organizacao_id and oc.situacao = 'ativa'), '[]'::jsonb));
end $$;

-- ---------- inicio ----------
create or replace function multiplica.inicio(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
    'candidatura', apresentacao(null, null, c.campanha_id) -> 'candidatura',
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
                                                              'nome', case when c.ver_dados then fp.nome end,
                                                              'novos_14d', f.n,
                                                              'filtro', jsonb_build_object('fonte', f.fonte_inicial, 'chave', 'novos_14d'))
                                           order by f.n desc), '[]')
                   from (select x.fonte_inicial, count(*) as n
                           from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{"chave": "novos_14d"}') x
                          where x.fonte_inicial <> x.id
                          group by 1 order by 2 desc limit 5) f
                   join pessoa fp on fp.id = f.fonte_inicial) end);
end $$;

-- ---------- pessoas_listar ----------
-- 50 por página. O total com o filtro de uma chave é igual ao número da chave.
create or replace function multiplica.pessoas_listar(p_acesso uuid, p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
    -- Organização: só pessoas com consentimento "organizacao" vigente, de campanha ligada.
    camp := (f ->> 'campanha')::uuid;
    perform exigir_campanha_da_organizacao(c, camp);
    f := (f - 'campanha') || jsonb_build_object('consentimento', 'organizacao');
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
                 case when c.organizacao_id is null then pessoa_json(x, ver)
                      else jsonb_build_object('id', x.id, 'nome', x.nome, 'celular', x.celular_e164,
                                              'municipio', (select nome from municipio where cod_ibge = x.municipio_cod),
                                              'uf', x.uf) end
                 order by x.entrada_em desc, x.id), '[]')
                 from (select * from pessoas_filtradas(camp, raiz, reg, eu, f) y
                        order by y.entrada_em desc, y.id offset (pg - 1) * 50 limit 50) x));
end $$;

-- ---------- pessoa_abrir ----------
create or replace function multiplica.pessoa_abrir(p_acesso uuid, p_pessoa uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  p pessoa;
begin
  perform exigir(c, 'campanha');
  perform exigir_escopo(c, p_pessoa);
  select * into p from pessoa where id = p_pessoa;
  return pessoa_json(p, c.ver_dados) || jsonb_strip_nulls(jsonb_build_object(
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
    'trilha', (select jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then a.nome end,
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
end $$;

-- ---------- pessoa_acao ----------
-- Ação em volume: registrar_contato, marcar_confirmado, marcar_pendente, mudar_papel, remover, baixar_planilha.
create or replace function multiplica.pessoa_acao(p_acesso uuid, p_ids uuid[], p_acao text, p_valor jsonb default '{}')
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
end $$;

-- ---------- pedido do titular ----------

-- Anonimiza a pessoa a pedido do titular. O nó fica na rede para não quebrar o caminho de quem veio abaixo.
-- Nome vira "Pessoa removida"; saem celular, e-mail, CPF cifrado e hash, nascimento, endereço, título, zona,
-- seção e as redes. Os links da pessoa são desativados e o slug, que sai do nome, troca por um código.
-- As autorizações vigentes são revogadas. removido_em tira a pessoa de toda lista e de todo número.
create or replace function multiplica.pessoa_anonimizar(p_pessoa uuid)
returns void language plpgsql volatile
set search_path = multiplica, extensions, pg_temp
as $$
declare
  k record;
begin
  for k in select slug from link where dono_pessoa = p_pessoa loop
    update link set ativo = false,
                    slug = 'removida-' || encode(extensions.gen_random_bytes(8), 'hex')
     where slug = k.slug;
  end loop;
  delete from pessoa_rede where pessoa_id = p_pessoa;
  update consentimento set revogado_em = now() where pessoa_id = p_pessoa and revogado_em is null;
  update pessoa
     set nome = 'Pessoa removida', celular_e164 = null, email = null, cpf_cifrado = null, cpf_hash = null,
         nascimento = null, cep = null, logradouro = null, numero = null, sem_numero = false, complemento = null,
         bairro = null, titulo_eleitor = null, zona = null, secao = null,
         removido_em = coalesce(removido_em, now())
   where id = p_pessoa;
end $$;

-- Pedidos do titular sem atendimento, do prazo mais curto ao mais longo. Acesso total da campanha.
create or replace function multiplica.titular_listar(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  linhas jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'pedido', t.id, 'tipo', t.tipo, 'pessoa_id', t.pessoa_id,
           'nome', case when c.ver_dados then p.nome end,
           'pedido_em', t.pedido_em, 'prazo_em', t.prazo_em, 'vencido', t.prazo_em < now()))
         order by t.prazo_em, t.id), '[]')
    into linhas
    from pedido_titular t join pessoa p on p.id = t.pessoa_id
   where t.campanha_id = c.campanha_id and t.atendido_em is null;
  perform auditar(c.membro_id, c.campanha_id, null, 'titular_listar', 'pedido_titular', null,
                  jsonb_build_object('linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('total', jsonb_array_length(linhas), 'linhas', linhas);
end $$;

-- Atende um pedido aberto. excluir anonimiza a pessoa. Acesso total com edição.
create or replace function multiplica.titular_atender(p_acesso uuid, p_pedido uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  t pedido_titular;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into t from pedido_titular where id = p_pedido and campanha_id = c.campanha_id for update;
  if t.id is null then
    perform erro('pedido_nao_existe', 'Este pedido não existe nesta campanha.');
  end if;
  if t.atendido_em is not null then
    perform erro('pedido_ja_atendido', 'Este pedido já foi atendido.');
  end if;
  if t.tipo = 'excluir' then
    perform pessoa_anonimizar(t.pessoa_id);
  end if;
  update pedido_titular set atendido_em = now(), atendido_por = c.membro_id where id = t.id;
  perform auditar(c.membro_id, c.campanha_id, null, 'titular_atender', 'pedido_titular', t.id::text,
                  jsonb_build_object('tipo', t.tipo, 'pessoa', t.pessoa_id));
  return jsonb_build_object('pedido', t.id, 'tipo', t.tipo, 'atendido_em', now());
end $$;

-- ---------- pessoa_trocar_indicador ----------
-- Só a coordenação (Acesso total com edição). Recalcula caminho, nível e fonte inicial da sub-rede e grava o histórico.
create or replace function multiplica.pessoa_trocar_indicador(p_acesso uuid, p_pessoa uuid, p_novo uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  antes uuid;
  n integer;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  perform exigir_escopo(c, p_pessoa);
  perform exigir_escopo(c, p_novo);
  select indicado_por into antes from pessoa where id = p_pessoa;
  n := rede_mover(p_pessoa, p_novo);
  perform auditar(c.membro_id, c.campanha_id, null, 'pessoa_trocar_indicador', 'pessoa', p_pessoa::text,
                  jsonb_build_object('de', antes, 'para', p_novo, 'afetadas', n));
  return jsonb_build_object('pessoa', p_pessoa, 'indicado_por', p_novo, 'afetadas', n);
end $$;

-- ---------- rede_abrir ----------
-- Diretas, números da sub-rede e trilha. Sem pessoa: a do login; no Acesso total sem pessoa, as raízes.
create or replace function multiplica.rede_abrir(p_acesso uuid, p_pessoa uuid default null)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
                    'rede', metrica_valor(c.campanha_id, x.caminho, reg, x.id, 'rede_total')) order by x.entrada_em), '[]')
                    from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x where x.nivel = 0));
  end if;
  perform exigir_escopo(c, alvo);
  select * into p from pessoa where id = alvo;
  return jsonb_build_object(
    'pessoa', pessoa_json(p, c.ver_dados),
    'meu_link', (select slug from link where dono_pessoa = p.id and tipo = 'pessoal'),
    'numeros', jsonb_build_object(
      'rede', metrica_valor(c.campanha_id, p.caminho, reg, p.id, 'rede_total'),
      'diretas', metrica_valor(c.campanha_id, p.caminho, reg, p.id, 'diretas'),
      'novos_7d', metrica_valor(c.campanha_id, p.caminho, reg, p.id, 'novos_7d'),
      'cidades', metrica_valor(c.campanha_id, p.caminho, reg, p.id, 'cidades')),
    'diretas', (select coalesce(jsonb_agg(pessoa_json(x, c.ver_dados) || jsonb_build_object(
                  'rede', (select count(*) from pessoa d where d.campanha_id = x.campanha_id and d.caminho <@ x.caminho
                             and d.id <> x.id and d.removido_em is null)) order by x.entrada_em), '[]')
                  from pessoa x
                 where x.indicado_por = p.id and x.removido_em is null
                   and (reg is null or x.municipio_cod in (select regiao_municipios(reg)))),
    'trilha', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then a.nome end,
                                                            'nivel', a.nivel) order by a.nivel), '[]')
                 from pessoa a
                where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                  and (c.raiz is null or a.caminho <@ c.raiz)));
end $$;

-- ---------- mapa_dados ----------
-- Valor por município, pela mesma conta dos números. Organização informa a campanha.
create or replace function multiplica.mapa_dados(p_acesso uuid, p_indicador text default 'rede_total', p_campanha uuid default null)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
end $$;

-- ---------- regiões ----------
create or replace function multiplica.regiao_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'nome', r.nome, 'nivel', r.nivel, 'pai', r.pai, 'cor', r.cor,
             'municipios', (select coalesce(jsonb_agg(jsonb_build_object('cod', rm.municipio_cod, 'excecao', rm.excecao)), '[]')
                              from regiao_municipio rm where rm.regiao_id = r.id),
             'pessoas', metrica_valor(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, 'rede_total',
                                      jsonb_build_object('regiao', r.id)))
           order by r.nivel, r.nome)
      from regiao r where r.campanha_id = c.campanha_id), '[]'::jsonb);
end $$;

create or replace function multiplica.regiao_criar(p_acesso uuid, p_nome text, p_nivel integer, p_pai uuid default null,
                                                   p_cor text default null)
returns uuid language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if p_pai is not null and not exists (select 1 from regiao where id = p_pai and campanha_id = c.campanha_id
                                                              and nivel = p_nivel - 1) then
    perform erro('regiao_pai_invalida', 'A região de cima não existe ou não fica no nível anterior.');
  end if;
  insert into regiao (campanha_id, nome, nivel, pai, cor)
  values (c.campanha_id, btrim(p_nome), p_nivel, p_pai, lower(p_cor)) returning id into novo;
  perform auditar(c.membro_id, c.campanha_id, null, 'regiao_criar', 'regiao', novo::text, jsonb_build_object('nome', p_nome));
  return novo;
end $$;

create or replace function multiplica.regiao_mudar(p_acesso uuid, p_regiao uuid, p_dados jsonb)
returns void language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if not exists (select 1 from regiao where id = p_regiao and campanha_id = c.campanha_id) then
    perform erro('fora_do_escopo', 'Esta região não é da campanha.');
  end if;
  update regiao set nome = coalesce(btrim(p_dados ->> 'nome'), nome), cor = coalesce(lower(p_dados ->> 'cor'), cor)
   where id = p_regiao;
  perform auditar(c.membro_id, c.campanha_id, null, 'regiao_mudar', 'regiao', p_regiao::text, p_dados);
end $$;

create or replace function multiplica.regiao_municipio_incluir(p_acesso uuid, p_regiao uuid, p_municipios text[],
                                                               p_excecao boolean default false)
returns integer language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
end $$;

create or replace function multiplica.regiao_municipio_tirar(p_acesso uuid, p_regiao uuid, p_municipios text[])
returns integer language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  n integer;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if not exists (select 1 from regiao where id = p_regiao and campanha_id = c.campanha_id) then
    perform erro('fora_do_escopo', 'Esta região não é da campanha.');
  end if;
  delete from regiao_municipio where regiao_id = p_regiao and municipio_cod = any (p_municipios);
  get diagnostics n = row_count;
  perform auditar(c.membro_id, c.campanha_id, null, 'regiao_municipio_tirar', 'regiao', p_regiao::text,
                  jsonb_build_object('municipios', to_jsonb(p_municipios)));
  return n;
end $$;

-- ---------- links ----------
create or replace function multiplica.link_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  if c.organizacao_id is not null then
    return coalesce((select jsonb_agg(jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo,
                                                         'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug)))
                       from link l where l.organizacao_id = c.organizacao_id and l.tipo = 'candidatura'), '[]'::jsonb);
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo, 'validade', l.validade,
             'dono', l.dono_pessoa, 'dono_nome', case when c.ver_dados then (select nome from pessoa where id = l.dono_pessoa) end,
             'perfil', (select nome from perfil where id = l.perfil_id),
             'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug),
             'cadastros', (select coalesce(sum(cadastros), 0) from link_dia d where d.slug = l.slug),
             'dias', (select coalesce(jsonb_agg(jsonb_build_object('dia', d.dia, 'visitas', d.visitas, 'cadastros', d.cadastros)
                                                order by d.dia), '[]')
                        from link_dia d where d.slug = l.slug and d.dia >= dia_br(now()) - 29))
           order by l.tipo, l.criado_em)
      from link l
     where l.campanha_id = c.campanha_id
       and ((c.perfil_tipo = 'acesso_total' and l.tipo <> 'pessoal') or l.dono_pessoa = c.pessoa_id)), '[]'::jsonb);
end $$;

-- Slug livre? Devolve o slug normalizado, o motivo e uma sugestão.
create or replace function multiplica.slug_livre(p_slug text)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  v text;
  cod text;
  msg text;
begin
  if auth.uid() is null then
    perform erro('sem_login', 'Entre com o seu login para ver esta área.');
  end if;
  begin
    v := norm_slug(p_slug);
  exception when sqlstate 'P0001' then
    get stacked diagnostics cod = message_text, msg = pg_exception_detail;
    return jsonb_build_object('livre', false, 'motivo', cod, 'mensagem', msg,
                              'sugestao', case when cod = 'slug_invalido' then slug_disponivel(slug_de_nome(p_slug)) end);
  end;
  if exists (select 1 from link where slug = v) then
    return jsonb_build_object('livre', false, 'slug', v, 'motivo', 'slug_em_uso',
                              'mensagem', 'Este endereço já está em uso. Escolha outro.', 'sugestao', slug_disponivel(v));
  end if;
  return jsonb_build_object('livre', true, 'slug', v);
end $$;

create or replace function multiplica.link_criar(p_acesso uuid, p_slug text, p_tipo text, p_rotulo text default null,
                                                 p_dono uuid default null, p_perfil uuid default null,
                                                 p_validade timestamptz default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  if c.organizacao_id is not null then
    perform erro('sem_permissao', 'A organização usa o próprio convite de candidatura.');
  end if;
  if p_tipo not in ('nomeado', 'equipe') then
    perform erro('tipo_de_link_invalido', 'Escolha o tipo de link: nomeado ou de equipe.');
  end if;
  if c.perfil_tipo <> 'acesso_total' then
    -- Liderança cria só link nomeado com ela mesma como dona.
    if p_tipo <> 'nomeado' or coalesce(p_dono, c.pessoa_id) is distinct from c.pessoa_id then
      perform erro('sem_permissao', 'Seu perfil cria só link nomeado em seu nome.');
    end if;
    p_dono := c.pessoa_id;
  else
    perform exigir(c, 'editar');
    if p_dono is not null then
      perform exigir_escopo(c, p_dono);
    end if;
  end if;
  begin
    insert into link (slug, campanha_id, dono_pessoa, tipo, rotulo, perfil_id, validade, criado_por)
    values (p_slug, c.campanha_id, p_dono, p_tipo, nullif(btrim(p_rotulo), ''), p_perfil, p_validade, c.membro_id)
    returning * into l;
  exception when unique_violation then
    perform erro('slug_em_uso', 'Este endereço já está em uso. Escolha outro.');
  end;
  perform auditar(c.membro_id, c.campanha_id, null, 'link_criar', 'link', l.slug, jsonb_build_object('tipo', p_tipo));
  return jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo);
end $$;

create or replace function multiplica.link_desativar(p_acesso uuid, p_slug text)
returns void language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  select * into l from link where slug = lower(btrim(p_slug));
  if l.slug is null
     or (c.campanha_id is not null and (l.campanha_id is distinct from c.campanha_id
         or (c.perfil_tipo <> 'acesso_total' and l.dono_pessoa is distinct from c.pessoa_id)))
     or (c.organizacao_id is not null and (l.organizacao_id is distinct from c.organizacao_id or c.perfil_tipo <> 'acesso_total')) then
    perform erro('fora_do_escopo', 'Este link não está na sua área.');
  end if;
  update link set ativo = false where slug = l.slug;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'link_desativar', 'link', l.slug);
end $$;

-- ---------- equipe e perfis ----------
create or replace function multiplica.equipe_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'acesso_total');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', m.id, 'email', u.email, 'perfil_id', m.perfil_id, 'perfil', pf.nome, 'regiao_id', m.regiao_id,
             'pessoa_id', m.pessoa_id, 'pessoa', (select nome from pessoa where id = m.pessoa_id),
             'ativo', m.ativo, 'criado_em', m.criado_em)
           order by m.criado_em)
      from membro m join perfil pf on pf.id = m.perfil_id left join auth.users u on u.id = m.usuario
     where m.campanha_id is not distinct from c.campanha_id and m.organizacao_id is not distinct from c.organizacao_id), '[]'::jsonb);
end $$;

create or replace function multiplica.equipe_incluir(p_acesso uuid, p_email text, p_perfil uuid,
                                                     p_pessoa uuid default null, p_regiao uuid default null)
returns uuid language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  u uuid;
  novo uuid;
begin
  perform exigir(c, 'acesso_total');
  if c.campanha_id is not null then
    perform exigir(c, 'editar');
  end if;
  select id into u from auth.users where lower(email) = lower(btrim(p_email));
  if u is null then
    perform erro('usuario_sem_conta', 'Esta pessoa ainda não criou o login. Peça que ela crie a conta com este e-mail e tente de novo.');
  end if;
  begin
    insert into membro (usuario, campanha_id, organizacao_id, perfil_id, regiao_id, pessoa_id, criado_por)
    values (u, c.campanha_id, c.organizacao_id, p_perfil, p_regiao, p_pessoa, c.membro_id) returning id into novo;
  exception when unique_violation then
    perform erro('ja_na_equipe', 'Este login já está na equipe.');
  end;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'equipe_incluir', 'membro', novo::text,
                  jsonb_build_object('perfil', p_perfil));
  return novo;
end $$;

create or replace function multiplica.equipe_mudar(p_acesso uuid, p_membro uuid, p_dados jsonb)
returns void language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'acesso_total');
  if c.campanha_id is not null then
    perform exigir(c, 'editar');
  end if;
  if p_membro = c.membro_id then
    perform erro('nao_pode_a_si', 'Você não muda o próprio acesso. Peça a outra pessoa com Acesso total.');
  end if;
  if not exists (select 1 from membro where id = p_membro and campanha_id is not distinct from c.campanha_id
                                         and organizacao_id is not distinct from c.organizacao_id) then
    perform erro('fora_do_escopo', 'Este acesso não é da sua equipe.');
  end if;
  update membro set
    perfil_id = coalesce((p_dados ->> 'perfil')::uuid, perfil_id),
    regiao_id = case when p_dados ? 'regiao' then (p_dados ->> 'regiao')::uuid else regiao_id end,
    pessoa_id = case when p_dados ? 'pessoa' then (p_dados ->> 'pessoa')::uuid else pessoa_id end,
    ativo = coalesce((p_dados ->> 'ativo')::boolean, ativo)
  where id = p_membro;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'equipe_mudar', 'membro', p_membro::text, p_dados);
end $$;

create or replace function multiplica.perfil_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'acesso_total');
  return coalesce((
    select jsonb_agg(to_jsonb(pf) - 'campanha_id' - 'organizacao_id' order by pf.fixo desc, pf.nome)
      from perfil pf
     where pf.campanha_id is not distinct from c.campanha_id and pf.organizacao_id is not distinct from c.organizacao_id), '[]'::jsonb);
end $$;

create or replace function multiplica.perfil_criar(p_acesso uuid, p_dados jsonb)
returns uuid language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  insert into perfil (campanha_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro, so_propria_rede, preso_a_regiao)
  values (c.campanha_id, btrim(p_dados ->> 'nome'), 'personalizado',
          coalesce(array(select jsonb_array_elements_text(p_dados -> 'destinos')), '{}'),
          coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, false), coalesce((p_dados ->> 'editar')::boolean, false),
          coalesce((p_dados ->> 'financeiro')::boolean, false), coalesce((p_dados ->> 'so_propria_rede')::boolean, false),
          coalesce((p_dados ->> 'preso_a_regiao')::boolean, false))
  returning id into novo;
  perform auditar(c.membro_id, c.campanha_id, null, 'perfil_criar', 'perfil', novo::text, p_dados);
  return novo;
end $$;

create or replace function multiplica.perfil_mudar(p_acesso uuid, p_perfil uuid, p_dados jsonb)
returns void language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  pf perfil;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into pf from perfil where id = p_perfil and campanha_id = c.campanha_id;
  if pf.id is null then
    perform erro('fora_do_escopo', 'Este perfil não é da campanha.');
  end if;
  if pf.fixo then
    perform erro('perfil_fixo', 'Os perfis fixos não mudam. Crie um perfil novo.');
  end if;
  update perfil set
    nome = coalesce(btrim(p_dados ->> 'nome'), nome),
    destinos = coalesce(case when p_dados ? 'destinos' then array(select jsonb_array_elements_text(p_dados -> 'destinos')) end, destinos),
    ver_dados_pessoais = coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, ver_dados_pessoais),
    editar = coalesce((p_dados ->> 'editar')::boolean, editar),
    financeiro = coalesce((p_dados ->> 'financeiro')::boolean, financeiro),
    so_propria_rede = coalesce((p_dados ->> 'so_propria_rede')::boolean, so_propria_rede),
    preso_a_regiao = coalesce((p_dados ->> 'preso_a_regiao')::boolean, preso_a_regiao)
  where id = p_perfil;
  perform auditar(c.membro_id, c.campanha_id, null, 'perfil_mudar', 'perfil', p_perfil::text, p_dados);
end $$;

-- ---------- gastos ----------
create or replace function multiplica.gasto_listar(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', g.id, 'tipo_gasto', g.tipo_gasto, 'tipo_nome', t.nome,
             'pessoa_id', g.pessoa_id, 'pessoa', (select nome from pessoa where id = g.pessoa_id),
             'valor_combinado', g.valor_combinado,
             'pago', (select coalesce(sum(valor), 0) from pagamento where gasto_id = g.id),
             'contrato_arquivo', g.contrato_arquivo, 'lancado_spce', g.lancado_spce,
             'registrado_por', g.registrado_por, 'aprovado_por', g.aprovado_por, 'aprovado_em', g.aprovado_em,
             'criado_em', g.criado_em,
             'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('id', pg.id, 'data', pg.data, 'valor', pg.valor,
                                                                        'forma', pg.forma, 'comprovante_arquivo', pg.comprovante_arquivo)
                                                     order by pg.data), '[]')
                              from pagamento pg where pg.gasto_id = g.id))
           order by g.criado_em desc)
      from gasto g join tipo_gasto t on t.chave = g.tipo_gasto
     where g.campanha_id = c.campanha_id), '[]'::jsonb);
end $$;

create or replace function multiplica.gasto_incluir(p_acesso uuid, p_dados jsonb)
returns uuid language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
  pes uuid := (p_dados ->> 'pessoa')::uuid;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  if pes is not null then
    perform exigir_escopo(c, pes);
  end if;
  if not exists (select 1 from tipo_gasto where chave = p_dados ->> 'tipo_gasto') then
    perform erro('tipo_gasto_invalido', 'Escolha o tipo de gasto na lista.');
  end if;
  insert into gasto (campanha_id, pessoa_id, tipo_gasto, valor_combinado, contrato_arquivo, lancado_spce, registrado_por)
  values (c.campanha_id, pes, p_dados ->> 'tipo_gasto', (p_dados ->> 'valor_combinado')::numeric,
          nullif(btrim(p_dados ->> 'contrato_arquivo'), ''), coalesce((p_dados ->> 'lancado_spce')::boolean, false), c.membro_id)
  returning id into novo;
  perform auditar(c.membro_id, c.campanha_id, null, 'gasto_incluir', 'gasto', novo::text, p_dados);
  return novo;
end $$;

create or replace function multiplica.pagamento_incluir(p_acesso uuid, p_gasto uuid, p_dados jsonb)
returns uuid language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  if not exists (select 1 from gasto where id = p_gasto and campanha_id = c.campanha_id) then
    perform erro('fora_do_escopo', 'Este gasto não é da campanha.');
  end if;
  if coalesce(p_dados ->> 'forma', '') not in ('pix', 'transferencia', 'boleto', 'cheque', 'especie') then
    perform erro('forma_invalida', 'Escolha a forma de pagamento na lista.');
  end if;
  insert into pagamento (gasto_id, data, valor, forma, comprovante_arquivo, registrado_por)
  values (p_gasto, coalesce((p_dados ->> 'data')::date, dia_br(now())), (p_dados ->> 'valor')::numeric, p_dados ->> 'forma',
          nullif(btrim(p_dados ->> 'comprovante_arquivo'), ''), c.membro_id)
  returning id into novo;
  perform auditar(c.membro_id, c.campanha_id, null, 'pagamento_incluir', 'gasto', p_gasto::text, p_dados);
  return novo;
end $$;

-- Quem registra não aprova, conferido pelo id do membro.
create or replace function multiplica.gasto_aprovar(p_acesso uuid, p_gasto uuid)
returns void language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  g gasto;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  select * into g from gasto where id = p_gasto and campanha_id = c.campanha_id for update;
  if g.id is null then
    perform erro('fora_do_escopo', 'Este gasto não é da campanha.');
  end if;
  if g.registrado_por = c.membro_id then
    perform erro('quem_registra_nao_aprova', 'Quem registrou o gasto não aprova. Peça a outra pessoa da equipe.');
  end if;
  if g.aprovado_por is not null then
    perform erro('gasto_ja_aprovado', 'Este gasto já foi aprovado.');
  end if;
  update gasto set aprovado_por = c.membro_id, aprovado_em = now() where id = p_gasto;
  perform auditar(c.membro_id, c.campanha_id, null, 'gasto_aprovar', 'gasto', p_gasto::text);
end $$;

-- ---------- organização ----------
-- A campanha entra numa organização pelo convite de candidatura dela (slug).
create or replace function multiplica.organizacao_campanha_incluir(p_acesso uuid, p_slug_organizacao text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into l from link where slug = lower(btrim(p_slug_organizacao)) and tipo = 'candidatura' and ativo;
  if l.slug is null then
    perform erro('slug_nao_existe', 'Este convite de organização não existe ou foi desativado.');
  end if;
  insert into organizacao_campanha (organizacao_id, campanha_id) values (l.organizacao_id, c.campanha_id)
  on conflict (organizacao_id, campanha_id) do update set situacao = 'ativa', ate = null;
  perform auditar(c.membro_id, c.campanha_id, l.organizacao_id, 'organizacao_campanha_incluir', 'organizacao',
                  l.organizacao_id::text);
  return apresentacao(null, l.organizacao_id, c.campanha_id);
end $$;

-- Ajuste da marca e da exibição. Partido exibe sempre a marca.
create or replace function multiplica.organizacao_ajustar(p_acesso uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  o organizacao;
begin
  perform exigir(c, 'organizacao');
  perform exigir(c, 'acesso_total');
  select * into o from organizacao where id = c.organizacao_id;
  if o.tipo = 'partido' and p_dados ? 'exibicao' and p_dados ->> 'exibicao' <> 'marca' then
    perform erro('partido_exibe_marca', 'O Partido aparece sempre com a marca.');
  end if;
  if p_dados ? 'exibicao' and p_dados ->> 'exibicao' not in ('marca', 'responsavel', 'nada') then
    perform erro('exibicao_invalida', 'Escolha o que aparece: a marca, o nome do responsável ou nada.');
  end if;
  update organizacao set
    exibicao = coalesce(p_dados ->> 'exibicao', exibicao),
    marca_nome = case when p_dados ? 'marca_nome' then nullif(btrim(p_dados ->> 'marca_nome'), '') else marca_nome end,
    marca_logo = case when p_dados ? 'marca_logo' then nullif(btrim(p_dados ->> 'marca_logo'), '') else marca_logo end,
    responsavel_nome = case when p_dados ? 'responsavel_nome' then norm_nome(p_dados ->> 'responsavel_nome') else responsavel_nome end
  where id = o.id;
  perform auditar(c.membro_id, null, c.organizacao_id, 'organizacao_ajustar', 'organizacao', o.id::text, p_dados);
  return apresentacao(null, o.id, null);
end $$;

-- ---------- planilha ----------
-- Linhas para o CSV, com as mesmas contas e o mesmo escopo das telas. qual: pessoas, numeros, links, gastos.
create or replace function multiplica.planilha(p_acesso uuid, p_qual text, p_filtro jsonb default '{}')
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := filtro_validar(p_filtro);
  linhas jsonb;
  camp uuid;
begin
  if c.organizacao_id is not null then
    if p_qual = 'numeros' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'candidatura', x -> 'apresentacao' ->> 'nome_urna', 'cargo', x -> 'apresentacao' ->> 'cargo',
               'chave', n ->> 'chave', 'rotulo', n ->> 'rotulo', 'medida', n ->> 'medida', 'valor', (n ->> 'valor')::bigint)), '[]')
        into linhas
        from jsonb_array_elements(organizacao_resumo(p_acesso) -> 'candidaturas') x,
             jsonb_array_elements(x -> 'numeros') n;
    elsif p_qual = 'pessoas' then
      camp := (f ->> 'campanha')::uuid;
      perform exigir_campanha_da_organizacao(c, camp);
      select coalesce(jsonb_agg(jsonb_build_object('nome', y.nome, 'celular', y.celular_e164,
                                                   'municipio', (select nome from municipio where cod_ibge = y.municipio_cod),
                                                   'uf', y.uf) order by y.nome), '[]')
        into linhas
        from pessoas_filtradas(camp, null, null, null, (f - 'campanha') || '{"consentimento": "organizacao"}') y;
    else
      perform erro('planilha_invalida', 'A organização baixa só números ou pessoas que autorizaram.');
    end if;
  else
    case p_qual
      when 'pessoas' then
        select coalesce(jsonb_agg(pessoa_json(y, c.ver_dados) order by y.entrada_em desc), '[]') into linhas
          from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, f - 'campanha') y;
      when 'numeros' then
        linhas := numeros(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id,
                          case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end);
        if c.perfil_tipo <> 'acesso_total' then
          linhas := (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(linhas) x
                      where x ->> 'chave' <> 'pedidos_abertos');
        end if;
      when 'links' then
        linhas := link_listar(p_acesso);
      when 'gastos' then
        linhas := gasto_listar(p_acesso);
      else
        perform erro('planilha_invalida', 'Escolha a planilha: pessoas, números, links ou gastos.');
    end case;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_build_object('filtro', f, 'linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('qual', p_qual, 'linhas', linhas);
end $$;

-- ---------- historico_listar ----------
create or replace function multiplica.historico_listar(p_acesso uuid, p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
begin
  perform exigir(c, 'acesso_total');
  return (
    with h as (
      select a.* from auditoria a
       where (c.campanha_id is not null and a.campanha_id = c.campanha_id
              or c.organizacao_id is not null and a.organizacao_id = c.organizacao_id)
         and (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (f ->> 'desde' is null or a.quando >= (f ->> 'desde')::date)
         and (f ->> 'ate' is null or a.quando < (f ->> 'ate')::date + 1))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'pagina', pg,
      'por_pagina', 50,
      'linhas', (select coalesce(jsonb_agg(jsonb_build_object(
                   'quando', x.quando, 'quem', (select u.email from membro m join auth.users u on u.id = m.usuario where m.id = x.membro),
                   'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'alvo_id', x.alvo_id, 'detalhe', x.detalhe) order by x.quando desc, x.id desc), '[]')
                   from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) x)));
end $$;
