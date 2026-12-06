-- Multiplica 09: regras entre tabelas e a rede.
-- Entrada da pessoa: caminho, nível e fonte inicial; link pessoal com slug a partir do nome;
-- soma em resumo_dia e em link_dia. Troca de indicador só pela função da coordenação.

-- Dia de referência da plataforma: horário de Brasília.
create or replace function multiplica.dia_br(p timestamptz)
returns date language sql immutable parallel safe
set search_path = pg_catalog
as $$ select (p at time zone 'America/Sao_Paulo')::date $$;

-- Registro no histórico. Só inclusão.
create or replace function multiplica.auditar(
  p_membro uuid, p_campanha uuid, p_organizacao uuid, p_acao text,
  p_alvo_tipo text default null, p_alvo_id text default null, p_detalhe jsonb default '{}')
returns void language sql volatile
set search_path = multiplica, pg_temp
as $$
  insert into auditoria (membro, campanha_id, organizacao_id, acao, alvo_tipo, alvo_id, detalhe)
  values (p_membro, p_campanha, p_organizacao, p_acao, p_alvo_tipo, p_alvo_id, coalesce(p_detalhe, '{}'));
$$;

-- ---------- campanha e organização ----------

create or replace function multiplica.campanha_regras()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
declare
  ab text;
  uf_mun text;
begin
  select abrangencia into ab from cargo where chave = new.cargo;
  if ab = 'municipio' and new.municipio_cod is null then
    perform erro('campanha_sem_municipio', 'Cargo de município pede o município da candidatura.');
  end if;
  if new.municipio_cod is not null then
    select uf into uf_mun from municipio where cod_ibge = new.municipio_cod;
    if cardinality(new.ufs) = 0 then
      new.ufs := array[uf_mun];
    elsif not (uf_mun = any (new.ufs)) then
      perform erro('campanha_uf_municipio', 'O município da candidatura fica fora das UFs informadas.');
    end if;
  end if;
  if exists (select 1 from unnest(new.ufs) u where u not in (select sigla from uf)) then
    perform erro('campanha_uf_invalida', 'UF inválida na candidatura.');
  end if;
  if ab in ('uf', 'municipio') and cardinality(new.ufs) <> 1 then
    perform erro('campanha_uf_unica', 'Este cargo pede uma UF só.');
  end if;
  return new;
end $$;

create trigger campanha_regras before insert or update of cargo, municipio_cod, ufs on multiplica.campanha
  for each row execute function multiplica.campanha_regras();

-- Campanha nova: link da campanha (o slug dela) e os 2 perfis fixos.
create or replace function multiplica.campanha_criada()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  insert into link (slug, campanha_id, tipo, rotulo) values (new.slug, new.id, 'nomeado', 'Link da campanha');
  insert into perfil (campanha_id, nome, tipo, destinos, ver_dados_pessoais, editar, financeiro, so_propria_rede, fixo) values
    (new.id, 'Acesso total', 'acesso_total',
     array['inicio', 'pessoas', 'mapa', 'convites', 'equipe', 'gastos', 'simular', 'planilhas', 'historico', 'ajustes'],
     true, true, true, false, true),
    (new.id, 'Liderança', 'lideranca', array['inicio', 'minha_rede', 'convites', 'planilhas'],
     true, false, false, true, true);
  return new;
end $$;

create trigger campanha_criada after insert on multiplica.campanha
  for each row execute function multiplica.campanha_criada();

-- Organização nova: link de candidatura (o slug dela) e os 2 perfis fixos. Organização só vê números.
create or replace function multiplica.organizacao_criada()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  insert into link (slug, organizacao_id, tipo, rotulo) values (new.slug, new.id, 'candidatura', 'Convite de candidatura');
  insert into perfil (organizacao_id, nome, tipo, destinos, fixo) values
    (new.id, 'Acesso total', 'acesso_total', array['candidaturas', 'convites', 'acessos', 'marca', 'historico'], true),
    (new.id, 'Organização', 'organizacao', array['candidaturas'], true);
  return new;
