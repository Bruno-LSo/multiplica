CREATE OR REPLACE FUNCTION multiplica.pagamento_limite()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  g gasto;
  pago numeric;
begin
  select * into g from gasto where id = new.gasto_id for update;
  select coalesce(sum(valor), 0) into pago from pagamento where gasto_id = new.gasto_id and id <> new.id;
  if pago + new.valor > g.valor_combinado then
    perform erro('pagamento_acima_do_combinado',
                 format('A soma dos pagamentos passaria do valor combinado. Falta pagar R$ %s.',
                        to_char(g.valor_combinado - pago, 'FM999G999G990D00')));
  end if;
  return new;
end $function$
;
