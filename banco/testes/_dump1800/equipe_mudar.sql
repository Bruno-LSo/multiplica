CREATE OR REPLACE FUNCTION multiplica.equipe_mudar(p_acesso uuid, p_membro uuid, p_dados jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'multiplica', 'extensions', 'pg_temp'
AS $function$
declare
  c contexto := acesso_contexto(p_acesso);
begin
  perform exigir(c, 'acesso_total');
  if c.campanha_id is not null then
    perform exigir(c, 'editar');
  end if;
  if p_membro = c.membro_id then
    perform erro('nao_pode_a_si', 'Você não muda o próprio acesso. Peça a outra pessoa com Acesso total.');
  end if;
  if not exists (select 1 from membro where id = p_membro and campanha_id is not distinct from c.campanha_id
                                         and organizacao_id is not distinct from c.organizacao_id) then
    perform erro('fora_do_escopo', 'Este acesso não é da sua equipe.');
  end if;
  update membro set
    perfil_id = coalesce((p_dados ->> 'perfil')::uuid, perfil_id),
    regiao_id = case when p_dados ? 'regiao' then (p_dados ->> 'regiao')::uuid else regiao_id end,
    pessoa_id = case when p_dados ? 'pessoa' then (p_dados ->> 'pessoa')::uuid else pessoa_id end,
    ativo = coalesce((p_dados ->> 'ativo')::boolean, ativo)
  where id = p_membro;
  perform auditar(c.membro_id, c.campanha_id, c.organizacao_id, 'equipe_mudar', 'membro', p_membro::text, p_dados);
end $function$
;
