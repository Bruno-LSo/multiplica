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
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  select * into m from membro x
   where x.id = p_membro and x.campanha_id is not distinct from c.campanha_id
     and x.organizacao_id is not distinct from c.organizacao_id;
  if m.id is null then
    perform erro('fora_do_escopo', 'Este acesso não é da sua equipe.');
  end if;
  if m.usuario = c.conta_id then
    perform erro('nao_pode_a_si', 'Para trocar a sua senha, use Trocar senha.');
  end if;
  if exists (select 1 from plataforma_admin where conta_id = m.usuario)
     or exists (select 1 from membro x where x.usuario = m.usuario and x.ativo and x.id <> m.id) then
    perform erro('conta_em_outro_lugar', 'Esta conta tem acesso em outro lugar. Peça a senha nova à administração da plataforma.');
  end if;
  s := senha_nova_gravar(m.usuario, c.conta_id, c.membro_id, c.campanha_id, c.organizacao_id);
  return jsonb_build_object('conta', m.usuario, 'senha_inicial', s);
end $function$
;
