-- Migração 79 (onda B14), de acréscimo. A administração da plataforma vê todos os perfis do lugar ao incluir um acesso.
-- Antes, a tela só conhecia os perfis que já tinham alguém (plataforma_acessos): na organização recém-criada, só "Acesso
-- total". A saída não traz as permissões do perfil, e o perfil com a permissão financeira continua oculto (perfil_oculto).

create function multiplica.plataforma_perfis(p_alvo uuid)
returns jsonb language plpgsql volatile security definer
set search_path = multiplica, extensions, pg_temp
as $$
begin
  perform exigir_plataforma();
  if not exists (select 1 from organizacao where id = p_alvo) and not exists (select 1 from campanha where id = p_alvo) then
    perform erro('alvo_nao_existe', 'Escolha uma organização ou uma candidatura.');
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', pf.id, 'nome', pf.nome, 'tipo', pf.tipo, 'fixo', pf.fixo) order by pf.fixo desc, pf.nome)
      from perfil pf
     where (pf.organizacao_id = p_alvo or pf.campanha_id = p_alvo) and not perfil_oculto(null, pf)), '[]'::jsonb);
end $$;
revoke execute on function multiplica.plataforma_perfis(uuid) from public;
grant execute on function multiplica.plataforma_perfis(uuid) to anon, authenticated;
