CREATE OR REPLACE FUNCTION multiplica.pessoas_filtradas(p_campanha uuid, p_raiz extensions.ltree, p_regiao uuid, p_eu uuid, p_filtro jsonb)
 RETURNS SETOF multiplica.pessoa
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
  select p.*
    from pessoa p
   where p.campanha_id = p_campanha
     and p.removido_em is null
     and (p_raiz is null or (p.caminho <@ p_raiz and p.caminho <> p_raiz))
     and (p_regiao is null or p.municipio_cod in (select regiao_municipios(p_regiao)))
     and (p_filtro ->> 'regiao' is null or p.municipio_cod in (select regiao_municipios((p_filtro ->> 'regiao')::uuid)))
     and (p_filtro ->> 'municipio' is null or p.municipio_cod = p_filtro ->> 'municipio')
     and (p_filtro ->> 'uf' is null or p.uf = p_filtro ->> 'uf')
     and (p_filtro ->> 'papel' is null or p.papel = p_filtro ->> 'papel')
     and (p_filtro ->> 'situacao' is null or p.situacao = p_filtro ->> 'situacao')
     -- A fonte não conta a si mesma: só quem veio pela rede dela.
     and (p_filtro ->> 'fonte' is null or (p.fonte_inicial = (p_filtro ->> 'fonte')::uuid and p.id <> (p_filtro ->> 'fonte')::uuid))
     and (p_filtro ->> 'indicado_por' is null or p.indicado_por = (p_filtro ->> 'indicado_por')::uuid)
     and (p_filtro ->> 'link' is null or p.link_slug = p_filtro ->> 'link')
     -- Dia de entrada no fuso de São Paulo, o mesmo de dia_br e do crescimento do Início.
     and (p_filtro ->> 'entrada_de' is null
          or p.entrada_em >= ((p_filtro ->> 'entrada_de')::date)::timestamp at time zone 'America/Sao_Paulo')
     and (p_filtro ->> 'entrada_ate' is null
          or p.entrada_em < ((p_filtro ->> 'entrada_ate')::date + 1)::timestamp at time zone 'America/Sao_Paulo')
     -- Rede abaixo de uma pessoa da campanha, sem ela.
     and (p_filtro ->> 'sub_rede_de' is null
          or (p.id <> (p_filtro ->> 'sub_rede_de')::uuid
              and p.caminho <@ (select s.caminho from pessoa s
                                 where s.id = (p_filtro ->> 'sub_rede_de')::uuid and s.campanha_id = p_campanha)))
     and (p_filtro ->> 'rede' is null or exists (
            select 1 from pessoa_rede r where r.pessoa_id = p.id and r.rede = p_filtro ->> 'rede'))
     and (coalesce(p_filtro ->> 'texto', '') = '' or p.nome_busca like '%' || like_seguro(sem_acento(p_filtro ->> 'texto')) || '%'
          or (length(digitos(p_filtro ->> 'texto')) >= 4 and p.celular_e164 like '%' || digitos(p_filtro ->> 'texto') || '%'))
     and (p_filtro ->> 'consentimento' is null or exists (
            select 1 from consentimento k where k.pessoa_id = p.id and k.tipo = p_filtro ->> 'consentimento'
               and k.revogado_em is null))
     and case coalesce(p_filtro ->> 'chave', 'rede_total')
           when 'rede_total' then true
           when 'cidades' then true
           when 'diretas' then p.indicado_por = p_eu
           when 'confirmados' then p.situacao = 'confirmado'
           when 'pendentes' then p.situacao = 'pendente'
           when 'novos_7d' then p.entrada_em >= now() - interval '7 days'
           when 'novos_14d' then p.entrada_em >= now() - interval '14 days'
           -- Subconsultas sem correlação: o banco calcula o conjunto 1 vez e confere cada pessoa nele.
           when 'liderancas' then p.papel <> 'candidato' and (p.papel = 'lideranca' or p.id in (
             select f.indicado_por from pessoa f
              where f.campanha_id = p_campanha and f.removido_em is null and f.indicado_por is not null
              group by f.indicado_por having count(*) >= 3))
           -- Ativa: está no caminho, acima, de alguém que entrou em 14 dias.
           when 'liderancas_ativas' then p.papel <> 'candidato' and (p.papel = 'lideranca' or p.id in (
             select f.indicado_por from pessoa f
              where f.campanha_id = p_campanha and f.removido_em is null and f.indicado_por is not null
              group by f.indicado_por having count(*) >= 3))
             and p.seq in (
               select a::bigint
                 from pessoa d
                 cross join lateral unnest(string_to_array(
                   case when nlevel(d.caminho) > 1 then ltree2text(subpath(d.caminho, 0, nlevel(d.caminho) - 1)) end, '.')) a
                where d.campanha_id = p_campanha and d.removido_em is null
                  and d.entrada_em >= now() - interval '14 days')
           when 'sem_contato' then not exists (select 1 from contato_feito k where k.pessoa_id = p.id)
           else false
         end
$function$
;
