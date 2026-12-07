-- Multiplica 22: ajustes da candidatura (onda D das telas).
-- campanha_abrir devolve os dados editáveis; campanha_ajustar grava nome de exibição (nome_urna), campos opcionais
-- do convite, texto curto do convite (até 140 caracteres, texto simples) e a situação (ativa ou suspensa).
-- Partido, cargo, UF e número não mudam por aqui. Na Frente, a saída não traz partido nem número (apresentacao decide).
-- convite_abrir passa a devolver o texto curto em "texto".

alter table multiplica.campanha add column convite_texto text
  constraint campanha_convite_texto_simples check (length(convite_texto) between 1 and 140 and convite_texto !~ '[<>[:cntrl:]]');

-- Dados editáveis da candidatura. Acesso total (a organização entra pela candidatura dela, seção 8.6).
create or replace function multiplica.campanha_abrir(p_acesso uuid)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  ca campanha;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  select * into ca from campanha where id = c.campanha_id;
  return jsonb_build_object(
    'campanha_id', ca.id,
    'candidatura', apresentacao(null, c.via_organizacao, ca.id) -> 'candidatura',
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
    'editaveis', jsonb_build_array('nome_urna', 'campos_cadastro', 'convite_texto', 'situacao'));
end $$;

-- Grava os ajustes. dados: nome_urna, campos_cadastro (lista), convite_texto, situacao (ativa ou suspensa).
-- Outra chave devolve campo_nao_editavel. Acesso total com edição. Grava no histórico o antes e o depois.
create or replace function multiplica.campanha_ajustar(p_acesso uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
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
end $$;

-- ---------- convite_abrir ----------
-- Igual à migração 16, com o texto curto do convite em "texto".
create or replace function multiplica.convite_abrir(p_slug text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  l link;
  c campanha;
  dono pessoa;
  cod text;
  msg text;
begin
  if not limite('convite_abrir', 120) then
    return falha_muitas();
  end if;
  begin
    l := link_ativo(p_slug);
    select * into c from campanha where id = l.campanha_id;
    select * into dono from pessoa where id = l.dono_pessoa and removido_em is null;
    insert into link_dia (slug, dia, visitas) values (l.slug, dia_br(now()), 1)
    on conflict (slug, dia) do update set visitas = link_dia.visitas + 1;
    return jsonb_build_object(
      'ok', true,
      'slug', l.slug,
      'tipo', l.tipo,
      'rotulo', case when l.tipo = 'nomeado' then l.rotulo end,
      'quem_chamou', case when dono.papel = 'candidato' then c.nome_urna else split_part(dono.nome, ' ', 1) end,
      'trazidas', case when l.tipo = 'pessoal' then
                    (select count(*) from pessoa f where f.indicado_por = dono.id and f.removido_em is null) end,
      'apresentacao', apresentacao(l.slug),
      'campos', to_jsonb(coalesce(c.campos_cadastro, '{}')),
      'texto', c.convite_texto,
      'termos', (select coalesce(jsonb_agg(jsonb_build_object('tipo', t.tipo, 'versao', t.versao, 'texto', t.texto,
                                                                'obrigatorio', t.tipo = 'cadastro') order by t.tipo), '[]')
                   from termo t
                  where t.versao = termo_vigente(t.tipo) and t.tipo <> 'organizacao'),
      'quem_ve', quem_ve(l.slug),
      'exclusao', 'Para parar as mensagens ou apagar o seu cadastro, use o seu link e escolha Meus dados.');
  exception when sqlstate 'P0001' then
    get stacked diagnostics cod = message_text, msg = pg_exception_detail;
    return falha(cod, msg);
  end;
end $$;

revoke execute on function multiplica.campanha_abrir(uuid) from public;
revoke execute on function multiplica.campanha_ajustar(uuid, jsonb) from public;
