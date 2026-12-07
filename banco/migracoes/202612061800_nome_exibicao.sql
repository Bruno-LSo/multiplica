-- Multiplica 26: nome que aparece (decisão D22). Onda A5.
-- Coluna opcional nome_exibicao em conta e em pessoa. O nome completo (nome) continua obrigatório.
-- norm_nome_exibicao é a regra única do formato; nome_mostrar(nome, nome_exibicao) é a função única que decide
-- qual nome aparece. Toda saída que devolvia o nome de uma pessoa ou de uma conta passa por nome_mostrar.
-- nome_completo sai só na ficha, na equipe, em conta_minha, em plataforma_acessos, em titular_listar e nas planilhas
-- de pessoas e de equipe, e só para quem vê o dado. A busca por texto acha os 2 nomes (nome_busca guarda os 2).
-- A regra D13 (celular e primeiro nome) segue pelo nome completo. Pessoa anonimizada perde o nome de exibição.

alter table multiplica.conta add column nome_exibicao text
  constraint conta_nome_exibicao_tamanho check (length(nome_exibicao) between 2 and 40);
alter table multiplica.pessoa add column nome_exibicao text
  constraint pessoa_nome_exibicao_tamanho check (length(nome_exibicao) between 2 and 40);

-- Regra do nome que aparece: de 2 a 40 caracteres; letras (com acento), espaço, apóstrofo e hífen; cada palavra
-- com 1 letra ou mais; espaços repetidos viram 1; a caixa digitada fica. Vazio vira nulo (aparece o nome completo).
-- Número, @, ponto, barra e dois-pontos ficam fora: e-mail e endereço de site não passam.
create or replace function multiplica.norm_nome_exibicao(p text)
returns text language plpgsql immutable
set search_path = multiplica, pg_temp
as $$
declare
  letras constant text := 'A-Za-zÀ-ÖØ-öø-ÿĀ-ſ';
  msg constant text := 'Use de 2 a 40 caracteres, só letras, espaço, apóstrofo e hífen, sem número, e-mail ou site. '
                       'Para aparecer com o nome completo, deixe em branco.';
  v text;
  w text;
begin
  v := regexp_replace(coalesce(p, ''), '[’`´]', '''', 'g');
  v := btrim(regexp_replace(v, '\s+', ' ', 'g'));
  if v = '' then
    return null;
  end if;
  if length(v) not between 2 and 40 or v !~ ('^[' || letras || ''' -]+$') then
    perform erro('nome_exibicao_invalido', msg);
  end if;
  foreach w in array string_to_array(v, ' ') loop
    if w !~ ('[' || letras || ']') then
      perform erro('nome_exibicao_invalido', msg);
    end if;
  end loop;
  return v;
end $$;

-- A função única que decide qual nome aparece: o nome de exibição, quando existe; senão, o nome completo.
-- Sem "set search_path" de propósito: assim o Postgres embute a função na consulta (custo de 1 coalesce por linha).
-- O corpo usa só coalesce, nullif e pg_catalog.btrim, e não depende do search_path de quem chama.
create or replace function multiplica.nome_mostrar(p_nome text, p_nome_exibicao text)
returns text language sql immutable parallel safe
as $$ select coalesce(nullif(pg_catalog.btrim(p_nome_exibicao), ''), p_nome) $$;

-- Gatilho da pessoa: depois de pessoa_formato (ordem alfabética), normaliza o nome de exibição e grava os 2 nomes
-- em nome_busca. Pessoa anonimizada (removida e sem celular) perde o nome de exibição.
create or replace function multiplica.pessoa_nome_exibicao()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  if new.removido_em is not null and new.celular_e164 is null then
    new.nome_exibicao := null;
  else
    new.nome_exibicao := norm_nome_exibicao(new.nome_exibicao);
  end if;
  new.nome_busca := sem_acento(new.nome) || case when new.nome_exibicao is not null then ' | ' || sem_acento(new.nome_exibicao) else '' end;
  return new;
end $$;

create trigger pessoa_nome_exibicao before insert or update of nome, nome_exibicao on multiplica.pessoa
  for each row execute function multiplica.pessoa_nome_exibicao();

create or replace function multiplica.conta_nome_exibicao()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  new.nome_exibicao := norm_nome_exibicao(new.nome_exibicao);
  return new;
end $$;

create trigger conta_nome_exibicao before insert or update of nome_exibicao on multiplica.conta
  for each row execute function multiplica.conta_nome_exibicao();

-- A conta da sessão muda o próprio nome de exibição. Nulo ou vazio volta ao nome completo.
-- Segue a regra das outras funções com login: com a senha inicial pendente, levanta trocar_senha.
create or replace function multiplica.conta_nome_mudar(p_nome_exibicao text)
returns jsonb language plpgsql security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  u uuid := conta_atual();
  antes text;
  depois text;
begin
  select nome_exibicao into antes from conta where id = u for update;
  depois := norm_nome_exibicao(p_nome_exibicao);
  if depois is distinct from antes then
    update conta set nome_exibicao = depois where id = u;
    perform auditar_conta(u, 'conta_nome_mudar', u, jsonb_build_object('antes', antes, 'depois', depois));
  end if;
  return conta_minha();
end $$;

-- Funções que devolvem nome de pessoa ou de conta: o texto da versão 4 com nome_mostrar no lugar do nome.

CREATE OR REPLACE FUNCTION multiplica.pessoa_json(p multiplica.pessoa, p_ver_dados boolean)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'multiplica', 'pg_temp'
AS $function$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p.id,
    'nome', case when p_ver_dados then nome_mostrar(p.nome, p.nome_exibicao) end,
    'celular', case when p_ver_dados then p.celular_e164 end,
    'email', case when p_ver_dados then p.email end,
    'municipio_cod', p.municipio_cod,
    'municipio', (select nome from municipio where cod_ibge = p.municipio_cod),
    'uf', p.uf,
    'papel', p.papel,
    'situacao', p.situacao,
    'nivel', p.nivel,
    'entrada_em', p.entrada_em,
    'indicado_por', p.indicado_por,
    'indicado_por_nome', case when p_ver_dados then (select nome_mostrar(i.nome, i.nome_exibicao) from pessoa i where i.id = p.indicado_por) end,
    'diretas', (select count(*) from pessoa f where f.indicado_por = p.id and f.removido_em is null)))
