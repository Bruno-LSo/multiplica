-- Volta da 28. Tira organizacao_candidatura_ajustar e as 2 internas; devolve historico_listar como na 26 e
-- plataforma_candidatura_mudar como na versão 4. Os dados da candidatura mudados ficam como estão.

drop function if exists multiplica.organizacao_candidatura_ajustar(uuid, uuid, jsonb);

CREATE OR REPLACE FUNCTION multiplica.historico_listar(p_acesso uuid, p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
begin
  perform exigir(c, 'acesso_total');
  return (
    with h as (
      select a.* from auditoria a
       where (c.campanha_id is not null and a.campanha_id = c.campanha_id
              or c.organizacao_id is not null and a.organizacao_id = c.organizacao_id)
         and (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (f ->> 'desde' is null or a.quando >= (f ->> 'desde')::date)
         and (f ->> 'ate' is null or a.quando < (f ->> 'ate')::date + 1))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'pagina', pg,
      'por_pagina', 50,
      'linhas', (select coalesce(jsonb_agg(jsonb_build_object(
                   'quando', x.quando,
                   'quem', coalesce((select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro),
                                    (select co.email from conta co where co.id = x.conta_id)),
                   'nome', coalesce((select nome_mostrar(co.nome, co.nome_exibicao) from membro m join conta co on co.id = m.usuario where m.id = x.membro),
                                    (select nome_mostrar(co.nome, co.nome_exibicao) from conta co where co.id = x.conta_id)),
                   'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'alvo_id', x.alvo_id, 'detalhe', x.detalhe) order by x.quando desc, x.id desc), '[]')
                   from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) x)));
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.plataforma_candidatura_mudar(p_campanha uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := exigir_plataforma();
  ca campanha;
begin
  begin
    update campanha set nome = coalesce(nullif(btrim(p_dados ->> 'nome'), ''), nome),
                        nome_urna = coalesce(nullif(btrim(p_dados ->> 'nome_urna'), ''), nome_urna),
                        situacao = coalesce(nullif(p_dados ->> 'situacao', ''), situacao)
     where id = p_campanha returning * into ca;
  exception when check_violation then
    perform erro('dados_invalidos', 'Confira o nome, o nome de urna e a situação: ativa, suspensa ou encerrada.');
  end;
  if ca.id is null then
    perform erro('campanha_nao_existe', 'Esta candidatura não existe.');
  end if;
  perform auditar_conta(u, 'plataforma_candidatura_mudar', null, coalesce(p_dados, '{}'), null, ca.id, null);
  return jsonb_build_object('campanha_id', ca.id, 'nome_urna', ca.nome_urna, 'situacao', ca.situacao);
end $function$
;

drop function if exists multiplica.candidatura_gravar(uuid, jsonb, boolean);
drop function if exists multiplica.detalhe_sem_partido(jsonb);
