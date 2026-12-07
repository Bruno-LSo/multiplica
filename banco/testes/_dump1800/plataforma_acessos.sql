CREATE OR REPLACE FUNCTION multiplica.plataforma_acessos(p_alvo uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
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
                                        'perfil_id', pf.id, 'perfil', pf.nome, 'perfil_tipo', pf.tipo, 'ativo', m.ativo,
                                        'conta_ativa', co.ativo, 'criado_em', m.criado_em) order by m.criado_em)
      from membro m join conta co on co.id = m.usuario join perfil pf on pf.id = m.perfil_id
     where m.organizacao_id = p_alvo or m.campanha_id = p_alvo), '[]'::jsonb);
end $function$
;