$function$
;

CREATE OR REPLACE FUNCTION multiplica.pessoa_abrir(p_acesso uuid, p_pessoa uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  p pessoa;
begin
  perform exigir(c, 'campanha');
  perform exigir_escopo(c, p_pessoa);
  select * into p from pessoa where id = p_pessoa;
  return pessoa_json(p, c.ver_dados) || jsonb_strip_nulls(jsonb_build_object(
    'nome_completo', case when c.ver_dados then p.nome end,
    'nome_exibicao', case when c.ver_dados then p.nome_exibicao end,
    'cpf_informado', case when c.ver_dados then p.cpf_hash is not null end,
    'nascimento', case when c.ver_dados then p.nascimento end,
    'segmento', (select nome from segmento where chave = p.segmento),
    'endereco', case when c.ver_dados and (p.cep is not null or p.logradouro is not null) then jsonb_strip_nulls(jsonb_build_object(
                  'cep', p.cep, 'logradouro', p.logradouro, 'numero', p.numero, 'sem_numero', p.sem_numero,
                  'complemento', p.complemento, 'bairro', p.bairro)) end,
    'titulo', case when c.ver_dados and p.titulo_eleitor is not null then
                jsonb_build_object('numero', p.titulo_eleitor, 'zona', p.zona, 'secao', p.secao) end,
    'canal', (select nome from canal where chave = p.canal),
    'entrou_pelo_link', p.link_slug,
    'meu_link', (select slug from link where dono_pessoa = p.id and tipo = 'pessoal'),
    'fonte_inicial', p.fonte_inicial,
    'trilha', (select jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then nome_mostrar(a.nome, a.nome_exibicao) end,
                                                   'nivel', a.nivel, 'papel', a.papel) order by a.nivel)
                 from pessoa a
                where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                  and (c.raiz is null or a.caminho <@ c.raiz)),
    'redes', case when c.ver_dados then (
               select jsonb_agg(norm_rede(r.rede, r.identificador) order by rs.ordem)
                 from pessoa_rede r join rede_social rs on rs.chave = r.rede where r.pessoa_id = p.id) end,
    'consentimentos', (select jsonb_agg(jsonb_build_object('tipo', k.tipo, 'versao', k.termo_versao, 'aceito_em', k.aceito_em,
                                                           'revogado_em', k.revogado_em) order by k.aceito_em)
                         from consentimento k where k.pessoa_id = p.id),
    'contatos', (select jsonb_agg(jsonb_build_object('tipo', k.tipo, 'resultado', k.resultado, 'quando', k.quando)
                                  order by k.quando desc)
                   from contato_feito k where k.pessoa_id = p.id),
    'rede', metrica_valor(p.campanha_id, p.caminho, ctx_regiao(c), p.id, 'rede_total')));
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.rede_abrir(p_acesso uuid, p_pessoa uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  alvo uuid := coalesce(p_pessoa, c.pessoa_id);
  p pessoa;
  reg uuid := ctx_regiao(c);
begin
  perform exigir(c, 'campanha');
  if alvo is null then
    return jsonb_build_object('pessoa', null,
      'diretas', (select coalesce(jsonb_agg(pessoa_json(x, c.ver_dados) || jsonb_build_object(
                    'rede', (n ->> 'rede')::bigint, 'novos_14d', (n ->> 'novos_14d')::bigint) order by x.entrada_em), '[]')
                    from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                    cross join lateral rede_numeros(c.campanha_id, x.caminho, reg, x.id) n
                   where x.nivel = 0));
  end if;
  perform exigir_escopo(c, alvo);
  select * into p from pessoa where id = alvo;
  return jsonb_build_object(
    'pessoa', pessoa_json(p, c.ver_dados),
    'meu_link', (select slug from link where dono_pessoa = p.id and tipo = 'pessoal'),
    'numeros', rede_numeros(c.campanha_id, p.caminho, reg, p.id),
    'diretas', (select coalesce(jsonb_agg(pessoa_json(x, c.ver_dados) || jsonb_build_object(
                  'rede', s.rede, 'novos_14d', s.novos_14d) order by x.entrada_em), '[]')
                  from pessoa x
                  cross join lateral (
                    select count(*) as rede, count(*) filter (where d.entrada_em >= now() - interval '14 days') as novos_14d
                      from pessoa d where d.campanha_id = x.campanha_id and d.caminho <@ x.caminho
                       and d.id <> x.id and d.removido_em is null
                       and (reg is null or d.municipio_cod in (select regiao_municipios(reg)))) s
                 where x.indicado_por = p.id and x.removido_em is null
                   and (reg is null or x.municipio_cod in (select regiao_municipios(reg)))),
    'trilha', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', case when c.ver_dados then nome_mostrar(a.nome, a.nome_exibicao) end,
                                                            'nivel', a.nivel) order by a.nivel), '[]')
                 from pessoa a
                where a.campanha_id = p.campanha_id and a.caminho @> p.caminho and a.id <> p.id
                  and (c.raiz is null or a.caminho <@ c.raiz)));
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.inicio(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ca campanha;
  reg uuid;
  ctx text;
  nums jsonb;
  acoes jsonb := '[]';
  v bigint;
begin
  if c.organizacao_id is not null then
    return jsonb_build_object('contexto', 'organizacao') || organizacao_resumo(p_acesso);
  end if;
  select * into ca from campanha where id = c.campanha_id;
  reg := ctx_regiao(c);
  ctx := case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end;
  nums := numeros(c.campanha_id, c.raiz, reg, c.pessoa_id, ctx);
  if c.perfil_tipo <> 'acesso_total' then
    nums := (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(nums) x where x ->> 'chave' <> 'pedidos_abertos');
  end if;

  -- Próximas ações: até 3, cada uma abre a lista já filtrada.
  -- Primeiro, o pedido do titular com o prazo mais curto (Acesso total).
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'pedidos_abertos';
  if v > 0 then
    acoes := acoes || (select jsonb_build_object(
               'texto', format('Atenda o pedido de exclusão de um titular. Prazo até %s.',
                               to_char(t.prazo_em at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI')),
               'chave', 'pedidos_abertos', 'valor', v, 'pedido', t.id, 'prazo_em', t.prazo_em)
                         from pedido_titular t
                        where t.campanha_id = c.campanha_id and t.atendido_em is null
                        order by t.prazo_em, t.id limit 1);
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'sem_contato';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Chame %s %s sem contato registrado.', v,
                                         case when v = 1 then 'pessoa' else 'pessoas' end), 'chave', 'sem_contato', 'valor', v);
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'pendentes';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Confirme o celular de %s %s.', v,
                                         case when v = 1 then 'pessoa' else 'pessoas' end), 'chave', 'pendentes', 'valor', v);
  end if;
  select (x ->> 'valor')::bigint into v from jsonb_array_elements(nums) x where x ->> 'chave' = 'novos_7d';
  if v > 0 then
    acoes := acoes || jsonb_build_object('texto', format('Dê boas-vindas a %s %s que %s em 7 dias.', v,
                                         case when v = 1 then 'pessoa' else 'pessoas' end,
                                         case when v = 1 then 'entrou' else 'entraram' end), 'chave', 'novos_7d', 'valor', v);
  end if;

  return jsonb_build_object(
    'contexto', 'campanha',
    'perfil', c.perfil_tipo,
    'candidatura', apresentacao(null, c.via_organizacao, c.campanha_id) -> 'candidatura',
    'meu_link', (select slug from link where dono_pessoa = c.pessoa_id and tipo = 'pessoal'),
    'acoes', (select coalesce(jsonb_agg(a), '[]') from (select a from jsonb_array_elements(acoes) a limit 3) t),
    'numeros', nums,
    'meta', case when ctx = 'acesso_total' and c.raiz is null and reg is null then
              jsonb_build_object('pessoas', ca.meta_pessoas,
                                 'valor', (select (x ->> 'valor')::bigint from jsonb_array_elements(nums) x
                                            where x ->> 'chave' = 'rede_total')) end,
    'crescimento', (select coalesce(jsonb_agg(jsonb_build_object('dia', g.dia::date, 'entradas', coalesce(e.n, 0)) order by g.dia), '[]')
                      from generate_series(dia_br(now()) - 29, dia_br(now()), interval '1 day') as g (dia)
                      left join (select (x.entrada_em at time zone 'America/Sao_Paulo')::date as dia, count(*) as n
                                   from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                                  where x.entrada_em >= now() - interval '31 days'
                                  group by 1) e on e.dia = g.dia::date),
    'ultimas', (select coalesce(jsonb_agg(pessoa_json(u, c.ver_dados) order by u.entrada_em desc), '[]')
                  from (select * from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{}') x
                         order by x.entrada_em desc limit 5) u),
    'fontes', case when ctx = 'acesso_total' then
                (select coalesce(jsonb_agg(jsonb_build_object('pessoa_id', f.fonte_inicial,
                                                              'nome', case when c.ver_dados then nome_mostrar(fp.nome, fp.nome_exibicao) end,
                                                              'novos_14d', f.n,
                                                              'filtro', jsonb_build_object('fonte', f.fonte_inicial, 'chave', 'novos_14d'))
                                           order by f.n desc), '[]')
                   from (select x.fonte_inicial, count(*) as n
                           from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, '{"chave": "novos_14d"}') x
                          where x.fonte_inicial <> x.id
                          group by 1 order by 2 desc limit 5) f
                   join pessoa fp on fp.id = f.fonte_inicial) end);
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.titular_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  linhas jsonb;
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'acesso_total');
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'pedido', t.id, 'tipo', t.tipo, 'pessoa_id', t.pessoa_id,
           'nome', case when c.ver_dados then nome_mostrar(p.nome, p.nome_exibicao) end,
           'nome_completo', case when c.ver_dados then p.nome end,
           'pedido_em', t.pedido_em, 'prazo_em', t.prazo_em, 'vencido', t.prazo_em < now()))
         order by t.prazo_em, t.id), '[]')
    into linhas
    from pedido_titular t join pessoa p on p.id = t.pessoa_id
   where t.campanha_id = c.campanha_id and t.atendido_em is null;
  perform auditar(c.membro_id, c.campanha_id, null, 'titular_listar', 'pedido_titular', null,
                  jsonb_build_object('linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('total', jsonb_array_length(linhas), 'linhas', linhas);
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.equipe_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'acesso_total');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', m.id, 'conta', m.usuario, 'nome', nome_mostrar(co.nome, co.nome_exibicao), 'nome_completo', co.nome, 'email', co.email, 'perfil_id', m.perfil_id, 'perfil', pf.nome,
             'regiao_id', m.regiao_id, 'pessoa_id', m.pessoa_id, 'pessoa', (select nome_mostrar(nome, nome_exibicao) from pessoa where id = m.pessoa_id),
             'ativo', m.ativo, 'criado_em', m.criado_em)
           order by m.criado_em)
      from membro m join perfil pf on pf.id = m.perfil_id left join conta co on co.id = m.usuario
     where m.campanha_id is not distinct from c.campanha_id and m.organizacao_id is not distinct from c.organizacao_id), '[]'::jsonb);
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.conta_minha()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := conta_atual(true);
begin
  return (select jsonb_build_object('id', c.id, 'nome', nome_mostrar(c.nome, c.nome_exibicao), 'nome_completo', c.nome,
                                    'nome_exibicao', c.nome_exibicao, 'email', c.email, 'trocar_senha', c.trocar_senha,
                                    'plataforma', exists (select 1 from plataforma_admin a where a.conta_id = c.id))
            from conta c where c.id = u);
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.entrar(p_email text, p_senha text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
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
                            'trocar_senha', co.trocar_senha, 'nome', nome_mostrar(co.nome, co.nome_exibicao),
                            'plataforma', exists (select 1 from plataforma_admin where conta_id = co.id));
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.plataforma_acessos(p_alvo uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
begin
  perform exigir_plataforma();
  if p_alvo is null then
    return coalesce((select jsonb_agg(jsonb_build_object('conta', co.id, 'nome', nome_mostrar(co.nome, co.nome_exibicao), 'nome_completo', co.nome, 'email', co.email, 'ativo', co.ativo,
                                                         'desde', a.criada_em) order by co.nome)
                       from plataforma_admin a join conta co on co.id = a.conta_id), '[]'::jsonb);
  end if;
  if not exists (select 1 from organizacao where id = p_alvo) and not exists (select 1 from campanha where id = p_alvo) then
    perform erro('alvo_nao_existe', 'Escolha uma organização ou uma candidatura.');
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('acesso', m.id, 'conta', co.id, 'nome', nome_mostrar(co.nome, co.nome_exibicao), 'nome_completo', co.nome, 'email', co.email,
                                        'perfil_id', pf.id, 'perfil', pf.nome, 'perfil_tipo', pf.tipo, 'ativo', m.ativo,
                                        'conta_ativa', co.ativo, 'criado_em', m.criado_em) order by m.criado_em)
      from membro m join conta co on co.id = m.usuario join perfil pf on pf.id = m.perfil_id
     where m.organizacao_id = p_alvo or m.campanha_id = p_alvo), '[]'::jsonb);
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.link_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  reg uuid := ctx_regiao(c);
begin
  if c.organizacao_id is not null then
    return coalesce((select jsonb_agg(jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo,
                                                         'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug)))
                       from link l where l.organizacao_id = c.organizacao_id and l.tipo = 'candidatura'), '[]'::jsonb);
  end if;
  -- Por link, 1 leitura da conta única com o filtro "link" (o mesmo que abre a lista), agrupada por dia.
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo, 'ativo', l.ativo, 'validade', l.validade,
             'vencido', l.validade is not null and l.validade < now(),
             'dono', l.dono_pessoa, 'dono_nome', case when c.ver_dados then (select nome_mostrar(nome, nome_exibicao) from pessoa where id = l.dono_pessoa) end,
             'perfil', (select nome from perfil where id = l.perfil_id),
             'visitas', (select coalesce(sum(visitas), 0) from link_dia d where d.slug = l.slug),
             'cadastros', k.total,
             'filtro', jsonb_build_object('link', l.slug),
             'dias', (select coalesce(jsonb_agg(jsonb_build_object(
                                'dia', d.dia, 'visitas', d.visitas, 'cadastros', coalesce((k.por_dia ->> d.dia::text)::bigint, 0),
                                'filtro', jsonb_build_object('link', l.slug, 'entrada_de', d.dia, 'entrada_ate', d.dia))
                              order by d.dia), '[]')
                        from link_dia d
                       where d.slug = l.slug and d.dia >= dia_br(now()) - 29))
           order by l.tipo, l.criado_em)
      from link l
      cross join lateral (
        select coalesce(sum(y.n), 0) as total, coalesce(jsonb_object_agg(y.dia::text, y.n), '{}') as por_dia
          from (select dia_br(x.entrada_em) as dia, count(*) as n
                  from pessoas_filtradas(c.campanha_id, c.raiz, reg, c.pessoa_id, jsonb_build_object('link', l.slug)) x
                 group by 1) y
        offset 0) k
     where l.campanha_id = c.campanha_id
       and ((c.perfil_tipo = 'acesso_total' and l.tipo <> 'pessoal') or l.dono_pessoa = c.pessoa_id)), '[]'::jsonb);
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.meta_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  reg uuid;
  restrito boolean;