end $$;

create trigger organizacao_criada after insert on multiplica.organizacao
  for each row execute function multiplica.organizacao_criada();

-- Partido só comanda candidatura do próprio partido, e a campanha fica sob 1 Partido ativo no máximo.
-- Frente aceita campanha de qualquer partido.
create or replace function multiplica.organizacao_campanha_regras()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
declare
  o organizacao;
  c campanha;
begin
  select * into o from organizacao where id = new.organizacao_id;
  select * into c from campanha where id = new.campanha_id;
  if o.tipo = 'partido' then
    if c.partido_sigla is distinct from o.partido_sigla then
      perform erro('partido_diferente', 'O Partido só reúne candidaturas do próprio partido.');
    end if;
    if new.situacao = 'ativa' and exists (
      select 1 from organizacao_campanha oc join organizacao x on x.id = oc.organizacao_id
       where oc.campanha_id = new.campanha_id and oc.situacao = 'ativa' and x.tipo = 'partido'
         and oc.organizacao_id <> new.organizacao_id) then
      perform erro('campanha_ja_tem_partido', 'Esta candidatura já está sob um Partido.');
    end if;
  end if;
  return new;
end $$;

create trigger organizacao_campanha_regras before insert or update on multiplica.organizacao_campanha
  for each row execute function multiplica.organizacao_campanha_regras();

-- ---------- membro e link ----------

create or replace function multiplica.membro_regras()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
declare
  pf perfil;
begin
  select * into pf from perfil where id = new.perfil_id;
  if pf.campanha_id is distinct from new.campanha_id or pf.organizacao_id is distinct from new.organizacao_id then
    perform erro('perfil_de_outro_lugar', 'O perfil não é desta campanha ou organização.');
  end if;
  if new.pessoa_id is not null and not exists (
    select 1 from pessoa where id = new.pessoa_id and campanha_id = new.campanha_id and removido_em is null) then
    perform erro('pessoa_de_outra_campanha', 'A pessoa não está nesta campanha.');
  end if;
  if pf.so_propria_rede and new.pessoa_id is null then
    perform erro('perfil_pede_pessoa', 'Este perfil vê só a própria rede: escolha a pessoa na rede.');
  end if;
  if new.regiao_id is not null and not exists (
    select 1 from regiao where id = new.regiao_id and campanha_id = new.campanha_id) then
    perform erro('regiao_de_outra_campanha', 'A região não é desta campanha.');
  end if;
  if pf.preso_a_regiao and new.regiao_id is null then
    perform erro('perfil_pede_regiao', 'Este perfil vê só uma região: escolha a região.');
  end if;
  return new;
end $$;

create trigger membro_regras before insert or update on multiplica.membro
  for each row execute function multiplica.membro_regras();

create or replace function multiplica.link_regras()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  if new.dono_pessoa is not null and not exists (
    select 1 from pessoa where id = new.dono_pessoa and campanha_id = new.campanha_id) then
    perform erro('dono_de_outra_campanha', 'O dono do link não está nesta campanha.');
  end if;
  if new.perfil_id is not null and not exists (
    select 1 from perfil where id = new.perfil_id and campanha_id = new.campanha_id) then
    perform erro('perfil_de_outro_lugar', 'O perfil não é desta campanha.');
  end if;
  if new.campanha_id is not null and new.organizacao_id is not null and not exists (
    select 1 from organizacao_campanha where organizacao_id = new.organizacao_id and campanha_id = new.campanha_id) then
    perform erro('organizacao_sem_vinculo', 'A campanha não está ligada a esta organização.');
  end if;
  return new;
end $$;

create trigger link_regras before insert or update on multiplica.link
  for each row execute function multiplica.link_regras();

-- ---------- rede ----------

