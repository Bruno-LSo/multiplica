-- Volta da migração 89: meus_acessos sem a chave "mais"; saem as 2 funções e a tabela de bilhetes, que só guarda 1 minuto.
-- A web da onda B23 precisa da migração: volte a web antes do banco.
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

drop function multiplica.acesso_conferir(text, text);
drop function multiplica.acesso_abrir(uuid);
drop table multiplica.acesso_bilhete;

notify pgrst, 'reload schema';
