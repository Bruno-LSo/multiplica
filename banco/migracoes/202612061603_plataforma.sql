-- Multiplica 17: administração da plataforma (PROJETO.md, seção 8.3, decisão D16).
-- O administrador da plataforma administra tudo e vê números e histórico de tudo. Nenhuma função daqui devolve
-- nome, celular ou ficha de apoiador: esse dado só sai pelas funções da campanha, onde a conta também é membro.
-- Nenhuma saída traz partido nem número de urna.

-- Exige administrador da plataforma. Devolve a conta.
create or replace function multiplica.exigir_plataforma()
returns uuid language plpgsql volatile
set search_path = multiplica, pg_temp
as $$
declare
  u uuid := conta_atual();
begin
  if not exists (select 1 from plataforma_admin where conta_id = u) then
    perform erro('sem_permissao', 'Só a administração da plataforma faz isso.');
  end if;
  return u;
end $$;

-- Linha de candidatura com os números da conta única (a mesma de organizacao_resumo).
create or replace function multiplica.plataforma_candidatura_json(p_campanha uuid)
returns jsonb language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select jsonb_build_object('campanha_id', ca.id, 'nome_urna', ca.nome_urna, 'cargo', (select nome from cargo where chave = ca.cargo),
                            'slug', ca.slug, 'situacao', ca.situacao,
                            'numeros', numeros(ca.id, null, null, null, 'organizacao'))
    from campanha ca where ca.id = p_campanha
$$;

-- Primeiro administrador. Sem grant: só o dono do banco executa, 1 vez. Devolve a senha inicial 1 vez.
create or replace function multiplica.plataforma_iniciar(p_nome text, p_email text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  g record;
  s text;
begin
  if exists (select 1 from plataforma_admin) then
    perform erro('plataforma_ja_iniciada', 'A plataforma já tem administrador. Peça a ele que inclua você.');
  end if;
  select * into g from conta_garantir(p_nome, p_email, null);
  s := coalesce(g.senha, senha_nova_gravar(g.conta_id, null));
  insert into plataforma_admin (conta_id) values (g.conta_id);
  perform auditar_conta(null, 'plataforma_iniciar', g.conta_id);
  return jsonb_build_object('conta', g.conta_id, 'senha_inicial', s);
end $$;

-- Uma linha por organização (com as candidaturas dela) e uma por candidatura avulsa, com os números.
create or replace function multiplica.plataforma_resumo()
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
begin
  perform exigir_plataforma();
  return jsonb_build_object(
    'organizacoes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'organizacao_id', o.id, 'tipo', o.tipo, 'nome', o.nome, 'slug', o.slug, 'ativo', o.ativo,
               'candidaturas', coalesce((
                 select jsonb_agg(plataforma_candidatura_json(oc.campanha_id) || jsonb_build_object('desde', oc.desde)
                                  order by ca.nome_urna)
                   from organizacao_campanha oc join campanha ca on ca.id = oc.campanha_id
                  where oc.organizacao_id = o.id and oc.situacao = 'ativa'), '[]'::jsonb))
             order by o.nome)
        from organizacao o), '[]'::jsonb),
    'avulsas', coalesce((
      select jsonb_agg(plataforma_candidatura_json(ca.id) order by ca.nome_urna)
        from campanha ca
       where not exists (select 1 from organizacao_campanha oc where oc.campanha_id = ca.id and oc.situacao = 'ativa')),
      '[]'::jsonb));
end $$;

