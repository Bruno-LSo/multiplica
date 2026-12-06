-- Multiplica 13: permissões. RLS ligado em todas as tabelas, sem nenhuma política para anon e authenticated.
-- Ninguém lê tabela direto. Execução liberada só nas funções da seção 3.7 do desenho.
-- Toda migração futura que criar tabela ou função repete o revoke e o grant certo.

do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'multiplica' loop
    execute format('alter table multiplica.%I enable row level security', t.tablename);
  end loop;
end $$;

revoke all on all tables in schema multiplica from public, anon, authenticated;
revoke all on all sequences in schema multiplica from public, anon, authenticated;
revoke execute on all functions in schema multiplica from public, anon, authenticated;
alter default privileges in schema multiplica revoke all on tables from public, anon, authenticated;
alter default privileges in schema multiplica revoke all on sequences from public, anon, authenticated;
alter default privileges in schema multiplica revoke execute on functions from public, anon, authenticated;

-- Públicas: sem login.
grant execute on function multiplica.convite_abrir(text) to anon, authenticated;
grant execute on function multiplica.convite_cadastrar(text, jsonb) to anon, authenticated;
grant execute on function multiplica.listas_cadastro() to anon, authenticated;
grant execute on function multiplica.municipios_buscar(text, text) to anon, authenticated;
grant execute on function multiplica.titular_pedir(text, text, text, text) to anon, authenticated;

-- Com login: cada uma confere membro e perfil.
grant execute on function multiplica.meus_acessos() to authenticated;
grant execute on function multiplica.metricas() to authenticated;
grant execute on function multiplica.inicio(uuid) to authenticated;
grant execute on function multiplica.pessoas_listar(uuid, jsonb, integer) to authenticated;
grant execute on function multiplica.pessoa_abrir(uuid, uuid) to authenticated;
grant execute on function multiplica.pessoa_acao(uuid, uuid[], text, jsonb) to authenticated;
grant execute on function multiplica.pessoa_trocar_indicador(uuid, uuid, uuid) to authenticated;
grant execute on function multiplica.rede_abrir(uuid, uuid) to authenticated;
grant execute on function multiplica.mapa_dados(uuid, text, uuid) to authenticated;
grant execute on function multiplica.regiao_listar(uuid) to authenticated;
grant execute on function multiplica.regiao_criar(uuid, text, integer, uuid, text) to authenticated;
grant execute on function multiplica.regiao_mudar(uuid, uuid, jsonb) to authenticated;
grant execute on function multiplica.regiao_municipio_incluir(uuid, uuid, text[], boolean) to authenticated;
grant execute on function multiplica.regiao_municipio_tirar(uuid, uuid, text[]) to authenticated;
grant execute on function multiplica.link_listar(uuid) to authenticated;
grant execute on function multiplica.link_criar(uuid, text, text, text, uuid, uuid, timestamptz) to authenticated;
grant execute on function multiplica.link_desativar(uuid, text) to authenticated;
grant execute on function multiplica.slug_livre(text) to authenticated;
grant execute on function multiplica.equipe_listar(uuid) to authenticated;
grant execute on function multiplica.equipe_incluir(uuid, text, uuid, uuid, uuid) to authenticated;
grant execute on function multiplica.equipe_mudar(uuid, uuid, jsonb) to authenticated;
grant execute on function multiplica.perfil_listar(uuid) to authenticated;
grant execute on function multiplica.perfil_criar(uuid, jsonb) to authenticated;
grant execute on function multiplica.perfil_mudar(uuid, uuid, jsonb) to authenticated;
grant execute on function multiplica.gasto_listar(uuid) to authenticated;
grant execute on function multiplica.gasto_incluir(uuid, jsonb) to authenticated;
grant execute on function multiplica.pagamento_incluir(uuid, uuid, jsonb) to authenticated;
grant execute on function multiplica.gasto_aprovar(uuid, uuid) to authenticated;
grant execute on function multiplica.organizacao_resumo(uuid) to authenticated;
grant execute on function multiplica.organizacao_campanha_incluir(uuid, text) to authenticated;
grant execute on function multiplica.organizacao_ajustar(uuid, jsonb) to authenticated;
grant execute on function multiplica.planilha(uuid, text, jsonb) to authenticated;
grant execute on function multiplica.historico_listar(uuid, jsonb, integer) to authenticated;
grant execute on function multiplica.titular_listar(uuid) to authenticated;
grant execute on function multiplica.titular_atender(uuid, uuid) to authenticated;

-- metricas() lê só o registro de números; é security invoker, então ganha definer para não abrir a tabela.
alter function multiplica.metricas() security definer;
