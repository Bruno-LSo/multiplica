CREATE OR REPLACE FUNCTION multiplica.cenario_calcular(p_acesso uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  x cenario;
begin
  perform exigir_simular(c, false);
  if jsonb_typeof(d) <> 'object' then
    perform erro('cenario_invalido', 'As entradas do cenário vêm em formato inválido.');
  end if;
  if d ? 'cenario' then
    begin
      select * into x from cenario
       where id = (d ->> 'cenario')::uuid and campanha_id = c.campanha_id and removido_em is null;
    exception when invalid_text_representation then
      x := null;
    end;
    if x.id is null then
      perform erro('cenario_nao_existe', 'Este cenário não existe na campanha.');
    end if;
    return cenario_conta(c, x.tipo, x.parametros) || jsonb_build_object('cenario', x.id, 'nome', x.nome);
  end if;
  return cenario_conta(c, d ->> 'tipo', coalesce(d -> 'parametros', '{}'));
end $function$
;