-- Fonte inicial pelo caminho: a raiz da rede; quando a raiz é o candidato, a pessoa do nível 1.
create or replace function multiplica.fonte_por_caminho(p_caminho extensions.ltree)
returns uuid language sql stable
set search_path = multiplica, extensions, pg_temp
as $$
  select case
           when nlevel(p_caminho) = 1 or r.papel <> 'candidato' then r.id
           else (select f.id from pessoa f where f.seq = ltree2text(subpath(p_caminho, 1, 1))::bigint)
         end
    from pessoa r
   where r.seq = ltree2text(subpath(p_caminho, 0, 1))::bigint
$$;

create or replace function multiplica.pessoa_entrada()
returns trigger language plpgsql
set search_path = multiplica, extensions, pg_temp
as $$
declare
  pai pessoa;
begin
  if new.indicado_por is null then
    new.caminho := text2ltree(new.seq::text);
    new.nivel := 0;
    new.fonte_inicial := new.id;
  else
    select * into pai from pessoa where id = new.indicado_por;
    if not found or pai.campanha_id <> new.campanha_id or pai.removido_em is not null then
      perform erro('indicador_invalido', 'Quem indicou não está nesta rede.');
    end if;
    new.caminho := pai.caminho || text2ltree(new.seq::text);
    new.nivel := pai.nivel + 1;
    new.fonte_inicial := case when pai.nivel = 0 and pai.papel = 'candidato' then new.id else pai.fonte_inicial end;
  end if;
  return new;
end $$;

create trigger pessoa_entrada before insert on multiplica.pessoa
  for each row execute function multiplica.pessoa_entrada();

-- O primeiro indicador vale. Caminho, nível, fonte e campanha só mudam pela troca de indicador.
create or replace function multiplica.pessoa_rede_fixa()
returns trigger language plpgsql
set search_path = multiplica, extensions, pg_temp
as $$
begin
  if new.campanha_id <> old.campanha_id then
    perform erro('campanha_fixa', 'A pessoa não muda de campanha.');
  end if;
  if (new.indicado_por is distinct from old.indicado_por or new.caminho <> old.caminho
      or new.nivel <> old.nivel or new.fonte_inicial is distinct from old.fonte_inicial)
     and coalesce(current_setting('multiplica.mover', true), '') <> 'sim' then
    perform erro('indicador_fixo', 'O primeiro indicador vale. A troca é feita só pela coordenação.');
  end if;
  return new;
end $$;

create trigger pessoa_rede_fixa before update on multiplica.pessoa
  for each row execute function multiplica.pessoa_rede_fixa();

-- Soma positiva: insert com conflito. Subtração: só update, porque o check do insert vale para a linha proposta
-- antes do conflito, e a linha proposta com -1 seria recusada.
create or replace function multiplica.resumo_somar(p_campanha uuid, p_dia date, p_mun text, p_entradas int, p_confirmados int)
returns void language plpgsql volatile
set search_path = multiplica, pg_temp
as $$
begin
  if p_entradas >= 0 and p_confirmados >= 0 then
    insert into resumo_dia (campanha_id, dia, municipio_cod, entradas, confirmados)
    values (p_campanha, p_dia, p_mun, p_entradas, p_confirmados)
    on conflict (campanha_id, dia, municipio_cod) do update
      set entradas = resumo_dia.entradas + excluded.entradas,
          confirmados = resumo_dia.confirmados + excluded.confirmados;
  else
    update resumo_dia set entradas = entradas + p_entradas, confirmados = confirmados + p_confirmados
     where campanha_id = p_campanha and dia = p_dia and municipio_cod = p_mun;
  end if;
end $$;

-- Depois da entrada: link pessoal, resumo do dia e cadastro no link de origem.
create or replace function multiplica.pessoa_entrou()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
declare
  base text := slug_de_nome(new.nome);
  org uuid;
  tentativa int := 0;
