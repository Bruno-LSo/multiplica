CREATE OR REPLACE FUNCTION multiplica.slug_livre(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  v text;
  cod text;
  msg text;
begin
  perform conta_atual();
  begin
    v := norm_slug(p_slug);
  exception when sqlstate 'P0001' then
    get stacked diagnostics cod = message_text, msg = pg_exception_detail;
    return jsonb_build_object('livre', false, 'motivo', cod, 'mensagem', msg,
                              'sugestao', case when cod = 'slug_invalido' then slug_disponivel(slug_de_nome(p_slug)) end);
  end;
  if exists (select 1 from link where slug = v) then
    return jsonb_build_object('livre', false, 'slug', v, 'motivo', 'slug_em_uso',
                              'mensagem', 'Este endereço já está em uso. Escolha outro.', 'sugestao', slug_disponivel(v));
  end if;
  return jsonb_build_object('livre', true, 'slug', v);
end $function$
;
