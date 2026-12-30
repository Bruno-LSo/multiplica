-- Migração 82 (onda B17), de acréscimo. Quem já tem conta e ganha outro acesso recebe 1 e-mail: o perfil, o lugar e o
-- endereço de entrada, sem senha e sem código. Vale o mesmo envio, com os mesmos limites.
-- O aviso sai do gatilho acesso_ganho, em membro e plataforma_admin, só quando conta_garantir achou a conta nesta gravação.
-- O lugar segue apresentacao(): com a exibição Nada, o e-mail não diz o nome. O perfil com a permissão financeira também
-- não sai (perfil_oculto). Nome com cara de endereço não sai: o leitor de e-mail o transformaria em link.
-- Nas funções que incluem acesso, aviso_email passa a vir também para a conta que já existia.

alter table multiplica.email_envio drop constraint email_envio_tipo_check;
alter table multiplica.email_envio add constraint email_envio_tipo_check check (tipo in ('senha_codigo', 'conta_nova', 'senha_nova', 'acesso_novo'));

drop function multiplica.email_modelo(text, text, text);
drop function multiplica.email_enviar(text, text, text);

CREATE OR REPLACE FUNCTION multiplica.email_modelo(p_tipo text, p_codigo text, p_site text, p_acesso text DEFAULT NULL::text, OUT assunto text, OUT texto text, OUT html text)
 RETURNS record
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
declare
  frases text[];
  passos text[] := array['1. Abra ' || p_site || '/entrar', '2. Toque em Esqueci a senha e peça o código.', '3. Digite o código e crie a sua senha.'];
  estilo constant text := 'margin:0 0 14px;font-size:16px;line-height:24px';
