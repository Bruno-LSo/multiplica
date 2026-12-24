-- Multiplica 35: o perfil criado pela equipe abre o que a permissão dele diz.
-- Antes, Equipe, Ajustes, metas e Pedidos só abriam para o Acesso total, mesmo com o destino marcado no perfil.
-- 1. exigir_area: abre para o Acesso total e para o perfil criado que tem o destino. Gravar pede também "editar".
-- 2. Perfil que vê só uma parte da rede (a própria rede ou uma região) lê a parte dele e não grava nessas áreas.
-- 3. Ninguém dá mais do que tem: quem não é Acesso total só cria, muda e atribui perfil que cabe no seu, e não mexe no
--    acesso nem na senha de quem tem mais.
-- 4. Sem "ver dados pessoais", a Equipe vem sem nome, e-mail e pessoa.
-- Continuam só do Acesso total: papel, remoção e troca de indicador, regiões (mudam o que os outros veem), entrada numa
-- organização e criação de candidatura. O Histórico fica na migração 36.

-- Sem "set": a conta é embutida na consulta de quem chama.
create or replace function multiplica.pode_area(c multiplica.contexto, p_area text)
returns boolean language sql immutable
as $$
  select c.perfil_tipo = 'acesso_total'
      or (c.perfil_tipo = 'personalizado'
          and case p_area
                when 'equipe' then case when c.organizacao_id is null then 'equipe' else 'acessos' end
                -- A fila de pedidos fica na tela da lista de pessoas.
                when 'pedidos' then 'pessoas'
                else p_area end = any (coalesce(c.destinos, '{}')))
$$;

create or replace function multiplica.exigir_area(c multiplica.contexto, p_area text, p_gravar boolean)
returns void language plpgsql stable
set search_path = multiplica, pg_temp
as $$
begin
  if not pode_area(c, p_area) then
    perform erro('sem_permissao', 'Seu perfil não abre esta área. Peça a quem tem Acesso total.');
  end if;
  if p_gravar then
    perform exigir(c, 'editar');
    if c.so_rede or c.preso_regiao then
      perform erro('sem_permissao', 'Seu perfil vê só uma parte da rede. Esta mudança vale para a candidatura inteira.');
    end if;
  end if;
end $$;

-- O perfil dado cabe no de quem dá: mesmos destinos ou menos, mesmas permissões ou menos.
create or replace function multiplica.exigir_perfil_que_cabe(c multiplica.contexto, p_perfil uuid)
returns void language plpgsql stable
set search_path = multiplica, pg_temp
as $$
begin
  if c.perfil_tipo <> 'acesso_total' and exists (
    select 1 from perfil pf
     where pf.id = p_perfil
       and (pf.tipo = 'acesso_total'
            or not pf.destinos <@ (c.destinos || case when 'pessoas' = any (c.destinos) then array['minha_rede'] else '{}' end)
            or (pf.ver_dados_pessoais and not c.ver_dados) or (pf.editar and not c.editar)
            or (pf.financeiro and not c.financeiro))) then
    perform erro('perfil_acima_do_seu', 'Este perfil abre mais do que o seu. Peça a quem tem Acesso total.');
  end if;
end $$;

-- Acesso da equipe que quem pede enxerga. Perfil preso vê o próprio, os da região dele e os de pessoas da área dele.
create or replace function multiplica.acesso_no_alcance(c multiplica.contexto, m multiplica.membro)
returns boolean language sql stable
as $$
  select not (c.so_rede or c.preso_regiao)
      or m.id = c.membro_id
      or (c.preso_regiao and m.regiao_id = c.regiao_id)
      or (m.pessoa_id is not null and multiplica.no_escopo(c, m.pessoa_id))
$$;

-- Pedidos em aberto de pessoas da área de quem pede, mesmo de quem a equipe já tirou da rede.
create or replace function multiplica.pedidos_do_acesso(c multiplica.contexto)
returns setof multiplica.pedido_titular language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select t.*
    from pedido_titular t join pessoa p on p.id = t.pessoa_id
   where t.campanha_id = c.campanha_id and t.atendido_em is null and pode_area(c, 'pedidos')
     and (c.raiz is null or (p.caminho <@ c.raiz and p.caminho <> c.raiz))
     and (ctx_regiao(c) is null or p.municipio_cod in (select regiao_municipios(ctx_regiao(c))))