-- Cria Partido ou Frente e o primeiro Acesso total. Devolve a senha inicial 1 vez.
-- dados: tipo, nome, partido_sigla (Partido), exibicao, marca_nome, marca_logo, responsavel_nome, slug.
create or replace function multiplica.plataforma_organizacao_criar(p_dados jsonb, p_admin_nome text, p_admin_email text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
            case when d ->> 'tipo' = 'partido' then 'marca' else coalesce(nullif(d ->> 'exibicao', ''), 'marca') end,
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
end $$;

-- Ativa, desativa e renomeia a organização. dados: nome, ativo.
create or replace function multiplica.plataforma_organizacao_mudar(p_organizacao uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
  o organizacao;
begin
  begin
    update organizacao set nome = coalesce(nullif(btrim(p_dados ->> 'nome'), ''), nome),
                           ativo = coalesce((p_dados ->> 'ativo')::boolean, ativo)
     where id = p_organizacao returning * into o;
  exception when check_violation or invalid_text_representation then
    perform erro('dados_invalidos', 'Confira o nome (de 3 a 80 caracteres) e a situação.');
  end;
  if o.id is null then
    perform erro('organizacao_nao_existe', 'Esta organização não existe.');
  end if;
  perform auditar_conta(u, 'plataforma_organizacao_mudar', null, coalesce(p_dados, '{}'), null, null, o.id);
  return jsonb_build_object('organizacao_id', o.id, 'nome', o.nome, 'ativo', o.ativo);
end $$;

-- Ativa, suspende, encerra e renomeia a candidatura. dados: nome, nome_urna, situacao (ativa, suspensa, encerrada).
create or replace function multiplica.plataforma_candidatura_mudar(p_campanha uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
  ca campanha;
begin
  begin
    update campanha set nome = coalesce(nullif(btrim(p_dados ->> 'nome'), ''), nome),
                        nome_urna = coalesce(nullif(btrim(p_dados ->> 'nome_urna'), ''), nome_urna),
                        situacao = coalesce(nullif(p_dados ->> 'situacao', ''), situacao)
     where id = p_campanha returning * into ca;
  exception when check_violation then
    perform erro('dados_invalidos', 'Confira o nome, o nome de urna e a situação: ativa, suspensa ou encerrada.');
  end;
  if ca.id is null then
    perform erro('campanha_nao_existe', 'Esta candidatura não existe.');
  end if;
  perform auditar_conta(u, 'plataforma_candidatura_mudar', null, coalesce(p_dados, '{}'), null, ca.id, null);
  return jsonb_build_object('campanha_id', ca.id, 'nome_urna', ca.nome_urna, 'situacao', ca.situacao);
end $$;

-- Acessos de uma organização ou candidatura. Sem alvo: os administradores da plataforma.
create or replace function multiplica.plataforma_acessos(p_alvo uuid default null)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
begin
  perform exigir_plataforma();
  if p_alvo is null then
    return coalesce((select jsonb_agg(jsonb_build_object('conta', co.id, 'nome', co.nome, 'email', co.email, 'ativo', co.ativo,
                                                         'desde', a.criada_em) order by co.nome)
                       from plataforma_admin a join conta co on co.id = a.conta_id), '[]'::jsonb);
  end if;
  if not exists (select 1 from organizacao where id = p_alvo) and not exists (select 1 from campanha where id = p_alvo) then
    perform erro('alvo_nao_existe', 'Escolha uma organização ou uma candidatura.');
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('acesso', m.id, 'conta', co.id, 'nome', co.nome, 'email', co.email,
                                        'perfil_id', pf.id, 'perfil', pf.nome, 'perfil_tipo', pf.tipo, 'ativo', m.ativo,
                                        'conta_ativa', co.ativo, 'criado_em', m.criado_em) order by m.criado_em)
      from membro m join conta co on co.id = m.usuario join perfil pf on pf.id = m.perfil_id
     where m.organizacao_id = p_alvo or m.campanha_id = p_alvo), '[]'::jsonb);
end $$;

