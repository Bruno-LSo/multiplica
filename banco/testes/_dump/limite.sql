CREATE OR REPLACE FUNCTION multiplica.limite(p_funcao text, p_maximo integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  q integer;
begin
  insert into tentativa (origem_hash, funcao, janela, quantas)
  values (origem_hash(), p_funcao, date_bin('10 minutes', now(), timestamptz '2000-01-01'), 1)
  on conflict (origem_hash, funcao, janela) do update set quantas = tentativa.quantas + 1
  returning quantas into q;
  if random() < 0.01 then
    delete from tentativa where janela < now() - interval '1 day';
  end if;
  return q <= p_maximo;
end $function$
;