$$;

create or replace function multiplica.numeros_do_acesso(c multiplica.contexto)
returns jsonb language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select coalesce(jsonb_agg(case when x ->> 'chave' = 'pedidos_abertos'
                                 then x || jsonb_build_object('valor', (select count(*) from pedidos_do_acesso(c))) else x end order by i), '[]')
    from jsonb_array_elements(numeros(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id,
           case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end)) with ordinality as n (x, i)
   where x ->> 'chave' <> 'pedidos_abertos' or pode_area(c, 'pedidos')
$$;

create or replace function multiplica.equipe_listar(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir_area(c, 'equipe', false);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', m.id, 'conta', m.usuario, 'perfil_id', m.perfil_id, 'perfil', pf.nome,
             'regiao_id', m.regiao_id, 'pessoa_id', m.pessoa_id, 'ativo', m.ativo, 'criado_em', m.criado_em)
             || case when c.ver_dados then jsonb_build_object(
                  'nome', nome_mostrar(co.nome, co.nome_exibicao), 'nome_completo', co.nome, 'email', co.email,
                  'pessoa', (select nome_mostrar(nome, nome_exibicao) from pessoa where id = m.pessoa_id)) else '{}' end
           order by m.criado_em)
      from membro m join perfil pf on pf.id = m.perfil_id left join conta co on co.id = m.usuario
     where m.campanha_id is not distinct from c.campanha_id and m.organizacao_id is not distinct from c.organizacao_id
       and acesso_no_alcance(c, m)), '[]'::jsonb);
end $$;

create or replace function multiplica.equipe_incluir(p_acesso uuid, p_nome text, p_email text, p_perfil uuid, p_regiao uuid default null, p_pessoa uuid default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  g record;
  novo uuid;
begin
  perform exigir_area(c, 'equipe', true);
  perform exigir_perfil_que_cabe(c, p_perfil);
  select * into g from conta_garantir(p_nome, p_email, c.conta_id, c.membro_id, c.campanha_id, c.organizacao_id);
  begin
    insert into membro (usuario, campanha_id, organizacao_id, perfil_id, regiao_id, pessoa_id, criado_por)
    values (g.conta_id, c.campanha_id, c.organizacao_id, p_perfil, p_regiao, p_pessoa, c.membro_id) returning id into novo;
  exception when unique_violation then
    perform erro('ja_na_equipe', 'Esta conta já está na equipe.');
  end;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'equipe_incluir', 'membro', novo::text,
                  jsonb_build_object('perfil', p_perfil, 'conta', g.conta_id, 'conta_nova', g.senha is not null));
  return jsonb_strip_nulls(jsonb_build_object('acesso', novo, 'conta', g.conta_id, 'conta_nova', g.senha is not null,
                                              'senha_inicial', g.senha));
end $$;

create or replace function multiplica.equipe_mudar(p_acesso uuid, p_membro uuid, p_dados jsonb)
returns void language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir_area(c, 'equipe', true);
  if p_membro = c.membro_id then
    perform erro('nao_pode_a_si', 'Você não muda o próprio acesso. Peça a outra pessoa com Acesso total.');
  end if;
  if not exists (select 1 from membro where id = p_membro and campanha_id is not distinct from c.campanha_id
                                         and organizacao_id is not distinct from c.organizacao_id) then
    perform erro('fora_do_escopo', 'Este acesso não é da sua equipe.');
  end if;
  perform exigir_perfil_que_cabe(c, (select perfil_id from membro where id = p_membro));
  if p_dados ->> 'perfil' is not null then
    perform exigir_perfil_que_cabe(c, (p_dados ->> 'perfil')::uuid);
  end if;
  update membro set
    perfil_id = coalesce((p_dados ->> 'perfil')::uuid, perfil_id),
    regiao_id = case when p_dados ? 'regiao' then (p_dados ->> 'regiao')::uuid else regiao_id end,
    pessoa_id = case when p_dados ? 'pessoa' then (p_dados ->> 'pessoa')::uuid else pessoa_id end,
    ativo = coalesce((p_dados ->> 'ativo')::boolean, ativo)
  where id = p_membro;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'equipe_mudar', 'membro', p_membro::text, p_dados);
