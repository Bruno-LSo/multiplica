CREATE OR REPLACE FUNCTION multiplica.pessoa_nome_exibicao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
begin
  if new.removido_em is not null and new.celular_e164 is null then
    new.nome_exibicao := null;
  else
    new.nome_exibicao := norm_nome_exibicao(new.nome_exibicao);
  end if;
  new.nome_busca := sem_acento(new.nome) || case when new.nome_exibicao is not null then ' | ' || sem_acento(new.nome_exibicao) else '' end;
  return new;
end $function$
;
