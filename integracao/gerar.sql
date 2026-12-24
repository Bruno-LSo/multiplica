-- integracao/gerar.sql
-- Enche uma candidatura do banco LOCAL com pessoas fictícias até o total pedido, para medir o tempo das telas.
-- Uso: psql -v campanha=<id> -v quantas=3000 -f gerar.sql. Os gatilhos do banco fazem caminho, link pessoal e resumo do dia.
-- Sempre as mesmas pessoas (setseed). Celular com DDD que existe e número sequencial inventado.
set search_path = multiplica, extensions, public;
select set_config('prova.campanha', :'campanha', false), set_config('prova.quantas', :'quantas', false);
do $$
declare
  c uuid := current_setting('prova.campanha')::uuid;
  alvo integer := current_setting('prova.quantas')::integer;
  nomes text[] := array['Ana','Bruna','Carlos','Daniela','Eduardo','Fernanda','Gustavo','Heloísa','Ivan','Juliana','Kelly','Leandro','Mariana','Nicolas','Olívia','Patrícia','Renan','Sabrina','Tiago','Vanessa','William','Yasmin','Alice','Bernardo','Cecília','Davi','Elisa','Felipe','Giovana','Hugo'];
  meios text[] := array['Almeida','Barros','Cardoso','Duarte','Esteves','Freitas','Gomes','Henriques','Junqueira','Lacerda','Macedo','Nogueira','Pacheco','Queiroz','Rezende','Siqueira','Teixeira','Valente','Xavier','Zanetti'];
  fins text[] := array['Amaral','Bastos','Camargo','Dorneles','Fagundes','Guedes','Holanda','Leite','Magalhães','Neves','Ortiz','Paiva','Rangel','Sampaio','Toledo','Uchoa','Vasques','Werneck'];
  ddds text[] := array['11','12','13','14','15','16','17','18','19'];
  cidades text[]; ids uuid[]; novo uuid; ha integer; i integer; pai uuid;
begin
  perform setseed(0.42);
  select array_agg(cod_ibge order by populacao desc nulls last) into cidades from municipio where uf = 'SP';
  select array_agg(id order by seq), count(*) into ids, ha from pessoa where campanha_id = c and removido_em is null;
  for i in ha + 1 .. alvo loop
    -- 1 em 40 é fonte inicial; as outras entram por quem já está, mais vezes por quem entrou cedo
    pai := case when random() < 0.025 then null else ids[1 + floor(power(random(), 1.6) * array_length(ids, 1))::integer] end;
    insert into pessoa (campanha_id, nome, nome_busca, pais_iso2, celular_e164, municipio_cod, uf, indicado_por, caminho, nivel, situacao, entrada_em)
    values (c, nomes[1 + floor(random() * 30)::integer] || ' ' || meios[1 + floor(random() * 20)::integer] || ' ' || fins[1 + floor(random() * 18)::integer], '', 'BR',
            '+55' || ddds[1 + i % 9] || '98' || lpad(i::text, 7, '0'), cidades[1 + floor(power(random(), 2.5) * 645)::integer], 'SP', pai, 'x', 0,
            case when random() < 0.6 then 'confirmado' else 'pendente' end, now() - random() * interval '120 days')
    returning id into novo;
    ids := ids || novo;
  end loop;
  insert into contato_feito (campanha_id, pessoa_id, por_membro, tipo, resultado, quando)
  select c, p.id, (select id from membro where campanha_id = c order by criado_em limit 1), 'mensagem', 'respondeu', now() - random() * interval '30 days'
    from pessoa p where p.campanha_id = c and random() < 0.3;
end $$;
analyze;
