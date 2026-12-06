-- Multiplica 15: login próprio (PROJETO.md, seção 8.2). Senha, senha inicial, sessão e conta_atual().
-- conta_atual() é a única função que resolve quem chama: lê o cabeçalho x-multiplica-sessao, confere a sessão
-- pelo hash, recusa sessão vencida, encerrada ou de conta inativa e renova usada_em.
-- O hash da senha e o token em claro nunca saem e nunca são gravados no histórico.

-- Registro de login no histórico. p_conta: quem fez. p_alvo: a conta afetada.
create or replace function multiplica.auditar_conta(p_conta uuid, p_acao text, p_alvo uuid default null,
                                                    p_detalhe jsonb default '{}', p_membro uuid default null,
                                                    p_campanha uuid default null, p_organizacao uuid default null)
returns void language sql volatile
set search_path = multiplica, pg_temp
as $$
  insert into auditoria (conta_id, membro, campanha_id, organizacao_id, acao, alvo_tipo, alvo_id, detalhe)
  values (p_conta, p_membro, p_campanha, p_organizacao, p_acao, case when p_alvo is not null then 'conta' end,
          p_alvo::text, coalesce(p_detalhe, '{}'));
$$;

-- Hash sha256 do token do cabeçalho x-multiplica-sessao. Nulo sem cabeçalho ou fora do formato (64 hexadecimais).
create or replace function multiplica.sessao_cabecalho()
returns text language plpgsql stable
set search_path = multiplica, extensions, pg_temp
as $$
declare
  h jsonb;
  t text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    h := null;
  end;
  t := btrim(h ->> 'x-multiplica-sessao');
  if t is null or t !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  return encode(extensions.digest(t, 'sha256'), 'hex');
end $$;

-- Quem chama. Sem sessão válida: sessao_invalida. Com a senha inicial ainda sem troca: trocar_senha,
-- salvo nas funções que servem à troca (p_aceita_troca). usada_em renova no máximo 1 vez por minuto.
create or replace function multiplica.conta_atual(p_aceita_troca boolean default false)
returns uuid language plpgsql volatile
set search_path = multiplica, extensions, pg_temp
as $$
declare
  th text := sessao_cabecalho();
  v_conta uuid;
  v_usada timestamptz;
  v_trocar boolean;
begin
  if th is null then
    perform erro('sessao_invalida', 'Entre de novo com o seu e-mail e a sua senha.');
  end if;
  select s.conta_id, s.usada_em, c.trocar_senha into v_conta, v_usada, v_trocar
    from sessao s join conta c on c.id = s.conta_id
   where s.token_hash = th and s.encerrada_em is null and s.expira_em > now()
     and s.usada_em > now() - interval '12 hours' and c.ativo;
  if v_conta is null then
    perform erro('sessao_invalida', 'Entre de novo com o seu e-mail e a sua senha.');
  end if;
  if v_trocar and not coalesce(p_aceita_troca, false) then
    perform erro('trocar_senha', 'Troque a senha inicial antes de continuar.');
  end if;
  if v_usada < now() - interval '1 minute' then
    update sessao set usada_em = now() where token_hash = th;
  end if;
  return v_conta;
end $$;

-- Regra da senha (seção 8.2, item 4): de 10 a 72 caracteres, com letra e número, diferente do e-mail.
create or replace function multiplica.senha_validar(p_senha text, p_email text)
returns void language plpgsql stable
set search_path = multiplica, pg_temp
as $$
begin
  if p_senha is null or length(p_senha) < 10 then
    perform erro('senha_curta', 'A senha tem de 10 a 72 caracteres, com letra e número, e é diferente do e-mail.');
  end if;
  if length(p_senha) > 72 or octet_length(p_senha) > 72 then
    perform erro('senha_longa', 'A senha tem de 10 a 72 caracteres, com letra e número, e é diferente do e-mail.');
  end if;
  if p_senha !~ '[[:alpha:]]' then
    perform erro('senha_sem_letra', 'A senha precisa de 1 letra ou mais.');
  end if;
  if p_senha !~ '[0-9]' then
    perform erro('senha_sem_numero', 'A senha precisa de 1 número ou mais.');
  end if;
  if lower(btrim(p_senha)) = lower(btrim(coalesce(p_email, ''))) then
    perform erro('senha_igual_email', 'A senha tem de ser diferente do e-mail.');
  end if;
