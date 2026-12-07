CREATE OR REPLACE FUNCTION multiplica.titular_pedir(p_slug text, p_pais text, p_celular text, p_tipo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  v_tipo text := lower(btrim(coalesce(p_tipo, '')));
  cel text;
  l link;
  p pessoa;
  novo uuid;
  h text := origem_hash();
  resposta jsonb;
begin
  if not limite('titular_pedir', 10) then
    return falha_muitas();
  end if;
  -- A organização vê o cadastro sempre (seção 8.6). O pedido antigo devolve erro com código estável.
  if v_tipo = 'revogar_organizacao' then
    return falha('tipo_indisponivel', 'A organização da candidatura vê o cadastro, como diz o convite. Para sair, peça a exclusão do cadastro.');
  end if;
  if v_tipo not in ('excluir', 'parar_mensagens') then
    return falha('tipo_invalido', 'Escolha o pedido: excluir o cadastro ou parar as mensagens.');
  end if;
  resposta := jsonb_build_object('ok', true, 'tipo', v_tipo, 'mensagem',
    case v_tipo
      when 'excluir' then 'Pedido recebido. Se o link e o celular forem do mesmo cadastro, a campanha apaga os seus dados em até 48 horas.'
      when 'parar_mensagens' then 'Pedido recebido. Se o link e o celular forem do mesmo cadastro, as mensagens param a partir de agora.'
      else 'Pedido recebido. Se o link e o celular forem do mesmo cadastro, a organização deixa de ver os seus dados a partir de agora.'
    end);

  begin
    cel := norm_celular(p_pais, p_celular);
  exception when sqlstate 'P0001' then
    cel := null;
  end;
  select * into l from link where slug = lower(btrim(coalesce(p_slug, ''))) and tipo = 'pessoal';
  if l.slug is not null then
    select * into p from pessoa where id = l.dono_pessoa;
  end if;
  if p.id is null or cel is null or p.celular_e164 is distinct from cel then
    perform auditar(null, l.campanha_id, null, 'titular_pedir_sem_par', 'pedido_titular', null,
                    jsonb_build_object('tipo', v_tipo));
    return resposta;
  end if;

  if v_tipo = 'excluir' then
    select t.id into novo from pedido_titular t
     where t.pessoa_id = p.id and t.tipo = 'excluir' and t.atendido_em is null;
    if novo is null then
      insert into pedido_titular (campanha_id, pessoa_id, tipo, origem_hash)
      values (p.campanha_id, p.id, 'excluir', h) returning id into novo;
    end if;
  else
    update consentimento k set revogado_em = now()
     where k.pessoa_id = p.id and k.revogado_em is null
       and k.tipo = case v_tipo when 'parar_mensagens' then 'mensagens' else 'organizacao' end;
    insert into pedido_titular (campanha_id, pessoa_id, tipo, origem_hash, atendido_em)
    values (p.campanha_id, p.id, v_tipo, h, now()) returning id into novo;
  end if;
  perform auditar(null, p.campanha_id, null, 'titular_pedir', 'pedido_titular', novo::text,
                  jsonb_build_object('tipo', v_tipo, 'pessoa', p.id));
  return resposta;
end $function$
;
