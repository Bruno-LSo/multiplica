CREATE OR REPLACE FUNCTION multiplica.equipe_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'acesso_total');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', m.id, 'conta', m.usuario, 'nome', nome_mostrar(co.nome, co.nome_exibicao), 'nome_completo', co.nome, 'email', co.email, 'perfil_id', m.perfil_id, 'perfil', pf.nome,
             'regiao_id', m.regiao_id, 'pessoa_id', m.pessoa_id, 'pessoa', (select nome_mostrar(nome, nome_exibicao) from pessoa where id = m.pessoa_id),
             'ativo', m.ativo, 'criado_em', m.criado_em)
           order by m.criado_em)
      from membro m join perfil pf on pf.id = m.perfil_id left join conta co on co.id = m.usuario
     where m.campanha_id is not distinct from c.campanha_id and m.organizacao_id is not distinct from c.organizacao_id), '[]'::jsonb);
end $function$
;
