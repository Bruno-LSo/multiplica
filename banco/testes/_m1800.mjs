// Gera migracoes/202612061800_nome_exibicao.sql e a volta. Ferramenta temporária, fora do git.
import { troca, original, gravar } from './_gerar_a5.mjs'
const D = '_dump'
const nm = (x) => `nome_mostrar(${x}.nome, ${x}.nome_exibicao)`

const mudadas = {
  pessoa_json: [
    [`'nome', case when p_ver_dados then p.nome end,`, `'nome', case when p_ver_dados then ${nm('p')} end,`],
    [`(select i.nome from pessoa i where i.id = p.indicado_por)`, `(select ${nm('i')} from pessoa i where i.id = p.indicado_por)`],
  ],
  pessoa_abrir: [
    [`return pessoa_json(p, c.ver_dados) || jsonb_strip_nulls(jsonb_build_object(`,
     `return pessoa_json(p, c.ver_dados) || jsonb_strip_nulls(jsonb_build_object(
    'nome_completo', case when c.ver_dados then p.nome end,
    'nome_exibicao', case when c.ver_dados then p.nome_exibicao end,`],
    [`'nome', case when c.ver_dados then a.nome end,`, `'nome', case when c.ver_dados then ${nm('a')} end,`],
  ],
  rede_abrir: [[`'nome', case when c.ver_dados then a.nome end,`, `'nome', case when c.ver_dados then ${nm('a')} end,`]],
  inicio: [[`'nome', case when c.ver_dados then fp.nome end,`, `'nome', case when c.ver_dados then ${nm('fp')} end,`]],
  titular_listar: [[`'nome', case when c.ver_dados then p.nome end,`,
    `'nome', case when c.ver_dados then ${nm('p')} end,
           'nome_completo', case when c.ver_dados then p.nome end,`]],
  equipe_listar: [
    [`'nome', co.nome,`, `'nome', ${nm('co')}, 'nome_completo', co.nome,`],
    [`(select nome from pessoa where id = m.pessoa_id)`, `(select nome_mostrar(nome, nome_exibicao) from pessoa where id = m.pessoa_id)`],
  ],
  conta_minha: [[`'nome', c.nome,`, `'nome', ${nm('c')}, 'nome_completo', c.nome,
                                    'nome_exibicao', c.nome_exibicao,`]],
  entrar: [[`'nome', co.nome,`, `'nome', ${nm('co')},`]],
  plataforma_acessos: [[`'nome', co.nome,`, `'nome', ${nm('co')}, 'nome_completo', co.nome,`, 2]],
  link_listar: [[`(select nome from pessoa where id = l.dono_pessoa)`, `(select nome_mostrar(nome, nome_exibicao) from pessoa where id = l.dono_pessoa)`]],
  meta_listar: [[`when 'pessoa' then case when c.ver_dados then pe.nome end end,`, `when 'pessoa' then case when c.ver_dados then ${nm('pe')} end end,`]],
  gasto_listar: [[`(select nome from pessoa where id = g.pessoa_id)`, `(select nome_mostrar(nome, nome_exibicao) from pessoa where id = g.pessoa_id)`]],
  convite_abrir: [[`split_part(dono.nome, ' ', 1)`, `nome_mostrar(split_part(dono.nome, ' ', 1), dono.nome_exibicao)`]],
  convite_cadastrar: [
    [`insert into pessoa (campanha_id, nome, pais_iso2,`, `insert into pessoa (campanha_id, nome, nome_exibicao, pais_iso2,`],
    [`values (c.id, d ->> 'nome', coalesce(d ->> 'pais', 'BR'), cel,`, `values (c.id, d ->> 'nome', d ->> 'nome_exibicao', coalesce(d ->> 'pais', 'BR'), cel,`],
    [`'nome', nova.nome,`, `'nome', ${nm('nova')},`],
  ],
  pessoa_acao: [[`    when 'baixar_planilha' then`, `    when 'nome_exibicao' then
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
    when 'baixar_planilha' then`]],
  planilha: [
    [`select coalesce(jsonb_agg(pessoa_json(y, true) || case when p_qual = 'liderancas' then`,
     `select coalesce(jsonb_agg(pessoa_json(y, true)
                                || case when p_qual = 'pessoas' then jsonb_build_object('nome_completo', y.nome) else '{}' end
                                || case when p_qual = 'liderancas' then`],
    [`select coalesce(jsonb_agg(pessoa_json(y, c.ver_dados) order by y.entrada_em desc), '[]') into linhas`,
     `select coalesce(jsonb_agg(pessoa_json(y, c.ver_dados)
                                  || case when c.ver_dados then jsonb_build_object('nome_completo', y.nome) else '{}' end
                                  order by y.entrada_em desc), '[]') into linhas`],
  ],
  historico_listar: [[`                                    (select co.email from conta co where co.id = x.conta_id)),`,
    `                                    (select co.email from conta co where co.id = x.conta_id)),
                   'nome', coalesce((select ${nm('co')} from membro m join conta co on co.id = m.usuario where m.id = x.membro),
                                    (select ${nm('co')} from conta co where co.id = x.conta_id)),`]],
  plataforma_historico: [[`                                      (select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro)),`,
    `                                      (select co.email from membro m join conta co on co.id = m.usuario where m.id = x.membro)),
                     'nome', coalesce((select ${nm('co')} from conta co where co.id = x.conta_id),
                                      (select ${nm('co')} from membro m join conta co on co.id = m.usuario where m.id = x.membro)),`]],
}

const cabeca = `-- Multiplica 26: nome que aparece (decisão D22). Onda A5.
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
  v := regexp_replace(coalesce(p, ''), '[’\`´]', '''', 'g');
  v := btrim(regexp_replace(v, '\\s+', ' ', 'g'));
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
`
const partes = [cabeca]
for (const [f, pares] of Object.entries(mudadas)) partes.push(troca(D, f, pares))
gravar('../migracoes/202612061800_nome_exibicao.sql', partes)

const volta = [`-- Volta da 26. Devolve as funções com o texto exato da versão 4, tira conta_nome_mudar, os gatilhos e as 2 funções
-- do nome, refaz nome_busca só com o nome completo e apaga as colunas nome_exibicao (o nome de exibição gravado se perde).

drop function if exists multiplica.conta_nome_mudar(text);
`]
for (const f of Object.keys(mudadas)) volta.push(original(D, f))
volta.push(`drop trigger if exists pessoa_nome_exibicao on multiplica.pessoa;
drop trigger if exists conta_nome_exibicao on multiplica.conta;
update multiplica.pessoa set nome_busca = multiplica.sem_acento(nome) where nome_busca is distinct from multiplica.sem_acento(nome);
alter table multiplica.pessoa drop column if exists nome_exibicao;
alter table multiplica.conta drop column if exists nome_exibicao;
drop function if exists multiplica.pessoa_nome_exibicao();
drop function if exists multiplica.conta_nome_exibicao();
drop function if exists multiplica.nome_mostrar(text, text);
drop function if exists multiplica.norm_nome_exibicao(text);
`)
gravar('../voltas/202612061800_nome_exibicao.sql', volta)
console.log('1800 gerada:', Object.keys(mudadas).length, 'funções mudadas')
