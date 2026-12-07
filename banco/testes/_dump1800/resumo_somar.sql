CREATE OR REPLACE FUNCTION multiplica.resumo_somar(p_campanha uuid, p_dia date, p_mun text, p_entradas integer, p_confirmados integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  if p_entradas >= 0 and p_confirmados >= 0 then
    insert into resumo_dia (campanha_id, dia, municipio_cod, entradas, confirmados)
    values (p_campanha, p_dia, p_mun, p_entradas, p_confirmados)
    on conflict (campanha_id, dia, municipio_cod) do update
      set entradas = resumo_dia.entradas + excluded.entradas,
          confirmados = resumo_dia.confirmados + excluded.confirmados;
  else
    update resumo_dia set entradas = entradas + p_entradas, confirmados = confirmados + p_confirmados
     where campanha_id = p_campanha and dia = p_dia and municipio_cod = p_mun;
  end if;
end $function$
;
