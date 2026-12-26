-- Multiplica 58: as outras 4 funções com grant que deixavam sair erro cru de restrição passam por erro_de_gravacao (na 56).
-- A lista saiu da varredura da prova 37, que chama as 83 funções com entrada inválida.

CREATE OR REPLACE FUNCTION multiplica.gasto_incluir(p_acesso uuid, p_dados jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
  pes uuid := (p_dados ->> 'pessoa')::uuid;
  restricao text;
  coluna text;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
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

CREATE OR REPLACE FUNCTION multiplica.link_criar(p_acesso uuid, p_slug text, p_tipo text, p_rotulo text DEFAULT NULL::text, p_dono uuid DEFAULT NULL::uuid, p_perfil uuid DEFAULT NULL::uuid, p_validade timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
  restricao text;
  coluna text;
begin
  if c.organizacao_id is not null then
    perform erro('sem_permissao', 'A organização usa o próprio convite de candidatura.');
  end if;
  if p_tipo not in ('nomeado', 'equipe') then
    perform erro('tipo_de_link_invalido', 'Escolha o tipo de link: nomeado ou de equipe.');
  end if;
  if not (pode_area(c, 'convites') and c.editar and not c.so_rede and not c.preso_regiao) then
    -- Sem a permissão de editar convites, a pessoa cria só link nomeado com ela mesma como dona.
    if c.pessoa_id is null or p_tipo <> 'nomeado' or coalesce(p_dono, c.pessoa_id) <> c.pessoa_id then
      perform erro('sem_permissao', 'Seu perfil cria só link nomeado em seu nome.');
    end if;
    p_dono := c.pessoa_id;
  else
    if p_dono is not null then
      perform exigir_escopo(c, p_dono);
    end if;
    if p_tipo = 'equipe' then
      perform exigir_area(c, 'equipe', true);
      perform exigir_perfil_que_cabe(c, p_perfil);
    end if;
  end if;
  begin
    insert into link (slug, campanha_id, organizacao_id, dono_pessoa, tipo, rotulo, perfil_id, validade, criado_por)
    values (p_slug, c.campanha_id, c.via_organizacao, p_dono, p_tipo, nullif(btrim(p_rotulo), ''), p_perfil, p_validade, c.membro_id)
    returning * into l;
  exception when integrity_constraint_violation or data_exception then
    get stacked diagnostics restricao = constraint_name, coluna = column_name;
    perform erro_de_gravacao('link', restricao, coluna);
  end;
  perform auditar(c.membro_id, c.campanha_id, null, 'link_criar', 'link', l.slug, jsonb_build_object('tipo', p_tipo));
  return jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo);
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
