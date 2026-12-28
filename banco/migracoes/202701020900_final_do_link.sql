-- Multiplica 74: a mensagem do link em uso ou reservado diz "final do link", como a tela. Só o texto muda, em 5 funções.

CREATE OR REPLACE FUNCTION multiplica.erro_de_gravacao(p_tabela text, p_restricao text, p_coluna text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  -- Coluna obrigatória vazia não traz o nome da restrição: vale tabela e coluna.
  r text := coalesce(nullif(p_restricao, ''), p_tabela || '.' || coalesce(p_coluna, ''));
begin
  case
    when r in ('perfil_nome_check', 'perfil.nome') then
      perform erro('perfil_nome_invalido', 'O nome do perfil tem de 3 a 40 caracteres.');
    when r in ('perfil_nome_campanha', 'perfil_nome_organizacao') then
      perform erro('perfil_repetido', 'Já existe um perfil com este nome. Escolha outro nome.');
    when r = 'perfil_destinos_validos' then
      perform erro('perfil_telas_invalidas', 'Escolha as telas do perfil na lista.');
    when r = 'perfil_financeiro_sem_restricao' then
      perform erro('perfil_financeiro_restrito', 'Quem vê só uma parte da rede não vê gastos. Tire Gastos ou abra a rede inteira.');
    when r = 'perfil_organizacao_regras' then
      perform erro('perfil_so_da_candidatura', 'O perfil da organização não fica preso à própria rede nem a uma região.');
    when r in ('regiao_nome_check', 'regiao.nome') then
      perform erro('regiao_nome_invalido', 'O nome da região tem de 2 a 60 caracteres.');
    when r = 'regiao_cor_check' then
      perform erro('regiao_cor_invalida', 'Escolha a cor da região no seletor. O formato é # e 6 algarismos ou letras de a até f.');
    when r in ('regiao_check', 'regiao_nivel_check', 'regiao.nivel') then
      perform erro('regiao_nivel_invalido', 'A região fica em 1 de 3 níveis. Só a do primeiro nível não tem região acima.');
    when r in ('gasto_valor_combinado_check', 'gasto.valor_combinado') then
      perform erro('valor_invalido', 'Informe o valor combinado em reais, 0 ou mais.');
    when r in ('pagamento_valor_check', 'pagamento.valor') then
      perform erro('valor_invalido', 'Informe o valor do pagamento em reais, maior que 0.');
    when r in ('gasto_contrato_arquivo_check', 'pagamento_comprovante_arquivo_check', 'organizacao_marca_logo_check') then
      perform erro('arquivo_invalido', 'O endereço do arquivo tem até 300 caracteres.');
    when r = 'link_pkey' then
      perform erro('slug_em_uso', 'Este final do link já está em uso. Escolha outro.');
    when r = 'link_rotulo_check' then
      perform erro('rotulo_invalido', 'O nome do convite tem de 2 a 60 caracteres.');
    when r = 'link.tipo' then
      perform erro('tipo_de_link_invalido', 'Escolha o tipo de link: nomeado ou de equipe.');
    when r = 'link_equipe_tem_perfil' then
      perform erro('perfil_obrigatorio', 'Escolha o perfil de quem entra por este convite.');
    when r in ('organizacao_marca_nome_check', 'organizacao_marca_tem_nome') then
      perform erro('marca_nome_invalido', 'O nome da marca tem de 2 a 80 caracteres.');
    when r = 'organizacao_responsavel_tem_nome' then
      perform erro('responsavel_vazio', 'Para mostrar o responsável, informe o nome dele.');
    else
      perform erro('dados_invalidos', 'Um campo veio fora do formato. Confira os dados.');
  end case;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.norm_slug(p text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  v text := lower(btrim(coalesce(p, '')));
begin
  if v !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' or v like '%--%' then
    perform erro('slug_invalido', 'Use de 3 a 40 letras sem acento, números ou hífen, sem espaço. Comece e termine com letra ou número.');
  end if;
  if exists (select 1 from palavra_reservada where palavra = v) then
    perform erro('slug_reservado', 'Este final do link é reservado. Escolha outro.');
  end if;
  return v;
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
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha));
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
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.slug_livre(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  v text;
  cod text;
  msg text;
begin
  perform conta_atual();
  begin
    v := norm_slug(p_slug);
  exception when sqlstate 'P0001' then
    get stacked diagnostics cod = message_text, msg = pg_exception_detail;
    return jsonb_build_object('livre', false, 'motivo', cod, 'mensagem', msg,
                              'sugestao', case when cod = 'slug_invalido' then slug_disponivel(slug_de_nome(p_slug)) end);
  end;
  if exists (select 1 from link where slug = v) then
    return jsonb_build_object('livre', false, 'slug', v, 'motivo', 'slug_em_uso',
                              'mensagem', 'Este final do link já está em uso. Escolha outro.', 'sugestao', slug_disponivel(v));
  end if;
  return jsonb_build_object('livre', true, 'slug', v);
end $function$;

notify pgrst, 'reload schema';
