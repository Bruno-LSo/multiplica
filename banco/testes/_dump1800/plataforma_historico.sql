CREATE OR REPLACE FUNCTION multiplica.plataforma_historico(p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid;
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
begin
  u := exigir_plataforma();
  begin
    perform (f ->> 'campanha')::uuid, (f ->> 'organizacao')::uuid, (f ->> 'conta')::uuid, (f ->> 'desde')::date, (f ->> 'ate')::date;
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end;
  return (
    with h as (
      select a.* from auditoria a
       where (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (f ->> 'campanha' is null or a.campanha_id = (f ->> 'campanha')::uuid)
         and (f ->> 'organizacao' is null or a.organizacao_id = (f ->> 'organizacao')::uuid)
         and (f ->> 'conta' is null or a.conta_id = (f ->> 'conta')::uuid)
         and (f ->> 'desde' is null or a.quando >= (f ->> 'desde')::date)
         and (f ->> 'ate' is null or a.quando < (f ->> 'ate')::date + 1))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'pagina', pg,
      'por_pagina', 50,
      'linhas', (select coalesce(jsonb_agg(
                   jsonb_build_object(
                     'quando', x.quando,
                     'quem', coalesce((select co.email from conta co where co.id = x.conta_id),
                                      (select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro)),
                     'nome', coalesce((select nome_mostrar(co.nome, co.nome_exibicao) from conta co where co.id = x.conta_id),
                                      (select nome_mostrar(co.nome, co.nome_exibicao) from membro m join conta co on co.id = m.usuario where m.id = x.membro)),
                     'campanha_id', x.campanha_id, 'organizacao_id', x.organizacao_id,
                     'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'completo', x.completo)
                   || case when x.completo then jsonb_build_object('alvo_id', x.alvo_id, 'detalhe', x.detalhe) else '{}'::jsonb end
                   order by x.quando desc, x.id desc), '[]')
                   from (select y.*,
                                (y.campanha_id is null and y.organizacao_id is null)
                                or exists (select 1 from membro m join perfil pf on pf.id = m.perfil_id
                                            where m.usuario = u and m.ativo
                                              and (m.campanha_id = y.campanha_id
                                                   or m.organizacao_id = y.organizacao_id
                                                   or (pf.tipo <> 'organizacao' and m.organizacao_id in (
                                                         select oc.organizacao_id from organizacao_campanha oc
                                                          where oc.campanha_id = y.campanha_id and oc.situacao = 'ativa')))) as completo
                           from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) y) x)));
end $function$
;
