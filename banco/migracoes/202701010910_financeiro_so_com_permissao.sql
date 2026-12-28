-- Multiplica 68: gastos só para quem tem a permissão financeira. Vê e lança o Acesso total e o perfil que recebeu a permissão de
-- uma conta de Acesso total. Quem não tem não recebe campo, contagem, nome de perfil nem texto que diga que gastos existem.
-- A permissão não combina com área restrita (própria rede ou região): o banco recusa, e o perfil que já tinha as 2 perde a
-- financeira, com linha na auditoria. As funções de gasto respondem a quem não pode com o texto de qualquer área fechada.

-- 1. O perfil: sem a permissão, o destino "gastos" não fica nele
create function multiplica.perfil_sem_gastos() returns trigger
 language plpgsql
 set search_path to 'multiplica', 'pg_temp'
as $$
begin
  if not new.financeiro then
    new.destinos := array_remove(new.destinos, 'gastos');
  end if;
  return new;
end $$;
revoke execute on function multiplica.perfil_sem_gastos() from public;
create trigger perfil_sem_gastos before insert or update on multiplica.perfil
  for each row execute function multiplica.perfil_sem_gastos();

with tirados as (
  update multiplica.perfil set financeiro = false
   where financeiro and (so_propria_rede or preso_a_regiao)
  returning id, campanha_id, organizacao_id)
insert into multiplica.auditoria (campanha_id, organizacao_id, acao, alvo_tipo, alvo_id, detalhe)
select campanha_id, organizacao_id, 'perfil_mudar', 'perfil', id::text, '{"financeiro": false, "motivo": "a permissão financeira não combina com área restrita"}'
  from tirados;
update multiplica.perfil set destinos = array_remove(destinos, 'gastos') where not financeiro and 'gastos' = any (destinos);

alter table multiplica.perfil add constraint perfil_financeiro_sem_restricao
  check (not financeiro or not (so_propria_rede or preso_a_regiao));

-- 2. O perfil criado com a permissão: quem não a tem não vê o nome
-- Sem search_path próprio: não lê tabela, e assim o Postgres a embute na consulta em vez de chamar 1 vez por linha.
create function multiplica.perfil_oculto(c multiplica.contexto, pf multiplica.perfil) returns boolean
 language sql immutable
as $$ select pf.financeiro and pf.tipo = 'personalizado' and not coalesce(c.financeiro, false) $$;
revoke execute on function multiplica.perfil_oculto(multiplica.contexto, multiplica.perfil) from public;

-- Só o Acesso total dá a permissão. O texto não diz qual permissão faltou.
create function multiplica.exigir_quem_da_financeiro(c multiplica.contexto, p_dados jsonb) returns void
 language plpgsql stable
 set search_path to 'multiplica', 'pg_temp'
as $$
begin
  if c.perfil_tipo = 'acesso_total' then
    return;
  end if;
  if p_dados -> 'destinos' ? 'gastos' then
    perform erro('perfil_telas_invalidas', 'Escolha as telas do perfil na lista.');
  end if;
  if coalesce(p_dados ->> 'financeiro', 'false') <> 'false' then
    perform erro('perfil_acima_do_seu', 'Este perfil abre mais do que o seu. Peça a quem tem Acesso total.');
  end if;
end $$;
revoke execute on function multiplica.exigir_quem_da_financeiro(multiplica.contexto, jsonb) from public;

create function multiplica.planilha_desconhecida(c multiplica.contexto) returns void
 language plpgsql stable
 set search_path to 'multiplica', 'pg_temp'
as $$
begin
  perform erro('planilha_invalida', 'Escolha a planilha: pessoas, lideranças, números, links, ' || case when c.financeiro then 'gastos, ' else '' end
               || 'equipe, perfis, metas, cenários, aliados ou histórico.');
end $$;
revoke execute on function multiplica.planilha_desconhecida(multiplica.contexto) from public;