begin
  select organizacao_id into org from link where slug = new.link_slug;
  loop
    begin
      insert into link (slug, campanha_id, organizacao_id, dono_pessoa, tipo)
      values (slug_disponivel(base), new.campanha_id, org, new.id, 'pessoal');
      exit;
    exception when unique_violation then
      tentativa := tentativa + 1;
      if tentativa > 5 then raise; end if;
    end;
  end loop;
  if new.removido_em is null then
    perform resumo_somar(new.campanha_id, dia_br(new.entrada_em), new.municipio_cod, 1,
                         (new.situacao = 'confirmado')::int);
  end if;
  if new.link_slug is not null then
    insert into link_dia (slug, dia, cadastros) values (new.link_slug, dia_br(new.entrada_em), 1)
    on conflict (slug, dia) do update set cadastros = link_dia.cadastros + 1;
  end if;
  return null;
end $$;

create trigger pessoa_entrou after insert on multiplica.pessoa
  for each row execute function multiplica.pessoa_entrou();

-- resumo_dia guarda as pessoas ativas por dia de entrada e município.
create or replace function multiplica.pessoa_mudou()
returns trigger language plpgsql
set search_path = multiplica, pg_temp
as $$
begin
  if old.removido_em is null then
    perform resumo_somar(old.campanha_id, dia_br(old.entrada_em), old.municipio_cod, -1,
                         -((old.situacao = 'confirmado')::int));
  end if;
  if new.removido_em is null then
    perform resumo_somar(new.campanha_id, dia_br(new.entrada_em), new.municipio_cod, 1,
                         (new.situacao = 'confirmado')::int);
  end if;
  return null;
end $$;

create trigger pessoa_mudou after update of situacao, removido_em, municipio_cod, entrada_em on multiplica.pessoa
  for each row
  when (old.situacao is distinct from new.situacao or old.removido_em is distinct from new.removido_em
        or old.municipio_cod is distinct from new.municipio_cod or old.entrada_em is distinct from new.entrada_em)
  execute function multiplica.pessoa_mudou();

-- Move a pessoa e a sub-rede para baixo de outro indicador e recalcula caminho, nível e fonte inicial.
-- Uso interno: a função com login pessoa_trocar_indicador confere o perfil e grava o histórico.
create or replace function multiplica.rede_mover(p_pessoa uuid, p_novo uuid)
returns integer language plpgsql volatile
set search_path = multiplica, extensions, pg_temp
as $$
declare
  p pessoa;
  n pessoa;
  novo_caminho ltree;
  qtd integer;
begin
  select * into p from pessoa where id = p_pessoa for update;
  select * into n from pessoa where id = p_novo;
  if p.id is null or n.id is null or n.campanha_id <> p.campanha_id or n.removido_em is not null then
    perform erro('indicador_invalido', 'Quem indica não está nesta rede.');
  end if;
  if n.caminho <@ p.caminho then
    perform erro('indicador_ciclo', 'A pessoa não pode ficar abaixo de alguém da própria rede.');
  end if;
  if p.indicado_por = n.id then
    return 0;
  end if;
  novo_caminho := n.caminho || text2ltree(p.seq::text);
  perform set_config('multiplica.mover', 'sim', true);
  update pessoa x
     set caminho = n.caminho || subpath(x.caminho, nlevel(p.caminho) - 1),
         nivel = nlevel(n.caminho) + nlevel(x.caminho) - nlevel(p.caminho),
         indicado_por = case when x.id = p.id then n.id else x.indicado_por end
   where x.campanha_id = p.campanha_id and x.caminho <@ p.caminho;
  get diagnostics qtd = row_count;
  update pessoa x set fonte_inicial = fonte_por_caminho(x.caminho)
   where x.campanha_id = p.campanha_id and x.caminho <@ novo_caminho;
  perform set_config('multiplica.mover', '', true);
  return qtd;
end $$;
