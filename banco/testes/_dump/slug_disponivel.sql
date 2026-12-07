CREATE OR REPLACE FUNCTION multiplica.slug_disponivel(p_base text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  n int;
  c text;
begin
  if not exists (select 1 from link where slug = p_base)
     and not exists (select 1 from palavra_reservada where palavra = p_base) then
    return p_base;
  end if;
  select coalesce(max(substring(slug from '-([0-9]+)$')::int), 1) into n
    from link where slug like p_base || '-%' and slug ~ ('^' || p_base || '-[0-9]+$');
  loop
    n := n + 1;
    c := p_base || '-' || n;
    exit when not exists (select 1 from link where slug = c)
          and not exists (select 1 from palavra_reservada where palavra = c);
  end loop;
  return c;
end $function$
;
