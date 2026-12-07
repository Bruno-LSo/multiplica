CREATE OR REPLACE FUNCTION multiplica.apresentacao(p_slug text DEFAULT NULL::text, p_organizacao uuid DEFAULT NULL::uuid, p_campanha uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  org uuid := p_organizacao;
  camp uuid := p_campanha;
  o organizacao;
  c campanha;
  pt partido;
  saida jsonb;
begin
  if p_slug is not null then
    select l.organizacao_id, l.campanha_id into org, camp from link l where l.slug = p_slug;
  end if;
  if org is not null then
    select * into o from organizacao where id = org;
  end if;
  if camp is not null then
    select * into c from campanha where id = camp;
    select * into pt from partido where sigla = c.partido_sigla;
  end if;

  if o.tipo = 'frente' then
    saida := jsonb_build_object('contexto', 'frente', 'organizacao',
      case o.exibicao
        when 'marca' then jsonb_build_object('nome', o.marca_nome, 'logo', o.marca_logo)
        when 'responsavel' then jsonb_build_object('nome', o.responsavel_nome)
        else null end);
  elsif o.tipo = 'partido' then
    saida := jsonb_build_object('contexto', 'partido', 'organizacao',
      case when o.exibicao = 'nada' then null
           else jsonb_build_object('nome', o.marca_nome, 'logo', o.marca_logo, 'sigla', o.partido_sigla) end);
  else
    saida := jsonb_build_object('contexto', 'campanha', 'organizacao', null);
  end if;

  if c.id is not null then
    saida := saida || jsonb_build_object('candidatura', jsonb_strip_nulls(jsonb_build_object(
      'nome', c.nome,
      'nome_urna', c.nome_urna,
      'cargo', (select nome from cargo where chave = c.cargo),
      'ufs', to_jsonb(c.ufs),
      'municipio', (select nome from municipio where cod_ibge = c.municipio_cod),
      'numero', case when o.tipo = 'frente' then null else c.numero end,
      'partido', case when o.tipo = 'frente' or pt.sigla is null then null
                      else jsonb_build_object('sigla', pt.sigla, 'nome', pt.nome) end)));
  end if;
  return saida;
end $function$
;
