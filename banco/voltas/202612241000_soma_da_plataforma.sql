-- Volta da 37. Tira os totais da plataforma e a ligação em campanha_abrir.

CREATE OR REPLACE FUNCTION multiplica.campanha_abrir(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ca campanha;
begin
  perform exigir(c, 'campanha');
  perform exigir_area(c, 'ajustes', false);
  select * into ca from campanha where id = c.campanha_id;
  return jsonb_build_object(
    'campanha_id', ca.id,
    'candidatura', apresentacao(null, c.via_organizacao, ca.id) -> 'candidatura',
    'slug', ca.slug,
    'eleicao_ano', ca.eleicao_ano,
    'nome_urna', ca.nome_urna,
    'situacao', ca.situacao,
    'situacoes', jsonb_build_array('ativa', 'suspensa'),
    'campos_cadastro', to_jsonb(ca.campos_cadastro),
    'campos_opcionais', (select jsonb_agg(jsonb_build_object('chave', x.chave, 'nome', x.nome, 'ligado', x.chave = any (ca.campos_cadastro))
                                          order by x.ordem)
                           from (values (1, 'email', 'E-mail'), (2, 'cpf', 'CPF'), (3, 'nascimento', 'Data de nascimento'),
                                        (4, 'segmento', 'Área de atuação'), (5, 'endereco', 'Endereço'),
                                        (6, 'titulo', 'Título de eleitor'), (7, 'redes', 'Redes sociais')) as x (ordem, chave, nome)),
    'convite_texto', ca.convite_texto,
    'convite_texto_max', 140,
    'meta', jsonb_build_object('pessoas', ca.meta_pessoas, 'ate', ca.meta_ate),
    'editaveis', jsonb_build_array('nome_urna', 'campos_cadastro', 'convite_texto', 'situacao'));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.plataforma_resumo()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
begin
  perform exigir_plataforma();
  return jsonb_build_object(
    'organizacoes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'organizacao_id', o.id, 'tipo', o.tipo, 'nome', o.nome, 'slug', o.slug, 'ativo', o.ativo,
               'candidaturas', coalesce((
                 select jsonb_agg(plataforma_candidatura_json(oc.campanha_id) || jsonb_build_object('desde', oc.desde)
                                  order by ca.nome_urna)
                   from organizacao_campanha oc join campanha ca on ca.id = oc.campanha_id
                  where oc.organizacao_id = o.id and oc.situacao = 'ativa'), '[]'::jsonb))
             order by o.nome)
        from organizacao o), '[]'::jsonb),
    'avulsas', coalesce((
      select jsonb_agg(plataforma_candidatura_json(ca.id) order by ca.nome_urna)
        from campanha ca
       where not exists (select 1 from organizacao_campanha oc where oc.campanha_id = ca.id and oc.situacao = 'ativa')),
      '[]'::jsonb));
end $function$;

drop function multiplica.campanha_organizacoes(multiplica.contexto);
