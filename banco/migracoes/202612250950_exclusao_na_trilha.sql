-- Multiplica 47: a exclusão do titular chega à trilha de auditoria e ao campo segmento (pedidos 3 e 6, LGPD).
-- Linha nova: a trilha guarda só o id da pessoa. O nome que aparece e o texto da busca de uma planilha não entram mais.
-- Linha antiga: ao atender a exclusão, o texto vira "[apagado]" nas linhas daquela pessoa. A linha, a hora e o autor ficam.
-- Sem alteração livre: o gatilho aceita 1 mudança só, a de trilha_apagada, com pedido de exclusão aberto da pessoa.

-- O detalhe sem os textos que podem trazer nome: nome que aparece, texto e convite do filtro, nome do convite.
create or replace function multiplica.trilha_apagada(p_detalhe jsonb)
returns jsonb language plpgsql immutable
set search_path = pg_catalog
as $$
declare
  c text;
begin
  foreach c in array array['{valor,nome_exibicao}', '{filtro,texto}', '{filtro,link}', '{antes,rotulo}', '{depois,rotulo}'] loop
    if jsonb_typeof(p_detalhe #> c::text[]) = 'string' then
      p_detalhe := jsonb_set(p_detalhe, c::text[], '"[apagado]"');
    end if;
  end loop;
  return p_detalhe;
end $$;

-- Apaga os textos da pessoa na trilha da candidatura e devolve quantas linhas mudou. Só com pedido de exclusão aberto.
create or replace function multiplica.trilha_apagar_pessoa(p_pessoa uuid)
returns integer language plpgsql volatile
set search_path = multiplica, extensions, pg_temp
as $$
declare
  p pessoa;
  slugs text[] := array(select l.slug from link l where l.dono_pessoa = p_pessoa);
  n integer;
begin
  select * into p from pessoa where id = p_pessoa;
  perform set_config('multiplica.apaga_pessoa', p_pessoa::text, true);
  update auditoria a
     set detalhe = trilha_apagada(a.detalhe),
         alvo_id = case when a.alvo_tipo = 'link' then '[apagado]' else a.alvo_id end
   where (a.campanha_id = p.campanha_id
          or (a.campanha_id is null and a.acao = 'planilha' and a.detalhe -> 'filtro' ->> 'campanha' = p.campanha_id::text))
     and ((a.alvo_tipo = 'link' and a.alvo_id = any (slugs))
          or (a.acao = 'pessoa_nome_exibicao' and a.detalhe -> 'pessoas' ? p_pessoa::text)
          or (a.acao = 'planilha'
              and (a.detalhe -> 'filtro' ->> 'link' = any (slugs)
                   or (btrim(coalesce(a.detalhe -> 'filtro' ->> 'texto', '')) <> ''
                       and (p.nome_busca like '%' || like_seguro(sem_acento(a.detalhe -> 'filtro' ->> 'texto')) || '%'
                            or (length(digitos(a.detalhe -> 'filtro' ->> 'texto')) >= 4
                                and p.celular_e164 like '%' || digitos(a.detalhe -> 'filtro' ->> 'texto') || '%'))))));
  get diagnostics n = row_count;
  perform set_config('multiplica.apaga_pessoa', '', true);
  return n;
end $$;

CREATE OR REPLACE FUNCTION multiplica.pessoa_anonimizar(p_pessoa uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  k record;
begin
  for k in select slug from link where dono_pessoa = p_pessoa loop
    update link set ativo = false, repetido_nome = null, repetido_celular_hash = null,
                    rotulo = case when rotulo is not null then 'Convite removido' end,
                    slug = 'removida-' || encode(extensions.gen_random_bytes(8), 'hex')
     where slug = k.slug;
  end loop;
  delete from pessoa_rede where pessoa_id = p_pessoa;
  update consentimento set revogado_em = now() where pessoa_id = p_pessoa and revogado_em is null;
  update pessoa
     set nome = 'Pessoa removida', celular_e164 = null, email = null, cpf_cifrado = null, cpf_hash = null,
         nascimento = null, segmento = null, cep = null, logradouro = null, numero = null, sem_numero = false, complemento = null,
         bairro = null, titulo_eleitor = null, zona = null, secao = null,
         removido_em = coalesce(removido_em, now())
   where id = p_pessoa;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.titular_atender(p_acesso uuid, p_pedido uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  t pedido_titular;
  n integer;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'pedidos', true);
  select * into t from pedido_titular where id = p_pedido and campanha_id = c.campanha_id for update;
  -- Pedido aberto fora da área do perfil responde como se não existisse.
  if t.id is null or (t.atendido_em is null and not exists (select 1 from pedidos_do_acesso(c) x where x.id = t.id)) then
    perform erro('pedido_nao_existe', 'Este pedido não existe nesta campanha.');
  end if;
  if t.atendido_em is not null then
    perform erro('pedido_ja_atendido', 'Este pedido já foi atendido.');
  end if;
  if t.tipo = 'excluir' then
    n := trilha_apagar_pessoa(t.pessoa_id);
    perform pessoa_anonimizar(t.pessoa_id);
  end if;
  update pedido_titular set atendido_em = now(), atendido_por = c.membro_id where id = t.id;
  perform auditar(c.membro_id, c.campanha_id, null, 'titular_atender', 'pedido_titular', t.id::text,
                  jsonb_strip_nulls(jsonb_build_object('tipo', t.tipo, 'pessoa', t.pessoa_id, 'trilha_apagada', n)));
  return jsonb_build_object('pedido', t.id, 'tipo', t.tipo, 'atendido_em', now());
end $function$;

CREATE OR REPLACE FUNCTION multiplica.planilha(p_acesso uuid, p_qual text, p_filtro jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb;
  g jsonb;
  linhas jsonb;
  a record;
  ids uuid[];
  h jsonb;
  corte jsonb := '{}';
begin
  if p_qual = 'historico' then
    -- Até 20.000 linhas, das mais novas às mais antigas. A saída diz o total e se cortou: o resto sai por período.
    f := coalesce(p_filtro, '{}');
    h := historico_pagina(c, f, 0, 20000);
    linhas := h -> 'linhas';
    corte := jsonb_build_object('total', h -> 'total', 'limite', 20000, 'cortada', (h ->> 'total')::bigint > 20000);
  elsif p_qual in ('equipe', 'acessos') then
    f := '{}';
    linhas := equipe_listar(p_acesso);
  elsif p_qual = 'perfis' then
    f := '{}';
    linhas := perfil_listar(p_acesso);
  elsif p_qual = 'links' then
    f := '{}';
    linhas := link_listar(p_acesso);
  elsif p_qual in ('pessoas', 'liderancas') then
    -- As mesmas pessoas da tela, com o mesmo filtro, sem página.
    perform exigir_destino(c, case when c.organizacao_id is null then array['planilhas', 'pessoas', 'minha_rede', 'mapa'] else array['candidaturas'] end);
    f := filtro_do_acesso(c, p_filtro);
    select * into a from alcance(c, (f ->> 'campanha')::uuid);
    if c.organizacao_id is not null then
      perform exigir(c, 'dados');
    end if;
    if p_qual = 'liderancas' then
      f := case when f ? 'chave' then filtro_com_grupo(f, 'liderancas') else f || '{"chave": "liderancas"}' end;
    end if;
    g := f - 'campanha';
    ids := array(select y.id from conta_pessoas(a.camp, a.raiz, a.reg, a.eu, g) y order by y.entrada_em desc, y.id);
    if p_qual = 'pessoas' then
      select coalesce(jsonb_agg(l.linha || case when a.ver then jsonb_build_object('nome_completo', y.nome) else '{}' end order by l.ordem), '[]')
        into linhas
        from pessoas_linhas(ids, a.ver, a.reg) l join pessoa y on y.id = l.id;
    else
      select coalesce(jsonb_agg(l.linha || jsonb_build_object('rede', r.rede) order by l.ordem), '[]')
        into linhas
        from pessoas_linhas(ids, a.ver, a.reg) l join redes_de(a.camp, ids, a.reg) r on r.id = l.id;
    end if;
  elsif c.organizacao_id is not null then
    f := filtro_validar(p_filtro);
    if p_qual = 'numeros' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'candidatura', x -> 'apresentacao' ->> 'nome_urna', 'cargo', x -> 'apresentacao' ->> 'cargo',
               'chave', n ->> 'chave', 'rotulo', n ->> 'rotulo', 'medida', n ->> 'medida', 'valor', (n ->> 'valor')::bigint)), '[]')
        into linhas
        from jsonb_array_elements(organizacao_resumo(p_acesso) -> 'candidaturas') x,
             jsonb_array_elements(x -> 'numeros') n;
    else
      perform erro('planilha_invalida', 'A organização baixa números, pessoas, lideranças, links, equipe, perfis ou histórico.');
    end if;
  else
    f := filtro_validar(p_filtro);
    case p_qual
      when 'numeros' then
        perform exigir_destino(c, array['planilhas', 'inicio']);
        linhas := numeros_do_acesso(c);
      when 'gastos' then
        linhas := gasto_listar(p_acesso) -> 'gastos';
      when 'metas' then
        linhas := meta_listar(p_acesso);
      when 'cenarios' then
        linhas := cenario_listar(p_acesso);
      when 'aliados' then
        linhas := aliado_listar(p_acesso);
      else
        perform erro('planilha_invalida', 'Escolha a planilha: pessoas, lideranças, números, links, gastos, equipe, perfis, metas, cenários, aliados ou histórico.');
    end case;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_build_object('filtro', case when f ? 'texto' then f || '{"texto": "[busca]"}' else f end, 'linhas', jsonb_array_length(linhas)) || corte);
  return jsonb_build_object('qual', p_qual, 'linhas', linhas) || corte;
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

create or replace function multiplica.auditoria_recusa()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  if tg_op = 'UPDATE' then
    if to_jsonb(new) - 'detalhe' - 'alvo_id' = to_jsonb(old) - 'detalhe' - 'alvo_id'
       and new.detalhe = trilha_apagada(old.detalhe)
       and (new.alvo_id is not distinct from old.alvo_id or (old.alvo_tipo = 'link' and new.alvo_id = '[apagado]'))
       and exists (select 1 from pedido_titular t
                    where t.pessoa_id::text = current_setting('multiplica.apaga_pessoa', true)
                      and t.tipo = 'excluir' and t.atendido_em is null) then
      return new;
    end if;
  end if;
  perform multiplica.erro('auditoria_so_inclusao', 'O histórico só aceita inclusão. Nada é alterado nem apagado.');
  return null;
end $$;

revoke execute on function multiplica.trilha_apagada(jsonb),
  multiplica.trilha_apagar_pessoa(uuid)
  from public, anon, authenticated;

notify pgrst, 'reload schema';
