-- Multiplica 56: 1 regra só para o erro de restrição, e o nome do perfil passa por ela.
-- erro_de_gravacao recebe a tabela, a restrição e a coluna do erro do banco e devolve o código e a mensagem que diz a regra.
-- Entrada inválida em perfil_criar e perfil_mudar deixava sair o erro cru 23514 ou 23502. As regras das tabelas não mudam.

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
      perform erro('slug_em_uso', 'Este endereço já está em uso. Escolha outro.');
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

revoke execute on function multiplica.erro_de_gravacao(text, text, text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION multiplica.perfil_criar(p_acesso uuid, p_dados jsonb)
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
  perform exigir_area(c, 'equipe', true);
  begin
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
  exception when integrity_constraint_violation or data_exception then
    get stacked diagnostics restricao = constraint_name, coluna = column_name;
    perform erro_de_gravacao('perfil', restricao, coluna);
  end;
  -- Confere depois de gravar, com o perfil pronto. O erro desfaz a inclusão.
  perform exigir_perfil_que_cabe(c, novo);
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'perfil_criar', 'perfil', novo::text, p_dados);
  return novo;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.perfil_mudar(p_acesso uuid, p_perfil uuid, p_dados jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  pf perfil;
  restricao text;
  coluna text;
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
  begin
    update perfil set
      nome = coalesce(btrim(p_dados ->> 'nome'), nome),
      destinos = coalesce(case when p_dados ? 'destinos' then array(select jsonb_array_elements_text(p_dados -> 'destinos')) end, destinos),
      ver_dados_pessoais = coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, ver_dados_pessoais),
      editar = coalesce((p_dados ->> 'editar')::boolean, editar),
      financeiro = coalesce((p_dados ->> 'financeiro')::boolean, financeiro),
      so_propria_rede = coalesce((p_dados ->> 'so_propria_rede')::boolean, so_propria_rede),
      preso_a_regiao = coalesce((p_dados ->> 'preso_a_regiao')::boolean, preso_a_regiao)
    where id = p_perfil;
  exception when integrity_constraint_violation or data_exception then
    get stacked diagnostics restricao = constraint_name, coluna = column_name;
    perform erro_de_gravacao('perfil', restricao, coluna);
  end;
  perform exigir_perfil_que_cabe(c, p_perfil);
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'perfil_mudar', 'perfil', p_perfil::text, p_dados);
end $function$;