end $$;

-- Senha inicial: 4 palavras da lista e 2 dígitos, separados por hífen (pedra-canto-verde-ponte-47).
-- Sorteio com gen_random_bytes e rejeição do resto, para cada palavra ter a mesma chance.
create or replace function multiplica.senha_inicial()
returns text language plpgsql volatile
set search_path = multiplica, extensions, pg_temp
as $$
declare
  n integer;
  mx integer;
  lim integer;
  v integer;
  b bytea;
  partes text[] := '{}';
begin
  select count(*), max(ordem) into n, mx from palavra_senha;
  if n < 1024 or mx <> n then
    perform erro('palavras_ausentes', 'A lista de palavras da senha inicial não está carregada.');
  end if;
  lim := 65536 - (65536 % n);
  while cardinality(partes) < 4 loop
    b := extensions.gen_random_bytes(2);
    v := get_byte(b, 0) * 256 + get_byte(b, 1);
    if v < lim then
      partes := partes || (select palavra from palavra_senha where ordem = 1 + v % n);
    end if;
  end loop;
  loop
    v := get_byte(extensions.gen_random_bytes(1), 0);
    exit when v < 200;
  end loop;
  return array_to_string(partes, '-') || '-' || lpad((v % 100)::text, 2, '0');
end $$;

-- Grava uma senha inicial nova na conta: marca a troca obrigatória, zera falhas e bloqueio e encerra as sessões.
-- Devolve a senha 1 vez. O histórico registra "senha_nova", sem a senha.
create or replace function multiplica.senha_nova_gravar(p_conta uuid, p_por uuid, p_membro uuid default null,
                                                        p_campanha uuid default null, p_organizacao uuid default null)
returns text language plpgsql volatile
set search_path = multiplica, extensions, pg_temp
as $$
declare
  s text := senha_inicial();
begin
  update conta set senha_hash = extensions.crypt(s, extensions.gen_salt('bf', 10)), trocar_senha = true,
                   falhas = 0, bloqueada_ate = null
   where id = p_conta;
  update sessao set encerrada_em = now() where conta_id = p_conta and encerrada_em is null;
  perform auditar_conta(p_por, 'senha_nova', p_conta, '{}', p_membro, p_campanha, p_organizacao);
  return s;
end $$;

-- Acha a conta pelo e-mail ou cria com senha inicial. Devolve a senha só quando cria.
create or replace function multiplica.conta_garantir(p_nome text, p_email text, p_por uuid, p_membro uuid default null,
                                                     p_campanha uuid default null, p_organizacao uuid default null,
                                                     out conta_id uuid, out senha text)
language plpgsql volatile
set search_path = multiplica, extensions, pg_temp
as $$
declare
  e text := norm_email(p_email);
begin
  if e is null then
    perform erro('email_obrigatorio', 'Informe o e-mail da pessoa.');
  end if;
  select c.id into conta_id from conta c where c.email = e;
  if conta_id is not null then
    senha := null;
    return;
  end if;
  senha := senha_inicial();
  insert into conta (email, nome, senha_hash, trocar_senha, criada_por)
  values (e, norm_nome(p_nome), extensions.crypt(senha, extensions.gen_salt('bf', 10)), true, p_por)
  returning id into conta_id;
  perform auditar_conta(p_por, 'senha_nova', conta_id, jsonb_build_object('conta_nova', true), p_membro, p_campanha,
                        p_organizacao);
end $$;

