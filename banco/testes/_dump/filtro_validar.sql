CREATE OR REPLACE FUNCTION multiplica.filtro_validar(p_filtro jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  f jsonb := coalesce(p_filtro, '{}');
  k text;
begin
  if jsonb_typeof(f) <> 'object' then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end if;
  for k in select jsonb_object_keys(f) loop
    if k not in ('chave', 'regiao', 'municipio', 'uf', 'papel', 'situacao', 'fonte', 'indicado_por', 'link', 'rede',
                 'texto', 'consentimento', 'campanha', 'entrada_de', 'entrada_ate', 'sub_rede_de') then
      perform erro('filtro_invalido', 'Filtro desconhecido: ' || k || '.');
    end if;
  end loop;
  if f ? 'chave' and not exists (select 1 from metrica where chave = f ->> 'chave') then
    perform erro('chave_invalida', 'Este número não existe.');
  end if;
  if f ? 'chave' and exists (select 1 from metrica where chave = f ->> 'chave' and lista = 'pedidos') then
    perform erro('chave_de_outra_lista', 'Este número abre a lista de pedidos do titular, não a de pessoas.');
  end if;
  begin
    perform (f ->> 'regiao')::uuid, (f ->> 'fonte')::uuid, (f ->> 'indicado_por')::uuid, (f ->> 'campanha')::uuid,
            (f ->> 'sub_rede_de')::uuid;
  exception when invalid_text_representation then
    perform erro('filtro_invalido', 'Identificador inválido no filtro.');
  end;
  begin
    perform (f ->> 'entrada_de')::date, (f ->> 'entrada_ate')::date;
  exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
    perform erro('filtro_invalido', 'Data inválida no filtro. Use AAAA-MM-DD.');
  end;
  return f;
end $function$
;
