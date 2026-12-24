-- Multiplica 30: leitura com login depois de 1 minuto de sessão.
-- Defeito (produção, 23/12/2026): o PostgREST roda função STABLE em transação só de leitura. conta_atual renova
-- usada_em 1 vez por minuto, então toda função STABLE com login falhava a partir do 2º minuto da sessão com
-- "cannot execute UPDATE in a read-only transaction" (HTTP 405).
-- 1. conta_atual não renova usada_em quando a transação é só de leitura. O resto do texto é o da migração 15.
-- 2. Função que alcança conta_atual passa a VOLATILE: o PostgREST abre transação de escrita no POST e o uso da
--    sessão continua marcado. Só o atributo muda; o corpo e o grant ficam como estão.
-- Regra daqui em diante: função com login é VOLATILE (prova 21).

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
  if v_usada < now() - interval '1 minute' and current_setting('transaction_read_only') <> 'on' then
    update sessao set usada_em = now() where token_hash = th;
  end if;
  return v_conta;
end $$;

-- Interna, sem grant: chama conta_atual e estava STABLE.
alter function multiplica.acesso_contexto(uuid) volatile;

-- As 22 funções de tela com login que estavam STABLE.
alter function multiplica.aliado_listar(uuid) volatile;
alter function multiplica.campanha_abrir(uuid) volatile;
alter function multiplica.cenario_listar(uuid) volatile;
alter function multiplica.equipe_listar(uuid) volatile;
alter function multiplica.gasto_listar(uuid) volatile;
alter function multiplica.historico_listar(uuid, jsonb, integer) volatile;
alter function multiplica.inicio(uuid) volatile;
alter function multiplica.link_listar(uuid) volatile;
alter function multiplica.mapa_dados(uuid, text, uuid) volatile;
alter function multiplica.meta_listar(uuid) volatile;
alter function multiplica.metricas() volatile;
alter function multiplica.meus_acessos() volatile;
alter function multiplica.organizacao_resumo(uuid) volatile;
alter function multiplica.perfil_listar(uuid) volatile;
alter function multiplica.pessoa_abrir(uuid, uuid) volatile;
alter function multiplica.pessoas_listar(uuid, jsonb, integer) volatile;
alter function multiplica.plataforma_acessos(uuid) volatile;
alter function multiplica.plataforma_historico(jsonb, integer) volatile;
alter function multiplica.plataforma_resumo() volatile;
alter function multiplica.rede_abrir(uuid, uuid) volatile;
alter function multiplica.regiao_listar(uuid) volatile;
alter function multiplica.slug_livre(text) volatile;

-- O PostgREST guarda a volatilidade no cache do schema: sem recarregar, ele segue com a transação só de leitura.
notify pgrst, 'reload schema';
