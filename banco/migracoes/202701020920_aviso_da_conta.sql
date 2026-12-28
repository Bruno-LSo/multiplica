-- Multiplica 76: quem ganha conta ou senha nova recebe 1 e-mail, sem a senha.
-- O aviso sai dos 2 lugares por onde toda conta e toda senha nova passam: conta_garantir e senha_nova_gravar.
-- As 9 funções que devolvem a senha inicial dizem também o que houve com o aviso, em aviso_email:
-- pedido, recusado_limite, falhou ou nao_configurado. O envio nunca desfaz a criação (email_enviar não levanta erro).

create or replace function multiplica.conta_avisar(p_tipo text, p_email text)
returns void language sql volatile
set search_path = multiplica, pg_temp
as $$ select set_config('multiplica.aviso_email', email_enviar(p_tipo, p_email), true) $$;

-- O que houve com o aviso desta gravação; nulo quando a conta já existia.
create or replace function multiplica.aviso_email()
returns text language sql stable
set search_path = pg_catalog
as $$ select nullif(current_setting('multiplica.aviso_email', true), '') $$;

revoke execute on function multiplica.conta_avisar(text, text),
  multiplica.aviso_email()
  from public, anon, authenticated;

CREATE OR REPLACE FUNCTION multiplica.conta_garantir(p_nome text, p_email text, p_por uuid, p_membro uuid DEFAULT NULL::uuid, p_campanha uuid DEFAULT NULL::uuid, p_organizacao uuid DEFAULT NULL::uuid, OUT conta_id uuid, OUT senha text)
 RETURNS record
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  e text := norm_email(p_email);
begin
  perform set_config('multiplica.aviso_email', '', true);
  if e is null then
    perform erro('email_obrigatorio', 'Informe o e-mail da pessoa.');
  end if;
  select c.id into conta_id from conta c where c.email = e;
  if conta_id is not null then
    senha := null;
    return;
  end if;
  senha := senha_inicial();
  insert into conta (email, nome, senha_hash, trocar_senha, criada_por)
  values (e, norm_nome(p_nome), extensions.crypt(senha, extensions.gen_salt('bf', 10)), true, p_por)
  returning id into conta_id;
  perform auditar_conta(p_por, 'senha_nova', conta_id, jsonb_build_object('conta_nova', true), p_membro, p_campanha,
                        p_organizacao);
  perform conta_avisar('conta_nova', e);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.senha_nova_gravar(p_conta uuid, p_por uuid, p_membro uuid DEFAULT NULL::uuid, p_campanha uuid DEFAULT NULL::uuid, p_organizacao uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  s text := senha_inicial();
begin
  update conta set senha_hash = extensions.crypt(s, extensions.gen_salt('bf', 10)), trocar_senha = true
   where id = p_conta;
  -- Quem recebe a senha nova entra na hora, mesmo da origem que errou.
  delete from entrada_espera where email_hash = (select email_hash(c.email) from conta c where c.id = p_conta);
  update sessao set encerrada_em = now() where conta_id = p_conta and encerrada_em is null;
  perform auditar_conta(p_por, 'senha_nova', p_conta, '{}', p_membro, p_campanha, p_organizacao);
  perform conta_avisar('senha_nova', (select c.email from conta c where c.id = p_conta));
  return s;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.equipe_incluir(p_acesso uuid, p_nome text, p_email text, p_perfil uuid, p_regiao uuid DEFAULT NULL::uuid, p_pessoa uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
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
                                              'senha_inicial', g.senha, 'aviso_email', aviso_email()));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.equipe_senha_nova(p_acesso uuid, p_membro uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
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
  return jsonb_build_object('conta', m.usuario, 'senha_inicial', s, 'aviso_email', aviso_email());
end $function$;

CREATE OR REPLACE FUNCTION multiplica.equipe_pedido_aprovar(p_acesso uuid, p_pedido uuid, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  t pedido_acesso := pedido_acesso_travar(c, p_pedido);
  d jsonb := coalesce(p_dados, '{}');
  p pessoa;
  v_perfil uuid;
  v_regiao uuid;
  g record;
  novo uuid;
begin
  if jsonb_typeof(d) <> 'object' or d - 'email' - 'perfil' - 'regiao' <> '{}' then
    perform erro('dados_invalidos', 'Na aprovação, informe só e-mail, perfil e região.');
  end if;
  begin
    v_perfil := coalesce(nullif(d ->> 'perfil', '')::uuid, t.perfil_id);
    v_regiao := nullif(d ->> 'regiao', '')::uuid;
  exception when invalid_text_representation then
    perform erro('dados_invalidos', 'Confira o perfil e a região.');
  end;
  select * into p from pessoa where id = t.pessoa_id and removido_em is null;
  if p.id is null then
    perform erro('pessoa_fora_da_rede', 'Esta pessoa saiu da rede. Recuse o pedido.');
  end if;
  perform exigir_perfil_que_cabe(c, v_perfil);
  select * into g from conta_garantir(p.nome, coalesce(norm_email(d ->> 'email'), t.email), c.conta_id, c.membro_id, c.campanha_id, null);
  begin
    insert into membro (usuario, campanha_id, perfil_id, regiao_id, pessoa_id, criado_por)
    values (g.conta_id, c.campanha_id, v_perfil, v_regiao, p.id, c.membro_id) returning id into novo;
  exception when unique_violation then
    perform erro('ja_na_equipe', 'Esta conta já está na equipe.');
  end;
  update pedido_acesso set situacao = 'aprovado', decidido_em = now(), decidido_por = c.membro_id, membro_id = novo where id = t.id;
  perform auditar(c.membro_id, c.campanha_id, null, 'equipe_pedido_aprovar', 'pedido_acesso', t.id::text,
                  jsonb_build_object('pessoa', p.id, 'perfil', v_perfil, 'membro', novo, 'conta', g.conta_id, 'conta_nova', g.senha is not null));
  return jsonb_strip_nulls(jsonb_build_object('pedido', t.id, 'situacao', 'aprovado', 'acesso', novo, 'conta', g.conta_id,
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha, 'aviso_email', aviso_email()));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.organizacao_candidatura_criar(p_acesso uuid, p_dados jsonb, p_admin_nome text, p_admin_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  o organizacao;
  ca campanha;
  g record;
  novo uuid;
begin
  perform exigir(c, 'organizacao');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os dados da candidatura.');
  end if;
  select * into o from organizacao where id = c.organizacao_id;
  begin
    insert into campanha (nome, nome_urna, cargo, numero, partido_sigla, eleicao_ano, ufs, municipio_cod, slug,
                          meta_pessoas, campos_cadastro)
    values (btrim(d ->> 'nome'), btrim(d ->> 'nome_urna'), d ->> 'cargo', nullif(btrim(d ->> 'numero'), ''),
            coalesce(o.partido_sigla, nullif(upper(btrim(d ->> 'partido_sigla')), '')),
            coalesce((d ->> 'eleicao_ano')::smallint, extract(year from now())::smallint),
            case when jsonb_typeof(d -> 'ufs') = 'array' then array(select jsonb_array_elements_text(d -> 'ufs')) else '{}' end,
            nullif(btrim(d ->> 'municipio'), ''), d ->> 'slug', (d ->> 'meta_pessoas')::integer,
            case when jsonb_typeof(d -> 'campos_cadastro') = 'array'
                 then array(select jsonb_array_elements_text(d -> 'campos_cadastro')) else '{}' end)
    returning * into ca;
  exception
    when unique_violation then
      perform erro('slug_em_uso', 'Este final do link já está em uso. Escolha outro.');
    when check_violation or not_null_violation or foreign_key_violation or invalid_text_representation
         or numeric_value_out_of_range then
      perform erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.');
  end;
  insert into organizacao_campanha (organizacao_id, campanha_id) values (o.id, ca.id);
  select * into g from conta_garantir(p_admin_nome, p_admin_email, c.conta_id, c.membro_id, ca.id, o.id);
  insert into membro (usuario, campanha_id, perfil_id, criado_por)
  values (g.conta_id, ca.id, (select id from perfil where campanha_id = ca.id and tipo = 'acesso_total' and fixo), c.membro_id)
  returning id into novo;
  perform auditar(c.membro_id, ca.id, o.id, 'organizacao_candidatura_criar', 'campanha', ca.id::text,
                  jsonb_build_object('nome_urna', ca.nome_urna, 'cargo', ca.cargo, 'conta', g.conta_id,
                                     'conta_nova', g.senha is not null));
  return jsonb_strip_nulls(jsonb_build_object('campanha_id', ca.id, 'slug', ca.slug, 'acesso', novo, 'conta', g.conta_id,
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha, 'aviso_email', aviso_email()));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.plataforma_acesso_incluir(p_alvo uuid, p_nome text, p_email text, p_perfil uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := exigir_plataforma();
  pf perfil;
  g record;
  novo uuid;
begin
  select * into pf from perfil where id = p_perfil and (organizacao_id = p_alvo or campanha_id = p_alvo)
     -- a permissão financeira de um perfil criado só o Acesso total dá
     and not perfil_oculto(null, perfil);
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
                                              'senha_inicial', g.senha, 'aviso_email', aviso_email()));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.plataforma_admin_incluir(p_nome text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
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
  return jsonb_strip_nulls(jsonb_build_object('conta', g.conta_id, 'conta_nova', g.senha is not null, 'senha_inicial', g.senha, 'aviso_email', aviso_email()));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.plataforma_iniciar(p_nome text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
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
  return jsonb_build_object('conta', g.conta_id, 'senha_inicial', s, 'aviso_email', aviso_email());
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
    insert into organizacao (tipo, nome, partido_sigla, exibicao, marca_nome, responsavel_nome, slug)
    values (d ->> 'tipo', btrim(d ->> 'nome'),
            case when d ->> 'tipo' = 'partido' then nullif(upper(btrim(d ->> 'partido_sigla')), '') end,
            coalesce(nullif(d ->> 'exibicao', ''), case when d ->> 'tipo' = 'partido' then 'marca' else 'nada' end),
            coalesce(nullif(btrim(d ->> 'marca_nome'), ''), btrim(d ->> 'nome')),
            case when coalesce(d ->> 'responsavel_nome', '') <> '' then norm_nome(d ->> 'responsavel_nome') end,
            d ->> 'slug')
    returning * into o;
  exception
    when unique_violation then
      perform erro('slug_em_uso', 'Este final do link já está em uso. Escolha outro.');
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
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha, 'aviso_email', aviso_email()));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.plataforma_senha_nova(p_conta uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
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
  return jsonb_build_object('conta', p_conta, 'senha_inicial', s, 'aviso_email', aviso_email());
end $function$;

notify pgrst, 'reload schema';
