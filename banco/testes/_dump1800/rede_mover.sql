CREATE OR REPLACE FUNCTION multiplica.rede_mover(p_pessoa uuid, p_novo uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  p pessoa;
  n pessoa;
  novo_caminho ltree;
  qtd integer;
begin
  select * into p from pessoa where id = p_pessoa for update;
  select * into n from pessoa where id = p_novo;
  if p.id is null or n.id is null or n.campanha_id <> p.campanha_id or n.removido_em is not null then
    perform erro('indicador_invalido', 'Quem indica não está nesta rede.');
  end if;
  if n.caminho <@ p.caminho then
    perform erro('indicador_ciclo', 'A pessoa não pode ficar abaixo de alguém da própria rede.');
  end if;
  if p.indicado_por = n.id then
    return 0;
  end if;
  novo_caminho := n.caminho || text2ltree(p.seq::text);
  perform set_config('multiplica.mover', 'sim', true);
  update pessoa x
     set caminho = n.caminho || subpath(x.caminho, nlevel(p.caminho) - 1),
         nivel = nlevel(n.caminho) + nlevel(x.caminho) - nlevel(p.caminho),
         indicado_por = case when x.id = p.id then n.id else x.indicado_por end
   where x.campanha_id = p.campanha_id and x.caminho <@ p.caminho;
  get diagnostics qtd = row_count;
  update pessoa x set fonte_inicial = fonte_por_caminho(x.caminho)
   where x.campanha_id = p.campanha_id and x.caminho <@ novo_caminho;
  perform set_config('multiplica.mover', '', true);
  return qtd;
end $function$
;
