-- Multiplica 41: o gráfico por dia lê a tabela pessoa e resumo_dia deixa de ser gravada (decisão 5 da onda B1).
-- Medida com 100.000 pessoas e o índice da migração 40: 1 leitura do gráfico abaixo de 50 ms. 1 fonte só.
-- A tabela fica, com o que já tinha, sem leitura e sem gravação. A volta refaz o conteúdo a partir de pessoa.

create or replace function multiplica.pessoa_entrou()
returns trigger language plpgsql volatile
set search_path = multiplica, pg_temp
as $$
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
  if new.link_slug is not null then
    insert into link_dia (slug, dia, cadastros) values (new.link_slug, dia_br(new.entrada_em), 1)
    on conflict (slug, dia) do update set cadastros = link_dia.cadastros + 1;
  end if;
  return null;
end $$;

-- pessoa_mudou só acertava resumo_dia: o gatilho sai e a função fica, para a volta.
drop trigger pessoa_mudou on multiplica.pessoa;
