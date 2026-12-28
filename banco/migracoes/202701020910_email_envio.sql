-- Multiplica 75: envio de e-mail pelo Resend, num lugar só.
-- email_enviar é a única função que chama o Resend. Ela lê a chave no Vault (multiplica_resend_envio) e entrega o pedido
-- ao pg_net, que envia depois do commit: se a gravação que pediu o e-mail se desfaz, o e-mail não sai.
-- Nenhuma função daqui devolve a chave, e nenhuma das que a usam tem grant para a tela.
-- email_envio só aceita inclusão: 1 linha quando pede e 1 linha com o resultado. Nunca guarda corpo, código nem e-mail.
-- Quem confere a resposta: a tarefa multiplica_email_conferir do pg_cron, a cada 30 minutos, e plataforma_emails, ao abrir.
-- O pg_net guarda a resposta por 6 horas.
-- Sem a chave ou sem o pg_net, a função registra nao_configurado e nada muda para quem chamou.

-- 1 linha. O endereço só pode ser o do Resend ou o deste computador (prova local): a chave não vai a outro lugar.
create table multiplica.email_parametro (
  id boolean primary key default true check (id),
  envio_url text not null check (envio_url = 'https://api.resend.com/emails' or envio_url ~ '^http://127\.0\.0\.1:[0-9]+/emails$'),
  remetente text not null,
  site text not null check (site ~ '^https?://[a-z0-9.:-]+$'),
  por_hora integer not null check (por_hora > 0),        -- por destinatário
  por_dia integer not null check (por_dia > 0),          -- por destinatário
  total_dia integer not null check (total_dia > 0)       -- o plano grátis do Resend aceita 100 por dia
);
insert into multiplica.email_parametro (envio_url, remetente, site, por_hora, por_dia, total_dia)
values ('https://api.resend.com/emails', 'MultipliqueAi <avisos@multipliqueai.com.br>', 'https://multipliqueai.com.br', 3, 6, 80);

create table multiplica.email_envio (
  id bigint generated always as identity primary key,
  envio uuid not null,                                   -- junta o pedido e o resultado
  tipo text not null check (tipo in ('senha_codigo', 'conta_nova', 'senha_nova')),
  para_hash text not null check (para_hash ~ '^[0-9a-f]{64}$'),
  situacao text not null check (situacao in ('pedido', 'enviado', 'falhou', 'recusado_limite', 'nao_configurado')),
  pedido_net bigint,
  resend_id text,
  http_codigo integer,
  motivo text,                                           -- código do erro, nunca o conteúdo
  quando timestamptz not null default now()
);
create index email_envio_para_idx on multiplica.email_envio (para_hash, quando) where situacao = 'pedido';
create index email_envio_pedido_idx on multiplica.email_envio (quando) where situacao = 'pedido';
create unique index email_envio_resultado_idx on multiplica.email_envio (envio) where situacao <> 'pedido';

create or replace function multiplica.email_envio_recusa()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  perform multiplica.erro('email_so_inclusao', 'O registro de e-mails só aceita inclusão.');
  return null;
end $$;
create trigger email_envio_sem_alteracao before update or delete on multiplica.email_envio
  for each row execute function multiplica.email_envio_recusa();
create trigger email_envio_sem_truncate before truncate on multiplica.email_envio
  for each statement execute function multiplica.email_envio_recusa();

alter table multiplica.email_parametro enable row level security;
alter table multiplica.email_envio enable row level security;
revoke all on multiplica.email_parametro, multiplica.email_envio from public, anon, authenticated;

-- Há chave e há por onde enviar.
create or replace function multiplica.email_ligado()
returns boolean language plpgsql stable
set search_path = multiplica, pg_temp
as $$
begin
  if to_regclass('vault.decrypted_secrets') is null
     or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'net' and p.proname = 'http_post') then
    return false;
  end if;
  return exists (select 1 from vault.decrypted_secrets s where s.name = 'multiplica_resend_envio' and s.decrypted_secret <> '');
end $$;

-- 1 pedido por vez para cada destinatário: a contagem do limite não corre em paralelo.
create or replace function multiplica.email_travar(p_para_hash text)
returns void language sql volatile
set search_path = pg_catalog
as $$ select pg_advisory_xact_lock(hashtextextended('multiplica|email|' || p_para_hash, 0)) $$;