end $$;

create or replace function multiplica.equipe_senha_nova(p_acesso uuid, p_membro uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  m membro;
  s text;
begin
  perform exigir_area(c, 'equipe', true);
  select * into m from membro x
   where x.id = p_membro and x.campanha_id is not distinct from c.campanha_id
     and x.organizacao_id is not distinct from c.organizacao_id;
  if m.id is null then
    perform erro('fora_do_escopo', 'Este acesso não é da sua equipe.');
  end if;
  if m.usuario = c.conta_id then
    perform erro('nao_pode_a_si', 'Para trocar a sua senha, use Trocar senha.');
  end if;
  perform exigir_perfil_que_cabe(c, m.perfil_id);
  if exists (select 1 from plataforma_admin where conta_id = m.usuario)
     or exists (select 1 from membro x where x.usuario = m.usuario and x.ativo and x.id <> m.id) then
    perform erro('conta_em_outro_lugar', 'Esta conta tem acesso em outro lugar. Peça a senha nova à administração da plataforma.');
  end if;
  s := senha_nova_gravar(m.usuario, c.conta_id, c.membro_id, c.campanha_id, c.organizacao_id);
  return jsonb_build_object('conta', m.usuario, 'senha_inicial', s);
end $$;

create or replace function multiplica.perfil_listar(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir_area(c, 'equipe', false);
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
  perform exigir_area(c, 'equipe', true);
  if c.organizacao_id is not null then
    insert into perfil (organizacao_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro)
    values (c.organizacao_id, btrim(p_dados ->> 'nome'), 'personalizado',
            coalesce(array(select jsonb_array_elements_text(p_dados -> 'destinos')), '{}'),
            coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, false), coalesce((p_dados ->> 'editar')::boolean, false),
            coalesce((p_dados ->> 'financeiro')::boolean, false))
    returning id into novo;
  else
    insert into perfil (campanha_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro, so_propria_rede, preso_a_regiao)
    values (c.campanha_id, btrim(p_dados ->> 'nome'), 'personalizado',
            coalesce(array(select jsonb_array_elements_text(p_dados -> 'destinos')), '{}'),
            coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, false), coalesce((p_dados ->> 'editar')::boolean, false),
            coalesce((p_dados ->> 'financeiro')::boolean, false), coalesce((p_dados ->> 'so_propria_rede')::boolean, false),
            coalesce((p_dados ->> 'preso_a_regiao')::boolean, false))
    returning id into novo;
  end if;
  -- Confere depois de gravar, com o perfil pronto. O erro desfaz a inclusão.
  perform exigir_perfil_que_cabe(c, novo);
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'perfil_criar', 'perfil', novo::text, p_dados);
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
  perform exigir_area(c, 'equipe', true);
  select * into pf from perfil
   where id = p_perfil and campanha_id is not distinct from c.campanha_id and organizacao_id is not distinct from c.organizacao_id;
  if pf.id is null then
    perform erro('fora_do_escopo', 'Este perfil não é desta campanha ou organização.');
  end if;
  if pf.fixo then
    perform erro('perfil_fixo', 'Os perfis fixos não mudam. Crie um perfil novo.');
  end if;
  perform exigir_perfil_que_cabe(c, p_perfil);
  update perfil set
    nome = coalesce(btrim(p_dados ->> 'nome'), nome),
    destinos = coalesce(case when p_dados ? 'destinos' then array(select jsonb_array_elements_text(p_dados -> 'destinos')) end, destinos),
    ver_dados_pessoais = coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, ver_dados_pessoais),
    editar = coalesce((p_dados ->> 'editar')::boolean, editar),
    financeiro = coalesce((p_dados ->> 'financeiro')::boolean, financeiro),
    so_propria_rede = coalesce((p_dados ->> 'so_propria_rede')::boolean, so_propria_rede),
    preso_a_regiao = coalesce((p_dados ->> 'preso_a_regiao')::boolean, preso_a_regiao)
  where id = p_perfil;
  perform exigir_perfil_que_cabe(c, p_perfil);
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'perfil_mudar', 'perfil', p_perfil::text, p_dados);
end $$;

