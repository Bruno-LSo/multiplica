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
end $function$
;
