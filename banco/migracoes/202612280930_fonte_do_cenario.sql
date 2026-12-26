-- Multiplica 63: o cenário guarda a fonte das vagas e dos votos em parametros.fonte. O banco confere o tamanho.

create or replace function multiplica.cenario_gravar(p_acesso uuid, p_dados jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto := acesso_contexto(p_acesso);
  d jsonb := coalesce(p_dados, '{}');
  v_id uuid;
  v_nome text;
begin
  perform exigir_simular(c, true);
  if jsonb_typeof(d) <> 'object' then
    perform erro('cenario_invalido', 'As entradas do cenário vêm em formato inválido.');
  end if;
  begin
    v_id := nullif(d ->> 'id', '')::uuid;
  exception when invalid_text_representation then
    perform erro('cenario_nao_existe', 'Este cenário não existe na campanha.');
  end;
  if v_id is not null and not exists (select 1 from cenario where id = v_id and campanha_id = c.campanha_id and removido_em is null) then
    perform erro('cenario_nao_existe', 'Este cenário não existe na campanha.');
  end if;
  v_nome := regexp_replace(btrim(coalesce(d ->> 'nome', '')), '\s+', ' ', 'g');
  if length(v_nome) not between 3 and 60 then
    perform erro('cenario_invalido', 'O nome do cenário tem de 3 a 60 caracteres.');
  end if;
  -- De onde vieram as vagas e os votos: texto curto, sem efeito na conta.
  if d -> 'parametros' ? 'fonte' and (jsonb_typeof(d -> 'parametros' -> 'fonte') <> 'string'
                                      or length(btrim(d -> 'parametros' ->> 'fonte')) not between 1 and 160) then
    perform erro('cenario_invalido', 'A fonte tem de 1 a 160 caracteres.');
  end if;
  perform cenario_conta(c, d ->> 'tipo', coalesce(d -> 'parametros', '{}'));
  if v_id is null then
    insert into cenario (campanha_id, tipo, nome, parametros, criado_por)
    values (c.campanha_id, d ->> 'tipo', v_nome, coalesce(d -> 'parametros', '{}'), c.membro_id) returning id into v_id;
  else
    update cenario set tipo = d ->> 'tipo', nome = v_nome, parametros = coalesce(d -> 'parametros', '{}'), mudado_em = now()
     where id = v_id;
  end if;
  perform auditar(c.membro_id, c.campanha_id, null, 'cenario_gravar', 'cenario', v_id::text,
                  jsonb_build_object('tipo', d ->> 'tipo', 'nome', v_nome));
  return jsonb_build_object('id', v_id);
end $$;
