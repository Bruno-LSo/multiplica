CREATE OR REPLACE FUNCTION multiplica.campanha_regras()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  ab text;
  uf_mun text;
begin
  select abrangencia into ab from cargo where chave = new.cargo;
  if ab = 'municipio' and new.municipio_cod is null then
    perform erro('campanha_sem_municipio', 'Cargo de município pede o município da candidatura.');
  end if;
  if new.municipio_cod is not null then
    select uf into uf_mun from municipio where cod_ibge = new.municipio_cod;
    if cardinality(new.ufs) = 0 then
      new.ufs := array[uf_mun];
    elsif not (uf_mun = any (new.ufs)) then
      perform erro('campanha_uf_municipio', 'O município da candidatura fica fora das UFs informadas.');
    end if;
  end if;
  if exists (select 1 from unnest(new.ufs) u where u not in (select sigla from uf)) then
    perform erro('campanha_uf_invalida', 'UF inválida na candidatura.');
  end if;
  if ab in ('uf', 'municipio') and cardinality(new.ufs) <> 1 then
    perform erro('campanha_uf_unica', 'Este cargo pede uma UF só.');
  end if;
  return new;
end $function$
;