begin
  perform exigir(c, 'campanha');
  reg := ctx_regiao(c);
  restrito := c.raiz is not null or reg is not null;
  return coalesce((
    select jsonb_agg(x.linha order by x.ordem, x.nome, x.id)
      from (
        select jsonb_build_object('id', ca.id, 'alvo_tipo', 'campanha', 'alvo_id', null, 'alvo_nome', ca.nome_urna,
                                  'pessoas', ca.meta_pessoas, 'ate', ca.meta_ate,
                                  'atual', metrica_valor(ca.id, c.raiz, reg, c.pessoa_id, 'rede_total'),
                                  'filtro', '{}'::jsonb) as linha,
               0 as ordem, ca.nome_urna as nome, ca.id
          from campanha ca
         where ca.id = c.campanha_id and ca.meta_pessoas is not null and not restrito
        union all
        select jsonb_build_object('id', m.id, 'alvo_tipo', m.alvo_tipo, 'alvo_id', m.alvo_id,
                                  'alvo_nome', case m.alvo_tipo
                                                 when 'regiao' then r.nome
                                                 when 'municipio' then mu.nome || ' (' || mu.uf || ')'
                                                 when 'pessoa' then case when c.ver_dados then nome_mostrar(pe.nome, pe.nome_exibicao) end end,
                                  'pessoas', m.pessoas, 'ate', m.ate,
                                  'atual', metrica_valor(m.campanha_id, c.raiz, reg, c.pessoa_id, 'rede_total',
                                                         meta_filtro(m.alvo_tipo, m.alvo_id)),
                                  'filtro', meta_filtro(m.alvo_tipo, m.alvo_id)),
               case m.alvo_tipo when 'regiao' then 1 when 'municipio' then 2 else 3 end,
               coalesce(r.nome, mu.nome, pe.nome), m.id
          from meta m
          left join regiao r on m.alvo_tipo = 'regiao' and r.id::text = m.alvo_id
          left join municipio mu on m.alvo_tipo = 'municipio' and mu.cod_ibge = m.alvo_id
          left join pessoa pe on m.alvo_tipo = 'pessoa' and pe.id::text = m.alvo_id
         where m.campanha_id = c.campanha_id and m.removido_em is null and m.alvo_tipo <> 'campanha'
           and (m.alvo_tipo <> 'pessoa' or pe.removido_em is null)
           and (not restrito or (m.alvo_tipo = 'pessoa' and no_escopo(c, pe.id)))
      ) x), '[]'::jsonb);
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.gasto_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'campanha');
  perform exigir(c, 'financeiro');
  return (
    with g as (
      select g.*, t.nome as tipo_nome,
             (select coalesce(sum(pg.valor), 0) from pagamento pg where pg.gasto_id = g.id) as pago
        from gasto g join tipo_gasto t on t.chave = g.tipo_gasto
       where g.campanha_id = c.campanha_id)
    select jsonb_build_object(
      'gastos', coalesce(jsonb_agg(jsonb_build_object(
                  'id', g.id, 'tipo_gasto', g.tipo_gasto, 'tipo_nome', g.tipo_nome,
                  'pessoa_id', g.pessoa_id, 'pessoa', (select nome_mostrar(nome, nome_exibicao) from pessoa where id = g.pessoa_id),
                  'valor_combinado', g.valor_combinado,
                  'pago', g.pago,
                  'saldo', g.valor_combinado - g.pago,
                  'contrato_arquivo', g.contrato_arquivo, 'lancado_spce', g.lancado_spce,
                  'registrado_por', g.registrado_por, 'aprovado_por', g.aprovado_por, 'aprovado_em', g.aprovado_em,
                  'criado_em', g.criado_em,
                  'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object('id', pg.id, 'data', pg.data, 'valor', pg.valor,
                                                                             'forma', pg.forma, 'comprovante_arquivo', pg.comprovante_arquivo)
                                                          order by pg.data, pg.criado_em), '[]')
                                   from pagamento pg where pg.gasto_id = g.id))
                order by g.criado_em desc, g.id), '[]'),
      'totais', jsonb_build_object(
                  'gastos', count(g.id),
                  'combinado', coalesce(sum(g.valor_combinado), 0),
                  'pago', coalesce(sum(g.pago), 0),
                  'saldo', coalesce(sum(g.valor_combinado - g.pago), 0),
                  'aprovados', count(g.id) filter (where g.aprovado_por is not null),
                  'combinado_aprovado', coalesce(sum(g.valor_combinado) filter (where g.aprovado_por is not null), 0),
                  'a_aprovar', count(g.id) filter (where g.aprovado_por is null),
                  'combinado_a_aprovar', coalesce(sum(g.valor_combinado) filter (where g.aprovado_por is null), 0)))
      from g);
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.convite_abrir(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  l link;
  c campanha;
  dono pessoa;
  cod text;
  msg text;
begin
  if not limite('convite_abrir', 120) then
    return falha_muitas();
  end if;
  begin
    l := link_ativo(p_slug);
    select * into c from campanha where id = l.campanha_id;
    select * into dono from pessoa where id = l.dono_pessoa and removido_em is null;
    insert into link_dia (slug, dia, visitas) values (l.slug, dia_br(now()), 1)
    on conflict (slug, dia) do update set visitas = link_dia.visitas + 1;
    return jsonb_build_object(
      'ok', true,
      'slug', l.slug,
      'tipo', l.tipo,
      'rotulo', case when l.tipo = 'nomeado' then l.rotulo end,
      'quem_chamou', case when dono.papel = 'candidato' then c.nome_urna else nome_mostrar(split_part(dono.nome, ' ', 1), dono.nome_exibicao) end,
      'trazidas', case when l.tipo = 'pessoal' then
                    (select count(*) from pessoa f where f.indicado_por = dono.id and f.removido_em is null) end,
      'apresentacao', apresentacao(l.slug),
      'campos', to_jsonb(coalesce(c.campos_cadastro, '{}')),
      'texto', c.convite_texto,
      'termos', (select coalesce(jsonb_agg(jsonb_build_object('tipo', t.tipo, 'versao', t.versao, 'texto', t.texto,
                                                                'obrigatorio', t.tipo = 'cadastro') order by t.tipo), '[]')
                   from termo t
                  where t.versao = termo_vigente(t.tipo) and t.tipo <> 'organizacao'),
      'quem_ve', quem_ve(l.slug),
      'exclusao', 'Para parar as mensagens ou apagar o seu cadastro, use o seu link e escolha Meus dados.');
  exception when sqlstate 'P0001' then
    get stacked diagnostics cod = message_text, msg = pg_exception_detail;
    return falha(cod, msg);
  end;
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.convite_cadastrar(p_slug text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  l link;
  c campanha;
  d jsonb := coalesce(p_dados, '{}');
  campos text[];
  cel text;
  existe record;
  indicador uuid;
  cpf_cifrado bytea;
  cpf_hash text;
  nova pessoa;
  r jsonb;
  t text;
  meu_slug text;
  h text := origem_hash();
  cod text;
  msg text;
  restricao text;
begin
  if not limite('convite_cadastrar', 20) then
    return falha_muitas();
  end if;
  begin
    l := link_ativo(p_slug);
    if l.tipo = 'candidatura' then
      perform erro('link_de_candidatura', 'Este convite é para candidaturas. Entre pela área de acesso.');
    end if;
    select * into c from campanha where id = l.campanha_id;
    campos := c.campos_cadastro;
    if jsonb_typeof(d) <> 'object' then
      perform erro('dados_invalidos', 'Dados do cadastro em formato inválido.');
    end if;
    if coalesce(d -> 'consentimentos' ->> 'cadastro', 'false') <> 'true' then
      perform erro('consentimento_obrigatorio', 'Para entrar na rede, marque a autorização do cadastro.');
    end if;
    if coalesce(d ->> 'municipio', '') = '' then
      perform erro('municipio_vazio', 'Escolha a cidade na lista.');
    end if;
    if d ? 'segmento' and 'segmento' = any (campos) and coalesce(d ->> 'segmento', '') <> ''
       and not exists (select 1 from segmento where chave = d ->> 'segmento') then
      perform erro('segmento_invalido', 'Escolha a área de atuação na lista.');
    end if;

    cel := norm_celular(coalesce(d ->> 'pais', 'BR'), d ->> 'celular');
    -- Celular já cadastrado: o link de quem já está só volta quando o primeiro nome também bate.
    -- Só o celular não basta: ninguém descobre o nome nem o link de outra pessoa pelo número.
    select p.id, p.removido_em, p.nome, k.slug, k.ativo into existe
      from pessoa p left join link k on k.dono_pessoa = p.id and k.tipo = 'pessoal'
     where p.campanha_id = c.id and p.celular_e164 = cel;
    if existe.id is not null then
      if existe.removido_em is null and existe.ativo
         and primeiro_nome(existe.nome) = primeiro_nome(d ->> 'nome') and primeiro_nome(d ->> 'nome') <> '' then
        return falha('celular_ja_na_rede',
                     'Este celular já está na rede. Cada celular entra uma vez só, e a indicação continua com quem trouxe primeiro.',
                     jsonb_build_object('link', existe.slug));
      end if;
      return falha('celular_ja_na_rede', 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.');
    end if;

    indicador := coalesce(l.dono_pessoa,
      (select id from pessoa where campanha_id = c.id and papel = 'candidato' and removido_em is null
        order by entrada_em limit 1));
    if 'cpf' = any (campos) and coalesce(d ->> 'cpf', '') <> '' then
      select x.cifrado, x.hash into cpf_cifrado, cpf_hash from cpf_proteger(d ->> 'cpf') x;
    end if;

    insert into pessoa (campanha_id, nome, nome_exibicao, pais_iso2, celular_e164, email, cpf_cifrado, cpf_hash, nascimento, segmento,
                        cep, logradouro, numero, sem_numero, complemento, bairro, municipio_cod,
                        titulo_eleitor, zona, secao, papel, indicado_por, canal, link_slug)
    values (c.id, d ->> 'nome', d ->> 'nome_exibicao', coalesce(d ->> 'pais', 'BR'), cel,
            case when 'email' = any (campos) then d ->> 'email' end,
            cpf_cifrado, cpf_hash,
            case when 'nascimento' = any (campos) then nullif(d ->> 'nascimento', '')::date end,
            case when 'segmento' = any (campos) then nullif(d ->> 'segmento', '') end,
            case when 'endereco' = any (campos) then d ->> 'cep' end,
            case when 'endereco' = any (campos) then d ->> 'logradouro' end,
            case when 'endereco' = any (campos) then d ->> 'numero' end,
            case when 'endereco' = any (campos) then coalesce((d ->> 'sem_numero')::boolean, false) else false end,
            case when 'endereco' = any (campos) then d ->> 'complemento' end,
            case when 'endereco' = any (campos) then d ->> 'bairro' end,
            d ->> 'municipio',
            case when 'titulo' = any (campos) then d ->> 'titulo_eleitor' end,
            case when 'titulo' = any (campos) then d ->> 'zona' end,
            case when 'titulo' = any (campos) then d ->> 'secao' end,
            'apoiador', indicador,
            case when d ->> 'canal' in ('link', 'qr') then d ->> 'canal' else 'link' end,
            l.slug)
    returning * into nova;

    if 'redes' = any (campos) and jsonb_typeof(d -> 'redes') = 'array' then
      if jsonb_array_length(d -> 'redes') > 9 then
        perform erro('redes_demais', 'Informe até 9 redes sociais.');
      end if;
      for r in select * from jsonb_array_elements(d -> 'redes') loop
        insert into pessoa_rede (pessoa_id, rede, identificador) values (nova.id, r ->> 'rede', r ->> 'conta');
      end loop;
    end if;

    -- O consentimento "organizacao" deixou de existir como trava (seção 8.6): a organização vê sempre.
    foreach t in array array['cadastro', 'mensagens'] loop
      if coalesce(d -> 'consentimentos' ->> t, 'false') = 'true' then
        insert into consentimento (pessoa_id, tipo, termo_versao, link_slug, origem_hash)
        values (nova.id, t, termo_vigente(t), l.slug, h);
      end if;
    end loop;

    select slug into meu_slug from link where dono_pessoa = nova.id and tipo = 'pessoal';
    return jsonb_build_object('ok', true, 'slug', meu_slug, 'nome', nome_mostrar(nova.nome, nova.nome_exibicao), 'nivel', nova.nivel,
                              'situacao', nova.situacao);
  exception
    when sqlstate 'P0001' then
      get stacked diagnostics cod = message_text, msg = pg_exception_detail;
      return falha(cod, msg);
    when unique_violation then
      get stacked diagnostics restricao = constraint_name;
      return case restricao
        when 'pessoa_celular_unico' then falha('celular_ja_na_rede', 'Este celular já está na rede. Confira o nome ou fale com quem te chamou.')
        when 'pessoa_email_unico' then falha('email_ja_na_rede', 'Este e-mail já está no cadastro de outra pessoa.')
        when 'pessoa_cpf_unico' then falha('cpf_ja_na_rede', 'Este CPF já está no cadastro de outra pessoa.')
        when 'pessoa_rede_unica' then falha('rede_ja_na_rede', 'Esta conta de rede social já está no cadastro de outra pessoa.')
        when 'pessoa_rede_uma_por_rede' then falha('rede_repetida', 'Informe 1 conta por rede social.')
        else falha('dado_repetido', 'Um dado já está no cadastro de outra pessoa.') end;
    when invalid_datetime_format or datetime_field_overflow then
      return falha('nascimento_invalido', 'Confira a data de nascimento.');
    when invalid_text_representation then
      return falha('dados_invalidos', 'Um campo veio em formato inválido.');
    when foreign_key_violation then
      get stacked diagnostics restricao = constraint_name;
      return case
        when restricao like '%municipio%' then falha('municipio_invalido', 'Escolha a cidade na lista.')
        when restricao like '%pais%' then falha('pais_invalido', 'Escolha o país do celular na lista.')
        when restricao like '%rede%' then falha('rede_invalida', 'Escolha a rede social na lista.')
        else falha('dados_invalidos', 'Um campo veio fora da lista.') end;
    when check_violation or not_null_violation then
      get stacked diagnostics restricao = constraint_name;
      return falha('dados_invalidos', 'Um campo veio fora do formato.', jsonb_build_object('campo', restricao));
  end;
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.pessoa_acao(p_acesso uuid, p_ids uuid[], p_acao text, p_valor jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  ids uuid[];
  n integer := 0;
  v jsonb := coalesce(p_valor, '{}');
  linhas jsonb;
begin
  perform exigir(c, 'campanha');
  if p_ids is null or cardinality(p_ids) = 0 then
    perform erro('nada_escolhido', 'Escolha 1 pessoa ou mais.');
  end if;
  if cardinality(p_ids) > 5000 then
    perform erro('escolha_demais', 'Escolha até 5.000 pessoas por vez.');
  end if;
  select array_agg(distinct x.id) into ids
    from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, '{}') x
   where x.id = any (p_ids);
  if coalesce(cardinality(ids), 0) <> (select count(distinct i) from unnest(p_ids) i) then
    perform erro('fora_do_escopo', 'Uma ou mais pessoas não estão na sua área.');
  end if;

  case p_acao
    when 'registrar_contato' then
      if coalesce(v ->> 'tipo', '') not in ('mensagem', 'ligacao', 'visita', 'evento')
         or coalesce(v ->> 'resultado', '') not in ('respondeu', 'sem_resposta', 'confirmou_apoio', 'numero_errado', 'pediu_para_sair') then
        perform erro('contato_invalido', 'Escolha o tipo e o resultado do contato na lista.');
      end if;
      insert into contato_feito (campanha_id, pessoa_id, por_membro, tipo, resultado)
      select c.campanha_id, i, c.membro_id, v ->> 'tipo', v ->> 'resultado' from unnest(ids) i;
      get diagnostics n = row_count;
    when 'marcar_confirmado' then
      perform exigir(c, 'editar');
      update pessoa set situacao = 'confirmado', celular_confirmado_em = now()
       where id = any (ids) and situacao <> 'confirmado';
      get diagnostics n = row_count;
    when 'marcar_pendente' then
      perform exigir(c, 'editar');
      update pessoa set situacao = 'pendente', celular_confirmado_em = null
       where id = any (ids) and situacao <> 'pendente';
      get diagnostics n = row_count;
    when 'mudar_papel' then
      perform exigir(c, 'acesso_total');
      perform exigir(c, 'editar');
      if coalesce(v ->> 'papel', '') not in ('lideranca', 'apoiador', 'coordenacao') then
        perform erro('papel_invalido', 'Escolha o papel na lista: liderança, apoiador ou coordenação.');
      end if;
      update pessoa set papel = v ->> 'papel' where id = any (ids) and papel <> 'candidato' and papel <> v ->> 'papel';
      get diagnostics n = row_count;
    when 'remover' then
      perform exigir(c, 'acesso_total');
      perform exigir(c, 'editar');
      update pessoa set removido_em = now() where id = any (ids) and papel <> 'candidato' and removido_em is null;
      get diagnostics n = row_count;
    when 'nome_exibicao' then
      -- Nome que aparece (D22): 1 pessoa por vez; vazio ou nulo volta ao nome completo.
      perform exigir(c, 'editar');
      perform exigir(c, 'dados');
      if cardinality(ids) <> 1 then
        perform erro('escolha_uma', 'Escolha 1 pessoa para mudar o nome que aparece.');
      end if;
      if not v ? 'nome_exibicao' then
        perform erro('nome_exibicao_invalido', 'Informe o nome que aparece em "nome_exibicao". Vazio volta ao nome completo.');
      end if;
      update pessoa set nome_exibicao = v ->> 'nome_exibicao'
       where id = any (ids) and nome_exibicao is distinct from norm_nome_exibicao(v ->> 'nome_exibicao');
      get diagnostics n = row_count;
    when 'baixar_planilha' then
      select jsonb_agg(pessoa_json(x, c.ver_dados) order by x.entrada_em desc) into linhas
        from pessoa x where x.id = any (ids);
      n := cardinality(ids);
    else
      perform erro('acao_invalida', 'Ação desconhecida.');
  end case;

  perform auditar(c.membro_id, c.campanha_id, null, 'pessoa_' || p_acao, 'pessoa', null,
                  jsonb_build_object('pessoas', to_jsonb(ids), 'afetadas', n, 'valor', v));
  return jsonb_strip_nulls(jsonb_build_object('acao', p_acao, 'afetadas', n, 'linhas', linhas));
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.planilha(p_acesso uuid, p_qual text, p_filtro jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb;
  linhas jsonb;
  camp uuid;
  h jsonb;
  pg integer := 1;
begin
  if p_qual = 'historico' then
    f := coalesce(p_filtro, '{}');
    if jsonb_typeof(f) <> 'object' then
      perform erro('filtro_invalido', 'Filtro inválido.');
    end if;
    linhas := '[]';
    loop
      h := historico_listar(p_acesso, f, pg);
      linhas := linhas || (h -> 'linhas');
      exit when jsonb_array_length(h -> 'linhas') < 50 or pg >= 400;
      pg := pg + 1;
    end loop;
  elsif p_qual = 'equipe' then
    f := '{}';
    linhas := equipe_listar(p_acesso);
  elsif p_qual = 'links' then
    f := '{}';
    linhas := link_listar(p_acesso);
  elsif c.organizacao_id is not null then
    f := filtro_validar(p_filtro);
    if p_qual = 'numeros' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'candidatura', x -> 'apresentacao' ->> 'nome_urna', 'cargo', x -> 'apresentacao' ->> 'cargo',
               'chave', n ->> 'chave', 'rotulo', n ->> 'rotulo', 'medida', n ->> 'medida', 'valor', (n ->> 'valor')::bigint)), '[]')
        into linhas
        from jsonb_array_elements(organizacao_resumo(p_acesso) -> 'candidaturas') x,
             jsonb_array_elements(x -> 'numeros') n;
    elsif p_qual in ('pessoas', 'liderancas') then
      camp := (f ->> 'campanha')::uuid;
      perform exigir_campanha_da_organizacao(c, camp);
      perform exigir(c, 'dados');
      if p_qual = 'liderancas' then
        f := f || '{"chave": "liderancas"}';
      end if;
      select coalesce(jsonb_agg(pessoa_json(y, true)
                                || case when p_qual = 'pessoas' then jsonb_build_object('nome_completo', y.nome) else '{}' end
                                || case when p_qual = 'liderancas' then
                                  jsonb_build_object('rede', metrica_valor(camp, y.caminho, null, y.id, 'rede_total')) else '{}' end
                                order by y.entrada_em desc), '[]')
        into linhas
        from pessoas_filtradas(camp, null, null, null, f - 'campanha') y;
    else
      perform erro('planilha_invalida', 'A organização baixa números, pessoas, lideranças, links, equipe ou histórico.');
    end if;
  else
    f := filtro_validar(p_filtro);
    case p_qual
      when 'pessoas' then
        select coalesce(jsonb_agg(pessoa_json(y, c.ver_dados)
                                  || case when c.ver_dados then jsonb_build_object('nome_completo', y.nome) else '{}' end
                                  order by y.entrada_em desc), '[]') into linhas
          from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, f - 'campanha') y;
      when 'liderancas' then
        f := f || '{"chave": "liderancas"}';
        select coalesce(jsonb_agg(pessoa_json(y, c.ver_dados)
                                  || jsonb_build_object('rede', metrica_valor(c.campanha_id, y.caminho, ctx_regiao(c), y.id, 'rede_total'))
                                  order by y.entrada_em desc), '[]') into linhas
          from pessoas_filtradas(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id, f - 'campanha') y;
      when 'numeros' then
        linhas := numeros(c.campanha_id, c.raiz, ctx_regiao(c), c.pessoa_id,
                          case when c.perfil_tipo = 'lideranca' then 'lideranca' else 'acesso_total' end);
        if c.perfil_tipo <> 'acesso_total' then
          linhas := (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(linhas) x
                      where x ->> 'chave' <> 'pedidos_abertos');
        end if;
      when 'gastos' then
        linhas := gasto_listar(p_acesso) -> 'gastos';
      else
        perform erro('planilha_invalida', 'Escolha a planilha: pessoas, lideranças, números, links, gastos, equipe ou histórico.');
    end case;
  end if;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'planilha', 'planilha', p_qual,
                  jsonb_build_object('filtro', f, 'linhas', jsonb_array_length(linhas)));
  return jsonb_build_object('qual', p_qual, 'linhas', linhas);
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.historico_listar(p_acesso uuid, p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
begin
  perform exigir(c, 'acesso_total');
  return (
    with h as (
      select a.* from auditoria a
       where (c.campanha_id is not null and a.campanha_id = c.campanha_id
              or c.organizacao_id is not null and a.organizacao_id = c.organizacao_id)
         and (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (f ->> 'desde' is null or a.quando >= (f ->> 'desde')::date)
         and (f ->> 'ate' is null or a.quando < (f ->> 'ate')::date + 1))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'pagina', pg,
      'por_pagina', 50,
      'linhas', (select coalesce(jsonb_agg(jsonb_build_object(
                   'quando', x.quando,
                   'quem', coalesce((select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro),
                                    (select co.email from conta co where co.id = x.conta_id)),
                   'nome', coalesce((select nome_mostrar(co.nome, co.nome_exibicao) from membro m join conta co on co.id = m.usuario where m.id = x.membro),
                                    (select nome_mostrar(co.nome, co.nome_exibicao) from conta co where co.id = x.conta_id)),
                   'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'alvo_id', x.alvo_id, 'detalhe', x.detalhe) order by x.quando desc, x.id desc), '[]')
                   from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) x)));
end $function$
;

CREATE OR REPLACE FUNCTION multiplica.plataforma_historico(p_filtro jsonb DEFAULT '{}'::jsonb, p_pagina integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid;
  f jsonb := coalesce(p_filtro, '{}');
  pg integer := greatest(coalesce(p_pagina, 1), 1);
begin
  u := exigir_plataforma();
  begin
    perform (f ->> 'campanha')::uuid, (f ->> 'organizacao')::uuid, (f ->> 'conta')::uuid, (f ->> 'desde')::date, (f ->> 'ate')::date;
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    perform erro('filtro_invalido', 'Filtro inválido.');
  end;
  return (
    with h as (
      select a.* from auditoria a
       where (f ->> 'acao' is null or a.acao = f ->> 'acao')
         and (f ->> 'alvo_tipo' is null or a.alvo_tipo = f ->> 'alvo_tipo')
         and (f ->> 'campanha' is null or a.campanha_id = (f ->> 'campanha')::uuid)
         and (f ->> 'organizacao' is null or a.organizacao_id = (f ->> 'organizacao')::uuid)
         and (f ->> 'conta' is null or a.conta_id = (f ->> 'conta')::uuid)
         and (f ->> 'desde' is null or a.quando >= (f ->> 'desde')::date)
         and (f ->> 'ate' is null or a.quando < (f ->> 'ate')::date + 1))
    select jsonb_build_object(
      'total', (select count(*) from h),
      'pagina', pg,
      'por_pagina', 50,
      'linhas', (select coalesce(jsonb_agg(
                   jsonb_build_object(
                     'quando', x.quando,
                     'quem', coalesce((select co.email from conta co where co.id = x.conta_id),
                                      (select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro)),
                     'nome', coalesce((select nome_mostrar(co.nome, co.nome_exibicao) from conta co where co.id = x.conta_id),
                                      (select nome_mostrar(co.nome, co.nome_exibicao) from membro m join conta co on co.id = m.usuario where m.id = x.membro)),
                     'campanha_id', x.campanha_id, 'organizacao_id', x.organizacao_id,
                     'acao', x.acao, 'alvo_tipo', x.alvo_tipo, 'completo', x.completo)
                   || case when x.completo then jsonb_build_object('alvo_id', x.alvo_id, 'detalhe', x.detalhe) else '{}'::jsonb end
                   order by x.quando desc, x.id desc), '[]')
                   from (select y.*,
                                (y.campanha_id is null and y.organizacao_id is null)
                                or exists (select 1 from membro m join perfil pf on pf.id = m.perfil_id
                                            where m.usuario = u and m.ativo
                                              and (m.campanha_id = y.campanha_id
                                                   or m.organizacao_id = y.organizacao_id
                                                   or (pf.tipo <> 'organizacao' and m.organizacao_id in (
                                                         select oc.organizacao_id from organizacao_campanha oc
                                                          where oc.campanha_id = y.campanha_id and oc.situacao = 'ativa')))) as completo
                           from (select * from h order by quando desc, id desc offset (pg - 1) * 50 limit 50) y) x)));
end $function$
;
