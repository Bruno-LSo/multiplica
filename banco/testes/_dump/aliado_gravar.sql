CREATE OR REPLACE FUNCTION multiplica.aliado_gravar(p_acesso uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  v_id uuid;
  v_nome text;
  v_cargo text;
  v_mun text;
  v_base bigint;
  v_forca text;
  ufs text[];
begin
  perform exigir_simular(c, true);
  if jsonb_typeof(d) <> 'object' then
    perform erro('dados_invalidos', 'Confira os dados do aliado.');
  end if;
  begin
    v_id := nullif(d ->> 'id', '')::uuid;
  exception when invalid_text_representation then
    perform erro('aliado_nao_existe', 'Este aliado não existe na campanha.');
  end;
  if v_id is not null and not exists (select 1 from aliado where id = v_id and campanha_id = c.campanha_id and removido_em is null) then
    perform erro('aliado_nao_existe', 'Este aliado não existe na campanha.');
  end if;
  v_nome := regexp_replace(btrim(coalesce(d ->> 'nome', '')), '\s+', ' ', 'g');
  v_cargo := nullif(regexp_replace(btrim(coalesce(d ->> 'cargo', '')), '\s+', ' ', 'g'), '');
  v_mun := nullif(btrim(coalesce(d ->> 'municipio', '')), '');
  v_forca := replace(lower(btrim(coalesce(d ->> 'forca', ''))), 'média', 'media');
  if length(v_nome) not between 3 and 80 or coalesce(length(v_cargo), 0) > 40
     or v_forca not in ('forte', 'media', 'fraca')
     or coalesce(d ->> 'relacao', '') not in ('mesmo_partido', 'federacao', 'outro_partido', 'sem_partido') then
    perform erro('dados_invalidos', 'Confira o aliado: nome de 3 a 80 caracteres, cargo até 40, força e relação da lista.');
  end if;
  begin
    v_base := cenario_inteiro(d -> 'base', 0, 'x');
  exception when sqlstate 'P0001' then
    perform erro('dados_invalidos', 'Os votos do aliado na última eleição são número inteiro, 0 ou mais.');
  end;
  if v_base > 2147483647 then
    perform erro('dados_invalidos', 'Os votos do aliado na última eleição são número inteiro, 0 ou mais.');
  end if;
  if v_mun is not null then
    select campanha.ufs into ufs from campanha where id = c.campanha_id;
    if not exists (select 1 from municipio m where m.cod_ibge = v_mun and (cardinality(ufs) = 0 or m.uf = any (ufs))) then
      perform erro('municipio_fora_da_campanha', 'O município não existe ou fica fora da área da candidatura.');
    end if;
  end if;
  if v_id is null then
    insert into aliado (campanha_id, nome, cargo, municipio_cod, base, forca, relacao)
    values (c.campanha_id, v_nome, v_cargo, v_mun, v_base, v_forca, d ->> 'relacao') returning id into v_id;
  else
    update aliado set nome = v_nome, cargo = v_cargo, municipio_cod = v_mun, base = v_base, forca = v_forca,
                      relacao = d ->> 'relacao'
     where id = v_id;
  end if;
  perform auditar(c.membro_id, c.campanha_id, null, 'aliado_gravar', 'aliado', v_id::text,
                  jsonb_build_object('nome', v_nome, 'municipio', v_mun, 'base', v_base, 'forca', v_forca));
  return jsonb_build_object('id', v_id);
end $function$
;