-- ---------- entrar ----------
-- Resposta igual para e-mail inexistente, senha errada, conta inativa e conta bloqueada.
-- O hash é calculado também quando o e-mail não existe, para o tempo ficar parecido.
-- 5 falhas seguidas bloqueiam a conta por 15 minutos. Limite por origem: 30 em 10 minutos.
create or replace function multiplica.entrar(p_email text, p_senha text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  e text := lower(btrim(coalesce(p_email, '')));
  co conta;
  certo boolean;
  tok text;
  recusa jsonb := falha('entrada_recusada',
    'E-mail ou senha não conferem. Depois de 5 tentativas erradas, a entrada fica bloqueada por 15 minutos.');
begin
  if not limite('entrar', 30) then
    return falha_muitas();
  end if;
  select * into co from conta where email = e for update;
  if co.id is null then
    perform extensions.crypt(coalesce(p_senha, ''), '$2a$10$MultiplicaEntrarFixo12');
    perform auditar_conta(null, 'entrar_falha', null, jsonb_build_object('motivo', 'sem_conta'));
    return recusa;
  end if;
  certo := co.senha_hash = extensions.crypt(coalesce(p_senha, ''), co.senha_hash);
  if not co.ativo then
    perform auditar_conta(co.id, 'entrar_falha', co.id, jsonb_build_object('motivo', 'conta_inativa'));
    return recusa;
  end if;
  if co.bloqueada_ate > now() then
    perform auditar_conta(co.id, 'entrar_falha', co.id, jsonb_build_object('motivo', 'bloqueada'));
    return recusa;
  end if;
  if not certo then
    if co.falhas + 1 >= 5 then
      update conta set falhas = 0, bloqueada_ate = now() + interval '15 minutes' where id = co.id;
      perform auditar_conta(co.id, 'conta_bloqueio', co.id, jsonb_build_object('ate', now() + interval '15 minutes'));
    else
      update conta set falhas = co.falhas + 1 where id = co.id;
      perform auditar_conta(co.id, 'entrar_falha', co.id, jsonb_build_object('motivo', 'senha', 'falhas', co.falhas + 1));
    end if;
    return recusa;
  end if;

  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into sessao (token_hash, conta_id, expira_em, origem_hash)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), co.id, now() + interval '7 days', origem_hash());
  update conta set falhas = 0, bloqueada_ate = null, ultimo_acesso = now() where id = co.id;
  perform auditar_conta(co.id, 'entrar', co.id);
  return jsonb_build_object('ok', true, 'token', tok, 'expira_em', now() + interval '7 days',
                            'trocar_senha', co.trocar_senha, 'nome', co.nome,
                            'plataforma', exists (select 1 from plataforma_admin where conta_id = co.id));
end $$;

-- ---------- sair ----------
-- Encerra a sessão do cabeçalho. Responde ok mesmo sem sessão válida.
create or replace function multiplica.sair()
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  th text := sessao_cabecalho();
  u uuid;
begin
  if th is not null then
    update sessao set encerrada_em = now() where token_hash = th and encerrada_em is null returning conta_id into u;
    if u is not null then
      perform auditar_conta(u, 'sair', u);
    end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- senha_trocar ----------
-- A própria conta troca a senha. As outras sessões da conta são encerradas.
create or replace function multiplica.senha_trocar(p_atual text, p_nova text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := conta_atual(true);
  co conta;
  n integer;
begin
  select * into co from conta where id = u for update;
  if co.senha_hash is distinct from extensions.crypt(coalesce(p_atual, ''), co.senha_hash) then
    perform erro('senha_atual_errada', 'A senha atual não confere.');
  end if;
  perform senha_validar(p_nova, co.email);
  if p_nova = p_atual then
    perform erro('senha_repetida', 'A senha nova tem de ser diferente da atual.');
  end if;
  update conta set senha_hash = extensions.crypt(p_nova, extensions.gen_salt('bf', 10)), trocar_senha = false where id = u;
  update sessao set encerrada_em = now()
   where conta_id = u and encerrada_em is null and token_hash <> sessao_cabecalho();
  get diagnostics n = row_count;
  perform auditar_conta(u, 'senha_troca', u, jsonb_build_object('sessoes_encerradas', n));
  return jsonb_build_object('ok', true, 'sessoes_encerradas', n);
end $$;

-- ---------- conta_minha ----------
create or replace function multiplica.conta_minha()
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := conta_atual(true);
begin
  return (select jsonb_build_object('id', c.id, 'nome', c.nome, 'email', c.email, 'trocar_senha', c.trocar_senha,
                                    'plataforma', exists (select 1 from plataforma_admin a where a.conta_id = c.id))
            from conta c where c.id = u);
end $$;
