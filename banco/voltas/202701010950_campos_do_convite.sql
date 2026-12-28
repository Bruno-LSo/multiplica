-- Volta da 72. A versão 2 do termo só sai se ninguém a aceitou: o aceite de uma pessoa não se apaga.

alter table multiplica.campanha drop constraint campanha_campos_em_uso;
delete from multiplica.termo t where t.tipo = 'cadastro' and t.versao = 2
   and not exists (select 1 from multiplica.consentimento k where k.tipo = t.tipo and k.termo_versao = t.versao);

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
  frente := esconde_partido(l.organizacao_id, l.campanha_id);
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
end $function$;

CREATE OR REPLACE FUNCTION multiplica.apresentacao(p_slug text DEFAULT NULL::text, p_organizacao uuid DEFAULT NULL::uuid, p_campanha uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  org uuid := p_organizacao;
  camp uuid := p_campanha;
  o organizacao;
  c campanha;
  pt partido;
  saida jsonb;
  esconde boolean;
begin
  if p_slug is not null then
    select l.organizacao_id, l.campanha_id into org, camp from link l where l.slug = p_slug;
  end if;
  if org is not null then
    select * into o from organizacao where id = org;
  end if;
  if camp is not null then
    select * into c from campanha where id = camp;
    select * into pt from partido where sigla = c.partido_sigla;
  end if;

  if o.tipo = 'frente' then
    saida := jsonb_build_object('contexto', 'frente', 'organizacao',
      case o.exibicao
        when 'marca' then jsonb_build_object('nome', o.marca_nome, 'logo', o.marca_logo)
        when 'responsavel' then jsonb_build_object('nome', o.responsavel_nome)
        else null end);
  elsif o.tipo = 'partido' then
    saida := jsonb_build_object('contexto', 'partido', 'organizacao',
      case when o.exibicao = 'nada' then null
           else jsonb_build_object('nome', o.marca_nome, 'logo', o.marca_logo, 'sigla', o.partido_sigla) end);
  else
    saida := jsonb_build_object('contexto', 'campanha', 'organizacao', null);
  end if;

  if c.id is not null then
    esconde := esconde_partido(org, camp);
    saida := saida || jsonb_build_object('candidatura', jsonb_strip_nulls(jsonb_build_object(
      'nome', c.nome,
      'nome_urna', c.nome_urna,
      'cargo', (select nome from cargo where chave = c.cargo),
      'ufs', to_jsonb(c.ufs),
      'municipio', (select nome from municipio where cod_ibge = c.municipio_cod),
      'numero', case when esconde then null else c.numero end,
      'partido', case when esconde or pt.sigla is null then null
                      else jsonb_build_object('sigla', pt.sigla, 'nome', pt.nome) end)));
  end if;
  return saida;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.campanha_ajustar(p_acesso uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  ca campanha;
  k text;
  v_nome text;
  v_campos text[];
  v_texto text;
  v_situacao text;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'ajustes', true);
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os ajustes da candidatura.');
  end if;
  for k in select jsonb_object_keys(d) loop
    if k in ('partido_sigla', 'partido', 'cargo', 'ufs', 'uf', 'numero', 'municipio', 'municipio_cod') then
      perform erro('campo_nao_editavel', 'Partido, cargo, UF e número só mudam pela organização ou pela plataforma.');
    elsif k not in ('nome_urna', 'campos_cadastro', 'convite_texto', 'situacao') then
      perform erro('campo_nao_editavel', 'Este dado não muda nos ajustes: ' || k || '.');
    end if;
  end loop;
  select * into ca from campanha where id = c.campanha_id for update;
  v_nome := ca.nome_urna;
  v_campos := ca.campos_cadastro;
  v_texto := ca.convite_texto;
  v_situacao := ca.situacao;

  if d ? 'nome_urna' then
    v_nome := regexp_replace(btrim(coalesce(d ->> 'nome_urna', '')), '\s+', ' ', 'g');
    if length(v_nome) not between 2 and 30 then
      perform erro('dados_invalidos', 'O nome de exibição tem de 2 a 30 caracteres.');
    end if;
  end if;
  if d ? 'campos_cadastro' then
    if jsonb_typeof(d -> 'campos_cadastro') <> 'array'
       or exists (select 1 from jsonb_array_elements(d -> 'campos_cadastro') x where jsonb_typeof(x) <> 'string') then
      perform erro('campos_invalidos', 'Escolha os campos do convite na lista.');
    end if;
    v_campos := array(select distinct x from jsonb_array_elements_text(d -> 'campos_cadastro') x order by x);
    if not v_campos <@ array['email', 'cpf', 'nascimento', 'segmento', 'endereco', 'titulo', 'redes']::text[] then
      perform erro('campos_invalidos', 'Escolha os campos do convite na lista.');
    end if;
  end if;
  if d ? 'convite_texto' then
    v_texto := nullif(regexp_replace(btrim(coalesce(d ->> 'convite_texto', '')), '[[:space:]]+', ' ', 'g'), '');
    if v_texto ~ '[<>[:cntrl:]]' then
      perform erro('texto_invalido', 'Use só texto simples no convite, sem os sinais < e >.');
    end if;
    if length(v_texto) > 140 then
      perform erro('texto_longo', 'O texto do convite tem até 140 caracteres.');
    end if;
  end if;
  if d ? 'situacao' then
    v_situacao := d ->> 'situacao';
    if coalesce(v_situacao, '') not in ('ativa', 'suspensa') then
      perform erro('situacao_invalida', 'Escolha a situação: ativa ou suspensa. Para encerrar, fale com a plataforma.');
    end if;
  end if;

  update campanha set nome_urna = v_nome, campos_cadastro = v_campos, convite_texto = v_texto, situacao = v_situacao
   where id = ca.id;
  perform auditar(c.membro_id, c.campanha_id, null, 'campanha_ajustar', 'campanha', ca.id::text,
                  jsonb_build_object(
                    'antes', jsonb_build_object('nome_urna', ca.nome_urna, 'campos_cadastro', to_jsonb(ca.campos_cadastro),
                                                'convite_texto', ca.convite_texto, 'situacao', ca.situacao),
                    'depois', jsonb_build_object('nome_urna', v_nome, 'campos_cadastro', to_jsonb(v_campos),
                                                 'convite_texto', v_texto, 'situacao', v_situacao)));
  return campanha_abrir(p_acesso);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.campanha_abrir(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ca campanha;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'ajustes', false);
  select * into ca from campanha where id = c.campanha_id;
  return jsonb_build_object(
    'campanha_id', ca.id,
    'candidatura', apresentacao(null, c.via_organizacao, ca.id) -> 'candidatura'
      -- A própria candidatura confere aqui o partido e o número, mesmo na Frente. A Frente que abre a candidatura não vê.
      || case when c.via_organizacao is null then jsonb_strip_nulls(jsonb_build_object('numero', ca.numero,
                'partido', (select jsonb_build_object('sigla', pt.sigla, 'nome', pt.nome) from partido pt where pt.sigla = ca.partido_sigla)))
              else '{}' end,
    'slug', ca.slug,
    'eleicao_ano', ca.eleicao_ano,
    'nome_urna', ca.nome_urna,
    'situacao', ca.situacao,
    'situacoes', jsonb_build_array('ativa', 'suspensa'),
    'campos_cadastro', to_jsonb(ca.campos_cadastro),
    'campos_opcionais', (select jsonb_agg(jsonb_build_object('chave', x.chave, 'nome', x.nome, 'ligado', x.chave = any (ca.campos_cadastro))
                                          order by x.ordem)
                           from (values (1, 'email', 'E-mail'), (2, 'cpf', 'CPF'), (3, 'nascimento', 'Data de nascimento'),
                                        (4, 'segmento', 'Área de atuação'), (5, 'endereco', 'Endereço'),
                                        (6, 'titulo', 'Título de eleitor'), (7, 'redes', 'Redes sociais')) as x (ordem, chave, nome)),
    'convite_texto', ca.convite_texto,
    'convite_texto_max', 140,
    'meta', jsonb_build_object('pessoas', ca.meta_pessoas, 'ate', ca.meta_ate),
    'organizacoes', campanha_organizacoes(c),
    'editaveis', jsonb_build_array('nome_urna', 'campos_cadastro', 'convite_texto', 'situacao'));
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
  muns text[] := case when ctx_regiao(c) is not null then array(select regiao_municipios(ctx_regiao(c))) end;
begin
  perform exigir(c, 'campanha');
  perform exigir_destino(c, array['inicio', 'pessoas', 'minha_rede', 'mapa', 'convites', 'ajustes']);
  perform exigir_escopo(c, p_pessoa);
  select * into p from pessoa where id = p_pessoa;
  return (select l.linha from linhas_na_area(array[p.id], c.ver_dados, ctx_regiao(c), c.raiz, c.pessoa_id) l) || jsonb_strip_nulls(jsonb_build_object(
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
    'entrou_pelo_link', slug_de_entrada(c, p.link_slug),
    'meu_link', slug_da_pessoa(c, p.id),
    'fonte_inicial', case when c.raiz is null and muns is null then p.fonte_inicial
                          else (select x.id from pessoa x where x.id = p.fonte_inicial and na_area(c.raiz, muns, c.pessoa_id, x.id, x.caminho, x.municipio_cod)) end,
    'trilha', (select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'nivel', a.nivel, 'papel', a.papel) order by a.nivel)
                 from trilha_na_area(c, p, muns) a),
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

CREATE OR REPLACE FUNCTION multiplica.gasto_incluir(p_acesso uuid, p_dados jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
  pes uuid;
  restricao text;
  coluna text;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  pes := (p_dados ->> 'pessoa')::uuid;
  if pes is not null then
    perform exigir_escopo(c, pes);
  end if;
  if not exists (select 1 from tipo_gasto where chave = p_dados ->> 'tipo_gasto') then
    perform erro('tipo_gasto_invalido', 'Escolha o tipo de gasto na lista.');
  end if;
  begin
    insert into gasto (campanha_id, pessoa_id, tipo_gasto, valor_combinado, contrato_arquivo, lancado_spce, registrado_por)
    values (c.campanha_id, pes, p_dados ->> 'tipo_gasto', (p_dados ->> 'valor_combinado')::numeric,
            nullif(btrim(p_dados ->> 'contrato_arquivo'), ''), coalesce((p_dados ->> 'lancado_spce')::boolean, false), c.membro_id)
    returning id into novo;
  exception when integrity_constraint_violation or data_exception then
    get stacked diagnostics restricao = constraint_name, coluna = column_name;
    perform erro_de_gravacao('gasto', restricao, coluna);
  end;
  perform auditar(c.membro_id, c.campanha_id, null, 'gasto_incluir', 'gasto', novo::text, p_dados);
  return novo;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.pagamento_incluir(p_acesso uuid, p_gasto uuid, p_dados jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
  restricao text;
  coluna text;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  if not exists (select 1 from gasto where id = p_gasto and campanha_id = c.campanha_id) then
    perform erro('fora_do_escopo', 'Este gasto não é da campanha.');
  end if;
  if coalesce(p_dados ->> 'forma', '') not in ('pix', 'transferencia', 'boleto', 'cheque', 'especie') then
    perform erro('forma_invalida', 'Escolha a forma de pagamento na lista.');
  end if;
  begin
    insert into pagamento (gasto_id, data, valor, forma, comprovante_arquivo, registrado_por)
    values (p_gasto, coalesce((p_dados ->> 'data')::date, dia_br(now())), (p_dados ->> 'valor')::numeric, p_dados ->> 'forma',
            nullif(btrim(p_dados ->> 'comprovante_arquivo'), ''), c.membro_id)
    returning id into novo;
  exception when integrity_constraint_violation or data_exception then
    get stacked diagnostics restricao = constraint_name, coluna = column_name;
    perform erro_de_gravacao('pagamento', restricao, coluna);
  end;
  perform auditar(c.membro_id, c.campanha_id, null, 'pagamento_incluir', 'gasto', p_gasto::text, p_dados);
  return novo;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.organizacao_ajustar(p_acesso uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  o organizacao;
  restricao text;
  coluna text;
begin
  perform exigir(c, 'organizacao');
  perform exigir_area(c, 'marca', true);
  select * into o from organizacao where id = c.organizacao_id;
  if o.tipo = 'partido' and p_dados ? 'exibicao' and coalesce(p_dados ->> 'exibicao', '') not in ('marca', 'nada') then
    perform erro('partido_exibe_marca', 'O Partido aparece com a marca ou não aparece. Escolha a marca ou nada.');
  end if;
  if p_dados ? 'exibicao' and p_dados ->> 'exibicao' not in ('marca', 'responsavel', 'nada') then
    perform erro('exibicao_invalida', 'Escolha o que aparece: a marca, o nome do responsável ou nada.');
  end if;
  begin
    update organizacao set
      exibicao = coalesce(p_dados ->> 'exibicao', exibicao),
      marca_nome = case when p_dados ? 'marca_nome' then nullif(btrim(p_dados ->> 'marca_nome'), '') else marca_nome end,
      marca_logo = case when p_dados ? 'marca_logo' then nullif(btrim(p_dados ->> 'marca_logo'), '') else marca_logo end,
      responsavel_nome = case when p_dados ? 'responsavel_nome' then norm_nome(p_dados ->> 'responsavel_nome') else responsavel_nome end
    where id = o.id;
  exception when integrity_constraint_violation or data_exception then
    get stacked diagnostics restricao = constraint_name, coluna = column_name;
    perform erro_de_gravacao('organizacao', restricao, coluna);
  end;
  perform auditar(c.membro_id, null, c.organizacao_id, 'organizacao_ajustar', 'organizacao', o.id::text, p_dados);
  return apresentacao(null, o.id, null);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.plataforma_organizacao_criar(p_dados jsonb, p_admin_nome text, p_admin_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := exigir_plataforma();
  d jsonb := coalesce(p_dados, '{}');
  o organizacao;
  g record;
  novo uuid;
begin
  if jsonb_typeof(d) <> 'object' or coalesce(d ->> 'tipo', '') not in ('partido', 'frente') then
    perform erro('tipo_invalido', 'Escolha o tipo: Partido ou Frente.');
  end if;
  begin
    insert into organizacao (tipo, nome, partido_sigla, exibicao, marca_nome, marca_logo, responsavel_nome, slug)
    values (d ->> 'tipo', btrim(d ->> 'nome'),
            case when d ->> 'tipo' = 'partido' then nullif(upper(btrim(d ->> 'partido_sigla')), '') end,
            coalesce(nullif(d ->> 'exibicao', ''), case when d ->> 'tipo' = 'partido' then 'marca' else 'nada' end),
            coalesce(nullif(btrim(d ->> 'marca_nome'), ''), btrim(d ->> 'nome')),
            nullif(btrim(d ->> 'marca_logo'), ''),
            case when coalesce(d ->> 'responsavel_nome', '') <> '' then norm_nome(d ->> 'responsavel_nome') end,
            d ->> 'slug')
    returning * into o;
  exception
    when unique_violation then
      perform erro('slug_em_uso', 'Este endereço já está em uso. Escolha outro.');
    when foreign_key_violation then
      perform erro('partido_invalido', 'Escolha o partido na lista.');
    when check_violation or not_null_violation then
      perform erro('dados_invalidos', 'Confira os dados: nome, partido do Partido, exibição e nome do responsável.');
  end;
  select * into g from conta_garantir(p_admin_nome, p_admin_email, u, null, null, o.id);
  insert into membro (usuario, organizacao_id, perfil_id)
  values (g.conta_id, o.id, (select id from perfil where organizacao_id = o.id and tipo = 'acesso_total' and fixo))
  returning id into novo;
  perform auditar_conta(u, 'plataforma_organizacao_criar', g.conta_id,
                        jsonb_build_object('tipo', o.tipo, 'nome', o.nome, 'conta_nova', g.senha is not null),
                        null, null, o.id);
  return jsonb_strip_nulls(jsonb_build_object('organizacao_id', o.id, 'slug', o.slug, 'acesso', novo, 'conta', g.conta_id,
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.regiao_criar(p_acesso uuid, p_nome text, p_nivel integer, p_pai uuid DEFAULT NULL::uuid, p_cor text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
  restricao text;
  coluna text;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if p_pai is not null and not exists (select 1 from regiao where id = p_pai and campanha_id = c.campanha_id
                                                              and nivel = p_nivel - 1) then
    perform erro('regiao_pai_invalida', 'A região de cima não existe ou não fica no nível anterior.');
  end if;
  begin
    insert into regiao (campanha_id, nome, nivel, pai, cor)
    values (c.campanha_id, btrim(p_nome), p_nivel, p_pai, lower(p_cor)) returning id into novo;
  exception when integrity_constraint_violation or data_exception then
    get stacked diagnostics restricao = constraint_name, coluna = column_name;
    perform erro_de_gravacao('regiao', restricao, coluna);
  end;
  perform auditar(c.membro_id, c.campanha_id, null, 'regiao_criar', 'regiao', novo::text, jsonb_build_object('nome', p_nome));
  return novo;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.regiao_mudar(p_acesso uuid, p_regiao uuid, p_dados jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  restricao text;
  coluna text;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if not exists (select 1 from regiao where id = p_regiao and campanha_id = c.campanha_id) then
    perform erro('fora_do_escopo', 'Esta região não é da campanha.');
  end if;
  begin
    update regiao set nome = coalesce(btrim(p_dados ->> 'nome'), nome), cor = coalesce(lower(p_dados ->> 'cor'), cor)
     where id = p_regiao;
  exception when integrity_constraint_violation or data_exception then
    get stacked diagnostics restricao = constraint_name, coluna = column_name;
    perform erro_de_gravacao('regiao', restricao, coluna);
  end;
  perform auditar(c.membro_id, c.campanha_id, null, 'regiao_mudar', 'regiao', p_regiao::text, p_dados);
end $function$;

notify pgrst, 'reload schema';