CREATE OR REPLACE FUNCTION multiplica.perfil_cabe(c multiplica.contexto, p_perfil uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
  select c.perfil_tipo = 'acesso_total' or not exists (
    select 1 from perfil pf
     where pf.id = p_perfil
       and (pf.tipo = 'acesso_total'
            or not pf.destinos <@ (c.destinos || case when 'pessoas' = any (c.destinos) then array['minha_rede'] else '{}' end)
            or (pf.ver_dados_pessoais and not c.ver_dados) or (pf.editar and not c.editar)
            or pf.financeiro));
$function$;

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
  perform exigir_quem_da_financeiro(c, p_dados);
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
  perform exigir_quem_da_financeiro(c, p_dados);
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

CREATE OR REPLACE FUNCTION multiplica.perfil_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir_area(c, 'equipe', false);
  return coalesce((
    select jsonb_agg(case when c.financeiro then to_jsonb(pf) - 'campanha_id' - 'organizacao_id'
                          else to_jsonb(pf) - 'campanha_id' - 'organizacao_id' - 'financeiro'
                               || jsonb_build_object('destinos', array_remove(pf.destinos, 'gastos')) end order by pf.fixo desc, pf.nome)
      from perfil pf
     where pf.campanha_id is not distinct from c.campanha_id and pf.organizacao_id is not distinct from c.organizacao_id
       and not perfil_oculto(c, pf)), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.meus_acessos()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := conta_atual();
begin
  return coalesce((
    select jsonb_agg(x.a order by x.nome, x.ordem)
      from (
        select jsonb_build_object(
                 'acesso', m.id,
                 'tipo', case when m.campanha_id is not null then 'campanha' else 'organizacao' end,
                 'campanha_id', m.campanha_id,
                 'organizacao_id', m.organizacao_id,
                 'via_organizacao', null,
                 'nome', coalesce(ca.nome_urna, o.nome),
                 'cargo', (select nome from cargo where chave = ca.cargo),
                 'perfil', pf.nome,
                 'perfil_tipo', pf.tipo,
                 'dado_pessoal', pf.ver_dados_pessoais,
                 'editar', pf.editar,
                 'so_propria_rede', pf.so_propria_rede,
                 'preso_a_regiao', pf.preso_a_regiao,
                 'destinos', to_jsonb(pf.destinos))
                 || case when pf.financeiro then '{"financeiro": true}'::jsonb else '{}' end as a,
               coalesce(ca.nome_urna, o.nome) as nome, 0 as ordem
          from membro m
          join perfil pf on pf.id = m.perfil_id
          left join campanha ca on ca.id = m.campanha_id
          left join organizacao o on o.id = m.organizacao_id
         where m.usuario = u and m.ativo
           and (ca.id is null or ca.situacao <> 'encerrada')
           and (o.id is null or o.ativo)
        union all
        (select distinct on (ca.id) jsonb_build_object(
                 'acesso', ca.id,
                 'tipo', 'campanha',
                 'campanha_id', ca.id,
                 'organizacao_id', null,
                 'via_organizacao', om.organizacao_id,
                 'organizacao', o.nome,
                 'nome', ca.nome_urna,
                 'cargo', (select nome from cargo where chave = ca.cargo),
                 'perfil', pf.nome,
                 'perfil_tipo', pf.tipo,
                 'dado_pessoal', pf.ver_dados_pessoais,
                 'editar', pf.editar,
                 'so_propria_rede', false,
                 'preso_a_regiao', false,
                 'destinos', to_jsonb(destinos_pela_organizacao(pf, ca.id)))
                 || case when pf.financeiro then '{"financeiro": true}'::jsonb else '{}' end,
               ca.nome_urna, 1
          from membro om
          join perfil pf on pf.id = om.perfil_id and pf.tipo in ('acesso_total', 'personalizado')
          join organizacao o on o.id = om.organizacao_id and o.ativo
          join organizacao_campanha oc on oc.organizacao_id = om.organizacao_id and oc.situacao = 'ativa'
          join campanha ca on ca.id = oc.campanha_id and ca.situacao <> 'encerrada'
         where om.usuario = u and om.ativo
         order by ca.id, (pf.tipo = 'acesso_total') desc, pf.ver_dados_pessoais desc, pf.editar desc, om.criado_em)
      ) x), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.equipe_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  muns text[] := case when ctx_regiao(c) is not null then array(select regiao_municipios(ctx_regiao(c))) end;
begin
  perform exigir_area(c, 'equipe', false);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', m.id, 'conta', m.usuario, 'perfil_id', case when not perfil_oculto(c, pf) then m.perfil_id end,
             'perfil', case when perfil_oculto(c, pf) then 'Outro perfil' else pf.nome end,
             'regiao_id', m.regiao_id, 'pessoa_id', pe.id, 'ativo', m.ativo, 'criado_em', m.criado_em)
             || case when c.ver_dados then jsonb_build_object(
                  'nome', nome_mostrar(co.nome, co.nome_exibicao), 'nome_completo', co.nome, 'email', co.email,
                  'pessoa', nome_mostrar(pe.nome, pe.nome_exibicao)) else '{}' end
           order by m.criado_em)
      from membro m join perfil pf on pf.id = m.perfil_id left join conta co on co.id = m.usuario
           left join pessoa pe on pe.id = m.pessoa_id and na_area(c.raiz, muns, c.pessoa_id, pe.id, pe.caminho, pe.municipio_cod)
     where m.campanha_id is not distinct from c.campanha_id and m.organizacao_id is not distinct from c.organizacao_id
       and acesso_no_alcance(c, m)), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.equipe_pedido_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  linhas jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'equipe', false);
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'pedido', t.id, 'pessoa_id', t.pessoa_id, 'pedido_em', t.pedido_em,
           'perfil_id', case when not perfil_oculto(c, pf) then t.perfil_id end,
           'perfil', case when perfil_oculto(c, pf) then 'Outro perfil' else pf.nome end, 'ja_estava', t.ja_estava,
           'link', slug_de_entrada(c, t.link_slug), 'tem_email', t.email is not null,
           'pode_decidir', c.editar and not c.so_rede and not c.preso_regiao and perfil_cabe(c, t.perfil_id),
           'nome', case when c.ver_dados then nome_mostrar(p.nome, p.nome_exibicao) end,
           'nome_completo', case when c.ver_dados then p.nome end,
           'celular', case when c.ver_dados then p.celular_e164 end,
           'email', case when c.ver_dados then t.email end)) order by t.pedido_em, t.id), '[]')
    into linhas
    from pedido_acesso t join pessoa p on p.id = t.pessoa_id and p.removido_em is null join perfil pf on pf.id = t.perfil_id
   where t.campanha_id = c.campanha_id and t.situacao = 'aberto' and no_escopo(c, p.id);
  return jsonb_build_object('total', jsonb_array_length(linhas), 'linhas', linhas);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.link_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
 SET plan_cache_mode TO 'force_generic_plan'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  slugs text[];
