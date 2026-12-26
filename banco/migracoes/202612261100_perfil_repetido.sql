-- Multiplica 51: perfil com nome repetido devolve um erro que a tela entende.
-- perfil_criar e perfil_mudar deixavam sair o erro cru 23505 (unique_violation). Agora o código é perfil_repetido.
-- A regra do nome não muda: único em cada candidatura e em cada organização.

CREATE OR REPLACE FUNCTION multiplica.perfil_criar(p_acesso uuid, p_dados jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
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
  exception when unique_violation then
    perform erro('perfil_repetido', 'Já existe um perfil com este nome. Escolha outro nome.');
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
  exception when unique_violation then
    perform erro('perfil_repetido', 'Já existe um perfil com este nome. Escolha outro nome.');
  end;
  perform exigir_perfil_que_cabe(c, p_perfil);
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'perfil_mudar', 'perfil', p_perfil::text, p_dados);
end $function$;
