CREATE OR REPLACE FUNCTION multiplica.pessoa_entrou()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  base text := slug_de_nome(new.nome);
  org uuid;
  tentativa int := 0;
begin
  select organizacao_id into org from link where slug = new.link_slug;
  loop
    begin
      insert into link (slug, campanha_id, organizacao_id, dono_pessoa, tipo)
      values (slug_disponivel(base), new.campanha_id, org, new.id, 'pessoal');
      exit;
    exception when unique_violation then
      tentativa := tentativa + 1;
      if tentativa > 5 then raise; end if;
    end;
  end loop;
  if new.removido_em is null then
    perform resumo_somar(new.campanha_id, dia_br(new.entrada_em), new.municipio_cod, 1,
                         (new.situacao = 'confirmado')::int);
  end if;
  if new.link_slug is not null then
    insert into link_dia (slug, dia, cadastros) values (new.link_slug, dia_br(new.entrada_em), 1)
    on conflict (slug, dia) do update set cadastros = link_dia.cadastros + 1;
  end if;
  return null;
end $function$
;