begin
  perform exigir_destino(c, array['convites', 'planilhas']);
  if c.organizacao_id is not null then
    return coalesce((select jsonb_agg(jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo,
                                                         'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug)))
                       from link l where l.organizacao_id = c.organizacao_id and l.tipo = 'candidatura'), '[]'::jsonb);
  end if;
  -- As 2 pontas da busca usam índice; convite_ve decide.
  slugs := array(select l.slug from link l
                  where l.campanha_id = c.campanha_id and l.tipo <> 'pessoal' and convite_ve(c, l)
                 union select l.slug from link l where l.dono_pessoa = c.pessoa_id and convite_ve(c, l));
  return coalesce((
    with k as (
      select x.link_slug as slug, dia_br(x.entrada_em) as dia, count(*) as n
        from conta_pessoas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x
       where x.link_slug = any (slugs)
       group by 1, 2)
    select jsonb_agg(jsonb_build_object(
             'slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo, 'validade', l.validade,
             'vencido', l.validade is not null and l.validade < now(),
             'dono', l.dono_pessoa, 'dono_nome', case when c.ver_dados then (select nome_mostrar(nome, nome_exibicao) from pessoa where id = l.dono_pessoa) end,
             'perfil', (select case when perfil_oculto(c, pf) then 'Outro perfil' else pf.nome end from perfil pf where pf.id = l.perfil_id),
             'pode_mudar', convite_edita(c, l),
             'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug),
             'cadastros', (select coalesce(sum(k.n), 0) from k where k.slug = l.slug),
             'filtro', jsonb_build_object('link', l.slug),
             'dias', (select coalesce(jsonb_agg(jsonb_build_object(
                                'dia', d.dia, 'visitas', d.visitas, 'cadastros', coalesce(k.n, 0),
                                'filtro', jsonb_build_object('link', l.slug, 'entrada_de', d.dia, 'entrada_ate', d.dia))
                              order by d.dia), '[]')
                        from link_dia d left join k on k.slug = d.slug and k.dia = d.dia
                       where d.slug = l.slug and d.dia >= dia_br(now()) - 29))
           order by l.tipo, l.criado_em)
      from link l
     where l.slug = any (slugs)), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.plataforma_acessos(p_alvo uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
begin
  perform exigir_plataforma();
  if p_alvo is null then
    return coalesce((select jsonb_agg(jsonb_build_object('conta', co.id, 'nome', nome_mostrar(co.nome, co.nome_exibicao), 'nome_completo', co.nome, 'email', co.email, 'ativo', co.ativo,
                                                         'desde', a.criada_em) order by co.nome)
                       from plataforma_admin a join conta co on co.id = a.conta_id), '[]'::jsonb);
  end if;
  if not exists (select 1 from organizacao where id = p_alvo) and not exists (select 1 from campanha where id = p_alvo) then
    perform erro('alvo_nao_existe', 'Escolha uma organização ou uma candidatura.');
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('acesso', m.id, 'conta', co.id, 'nome', nome_mostrar(co.nome, co.nome_exibicao), 'nome_completo', co.nome, 'email', co.email,
                                        'perfil_id', case when not perfil_oculto(null, pf) then pf.id end,
                                        'perfil', case when perfil_oculto(null, pf) then 'Outro perfil' else pf.nome end, 'perfil_tipo', pf.tipo, 'ativo', m.ativo,
                                        'conta_ativa', co.ativo, 'criado_em', m.criado_em) order by m.criado_em)
      from membro m join conta co on co.id = m.usuario join perfil pf on pf.id = m.perfil_id
     where m.organizacao_id = p_alvo or m.campanha_id = p_alvo), '[]'::jsonb);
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
                                              'senha_inicial', g.senha));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.gestao_resumo(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  s jsonb := '{}';
begin
  if pode_area(c, 'equipe') then
    s := s || jsonb_build_object(
      case when c.organizacao_id is null then 'equipe' else 'acessos' end, jsonb_build_object('valor',
        (select count(*) from membro m where m.ativo and m.campanha_id is not distinct from c.campanha_id
            and m.organizacao_id is not distinct from c.organizacao_id and acesso_no_alcance(c, m)))
        || case when c.organizacao_id is not null then '{}' else jsonb_build_object('pedidos',
             (select count(*) from pedido_acesso t join pessoa p on p.id = t.pessoa_id and p.removido_em is null
               where t.campanha_id = c.campanha_id and t.situacao = 'aberto' and no_escopo(c, p.id))) end,
      'perfis', jsonb_build_object('valor',
        (select count(*) from perfil pf where pf.campanha_id is not distinct from c.campanha_id
            and pf.organizacao_id is not distinct from c.organizacao_id and not perfil_oculto(c, pf))));
  end if;
  if pode_area(c, 'historico') then
    s := s || jsonb_build_object('historico', jsonb_build_object('valor', historico_pagina(c, '{}', 0, 0) -> 'total'));
  end if;
  if c.organizacao_id is not null then
    if pode_destino(c, array['candidaturas', 'marca']) then
      s := s || jsonb_build_object('marca', (select jsonb_build_object('exibicao', o.exibicao) from organizacao o where o.id = c.organizacao_id));
    end if;
    return s;
  end if;
  if pode_destino(c, array['ajustes']) then
    s := s || jsonb_build_object('metas', jsonb_build_object('valor', metas_contar(c)));
  end if;
  if pode_area(c, 'ajustes') then
    s := s || jsonb_build_object(
      'ajustes', (select jsonb_build_object('situacao', ca.situacao) from campanha ca where ca.id = c.campanha_id),
      'frente', campanha_organizacoes(c));
  end if;
  if 'simular' = any (coalesce(c.destinos, '{}')) then
    s := s || jsonb_build_object(
      'simular', jsonb_build_object('valor', (select count(*) from cenario x where x.campanha_id = c.campanha_id and x.removido_em is null)),
      'aliados', jsonb_build_object('valor', (select count(*) from aliado x where x.campanha_id = c.campanha_id and x.removido_em is null)));
  end if;
  if pode_destino(c, array['gastos']) and c.financeiro then
    s := s || jsonb_build_object('gastos', jsonb_build_object('valor',
      coalesce((select sum(g.valor_combinado) from gasto g where g.campanha_id = c.campanha_id), 0)
      - coalesce((select sum(pg.valor) from pagamento pg join gasto g on g.id = pg.gasto_id where g.campanha_id = c.campanha_id), 0)));
  end if;
  return s;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.planilhas_contar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  s jsonb := '{}';
  reg uuid;
begin
  if c.organizacao_id is not null then
    if pode_destino(c, array['candidaturas', 'marca']) then
      s := s || jsonb_build_object('numeros',
        (select count(*) from organizacao_campanha oc where oc.organizacao_id = c.organizacao_id and oc.situacao = 'ativa')
        * (select count(*) from metrica m where 'organizacao' = any (m.contextos)));
    end if;
    if pode_destino(c, array['convites', 'planilhas']) then
      s := s || jsonb_build_object('links', (select count(*) from link l where l.organizacao_id = c.organizacao_id and l.tipo = 'candidatura'));
    end if;
  else
    reg := ctx_regiao(c);
    if pode_destino(c, array['planilhas', 'pessoas', 'minha_rede', 'mapa']) then
      s := s || jsonb_build_object(
        'pessoas', (select count(*) from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}')),
        'liderancas', (select count(*) from conta_pessoas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{"chave": "liderancas"}')));
    end if;
    if pode_destino(c, array['planilhas', 'inicio']) then
      s := s || jsonb_build_object('numeros', (select count(*) from metrica m
        where case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end = any (m.contextos)
          and (m.chave <> 'pedidos_abertos' or pode_area(c, 'pedidos'))));
    end if;
    if pode_destino(c, array['convites', 'planilhas']) then
      s := s || jsonb_build_object('links', (select count(*) from link l
        where l.campanha_id = c.campanha_id and (l.tipo <> 'pessoal' or l.dono_pessoa = c.pessoa_id) and convite_ve(c, l)));
    end if;
    if pode_destino(c, array['gastos']) and c.financeiro then
      s := s || jsonb_build_object('gastos', (select count(*) from gasto g where g.campanha_id = c.campanha_id));
    end if;
    if pode_destino(c, array['ajustes']) then
      s := s || jsonb_build_object('metas', metas_contar(c));
    end if;
    if 'simular' = any (coalesce(c.destinos, '{}')) then
      s := s || jsonb_build_object(
        'cenarios', (select count(*) from cenario x where x.campanha_id = c.campanha_id and x.removido_em is null),
        'aliados', (select count(*) from aliado x where x.campanha_id = c.campanha_id and x.removido_em is null));
    end if;
  end if;
  if pode_area(c, 'equipe') then
    s := s || jsonb_build_object(
      'equipe', (select count(*) from membro m where m.campanha_id is not distinct from c.campanha_id
                    and m.organizacao_id is not distinct from c.organizacao_id and acesso_no_alcance(c, m)),
      'perfis', (select count(*) from perfil pf where pf.campanha_id is not distinct from c.campanha_id
                    and pf.organizacao_id is not distinct from c.organizacao_id and not perfil_oculto(c, pf)));
  end if;
  if pode_area(c, 'historico') then
    s := s || jsonb_build_object('historico', historico_pagina(c, '{}', 0, 0) -> 'total');
  end if;
  return s;
end $function$;

CREATE OR REPLACE FUNCTION multiplica.exigir(c multiplica.contexto, p_o_que text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  if p_o_que = 'campanha' and c.campanha_id is null then
    perform erro('sem_permissao', 'Esta área é da campanha.');
  elsif p_o_que = 'organizacao' and c.organizacao_id is null then
    perform erro('sem_permissao', 'Esta área é da organização.');
  elsif p_o_que = 'acesso_total' and c.perfil_tipo <> 'acesso_total' then
    perform erro('sem_permissao', 'Só o perfil Acesso total faz isso.');
  elsif p_o_que = 'editar' and not c.editar then
    perform erro('sem_permissao', 'Seu perfil não altera dados.');
  elsif p_o_que = 'financeiro' and not c.financeiro then
    -- o mesmo texto de qualquer área fechada: não diz que gastos existem
    perform erro('sem_permissao', 'Seu perfil não abre esta área. Peça a quem tem Acesso total.');
  elsif p_o_que = 'dados' and not c.ver_dados then
    perform erro('sem_permissao', 'Seu perfil não vê dados pessoais.');
  end if;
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
    select coalesce(jsonb_agg(x.linha order by x.entrada_em desc, x.id), '[]') into linhas
      from planilha_linhas(p_qual, a.camp, a.raiz, a.reg, a.eu, g, a.ver, null, null, null) x;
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
  elsif p_qual = 'gastos' and not c.financeiro then
    perform planilha_desconhecida(c);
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
        perform planilha_desconhecida(c);
    end case;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_build_object('filtro', case when f ? 'texto' then f || '{"texto": "[busca]"}' else f end, 'linhas', jsonb_array_length(linhas)) || corte);
  return jsonb_build_object('qual', p_qual, 'linhas', linhas) || corte;
end $function$;

notify pgrst, 'reload schema';
