-- Volta da 65. historico_pagina volta ao texto da 43 e a função nova sai.

CREATE OR REPLACE FUNCTION multiplica.historico_pagina(c multiplica.contexto, p_filtro jsonb, p_pular bigint, p_quantas bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  f jsonb := coalesce(p_filtro, '{}');
  -- Conta da Frente e candidatura ligada a uma Frente: o detalhe sai sem partido e sem número.
  frente boolean := esconde_partido(coalesce(c.via_organizacao, c.organizacao_id), c.campanha_id);
  so_as_minhas boolean := c.so_rede or c.preso_regiao;
  v_de timestamptz;
  v_ate timestamptz;
begin
  if not pode_area(c, 'historico') then
    perform erro('sem_permissao', 'Seu perfil não abre o Histórico. Peça a quem tem Acesso total.');
  end if;
  if jsonb_typeof(f) <> 'object' then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end if;
  begin
    v_de := ((f ->> 'desde')::date)::timestamp at time zone 'America/Sao_Paulo';
    v_ate := ((f ->> 'ate')::date + 1)::timestamp at time zone 'America/Sao_Paulo';
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    perform erro('filtro_invalido', 'Data inválida no filtro. Use AAAA-MM-DD.');
  end;
  return (
    with h as not materialized (
      select a.* from auditoria a
       where (c.campanha_id is null or a.campanha_id = c.campanha_id)
         and (c.organizacao_id is null or a.organizacao_id = c.organizacao_id)
         and (not so_as_minhas or a.membro = c.membro_id)
         and (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (v_de is null or a.quando >= v_de)
         and (v_ate is null or a.quando < v_ate))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'linhas', (select coalesce(jsonb_agg(
                   case when c.ver_dados then jsonb_build_object(
                          'quando', x.quando, 'quem', co.email, 'nome', nome_mostrar(co.nome, co.nome_exibicao), 'acao', x.acao,
                          'alvo_tipo', x.alvo_tipo, 'alvo_id', x.alvo_id,
                          'detalhe', case when frente then detalhe_sem_partido(x.detalhe) else x.detalhe end)
                        else jsonb_build_object('quando', x.quando, 'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'completo', false) end
                   order by x.quando desc, x.id desc), '[]')
                   from (select * from h order by quando desc, id desc offset p_pular limit p_quantas) x
                   left join membro m on m.id = x.membro
                   left join conta co on co.id = coalesce(m.usuario, x.conta_id))));
end $function$;

drop function multiplica.historico_fora(multiplica.contexto, bigint[]);

notify pgrst, 'reload schema';
