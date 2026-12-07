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
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into pf from perfil
   where id = p_perfil and campanha_id is not distinct from c.campanha_id and organizacao_id is not distinct from c.organizacao_id;
  if pf.id is null then
    perform erro('fora_do_escopo', 'Este perfil não é desta campanha ou organização.');
  end if;
  if pf.fixo then
    perform erro('perfil_fixo', 'Os perfis fixos não mudam. Crie um perfil novo.');
  end if;
  update perfil set
    nome = coalesce(btrim(p_dados ->> 'nome'), nome),
    destinos = coalesce(case when p_dados ? 'destinos' then array(select jsonb_array_elements_text(p_dados -> 'destinos')) end, destinos),
    ver_dados_pessoais = coalesce((p_dados ->> 'ver_dados_pessoais')::boolean, ver_dados_pessoais),
    editar = coalesce((p_dados ->> 'editar')::boolean, editar),
    financeiro = coalesce((p_dados ->> 'financeiro')::boolean, financeiro),
    so_propria_rede = coalesce((p_dados ->> 'so_propria_rede')::boolean, so_propria_rede),
    preso_a_regiao = coalesce((p_dados ->> 'preso_a_regiao')::boolean, preso_a_regiao)
  where id = p_perfil;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'perfil_mudar', 'perfil', p_perfil::text, p_dados);
end $function$
;
