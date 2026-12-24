-- Volta da 38. Tira link_mudar e link_dias. Atenção: perfil sem pessoa ligada volta a mexer em link sem dono.

CREATE OR REPLACE FUNCTION multiplica.link_criar(p_acesso uuid, p_slug text, p_tipo text, p_rotulo text DEFAULT NULL::text, p_dono uuid DEFAULT NULL::uuid, p_perfil uuid DEFAULT NULL::uuid, p_validade timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  if c.organizacao_id is not null then
    perform erro('sem_permissao', 'A organização usa o próprio convite de candidatura.');
  end if;
  if p_tipo not in ('nomeado', 'equipe') then
    perform erro('tipo_de_link_invalido', 'Escolha o tipo de link: nomeado ou de equipe.');
  end if;
  if c.perfil_tipo <> 'acesso_total' then
    -- Liderança cria só link nomeado com ela mesma como dona.
    if p_tipo <> 'nomeado' or coalesce(p_dono, c.pessoa_id) is distinct from c.pessoa_id then
      perform erro('sem_permissao', 'Seu perfil cria só link nomeado em seu nome.');
    end if;
    p_dono := c.pessoa_id;
  else
    perform exigir(c, 'editar');
    if p_dono is not null then
      perform exigir_escopo(c, p_dono);
    end if;
  end if;
  begin
    insert into link (slug, campanha_id, organizacao_id, dono_pessoa, tipo, rotulo, perfil_id, validade, criado_por)
    values (p_slug, c.campanha_id, c.via_organizacao, p_dono, p_tipo, nullif(btrim(p_rotulo), ''), p_perfil, p_validade, c.membro_id)
    returning * into l;
  exception when unique_violation then
    perform erro('slug_em_uso', 'Este endereço já está em uso. Escolha outro.');
  end;
  perform auditar(c.membro_id, c.campanha_id, null, 'link_criar', 'link', l.slug, jsonb_build_object('tipo', p_tipo));
  return jsonb_build_object('slug', l.slug, 'tipo', l.tipo, 'rotulo', l.rotulo);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.link_desativar(p_acesso uuid, p_slug text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  select * into l from link where slug = lower(btrim(p_slug));
  if l.slug is null
     or (c.campanha_id is not null and (l.campanha_id is distinct from c.campanha_id
         or (c.perfil_tipo <> 'acesso_total' and l.dono_pessoa is distinct from c.pessoa_id)))
     or (c.organizacao_id is not null and (l.organizacao_id is distinct from c.organizacao_id or c.perfil_tipo <> 'acesso_total')) then
    perform erro('fora_do_escopo', 'Este link não está na sua área.');
  end if;
  update link set ativo = false where slug = l.slug;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'link_desativar', 'link', l.slug);
end $function$;

CREATE OR REPLACE FUNCTION multiplica.link_listar(p_acesso uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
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
end $function$;

CREATE OR REPLACE FUNCTION multiplica.link_reativar(p_acesso uuid, p_slug text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
  l link;
begin
  select * into l from link where slug = lower(btrim(p_slug));
  if l.slug is null
     or (c.campanha_id is not null and (l.campanha_id is distinct from c.campanha_id
         or (c.perfil_tipo <> 'acesso_total' and l.dono_pessoa is distinct from c.pessoa_id)))
     or (c.organizacao_id is not null and (l.organizacao_id is distinct from c.organizacao_id or c.perfil_tipo <> 'acesso_total')) then
    perform erro('fora_do_escopo', 'Este link não está na sua área.');
  end if;
  if l.validade is not null and l.validade < now() then
    perform erro('link_vencido', 'Este link venceu e não volta a valer. Crie um link novo.');
  end if;
  if l.dono_pessoa is not null and exists (select 1 from pessoa where id = l.dono_pessoa and removido_em is not null) then
    perform erro('link_de_pessoa_removida', 'A pessoa dona deste link saiu da rede. O link não volta a valer.');
  end if;
  if l.ativo then
    return;
  end if;
  update link set ativo = true where slug = l.slug;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'link_reativar', 'link', l.slug);
end $function$;

drop function multiplica.convite_ve(multiplica.contexto,multiplica.link);
drop function multiplica.convite_edita(multiplica.contexto,multiplica.link);
drop function multiplica.link_dias(uuid,text,date,date);
drop function multiplica.link_mudar(uuid,text,jsonb);

notify pgrst, 'reload schema';
