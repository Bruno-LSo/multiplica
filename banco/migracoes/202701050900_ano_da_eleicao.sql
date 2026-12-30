-- Migração 80 (onda B17), de acréscimo. O ano da eleição sai do cargo, não do ano de hoje.
-- Cargo de município: 2028, 2032, de 4 em 4 anos. Os outros: 2026, 2030, de 4 em 4 anos. A eleição é no 1º domingo de
-- outubro (Constituição, art. 28, 29 e 77). Até esse dia vale a eleição do ano; do dia seguinte em diante, a próxima.
-- Conselho profissional e eleição interna não seguem o calendário nacional: vale o ano do dia, como antes, e a pessoa troca.
-- eleicao_proxima é a única conta: a criação usa quando ninguém informa o ano, e a tela a recebe em listas_cadastro.
-- Candidatura que já existe não muda.

create function multiplica.eleicao_proxima(p_cargo text, p_dia date default multiplica.dia_br(now()))
returns smallint language sql stable
set search_path = multiplica, pg_temp
as $$
  select case when g.abrangencia = 'entidade' then extract(year from p_dia)::smallint else min(e.ano)::smallint end
    from cargo g
    left join lateral (select a as ano, make_date(a, 10, 1) as dia1
                          from generate_series(extract(year from p_dia)::integer, extract(year from p_dia)::integer + 7) a
                         where a % 4 = case when g.abrangencia = 'municipio' then 0 else 2 end) e
      on p_dia <= e.dia1 + (7 - extract(dow from e.dia1)::integer) % 7
   where g.chave = p_cargo
   group by g.abrangencia
$$;
revoke execute on function multiplica.eleicao_proxima(text, date) from public, anon, authenticated;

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
            coalesce((d ->> 'eleicao_ano')::smallint, eleicao_proxima(d ->> 'cargo')),
            case when jsonb_typeof(d -> 'ufs') = 'array' then array(select jsonb_array_elements_text(d -> 'ufs')) else '{}' end,
            nullif(btrim(d ->> 'municipio'), ''), d ->> 'slug', (d ->> 'meta_pessoas')::integer,
            case when jsonb_typeof(d -> 'campos_cadastro') = 'array'
                 then array(select jsonb_array_elements_text(d -> 'campos_cadastro')) else '{}' end)
    returning * into ca;
  exception
    when unique_violation then
      perform erro('slug_em_uso', 'Este final do link já está em uso. Escolha outro.');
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
                                              'conta_nova', g.senha is not null, 'senha_inicial', g.senha, 'aviso_email', aviso_email()));
end $function$;

CREATE OR REPLACE FUNCTION multiplica.listas_cadastro()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
begin
  if not limite('listas_cadastro', 60) then
    return falha_muitas();
  end if;
  return jsonb_build_object(
    'ok', true,
    'paises', (select jsonb_agg(jsonb_build_object('iso2', iso2, 'nome', nome, 'ddi', ddi) order by ordem, nome) from pais),
    'ddds', (select jsonb_agg(jsonb_build_object('ddd', ddd, 'uf', uf) order by ddd) from ddd),
    'ufs', (select jsonb_agg(jsonb_build_object('sigla', sigla, 'nome', nome) order by nome) from uf),
    'redes', (select jsonb_agg(jsonb_build_object('chave', chave, 'nome', nome, 'prefixo', prefixo, 'dica', dica,
                                                  'exemplo', exemplo, 'regra', regra_texto) order by ordem)
                from rede_social where ativa),
    'segmentos', (select jsonb_agg(jsonb_build_object('chave', chave, 'nome', nome) order by ordem) from segmento),
    'filtra_segmento', true,
    -- Ano da próxima eleição de cada cargo: a tela mostra este valor e deixa trocar.
    'eleicoes', (select jsonb_object_agg(chave, eleicao_proxima(chave)) from cargo),
    -- Valores do filtro consentimento da Rede.
    'autorizacoes', jsonb_build_array(jsonb_build_object('chave', 'mensagens', 'nome', 'Autorizou'),
                                      jsonb_build_object('chave', 'sem_mensagens', 'nome', 'Não autorizou')));
end $function$;

notify pgrst, 'reload schema';