-- Dá acesso em qualquer organização ou candidatura. Conta nova recebe senha inicial, devolvida 1 vez.
create or replace function multiplica.plataforma_acesso_incluir(p_alvo uuid, p_nome text, p_email text, p_perfil uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
  pf perfil;
  g record;
  novo uuid;
begin
  select * into pf from perfil where id = p_perfil and (organizacao_id = p_alvo or campanha_id = p_alvo);
  if pf.id is null then
    perform erro('perfil_de_outro_lugar', 'O perfil não é desta organização ou candidatura.');
  end if;
  select * into g from conta_garantir(p_nome, p_email, u, null, pf.campanha_id, pf.organizacao_id);
  begin
    insert into membro (usuario, campanha_id, organizacao_id, perfil_id)
    values (g.conta_id, pf.campanha_id, pf.organizacao_id, pf.id) returning id into novo;
  exception when unique_violation then
    perform erro('ja_na_equipe', 'Esta conta já tem acesso aqui. Para mudar, use equipe_mudar ou tire o acesso.');
  end;
  perform auditar_conta(u, 'plataforma_acesso_incluir', g.conta_id,
                        jsonb_build_object('acesso', novo, 'perfil', pf.id, 'conta_nova', g.senha is not null),
                        null, pf.campanha_id, pf.organizacao_id);
  return jsonb_strip_nulls(jsonb_build_object('acesso', novo, 'conta', g.conta_id, 'conta_nova', g.senha is not null,
                                              'senha_inicial', g.senha));
end $$;

-- Tira um acesso (fica inativo, nada se apaga).
create or replace function multiplica.plataforma_acesso_tirar(p_membro uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
  m membro;
begin
  update membro set ativo = false where id = p_membro returning * into m;
  if m.id is null then
    perform erro('acesso_nao_existe', 'Este acesso não existe.');
  end if;
  perform auditar_conta(u, 'plataforma_acesso_tirar', m.usuario, jsonb_build_object('acesso', m.id),
                        null, m.campanha_id, m.organizacao_id);
  return jsonb_build_object('acesso', m.id, 'ativo', false);
end $$;

-- Senha inicial nova para qualquer conta. Encerra as sessões da conta. Devolve a senha 1 vez.
create or replace function multiplica.plataforma_senha_nova(p_conta uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
  s text;
begin
  if not exists (select 1 from conta where id = p_conta) then
    perform erro('conta_nao_existe', 'Esta conta não existe.');
  end if;
  if p_conta = u then
    perform erro('nao_pode_a_si', 'Para trocar a sua senha, use Trocar senha.');
  end if;
  s := senha_nova_gravar(p_conta, u);
  return jsonb_build_object('conta', p_conta, 'senha_inicial', s);
end $$;

-- Inclui administrador da plataforma. Conta nova recebe senha inicial, devolvida 1 vez.
create or replace function multiplica.plataforma_admin_incluir(p_nome text, p_email text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
  g record;
begin
  select * into g from conta_garantir(p_nome, p_email, u);
  if exists (select 1 from plataforma_admin where conta_id = g.conta_id) then
    perform erro('ja_administrador', 'Esta conta já administra a plataforma.');
  end if;
  insert into plataforma_admin (conta_id, criada_por) values (g.conta_id, u);
  perform auditar_conta(u, 'plataforma_admin_incluir', g.conta_id, jsonb_build_object('conta_nova', g.senha is not null));
  return jsonb_strip_nulls(jsonb_build_object('conta', g.conta_id, 'conta_nova', g.senha is not null, 'senha_inicial', g.senha));
end $$;

-- Tira administrador da plataforma. O último não sai.
create or replace function multiplica.plataforma_admin_tirar(p_conta uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
  n integer;
begin
  perform 1 from plataforma_admin for update;
  if not exists (select 1 from plataforma_admin where conta_id = p_conta) then
    perform erro('nao_e_administrador', 'Esta conta não administra a plataforma.');
  end if;
  select count(*) into n from plataforma_admin;
  if n <= 1 then
    perform erro('ultimo_administrador', 'A plataforma precisa de 1 administrador ou mais. Inclua outro antes de tirar este.');
  end if;
  delete from plataforma_admin where conta_id = p_conta;
  perform auditar_conta(u, 'plataforma_admin_tirar', p_conta);
  return jsonb_build_object('conta', p_conta, 'administradores', n - 1);
end $$;

-- Histórico de tudo. Filtro: acao, alvo_tipo, campanha, organizacao, conta, desde, ate. 50 por página.
create or replace function multiplica.plataforma_historico(p_filtro jsonb default '{}', p_pagina integer default 1)
returns jsonb language plpgsql stable security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
begin
  perform exigir_plataforma();
  begin
    perform (f ->> 'campanha')::uuid, (f ->> 'organizacao')::uuid, (f ->> 'conta')::uuid, (f ->> 'desde')::date, (f ->> 'ate')::date;
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end;
  return (
    with h as (
      select a.* from auditoria a
       where (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (f ->> 'campanha' is null or a.campanha_id = (f ->> 'campanha')::uuid)
         and (f ->> 'organizacao' is null or a.organizacao_id = (f ->> 'organizacao')::uuid)
         and (f ->> 'conta' is null or a.conta_id = (f ->> 'conta')::uuid)
         and (f ->> 'desde' is null or a.quando >= (f ->> 'desde')::date)
         and (f ->> 'ate' is null or a.quando < (f ->> 'ate')::date + 1))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'pagina', pg,
      'por_pagina', 50,
      'linhas', (select coalesce(jsonb_agg(jsonb_build_object(
                   'quando', x.quando,
                   'quem', coalesce((select co.email from conta co where co.id = x.conta_id),
                                    (select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro)),
                   'campanha_id', x.campanha_id, 'organizacao_id', x.organizacao_id,
                   'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'alvo_id', x.alvo_id, 'detalhe', x.detalhe)
                   order by x.quando desc, x.id desc), '[]')
                   from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) x)));
end $$;
