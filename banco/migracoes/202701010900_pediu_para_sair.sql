-- Multiplica 67: "Pediu para sair" retira a autorização de mensagens, na mesma gravação do contato.
-- autorizam_mensagens continua a fonte única: ela lê consentimento.revogado_em. A auditoria diz quantas autorizações saíram.
-- A volta da autorização é ato da pessoa: ela entra de novo pelo convite, com o mesmo celular e o mesmo primeiro nome, e marca
-- a autorização. Nenhuma função da equipe devolve a autorização.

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
  retiradas integer;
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
      if v ->> 'resultado' = 'pediu_para_sair' then
        update consentimento set revogado_em = now()
         where pessoa_id = any (ids) and tipo = 'mensagens' and revogado_em is null;
        get diagnostics retiradas = row_count;
      end if;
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
        from linhas_na_area(ids, c.ver_dados, ctx_regiao(c), c.raiz, c.pessoa_id) l join pessoa x on x.id = l.id;
      n := cardinality(ids);
    else
      perform erro('acao_invalida', 'Ação desconhecida.');
  end case;

  perform auditar(c.membro_id, c.campanha_id, null, 'pessoa_' || p_acao, 'pessoa', null,
                  jsonb_build_object('pessoas', to_jsonb(ids), 'afetadas', n, 'valor', case when p_acao = 'nome_exibicao' then '{}' else v end)
                  || case when retiradas is null then '{}' else jsonb_build_object('mensagens_retiradas', retiradas) end);
  return jsonb_strip_nulls(jsonb_build_object('acao', p_acao, 'afetadas', n, 'mensagens_retiradas', retiradas, 'linhas', linhas));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.convite_cadastrar(p_slug text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  l link;
  c campanha;
  d jsonb := coalesce(p_dados, '{}');
  campos text[];
  cel text;
  existe record;
  indicador uuid;
  cpf_cifrado bytea;
  cpf_hash text;
  nova pessoa;
  r jsonb;
  t text;
  meu_slug text;
  h text := origem_hash();
  cod text;
  msg text;
  restricao text;
  repetida boolean;
  v_email text;
  v_cpf text;
  email_login text;
  redes jsonb := '[]';
  outra record;
  mesma uuid;
  ja_esta uuid;
  dados_repetidos text[] := '{}';
begin
  if not limite('convite_cadastrar', 20) then
    return falha_muitas();
  end if;
  begin
    l := link_ativo(p_slug);
    if l.tipo = 'candidatura' then
      perform erro('link_de_candidatura', 'Este convite é para candidaturas. Entre pela área de acesso.');
    end if;
    select * into c from campanha where id = l.campanha_id;
    campos := c.campos_cadastro;
    if jsonb_typeof(d) <> 'object' then
      perform erro('dados_invalidos', 'Dados do cadastro em formato inválido.');
    end if;
    if coalesce(d -> 'consentimentos' ->> 'cadastro', 'false') <> 'true' then
      perform erro('consentimento_obrigatorio', 'Para entrar na rede, marque a autorização do cadastro.');
    end if;
    if coalesce(d ->> 'municipio', '') = '' then
      perform erro('municipio_vazio', 'Escolha a cidade na lista.');
    end if;
    if d ? 'segmento' and 'segmento' = any (campos) and coalesce(d ->> 'segmento', '') <> ''
       and not exists (select 1 from segmento where chave = d ->> 'segmento') then
      perform erro('segmento_invalido', 'Escolha a área de atuação na lista.');
    end if;

    cel := norm_celular(coalesce(d ->> 'pais', 'BR'), d ->> 'celular');
    if l.tipo = 'equipe' then
      email_login := norm_email(d ->> 'email');
    end if;
    repetida := chave_repetida(h);
    -- Celular já cadastrado: o link de quem já está só volta quando o primeiro nome também bate.
    -- Só o celular não basta: ninguém descobre o nome nem o link de outra pessoa pelo número.
    select p.id, p.removido_em, p.nome, k.slug, k.ativo into existe
      from pessoa p left join link k on k.dono_pessoa = p.id and k.tipo = 'pessoal'
     where p.campanha_id = c.id and p.celular_e164 = cel;
    if existe.id is not null then
      if not repetida then
        perform chave_soltar(h);
      end if;
      if existe.removido_em is null and existe.ativo
         and primeiro_nome(existe.nome) = primeiro_nome(d ->> 'nome') and primeiro_nome(d ->> 'nome') <> '' then
        if not repetida then
          perform acesso_pedir(l, existe.id, email_login, true);
          -- Quem retirou a autorização de mensagens, ou nunca deu, autoriza aqui, por ato próprio.
          if d -> 'consentimentos' ->> 'mensagens' = 'true' then
            insert into consentimento (pessoa_id, tipo, termo_versao, link_slug, origem_hash)
            values (existe.id, 'mensagens', termo_vigente('mensagens'), l.slug, h)
            on conflict (pessoa_id, tipo) where revogado_em is null do nothing;
            if found then
              perform auditar(null, c.id, null, 'titular_autorizar_mensagens', 'pessoa', existe.id::text, jsonb_build_object('pessoa', existe.id));
            end if;
          end if;
        end if;
        return falha(case when repetida then 'gravacao_repetida' else 'celular_ja_na_rede' end,
                     case when repetida then 'O seu cadastro já foi feito.'
                          else 'Este celular já está na rede. Cada celular entra uma vez só, e a indicação continua com quem trouxe primeiro.' end,
                     jsonb_build_object('link', existe.slug) || case when l.tipo = 'equipe' then '{"espera_aprovacao": true}'::jsonb else '{}' end);
      end if;
      return falha('celular_ja_na_rede', 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.');
    end if;

    -- O mesmo envio, de quem já recebeu um link do tipo repetido: a mesma resposta do celular que já está na rede.
    select k.slug, k.ativo, k.repetido_nome into outra
      from link k where k.campanha_id = c.id and k.tipo = 'repetido' and k.repetido_celular_hash = celular_hash(c.id, cel)
     order by k.criado_em limit 1;
    if outra.slug is not null then
      if not repetida then
        perform chave_soltar(h);
      end if;
      if outra.ativo and primeiro_nome(outra.repetido_nome) = primeiro_nome(d ->> 'nome') and primeiro_nome(d ->> 'nome') <> '' then
        return falha(case when repetida then 'gravacao_repetida' else 'celular_ja_na_rede' end,
                     case when repetida then 'O seu cadastro já foi feito.'
                          else 'Este celular já está na rede. Cada celular entra uma vez só, e a indicação continua com quem trouxe primeiro.' end,
                     jsonb_build_object('link', outra.slug) || case when l.tipo = 'equipe' then '{"espera_aprovacao": true}'::jsonb else '{}' end);
      end if;
      return falha('celular_ja_na_rede', 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.');
    end if;
    if repetida then
      return falha('gravacao_repetida', 'Este cadastro já foi enviado.');
    end if;

    indicador := coalesce(l.dono_pessoa,
      (select id from pessoa where campanha_id = c.id and papel = 'candidato' and removido_em is null
        order by entrada_em limit 1));
    if 'cpf' = any (campos) and coalesce(d ->> 'cpf', '') <> '' then
      select x.cifrado, x.hash into cpf_cifrado, cpf_hash from cpf_proteger(d ->> 'cpf') x;
    end if;

    v_email := case when 'email' = any (campos) then d ->> 'email' end;
    if 'redes' = any (campos) and jsonb_typeof(d -> 'redes') = 'array' then
      redes := d -> 'redes';
      if jsonb_array_length(redes) > 9 then
        perform erro('redes_demais', 'Informe até 9 redes sociais.');
      end if;
      if (select count(*) <> count(distinct lower(btrim(x ->> 'rede'))) from jsonb_array_elements(redes) x where x ->> 'rede' is not null) then
        perform erro('rede_repetida', 'Informe 1 conta por rede social.');
      end if;
    end if;

    -- Cada volta grava o cadastro inteiro. Dado que já está com outra pessoa sai, e a volta seguinte confere o resto.
    -- Quando é a mesma pessoa, a última volta também se desfaz (MP001): só o link do tipo repetido fica.
    v_cpf := cpf_hash;
    loop
      ja_esta := null;
      begin
        insert into pessoa (campanha_id, nome, nome_exibicao, pais_iso2, celular_e164, email, cpf_cifrado, cpf_hash, nascimento, segmento,
                            cep, logradouro, numero, sem_numero, complemento, bairro, municipio_cod,
                            titulo_eleitor, zona, secao, papel, indicado_por, canal, link_slug)
        values (c.id, d ->> 'nome', d ->> 'nome_exibicao', coalesce(d ->> 'pais', 'BR'), cel,
                v_email,
                cpf_cifrado, cpf_hash,
                case when 'nascimento' = any (campos) then nullif(d ->> 'nascimento', '')::date end,
                case when 'segmento' = any (campos) then nullif(d ->> 'segmento', '') end,
                case when 'endereco' = any (campos) then d ->> 'cep' end,
                case when 'endereco' = any (campos) then d ->> 'logradouro' end,
                case when 'endereco' = any (campos) then d ->> 'numero' end,
                case when 'endereco' = any (campos) then coalesce((d ->> 'sem_numero')::boolean, false) else false end,
                case when 'endereco' = any (campos) then d ->> 'complemento' end,
                case when 'endereco' = any (campos) then d ->> 'bairro' end,
                d ->> 'municipio',
                case when 'titulo' = any (campos) then d ->> 'titulo_eleitor' end,
                case when 'titulo' = any (campos) then d ->> 'zona' end,
                case when 'titulo' = any (campos) then d ->> 'secao' end,
                'apoiador', indicador,
                case when d ->> 'canal' in ('link', 'qr') then d ->> 'canal' else 'link' end,
                l.slug)
        returning * into nova;

        for r in select * from jsonb_array_elements(redes) loop
          select pr.pessoa_id into ja_esta from pessoa_rede pr
           where pr.campanha_id = c.id and pr.rede = lower(btrim(r ->> 'rede'))
             and pr.identificador = norm_rede(lower(btrim(r ->> 'rede')), r ->> 'conta') ->> 'identificador';
          insert into pessoa_rede (pessoa_id, rede, identificador) values (nova.id, r ->> 'rede', r ->> 'conta');
        end loop;
        foreach t in array array['cadastro', 'mensagens'] loop
          if coalesce(d -> 'consentimentos' ->> t, 'false') = 'true' then
            insert into consentimento (pessoa_id, tipo, termo_versao, link_slug, origem_hash)
            values (nova.id, t, termo_vigente(t), l.slug, h);
          end if;
        end loop;
        if mesma is not null then
          raise exception using errcode = 'MP001', message = 'mesma_pessoa';
        end if;
        exit;
      exception
        when sqlstate 'MP001' then
          exit;
        when unique_violation then
          get stacked diagnostics restricao = constraint_name;
          if restricao = 'pessoa_email_unico' then
            dados_repetidos := dados_repetidos || 'email'::text;
            select p.id into ja_esta from pessoa p where p.campanha_id = c.id and p.email = norm_email(v_email);
            v_email := null;
          elsif restricao = 'pessoa_cpf_unico' then
            dados_repetidos := dados_repetidos || 'cpf'::text;
            select p.id into ja_esta from pessoa p where p.campanha_id = c.id and p.cpf_hash = v_cpf;
            cpf_cifrado := null;
            cpf_hash := null;
          elsif restricao = 'pessoa_rede_unica' then
            dados_repetidos := dados_repetidos || 'rede'::text;
            select coalesce(jsonb_agg(x), '[]') into redes from jsonb_array_elements(redes) x where x is distinct from r;
          else
            raise;
          end if;
          -- Pessoa que saiu da rede não segura o cadastro novo.
          select p.id into ja_esta from pessoa p
           where p.id = ja_esta and p.removido_em is null
             and (restricao = 'pessoa_cpf_unico' or primeiro_nome(p.nome) = primeiro_nome(d ->> 'nome'));
          mesma := coalesce(mesma, ja_esta);
      end;
    end loop;

    if mesma is not null then
      insert into link (slug, campanha_id, organizacao_id, dono_pessoa, tipo, repetido_nome, repetido_celular_hash)
      values (slug_disponivel(slug_de_nome(nova.nome)), c.id, l.organizacao_id, mesma, 'repetido',
              nome_mostrar(nova.nome, nova.nome_exibicao), celular_hash(c.id, cel))
      returning slug into meu_slug;
    else
      select slug into meu_slug from link where dono_pessoa = nova.id and tipo = 'pessoal';
    end if;
    perform acesso_pedir(l, coalesce(mesma, nova.id), email_login, mesma is not null);
    if cardinality(dados_repetidos) > 0 then
      perform auditar(null, c.id, null, 'cadastro_dado_repetido', 'pessoa', coalesce(mesma, nova.id)::text,
                      jsonb_build_object('dados', to_jsonb(dados_repetidos), 'mesma_pessoa', mesma is not null));
    end if;
    return jsonb_build_object('ok', true, 'slug', meu_slug, 'nome', nome_mostrar(nova.nome, nova.nome_exibicao), 'nivel', nova.nivel,
                              'situacao', nova.situacao)
           || case when l.tipo = 'equipe' then '{"espera_aprovacao": true}'::jsonb else '{}' end;
  exception
    when sqlstate 'P0001' then
      get stacked diagnostics cod = message_text, msg = pg_exception_detail;
      return falha(cod, msg);
    when unique_violation then
      get stacked diagnostics restricao = constraint_name;
      return case restricao
        when 'pessoa_celular_unico' then falha('celular_ja_na_rede', 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.')
        when 'pessoa_rede_uma_por_rede' then falha('rede_repetida', 'Informe 1 conta por rede social.')
        else falha('tente_de_novo', 'O cadastro não foi gravado. Tente de novo.') end;
    when invalid_datetime_format or datetime_field_overflow then
      return falha('nascimento_invalido', 'Confira a data de nascimento.');
    when invalid_text_representation then
      return falha('dados_invalidos', 'Um campo veio em formato inválido.');
    when foreign_key_violation then
      get stacked diagnostics restricao = constraint_name;
      return case
        when restricao like '%municipio%' then falha('municipio_invalido', 'Escolha a cidade na lista.')
        when restricao like '%pais%' then falha('pais_invalido', 'Escolha o país do celular na lista.')
        when restricao like '%rede%' then falha('rede_invalida', 'Escolha a rede social na lista.')
        else falha('dados_invalidos', 'Um campo veio fora da lista.') end;
    when check_violation or not_null_violation then
      get stacked diagnostics restricao = constraint_name;
      return falha('dados_invalidos', 'Um campo veio fora do formato.', jsonb_build_object('campo', restricao));
  end;
end $function$;

notify pgrst, 'reload schema';