-- O texto de cada tipo, 1 vez só: o HTML sai das mesmas frases. Não cita candidatura, Frente, partido nem pessoa.
create or replace function multiplica.email_modelo(p_tipo text, p_codigo text, p_site text, out assunto text, out texto text, out html text)
language plpgsql immutable
set search_path = pg_catalog
as $$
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
  else
    raise exception 'tipo de e-mail sem texto: %', p_tipo;
  end if;
  texto := array_to_string(frases, E'\n\n') || E'\n\nMultipliqueAi\nEste endereço não recebe resposta.\n';
  select string_agg(case when f = p_codigo
             then '<p class="codigo" style="margin:4px 0 18px;padding:14px 0;border-radius:10px;background:#e9f0f3;font-size:32px;line-height:40px;font-weight:700;letter-spacing:6px;text-align:center">' || f || '</p>'
             else '<p style="' || estilo || '">' || replace(f, p_site || '/entrar', '<a href="' || p_site || '/entrar" style="color:#075c53">' || regexp_replace(p_site, '^https?://', '') || '/entrar</a>') || '</p>' end,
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
end $$;

-- Devolve: pedido, recusado_limite, falhou ou nao_configurado. Nunca levanta erro: quem chamou segue com a gravação dele.
create or replace function multiplica.email_enviar(p_tipo text, p_para text, p_codigo text default null)
returns text language plpgsql volatile security definer
set search_path = multiplica, pg_temp
as $$
declare
  p email_parametro;
  h text := email_hash(p_para);
  m record;
  v_situacao text;
  v_pedido bigint;
  v_motivo text;
begin
  perform email_travar(h);
  select * into p from email_parametro;
  if not email_ligado() then
    v_situacao := 'nao_configurado';
  elsif (select count(*) filter (where e.quando > now() - interval '1 hour') >= p.por_hora or count(*) >= p.por_dia
           from email_envio e where e.situacao = 'pedido' and e.para_hash = h and e.quando > now() - interval '1 day')
     or (select count(*) >= p.total_dia from email_envio e where e.situacao = 'pedido' and e.quando > now() - interval '1 day') then
    v_situacao := 'recusado_limite';
  else
    begin
      m := email_modelo(p_tipo, p_codigo, p.site);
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
end $$;

-- Lê a resposta do pg_net e grava o resultado de cada pedido em aberto. Devolve quantos fechou.
create or replace function multiplica.email_conferir()
returns integer language plpgsql volatile security definer
set search_path = multiplica, pg_temp
as $$
declare
  r record;
  corpo jsonb;
  n integer := 0;
begin
  if to_regclass('net._http_response') is null then
    return 0;
  end if;
  for r in
    select e.envio, e.tipo, e.para_hash, e.pedido_net, x.id as resposta, x.status_code, x.content, x.timed_out, x.error_msg
      from email_envio e
      left join net._http_response x on x.id = e.pedido_net and x.created >= e.quando - interval '1 minute'
     where e.situacao = 'pedido' and e.quando > now() - interval '8 days'
       and (x.id is not null or e.quando < now() - interval '6 hours')
       and not exists (select 1 from email_envio f where f.envio = e.envio and f.situacao <> 'pedido')
  loop
    begin
      corpo := r.content::jsonb;
    exception when others then
      corpo := null;
    end;
    insert into email_envio (envio, tipo, para_hash, situacao, pedido_net, resend_id, http_codigo, motivo)
    values (r.envio, r.tipo, r.para_hash, case when r.status_code between 200 and 299 then 'enviado' else 'falhou' end, r.pedido_net,
            left(corpo ->> 'id', 80), r.status_code,
            case when r.status_code between 200 and 299 then null
                 else left(coalesce(corpo ->> 'name', case when r.resposta is null then 'sem_resposta' when r.timed_out then 'tempo' else r.error_msg end, 'http'), 120) end)
    on conflict do nothing;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Só a administração da plataforma: quantos saíram em 24 horas, o limite e as últimas 100 linhas.
-- p_email acha os envios de 1 pessoa sem mostrar o e-mail de mais ninguém.
create or replace function multiplica.plataforma_emails(p_email text default null)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := exigir_plataforma();
begin
  perform email_conferir();
  return jsonb_build_object(
    'ligado', email_ligado(),
    'pedidos_24h', (select count(*) from email_envio where situacao = 'pedido' and quando > now() - interval '1 day'),
    'limite_24h', (select total_dia from email_parametro),
    'linhas', coalesce((select jsonb_agg(jsonb_build_object('quando', x.quando, 'envio', x.envio, 'tipo', x.tipo, 'situacao', x.situacao,
                                                            'http_codigo', x.http_codigo, 'resend_id', x.resend_id, 'motivo', x.motivo) order by x.id desc)
                          from (select * from email_envio where p_email is null or para_hash = email_hash(p_email) order by id desc limit 100) x), '[]'));
end $$;

revoke execute on function multiplica.email_envio_recusa(),
  multiplica.email_ligado(),
  multiplica.email_travar(text),
  multiplica.email_modelo(text, text, text),
  multiplica.email_enviar(text, text, text),
  multiplica.email_conferir()
  from public, anon, authenticated;
revoke execute on function multiplica.plataforma_emails(text) from public;
grant execute on function multiplica.plataforma_emails(text) to anon, authenticated;

do $$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule('multiplica_email_conferir', '*/30 * * * *', 'select multiplica.email_conferir()');
  end if;
end $$;

notify pgrst, 'reload schema';
