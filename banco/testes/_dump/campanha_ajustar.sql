CREATE OR REPLACE FUNCTION multiplica.campanha_ajustar(p_acesso uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  ca campanha;
  k text;
  v_nome text;
  v_campos text[];
  v_texto text;
  v_situacao text;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os ajustes da candidatura.');
  end if;
  for k in select jsonb_object_keys(d) loop
    if k in ('partido_sigla', 'partido', 'cargo', 'ufs', 'uf', 'numero', 'municipio', 'municipio_cod') then
      perform erro('campo_nao_editavel', 'Partido, cargo, UF e número só mudam pela organização ou pela plataforma.');
    elsif k not in ('nome_urna', 'campos_cadastro', 'convite_texto', 'situacao') then
      perform erro('campo_nao_editavel', 'Este dado não muda nos ajustes: ' || k || '.');
    end if;
  end loop;
  select * into ca from campanha where id = c.campanha_id for update;
  v_nome := ca.nome_urna;
  v_campos := ca.campos_cadastro;
  v_texto := ca.convite_texto;
  v_situacao := ca.situacao;

  if d ? 'nome_urna' then
    v_nome := regexp_replace(btrim(coalesce(d ->> 'nome_urna', '')), '\s+', ' ', 'g');
    if length(v_nome) not between 2 and 30 then
      perform erro('dados_invalidos', 'O nome de exibição tem de 2 a 30 caracteres.');
    end if;
  end if;
  if d ? 'campos_cadastro' then
    if jsonb_typeof(d -> 'campos_cadastro') <> 'array'
       or exists (select 1 from jsonb_array_elements(d -> 'campos_cadastro') x where jsonb_typeof(x) <> 'string') then
      perform erro('campos_invalidos', 'Escolha os campos do convite na lista.');
    end if;
    v_campos := array(select distinct x from jsonb_array_elements_text(d -> 'campos_cadastro') x order by x);
    if not v_campos <@ array['email', 'cpf', 'nascimento', 'segmento', 'endereco', 'titulo', 'redes']::text[] then
      perform erro('campos_invalidos', 'Escolha os campos do convite na lista.');
    end if;
  end if;
  if d ? 'convite_texto' then
    v_texto := nullif(regexp_replace(btrim(coalesce(d ->> 'convite_texto', '')), '[[:space:]]+', ' ', 'g'), '');
    if v_texto ~ '[<>[:cntrl:]]' then
      perform erro('texto_invalido', 'Use só texto simples no convite, sem os sinais < e >.');
    end if;
    if length(v_texto) > 140 then
      perform erro('texto_longo', 'O texto do convite tem até 140 caracteres.');
    end if;
  end if;
  if d ? 'situacao' then
    v_situacao := d ->> 'situacao';
    if coalesce(v_situacao, '') not in ('ativa', 'suspensa') then
      perform erro('situacao_invalida', 'Escolha a situação: ativa ou suspensa. Para encerrar, fale com a plataforma.');
    end if;
  end if;

  update campanha set nome_urna = v_nome, campos_cadastro = v_campos, convite_texto = v_texto, situacao = v_situacao
   where id = ca.id;
  perform auditar(c.membro_id, c.campanha_id, null, 'campanha_ajustar', 'campanha', ca.id::text,
                  jsonb_build_object(
                    'antes', jsonb_build_object('nome_urna', ca.nome_urna, 'campos_cadastro', to_jsonb(ca.campos_cadastro),
                                                'convite_texto', ca.convite_texto, 'situacao', ca.situacao),
                    'depois', jsonb_build_object('nome_urna', v_nome, 'campos_cadastro', to_jsonb(v_campos),
                                                 'convite_texto', v_texto, 'situacao', v_situacao)));
  return campanha_abrir(p_acesso);
end $function$
;