begin
  if p_tipo = 'senha_codigo' then
    assunto := 'Código para criar a sua senha';
    frases := array['Digite este código na tela Entrar:', p_codigo, 'O código vale por 15 minutos e serve 1 vez. Se você pediu mais de um, vale o último.',
      'Não passe o código a ninguém.', 'Não pediu este código? Ignore este e-mail. A sua senha continua a mesma.'];
  elsif p_tipo = 'conta_nova' then
    assunto := 'A sua conta na MultipliqueAi foi criada';
    frases := array['A sua conta na MultipliqueAi foi criada com este e-mail. Para entrar, crie a sua senha:'] || passos
      || array['Não esperava este e-mail? Ignore.'];
  elsif p_tipo = 'senha_nova' then
    assunto := 'A sua senha na MultipliqueAi foi trocada';
    frases := array['Quem cuida da sua equipe gerou uma senha nova para a sua conta. A senha anterior não vale mais. Para entrar, crie a sua senha:'] || passos;
  elsif p_tipo = 'acesso_novo' then
    assunto := 'Você ganhou um acesso novo na MultipliqueAi';
    frases := array['Você ganhou um acesso novo na MultipliqueAi.'] || string_to_array(p_acesso, E'\n')
      || array['Entre com o e-mail e a senha que você já usa: ' || p_site || '/entrar', 'Não esperava este acesso? Ignore este e-mail.'];
  else
    raise exception 'tipo de e-mail sem texto: %', p_tipo;
  end if;
  texto := array_to_string(frases, E'\n\n') || E'\n\nMultipliqueAi\nEste endereço não recebe resposta.\n';
  select string_agg(case when f = p_codigo
             then '<p class="codigo" style="margin:4px 0 18px;padding:14px 0;border-radius:10px;background:#e9f0f3;font-size:32px;line-height:40px;font-weight:700;letter-spacing:6px;text-align:center">' || f || '</p>'
             else '<p style="' || estilo || '">' || replace(replace(replace(replace(f, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), p_site || '/entrar', '<a href="' || p_site || '/entrar" style="color:#075c53">' || regexp_replace(p_site, '^https?://', '') || '/entrar</a>') || '</p>' end,
           '' order by n) into html
    from unnest(frases) with ordinality as x (f, n);
  html := '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    || '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>' || assunto || '</title>'
    || '<style>@media (prefers-color-scheme:dark){body,.fundo{background:#0a1524!important}.folha{background:#13233a!important;color:#eaf2f5!important}.codigo{background:#0a1524!important}a{color:#5eead4!important}.fim{color:#b4c4cb!important}}</style></head>'
    || '<body style="margin:0;padding:0;background:#e9f0f3"><table role="presentation" class="fundo" width="100%" cellpadding="0" cellspacing="0" style="background:#e9f0f3"><tr><td align="center" style="padding:24px 12px">'
    || '<table role="presentation" class="folha" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;color:#0d1f24;border-radius:14px;font-family:-apple-system,''Segoe UI'',Roboto,Arial,sans-serif"><tr><td style="padding:28px 24px;text-align:left">'
    || '<p style="margin:0 0 18px;font-size:18px;line-height:24px;font-weight:700">MultipliqueAi</p>' || html
    || '<p class="fim" style="margin:22px 0 0;font-size:13px;line-height:18px;color:#3f555a">Este endereço não recebe resposta.</p>'
    || '</td></tr></table></td></tr></table></body></html>';
end $function$;

CREATE OR REPLACE FUNCTION multiplica.email_enviar(p_tipo text, p_para text, p_codigo text DEFAULT NULL::text, p_acesso text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
declare
  p email_parametro;
  h text := email_hash(p_para);
  m record;
  v_situacao text;
  v_pedido bigint;
  v_motivo text;
begin
  perform email_travar(h);
  -- a contagem do dia é de todos: 1 envio por vez, até o fim da transação. Sempre depois da trava do destinatário
  perform email_travar('total');
  select * into p from email_parametro;
  if not email_ligado() then
    v_situacao := 'nao_configurado';
  elsif (select count(*) filter (where e.quando > now() - interval '1 hour') >= p.por_hora or count(*) >= p.por_dia
           from email_envio e where e.situacao = 'pedido' and e.para_hash = h and e.quando > now() - interval '1 day')
     or (select count(*) >= p.total_dia from email_envio e where e.situacao = 'pedido' and e.quando > now() - interval '1 day') then
    v_situacao := 'recusado_limite';
  else
    begin
      m := email_modelo(p_tipo, p_codigo, p.site, p_acesso);
      select net.http_post(
          url := p.envio_url,
          headers := jsonb_build_object('Authorization', 'Bearer ' || s.decrypted_secret, 'Content-Type', 'application/json', 'User-Agent', 'multiplique-ai/1.0'),
          body := jsonb_build_object('from', p.remetente, 'to', jsonb_build_array(lower(btrim(p_para))), 'subject', m.assunto, 'text', m.texto, 'html', m.html),
          timeout_milliseconds := 10000)
        into v_pedido from vault.decrypted_secrets s where s.name = 'multiplica_resend_envio';
      v_situacao := 'pedido';
    exception when others then
      -- só o código: o texto do erro poderia citar o pedido
      v_situacao := 'falhou';
      v_motivo := sqlstate;
      raise warning 'multiplica.email_enviar: % falhou com o código %', p_tipo, sqlstate;
    end;
  end if;
  insert into email_envio (envio, tipo, para_hash, situacao, pedido_net, motivo)
  values (gen_random_uuid(), p_tipo, h, v_situacao, v_pedido, v_motivo);
  return v_situacao;
exception when others then
  raise warning 'multiplica.email_enviar: sem registro, código %', sqlstate;
  return 'falhou';
end $function$;

revoke execute on function multiplica.email_modelo(text, text, text, text), multiplica.email_enviar(text, text, text, text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION multiplica.conta_garantir(p_nome text, p_email text, p_por uuid, p_membro uuid DEFAULT NULL::uuid, p_campanha uuid DEFAULT NULL::uuid, p_organizacao uuid DEFAULT NULL::uuid, OUT conta_id uuid, OUT senha text)
 RETURNS record
 LANGUAGE plpgsql
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  e text := norm_email(p_email);
begin
  perform set_config('multiplica.aviso_email', '', true);
  perform set_config('multiplica.acesso_de', '', true);
  if e is null then
    perform erro('email_obrigatorio', 'Informe o e-mail da pessoa.');
  end if;
  select c.id into conta_id from conta c where c.email = e;
  if conta_id is not null then
    senha := null;
    -- o acesso que nascer nesta gravação avisa a pessoa (gatilho acesso_ganho)
    if p_por is not null then
      perform set_config('multiplica.acesso_de', conta_id::text, true);
    end if;
    return;
  end if;
  senha := senha_inicial();
  insert into conta (email, nome, senha_hash, trocar_senha, criada_por)
  values (e, norm_nome(p_nome), extensions.crypt(senha, extensions.gen_salt('bf', 10)), true, p_por)
  returning id into conta_id;
  perform auditar_conta(p_por, 'senha_nova', conta_id, jsonb_build_object('conta_nova', true), p_membro, p_campanha,
                        p_organizacao);
  perform conta_avisar('conta_nova', e);
end $function$;

-- Nome que pode ir num e-mail: 1 linha, sem cara de endereço. Nulo quando não pode.
create function multiplica.nome_no_email(p_nome text)
returns text language sql immutable
set search_path = pg_catalog
as $$ select case when p_nome !~* '[/@:\\]|[[:alnum:]]\.[[:alpha:]]{2}' then nullif(btrim(regexp_replace(p_nome, '\s+', ' ', 'g')), '') end $$;

create function multiplica.acesso_ganho()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
declare
  n jsonb := to_jsonb(new);
  v_conta uuid := coalesce(n ->> 'usuario', n ->> 'conta_id')::uuid;
  v_email text;
  v_perfil text := 'Administração da plataforma';
  v_lugar text;
begin
  if coalesce(current_setting('multiplica.acesso_de', true), '') <> v_conta::text then
    return null;
  end if;
  perform set_config('multiplica.acesso_de', '', true);
  select email into v_email from conta where id = v_conta and ativo;
  if v_email is null then
    return null;
  end if;
  if tg_table_name = 'membro' then
    select nome_no_email(pf.nome) into v_perfil from perfil pf where pf.id = (n ->> 'perfil_id')::uuid and not perfil_oculto(null, pf);
    if n ->> 'campanha_id' is not null then
      select 'candidatura de ' || nome_no_email(nome_urna) into v_lugar from campanha where id = (n ->> 'campanha_id')::uuid;
    else
      v_lugar := nome_no_email(apresentacao(null, (n ->> 'organizacao_id')::uuid, null) #>> '{organizacao,nome}');
    end if;
    v_lugar := coalesce('Onde: ' || v_lugar || '.', 'O nome do lugar aparece depois que você entra.');
  end if;
  perform set_config('multiplica.aviso_email',
    email_enviar('acesso_novo', v_email, null, concat_ws(E'\n', 'Perfil: ' || v_perfil || '.', v_lugar)), true);
  return null;
end $$;
create trigger membro_acesso_ganho after insert on multiplica.membro for each row execute function multiplica.acesso_ganho();
create trigger plataforma_admin_acesso_ganho after insert on multiplica.plataforma_admin for each row execute function multiplica.acesso_ganho();
revoke execute on function multiplica.nome_no_email(text), multiplica.acesso_ganho() from public, anon, authenticated;

notify pgrst, 'reload schema';
