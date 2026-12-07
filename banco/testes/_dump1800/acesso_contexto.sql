CREATE OR REPLACE FUNCTION multiplica.acesso_contexto(p_acesso uuid)
 RETURNS multiplica.contexto
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto;
  u uuid := conta_atual();
begin
  select m.id, m.campanha_id, m.organizacao_id, pf.id, pf.tipo, pf.destinos, pf.ver_dados_pessoais, pf.editar,
         pf.financeiro, pf.so_propria_rede, pf.preso_a_regiao, m.regiao_id, m.pessoa_id,
         case when pf.so_propria_rede then pe.caminho end, null::uuid, u
    into c
    from membro m
    join perfil pf on pf.id = m.perfil_id
    left join pessoa pe on pe.id = m.pessoa_id and pe.removido_em is null
    left join campanha ca on ca.id = m.campanha_id
    left join organizacao o on o.id = m.organizacao_id
   where m.id = p_acesso and m.usuario = u and m.ativo
     and (ca.id is null or ca.situacao <> 'encerrada')
     and (o.id is null or o.ativo);
  if c.membro_id is null then
    select om.id, ca.id, null::uuid, pf.id, pf.tipo, destinos_pela_organizacao(pf, ca.id), pf.ver_dados_pessoais,
           pf.editar, pf.financeiro, false, false, null::uuid, null::uuid, null::extensions.ltree, om.organizacao_id, u
      into c
      from membro om
      join perfil pf on pf.id = om.perfil_id and pf.tipo in ('acesso_total', 'personalizado')
      join organizacao o on o.id = om.organizacao_id and o.ativo
      join organizacao_campanha oc on oc.organizacao_id = om.organizacao_id and oc.campanha_id = p_acesso
                                  and oc.situacao = 'ativa'
      join campanha ca on ca.id = oc.campanha_id and ca.situacao <> 'encerrada'
     where om.usuario = u and om.ativo
     order by (pf.tipo = 'acesso_total') desc, pf.ver_dados_pessoais desc, pf.editar desc, om.criado_em
     limit 1;
  end if;
  if c.membro_id is null then
    perform erro('sem_permissao', 'Você não tem acesso a esta área.');
  end if;
  if c.so_rede and c.raiz is null then
    perform erro('sem_permissao', 'Seu acesso está ligado a uma pessoa que saiu da rede.');
  end if;
  return c;
end $function$
;
