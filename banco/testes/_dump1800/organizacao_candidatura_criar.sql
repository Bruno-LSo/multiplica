CREATE OR REPLACE FUNCTION multiplica.organizacao_candidatura_criar(p_acesso uuid, p_dados jsonb, p_admin_nome text, p_admin_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  o organizacao;
  ca campanha;
  g record;
  novo uuid;
begin
  perform exigir(c, 'organizacao');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os dados da candidatura.');
  end if;
  select * into o from organizacao where id = c.organizacao_id;
  begin
    insert into campanha (nome, nome_urna, cargo, numero, partido_sigla, eleicao_ano, ufs, municipio_cod, slug,
                          meta_pessoas, campos_cadastro)
    values (btrim(d ->> 'nome'), btrim(d ->> 'nome_urna'), d ->> 'cargo', nullif(btrim(d ->> 'numero'), ''),
            coalesce(o.partido_sigla, nullif(upper(btrim(d ->> 'partido_sigla')), '')),
            coalesce((d ->> 'eleicao_ano')::smallint, extract(year from now())::smallint),
            case when jsonb_typeof(d -> 'ufs') = 'array' then array(select jsonb_array_elements_text(d -> 'ufs')) else '{}' end,
            nullif(btrim(d ->> 'municipio'), ''), d ->> 'slug', (d ->> 'meta_pessoas')::integer,
            case when jsonb_typeof(d -> 'campos_cadastro') = 'array'
                 then array(select jsonb_array_elements_text(d -> 'campos_cadastro')) else '{}' end)
    returning * into ca;
  exception
    when unique_violation then
      perform erro('slug_em_uso', 'Este endereço já está em uso. Escolha outro.');
    when check_violation or not_null_violation or foreign_key_violation or invalid_text_representation
         or numeric_value_out_of_range then
      perform erro('dados_invalidos', 'Confira os dados da candidatura: nome, nome de urna, cargo, UF e município.');
  end;
  insert into organizacao_campanha (organizacao_id, campanha_id) values (o.id, ca.id);
  select * into g from conta_garantir(p_admin_nome, p_admin_email, c.conta_id, c.membro_id, ca.id, o.id);
  insert into membro (usuario, campanha_id, perfil_id, criado_por)
  values (g.conta_id, ca.id, (select id from perfil where campanha_id = ca.id and tipo = 'acesso_total' and fixo), c.membro_id)
  returning id into novo;
  perform auditar(c.membro_id, ca.id, o.id, 'organizacao_candidatura_criar', 'campanha', ca.id::text,
                  jsonb_build_object('nome_urna', ca.nome_urna, 'cargo', ca.cargo, 'conta', g.conta_id,
                                     'conta_nova', g.senha is not null));
  return jsonb_strip_nulls(jsonb_build_object('campanha_id', ca.id, 'slug', ca.slug, 'acesso', novo, 'conta', g.conta_id,
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha));
end $function$
;
