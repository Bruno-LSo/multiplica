-- Volta da 22. Tira campanha_abrir, campanha_ajustar e convite_texto; devolve convite_abrir como estava na migração 16.

drop function if exists multiplica.campanha_ajustar(uuid, jsonb);
drop function if exists multiplica.campanha_abrir(uuid);

create or replace function multiplica.convite_abrir(p_slug text)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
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
      'quem_chamou', case when dono.papel = 'candidato' then c.nome_urna else split_part(dono.nome, ' ', 1) end,
      'trazidas', case when l.tipo = 'pessoal' then
                    (select count(*) from pessoa f where f.indicado_por = dono.id and f.removido_em is null) end,
      'apresentacao', apresentacao(l.slug),
      'campos', to_jsonb(coalesce(c.campos_cadastro, '{}')),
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
end $$;

alter table multiplica.campanha drop column convite_texto;
