CREATE OR REPLACE FUNCTION multiplica.organizacao_ajustar(p_acesso uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  o organizacao;
begin
  perform exigir(c, 'organizacao');
  perform exigir(c, 'acesso_total');
  select * into o from organizacao where id = c.organizacao_id;
  if o.tipo = 'partido' and p_dados ? 'exibicao' and coalesce(p_dados ->> 'exibicao', '') not in ('marca', 'nada') then
    perform erro('partido_exibe_marca', 'O Partido aparece com a marca ou não aparece. Escolha a marca ou nada.');
  end if;
  if p_dados ? 'exibicao' and p_dados ->> 'exibicao' not in ('marca', 'responsavel', 'nada') then
    perform erro('exibicao_invalida', 'Escolha o que aparece: a marca, o nome do responsável ou nada.');
  end if;
  update organizacao set
    exibicao = coalesce(p_dados ->> 'exibicao', exibicao),
    marca_nome = case when p_dados ? 'marca_nome' then nullif(btrim(p_dados ->> 'marca_nome'), '') else marca_nome end,
    marca_logo = case when p_dados ? 'marca_logo' then nullif(btrim(p_dados ->> 'marca_logo'), '') else marca_logo end,
    responsavel_nome = case when p_dados ? 'responsavel_nome' then norm_nome(p_dados ->> 'responsavel_nome') else responsavel_nome end
  where id = o.id;
  perform auditar(c.membro_id, null, c.organizacao_id, 'organizacao_ajustar', 'organizacao', o.id::text, p_dados);
  return apresentacao(null, o.id, null);
end $function$
;