create or replace function multiplica.campanha_abrir(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  ca campanha;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'ajustes', false);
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
end $$;

create or replace function multiplica.meta_gravar(p_acesso uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  tipo text := d ->> 'alvo_tipo';
  alvo text := nullif(btrim(d ->> 'alvo_id'), '');
  qtd integer;
  v_ate date;
  ufs text[];
  antes jsonb;
  id_meta uuid;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'ajustes', true);
  if jsonb_typeof(d) <> 'object' or coalesce(tipo, '') not in ('campanha', 'regiao', 'municipio', 'pessoa') then
    perform erro('alvo_invalido', 'Escolha o alvo da meta: campanha, região, município ou pessoa.');
  end if;
  begin
    qtd := (d ->> 'pessoas')::integer;
    v_ate := nullif(d ->> 'ate', '')::date;
  exception when invalid_text_representation or numeric_value_out_of_range or invalid_datetime_format
                 or datetime_field_overflow then
    perform erro('meta_invalida', 'Informe a meta em pessoas (número inteiro maior que 0) e a data no formato AAAA-MM-DD.');
  end;
  if qtd is null or qtd <= 0 then
    perform erro('meta_invalida', 'Informe a meta em pessoas (número inteiro maior que 0) e a data no formato AAAA-MM-DD.');
  end if;

  if tipo = 'campanha' then
    if alvo is not null then
      perform erro('alvo_invalido', 'A meta da campanha não leva alvo_id.');
    end if;
    select jsonb_build_object('pessoas', meta_pessoas, 'ate', meta_ate) into antes from campanha where id = c.campanha_id;
    update campanha set meta_pessoas = qtd, meta_ate = v_ate where id = c.campanha_id;
    id_meta := c.campanha_id;
  else
    if tipo = 'regiao' then
      if not exists (select 1 from regiao where id::text = alvo and campanha_id = c.campanha_id) then
        perform erro('alvo_invalido', 'Esta região não é da campanha.');
      end if;
    elsif tipo = 'municipio' then
      select campanha.ufs into ufs from campanha where id = c.campanha_id;
      if not exists (select 1 from municipio m where m.cod_ibge = alvo and (cardinality(ufs) = 0 or m.uf = any (ufs))) then
        perform erro('alvo_invalido', 'Este município não existe ou fica fora da área da candidatura.');
      end if;
    else
      begin
        perform exigir_escopo(c, alvo::uuid);
      exception when invalid_text_representation then
        perform erro('alvo_invalido', 'Escolha a pessoa na lista.');
      end;
    end if;
    select jsonb_build_object('pessoas', m.pessoas, 'ate', m.ate), m.id into antes, id_meta
      from meta m
     where m.campanha_id = c.campanha_id and m.alvo_tipo = tipo and m.alvo_id = alvo and m.removido_em is null
       for update;
    if id_meta is null then
      insert into meta (campanha_id, alvo_tipo, alvo_id, pessoas, ate, criado_por)
      values (c.campanha_id, tipo, alvo, qtd, v_ate, c.membro_id) returning id into id_meta;
    else
      update meta set pessoas = qtd, ate = v_ate where id = id_meta;
    end if;
  end if;
  perform auditar(c.membro_id, c.campanha_id, null, 'meta_gravar', 'meta', id_meta::text,
                  jsonb_build_object('alvo_tipo', tipo, 'alvo_id', alvo, 'pessoas', qtd, 'ate', v_ate, 'antes', antes));
  return jsonb_build_object('meta', id_meta, 'alvo_tipo', tipo, 'alvo_id', alvo, 'pessoas', qtd, 'ate', v_ate);
