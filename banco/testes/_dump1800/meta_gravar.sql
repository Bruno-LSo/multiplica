CREATE OR REPLACE FUNCTION multiplica.meta_gravar(p_acesso uuid, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  tipo text := d ->> 'alvo_tipo';
  alvo text := nullif(btrim(d ->> 'alvo_id'), '');
  qtd integer;
  v_ate date;
  ufs text[];
  antes jsonb;
  id_meta uuid;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  perform exigir(c, 'editar');
  if jsonb_typeof(d) <> 'object' or coalesce(tipo, '') not in ('campanha', 'regiao', 'municipio', 'pessoa') then
    perform erro('alvo_invalido', 'Escolha o alvo da meta: campanha, região, município ou pessoa.');
  end if;
  begin
    qtd := (d ->> 'pessoas')::integer;
    v_ate := nullif(d ->> 'ate', '')::date;
  exception when invalid_text_representation or numeric_value_out_of_range or invalid_datetime_format
                 or datetime_field_overflow then
    perform erro('meta_invalida', 'Informe a meta em pessoas (número inteiro maior que 0) e a data no formato AAAA-MM-DD.');
  end;
  if qtd is null or qtd <= 0 then
    perform erro('meta_invalida', 'Informe a meta em pessoas (número inteiro maior que 0) e a data no formato AAAA-MM-DD.');
  end if;

  if tipo = 'campanha' then
    if alvo is not null then
      perform erro('alvo_invalido', 'A meta da campanha não leva alvo_id.');
    end if;
    select jsonb_build_object('pessoas', meta_pessoas, 'ate', meta_ate) into antes from campanha where id = c.campanha_id;
    update campanha set meta_pessoas = qtd, meta_ate = v_ate where id = c.campanha_id;
    id_meta := c.campanha_id;
  else
    if tipo = 'regiao' then
      if not exists (select 1 from regiao where id::text = alvo and campanha_id = c.campanha_id) then
        perform erro('alvo_invalido', 'Esta região não é da campanha.');
      end if;
    elsif tipo = 'municipio' then
      select campanha.ufs into ufs from campanha where id = c.campanha_id;
      if not exists (select 1 from municipio m where m.cod_ibge = alvo and (cardinality(ufs) = 0 or m.uf = any (ufs))) then
        perform erro('alvo_invalido', 'Este município não existe ou fica fora da área da candidatura.');
      end if;
    else
      begin
        perform exigir_escopo(c, alvo::uuid);
      exception when invalid_text_representation then
        perform erro('alvo_invalido', 'Escolha a pessoa na lista.');
      end;
    end if;
    select jsonb_build_object('pessoas', m.pessoas, 'ate', m.ate), m.id into antes, id_meta
      from meta m
     where m.campanha_id = c.campanha_id and m.alvo_tipo = tipo and m.alvo_id = alvo and m.removido_em is null
       for update;
    if id_meta is null then
      insert into meta (campanha_id, alvo_tipo, alvo_id, pessoas, ate, criado_por)
      values (c.campanha_id, tipo, alvo, qtd, v_ate, c.membro_id) returning id into id_meta;
    else
      update meta set pessoas = qtd, ate = v_ate where id = id_meta;
    end if;
  end if;
  perform auditar(c.membro_id, c.campanha_id, null, 'meta_gravar', 'meta', id_meta::text,
                  jsonb_build_object('alvo_tipo', tipo, 'alvo_id', alvo, 'pessoas', qtd, 'ate', v_ate, 'antes', antes));
  return jsonb_build_object('meta', id_meta, 'alvo_tipo', tipo, 'alvo_id', alvo, 'pessoas', qtd, 'ate', v_ate);
end $function$
;
