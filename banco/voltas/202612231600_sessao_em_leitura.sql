-- Volta da 30. Devolve conta_atual com o texto da migração 15 e as 23 funções como STABLE.
-- Atenção: com a volta, o defeito retorna: leitura com login falha em produção depois de 1 minuto de sessão.

alter function multiplica.acesso_contexto(uuid) stable;
alter function multiplica.aliado_listar(uuid) stable;
alter function multiplica.campanha_abrir(uuid) stable;
alter function multiplica.cenario_listar(uuid) stable;
alter function multiplica.equipe_listar(uuid) stable;
alter function multiplica.gasto_listar(uuid) stable;
alter function multiplica.historico_listar(uuid, jsonb, integer) stable;
alter function multiplica.inicio(uuid) stable;
alter function multiplica.link_listar(uuid) stable;
alter function multiplica.mapa_dados(uuid, text, uuid) stable;
alter function multiplica.meta_listar(uuid) stable;
alter function multiplica.metricas() stable;
alter function multiplica.meus_acessos() stable;
alter function multiplica.organizacao_resumo(uuid) stable;
alter function multiplica.perfil_listar(uuid) stable;
alter function multiplica.pessoa_abrir(uuid, uuid) stable;
alter function multiplica.pessoas_listar(uuid, jsonb, integer) stable;
alter function multiplica.plataforma_acessos(uuid) stable;
alter function multiplica.plataforma_historico(jsonb, integer) stable;
alter function multiplica.plataforma_resumo() stable;
alter function multiplica.rede_abrir(uuid, uuid) stable;
alter function multiplica.regiao_listar(uuid) stable;
alter function multiplica.slug_livre(text) stable;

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

notify pgrst, 'reload schema';
