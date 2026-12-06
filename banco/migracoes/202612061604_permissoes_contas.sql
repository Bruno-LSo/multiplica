-- Multiplica 18: permissões do login próprio. Repete o padrão da 13: RLS ligado sem política, tabelas fechadas.
-- As funções com login passam a ser liberadas também a anon: quem decide é conta_atual() e o perfil.
-- plataforma_iniciar fica sem grant nenhum: só o dono do banco executa.

alter table multiplica.conta enable row level security;
alter table multiplica.sessao enable row level security;
alter table multiplica.plataforma_admin enable row level security;
alter table multiplica.palavra_senha enable row level security;
revoke all on multiplica.conta, multiplica.sessao, multiplica.plataforma_admin, multiplica.palavra_senha
  from public, anon, authenticated;

-- Função criada nasce com execução para PUBLIC (o padrão por schema da 13 não tira isso). Tira de todas;
-- as antigas já estavam sem.
revoke execute on all functions in schema multiplica from public;

-- Internas novas: sem execução para fora.
revoke execute on function multiplica.auditar_conta(uuid, text, uuid, jsonb, uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function multiplica.sessao_cabecalho() from public, anon, authenticated;
revoke execute on function multiplica.conta_atual(boolean) from public, anon, authenticated;
revoke execute on function multiplica.senha_validar(text, text) from public, anon, authenticated;
revoke execute on function multiplica.senha_inicial() from public, anon, authenticated;
revoke execute on function multiplica.senha_nova_gravar(uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function multiplica.conta_garantir(text, text, uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function multiplica.destinos_pela_organizacao(multiplica.perfil, uuid) from public, anon, authenticated;
revoke execute on function multiplica.quem_ve(text) from public, anon, authenticated;
revoke execute on function multiplica.exigir_plataforma() from public, anon, authenticated;
revoke execute on function multiplica.plataforma_candidatura_json(uuid) from public, anon, authenticated;
revoke execute on function multiplica.plataforma_iniciar(text, text) from public, anon, authenticated, service_role;

-- Públicas: sem sessão.
grant execute on function multiplica.entrar(text, text) to anon, authenticated;
grant execute on function multiplica.sair() to anon, authenticated;

-- Com sessão: anon e authenticated. conta_atual() recusa sem sessão válida (sessao_invalida).
grant execute on function multiplica.meus_acessos() to anon, authenticated;
grant execute on function multiplica.metricas() to anon, authenticated;
grant execute on function multiplica.inicio(uuid) to anon, authenticated;
grant execute on function multiplica.pessoas_listar(uuid, jsonb, integer) to anon, authenticated;
grant execute on function multiplica.pessoa_abrir(uuid, uuid) to anon, authenticated;
grant execute on function multiplica.pessoa_acao(uuid, uuid[], text, jsonb) to anon, authenticated;
grant execute on function multiplica.pessoa_trocar_indicador(uuid, uuid, uuid) to anon, authenticated;
grant execute on function multiplica.rede_abrir(uuid, uuid) to anon, authenticated;
grant execute on function multiplica.mapa_dados(uuid, text, uuid) to anon, authenticated;
grant execute on function multiplica.regiao_listar(uuid) to anon, authenticated;
grant execute on function multiplica.regiao_criar(uuid, text, integer, uuid, text) to anon, authenticated;
grant execute on function multiplica.regiao_mudar(uuid, uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.regiao_municipio_incluir(uuid, uuid, text[], boolean) to anon, authenticated;
grant execute on function multiplica.regiao_municipio_tirar(uuid, uuid, text[]) to anon, authenticated;
grant execute on function multiplica.link_listar(uuid) to anon, authenticated;
grant execute on function multiplica.link_criar(uuid, text, text, text, uuid, uuid, timestamptz) to anon, authenticated;
grant execute on function multiplica.link_desativar(uuid, text) to anon, authenticated;
grant execute on function multiplica.slug_livre(text) to anon, authenticated;
grant execute on function multiplica.equipe_listar(uuid) to anon, authenticated;
grant execute on function multiplica.equipe_incluir(uuid, text, text, uuid, uuid, uuid) to anon, authenticated;
grant execute on function multiplica.equipe_mudar(uuid, uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.equipe_senha_nova(uuid, uuid) to anon, authenticated;
grant execute on function multiplica.perfil_listar(uuid) to anon, authenticated;
grant execute on function multiplica.perfil_criar(uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.perfil_mudar(uuid, uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.gasto_listar(uuid) to anon, authenticated;
grant execute on function multiplica.gasto_incluir(uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.pagamento_incluir(uuid, uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.gasto_aprovar(uuid, uuid) to anon, authenticated;
grant execute on function multiplica.organizacao_resumo(uuid) to anon, authenticated;
grant execute on function multiplica.organizacao_campanha_incluir(uuid, text) to anon, authenticated;
grant execute on function multiplica.organizacao_ajustar(uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.organizacao_candidatura_criar(uuid, jsonb, text, text) to anon, authenticated;
grant execute on function multiplica.planilha(uuid, text, jsonb) to anon, authenticated;
grant execute on function multiplica.historico_listar(uuid, jsonb, integer) to anon, authenticated;
grant execute on function multiplica.titular_listar(uuid) to anon, authenticated;
grant execute on function multiplica.titular_atender(uuid, uuid) to anon, authenticated;
grant execute on function multiplica.senha_trocar(text, text) to anon, authenticated;
grant execute on function multiplica.conta_minha() to anon, authenticated;
grant execute on function multiplica.plataforma_resumo() to anon, authenticated;
grant execute on function multiplica.plataforma_organizacao_criar(jsonb, text, text) to anon, authenticated;
grant execute on function multiplica.plataforma_organizacao_mudar(uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.plataforma_candidatura_mudar(uuid, jsonb) to anon, authenticated;
grant execute on function multiplica.plataforma_acessos(uuid) to anon, authenticated;
grant execute on function multiplica.plataforma_acesso_incluir(uuid, text, text, uuid) to anon, authenticated;
grant execute on function multiplica.plataforma_acesso_tirar(uuid) to anon, authenticated;
grant execute on function multiplica.plataforma_senha_nova(uuid) to anon, authenticated;
grant execute on function multiplica.plataforma_admin_incluir(text, text) to anon, authenticated;
grant execute on function multiplica.plataforma_admin_tirar(uuid) to anon, authenticated;
grant execute on function multiplica.plataforma_historico(jsonb, integer) to anon, authenticated;
