CREATE OR REPLACE FUNCTION multiplica.pedido_titular_regras()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  if tg_op = 'INSERT' then
    new.pedido_em := coalesce(new.pedido_em, now());
    new.prazo_em := new.pedido_em + interval '48 hours';
    return new;
  end if;
  if tg_op = 'UPDATE' and old.atendido_em is null and new.atendido_em is not null
     and (new.id, new.campanha_id, new.pessoa_id, new.tipo, new.pedido_em, new.prazo_em, new.origem_hash)
         is not distinct from (old.id, old.campanha_id, old.pessoa_id, old.tipo, old.pedido_em, old.prazo_em, old.origem_hash) then
    return new;
  end if;
  perform multiplica.erro('pedido_so_inclusao', 'O pedido do titular só aceita inclusão e o registro do atendimento.');
  return null;
end $function$
;
