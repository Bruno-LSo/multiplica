-- Migração 89 (onda B23), de acréscimo. O código das telas que só alguns acessos têm deixa de ser arquivo público.
-- 1. acesso_abrir entrega um bilhete aleatório, que vale 60 segundos, a quem tem a permissão no acesso em uso. O banco guarda só o
--    resumo. Qualquer recusa (sem a permissão, sem sessão, acesso de outra conta) responde como função que não existe.
-- 2. acesso_conferir diz ao Worker, com a chave pública, só sim ou não. O bilhete vale com a prova da mesma sessão: o resumo do
--    resumo do token. O token nunca sai para o Worker. Sessão encerrada, vencida ou de conta desligada: não vale.
-- 3. meus_acessos diz "mais", nome neutro que a web lê. A chave "financeiro" continua, para a web anterior.

create table multiplica.acesso_bilhete (
  bilhete_hash text primary key check (bilhete_hash ~ '^[0-9a-f]{64}$'),
  sessao_hash text not null references multiplica.sessao (token_hash) on delete cascade,
  criado_em timestamptz not null default now()
);
create index acesso_bilhete_sessao_idx on multiplica.acesso_bilhete (sessao_hash);
alter table multiplica.acesso_bilhete enable row level security;
revoke all on multiplica.acesso_bilhete from public, anon, authenticated;

create function multiplica.acesso_abrir(p_acesso uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
declare
  c contexto;
  b text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  begin
    c := acesso_contexto(p_acesso);
  exception when sqlstate 'P0001' then
    c := null;
  end;
  if not coalesce(c.financeiro, false) then
    -- o texto é o do PostgREST para função que não existe; a integração compara os 2, palavra por palavra
    raise sqlstate 'PGRST' using
      message = jsonb_build_object('code', 'PGRST202', 'message', 'Could not find the function multiplica.acesso_abrir(p_acesso) in the schema cache',
        'details', 'Searched for the function multiplica.acesso_abrir with parameter p_acesso or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache.', 'hint', null)::text,
      detail = '{"status": 404, "headers": {}}';
  end if;
  delete from acesso_bilhete where criado_em < now() - interval '1 minute';
  insert into acesso_bilhete (bilhete_hash, sessao_hash) values (encode(extensions.digest(b, 'sha256'), 'hex'), sessao_cabecalho());
  -- junto: os que o módulo vai pedir. A web pede todos ao mesmo tempo, em vez de 1 depois do outro
  return jsonb_build_object('bilhete', b, 'modulo', '/js/parte/partes.js', 'junto', jsonb_build_array('/js/parte/dinheiro.js', '/js/parte/gastos.js'));
end $$;

create function multiplica.acesso_conferir(p_bilhete text, p_sessao text)
returns boolean language sql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
  select exists (
    select 1 from acesso_bilhete b
      join sessao s on s.token_hash = b.sessao_hash and s.encerrada_em is null and s.expira_em > now()
      join conta c on c.id = s.conta_id and c.ativo
     where b.bilhete_hash = encode(extensions.digest(p_bilhete, 'sha256'), 'hex')
       and b.criado_em > now() - interval '1 minute'
       and p_sessao = encode(extensions.digest('bilhete|' || s.token_hash, 'sha256'), 'hex'));
$$;

revoke execute on function multiplica.acesso_abrir(uuid), multiplica.acesso_conferir(text, text) from public;
grant execute on function multiplica.acesso_abrir(uuid), multiplica.acesso_conferir(text, text) to anon, authenticated;

CREATE OR REPLACE FUNCTION multiplica.meus_acessos()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  u uuid := conta_atual();
begin
  return coalesce((
    select jsonb_agg(x.a order by x.nome, x.ordem)
      from (
        select jsonb_build_object(
                 'acesso', m.id,
                 'tipo', case when m.campanha_id is not null then 'campanha' else 'organizacao' end,
                 'campanha_id', m.campanha_id,
                 'organizacao_id', m.organizacao_id,
                 'via_organizacao', null,
                 'nome', coalesce(ca.nome_urna, o.nome),
                 'cargo', (select nome from cargo where chave = ca.cargo),
                 'perfil', pf.nome,
                 'perfil_tipo', pf.tipo,
                 'dado_pessoal', pf.ver_dados_pessoais,
                 'editar', pf.editar,
                 'so_propria_rede', pf.so_propria_rede,
                 'preso_a_regiao', pf.preso_a_regiao,
                 'destinos', to_jsonb(pf.destinos))
                 || case when pf.financeiro then '{"financeiro": true, "mais": true}'::jsonb else '{}' end as a,
               coalesce(ca.nome_urna, o.nome) as nome, 0 as ordem
          from membro m
          join perfil pf on pf.id = m.perfil_id
          left join campanha ca on ca.id = m.campanha_id
          left join organizacao o on o.id = m.organizacao_id
         where m.usuario = u and m.ativo
           and (ca.id is null or ca.situacao <> 'encerrada')
           and (o.id is null or o.ativo)
        union all
        (select distinct on (ca.id) jsonb_build_object(
                 'acesso', ca.id,
                 'tipo', 'campanha',
                 'campanha_id', ca.id,
                 'organizacao_id', null,
                 'via_organizacao', om.organizacao_id,
                 'organizacao', o.nome,
                 'nome', ca.nome_urna,
                 'cargo', (select nome from cargo where chave = ca.cargo),
                 'perfil', pf.nome,
                 'perfil_tipo', pf.tipo,
                 'dado_pessoal', pf.ver_dados_pessoais,
                 'editar', pf.editar,
                 'so_propria_rede', false,
                 'preso_a_regiao', false,
                 'destinos', to_jsonb(destinos_pela_organizacao(pf, ca.id)))
                 || case when pf.financeiro then '{"financeiro": true, "mais": true}'::jsonb else '{}' end,
               ca.nome_urna, 1
          from membro om
          join perfil pf on pf.id = om.perfil_id and pf.tipo in ('acesso_total', 'personalizado')
          join organizacao o on o.id = om.organizacao_id and o.ativo
          join organizacao_campanha oc on oc.organizacao_id = om.organizacao_id and oc.situacao = 'ativa'
          join campanha ca on ca.id = oc.campanha_id and ca.situacao <> 'encerrada'
         where om.usuario = u and om.ativo
         order by ca.id, (pf.tipo = 'acesso_total') desc, pf.ver_dados_pessoais desc, pf.editar desc, om.criado_em)
      ) x), '[]'::jsonb);
end $function$;

notify pgrst, 'reload schema';