end $$;

create or replace function multiplica.meta_tirar(p_acesso uuid, p_meta uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  m meta;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'ajustes', true);
  if p_meta = c.campanha_id then
    if not exists (select 1 from campanha where id = c.campanha_id and meta_pessoas is not null) then
      perform erro('meta_nao_existe', 'Esta meta não existe na campanha.');
    end if;
    update campanha set meta_pessoas = null, meta_ate = null where id = c.campanha_id;
    perform auditar(c.membro_id, c.campanha_id, null, 'meta_tirar', 'meta', p_meta::text, jsonb_build_object('alvo_tipo', 'campanha'));
  else
    update meta set removido_em = now()
     where id = p_meta and campanha_id = c.campanha_id and removido_em is null
    returning * into m;
    if m.id is null then
      perform erro('meta_nao_existe', 'Esta meta não existe na campanha.');
    end if;
    perform auditar(c.membro_id, c.campanha_id, null, 'meta_tirar', 'meta', p_meta::text,
                    jsonb_build_object('alvo_tipo', m.alvo_tipo, 'alvo_id', m.alvo_id, 'pessoas', m.pessoas));
  end if;
  return jsonb_build_object('meta', p_meta, 'removida', true);
end $$;

create or replace function multiplica.organizacao_ajustar(p_acesso uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  o organizacao;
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
  update organizacao set
    exibicao = coalesce(p_dados ->> 'exibicao', exibicao),
    marca_nome = case when p_dados ? 'marca_nome' then nullif(btrim(p_dados ->> 'marca_nome'), '') else marca_nome end,
    marca_logo = case when p_dados ? 'marca_logo' then nullif(btrim(p_dados ->> 'marca_logo'), '') else marca_logo end,
    responsavel_nome = case when p_dados ? 'responsavel_nome' then norm_nome(p_dados ->> 'responsavel_nome') else responsavel_nome end
  where id = o.id;
  perform auditar(c.membro_id, null, c.organizacao_id, 'organizacao_ajustar', 'organizacao', o.id::text, p_dados);
  return apresentacao(null, o.id, null);
end $$;

create or replace function multiplica.titular_listar(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  linhas jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'pedidos', false);
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'pedido', t.id, 'tipo', t.tipo, 'pessoa_id', t.pessoa_id,
           'nome', case when c.ver_dados then nome_mostrar(p.nome, p.nome_exibicao) end,
           'nome_completo', case when c.ver_dados then p.nome end,
           'pedido_em', t.pedido_em, 'prazo_em', t.prazo_em, 'vencido', t.prazo_em < now()))
         order by t.prazo_em, t.id), '[]')
    into linhas
    from pedidos_do_acesso(c) t join pessoa p on p.id = t.pessoa_id;
  perform auditar(c.membro_id, c.campanha_id, null, 'titular_listar', 'pedido_titular', null,
                  jsonb_build_object('linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('total', jsonb_array_length(linhas), 'linhas', linhas);
end $$;

create or replace function multiplica.titular_atender(p_acesso uuid, p_pedido uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  t pedido_titular;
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
    perform pessoa_anonimizar(t.pessoa_id);
  end if;
  update pedido_titular set atendido_em = now(), atendido_por = c.membro_id where id = t.id;
  perform auditar(c.membro_id, c.campanha_id, null, 'titular_atender', 'pedido_titular', t.id::text,
                  jsonb_build_object('tipo', t.tipo, 'pessoa', t.pessoa_id));
  return jsonb_build_object('pedido', t.id, 'tipo', t.tipo, 'atendido_em', now());
end $$;

revoke execute on function multiplica.pode_area(multiplica.contexto, text), multiplica.exigir_area(multiplica.contexto, text, boolean),
  multiplica.exigir_perfil_que_cabe(multiplica.contexto, uuid), multiplica.acesso_no_alcance(multiplica.contexto, multiplica.membro)
  from public, anon, authenticated;
