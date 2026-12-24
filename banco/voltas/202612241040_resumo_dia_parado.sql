-- Volta da 41. resumo_dia volta a ser gravada. O conteúdo é refeito a partir de pessoa.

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
end $function$;

create trigger pessoa_mudou after update of situacao, removido_em, municipio_cod, entrada_em on multiplica.pessoa
  for each row
  when (old.situacao is distinct from new.situacao or old.removido_em is distinct from new.removido_em
        or old.municipio_cod is distinct from new.municipio_cod or old.entrada_em is distinct from new.entrada_em)
  execute function multiplica.pessoa_mudou();

delete from multiplica.resumo_dia;
insert into multiplica.resumo_dia (campanha_id, dia, municipio_cod, entradas, confirmados)
select campanha_id, multiplica.dia_br(entrada_em), municipio_cod, count(*), count(*) filter (where situacao = 'confirmado')
  from multiplica.pessoa where removido_em is null group by 1, 2, 3;
