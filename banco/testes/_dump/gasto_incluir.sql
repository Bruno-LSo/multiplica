CREATE OR REPLACE FUNCTION multiplica.gasto_incluir(p_acesso uuid, p_dados jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  novo uuid;
  pes uuid := (p_dados ->> 'pessoa')::uuid;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  if pes is not null then
    perform exigir_escopo(c, pes);
  end if;
  if not exists (select 1 from tipo_gasto where chave = p_dados ->> 'tipo_gasto') then
    perform erro('tipo_gasto_invalido', 'Escolha o tipo de gasto na lista.');
  end if;
  insert into gasto (campanha_id, pessoa_id, tipo_gasto, valor_combinado, contrato_arquivo, lancado_spce, registrado_por)
  values (c.campanha_id, pes, p_dados ->> 'tipo_gasto', (p_dados ->> 'valor_combinado')::numeric,
          nullif(btrim(p_dados ->> 'contrato_arquivo'), ''), coalesce((p_dados ->> 'lancado_spce')::boolean, false), c.membro_id)
  returning id into novo;
  perform auditar(c.membro_id, c.campanha_id, null, 'gasto_incluir', 'gasto', novo::text, p_dados);
  return novo;
end $function$
;
