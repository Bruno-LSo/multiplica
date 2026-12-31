/* web/js/gravacao.js
   O que cada função do banco faz com o dado, declarado só aqui.
   LEITURAS: rpc.js tenta de novo sozinho quando a conexão falha. Função fora da lista é chamada 1 vez só.
   REGISTRAM: não mudam o que a pessoa vê, mas o banco anota a chamada (visita, download, entrada, bilhete). Também 1 vez só,
   e sem chave: repetir o download é pedir o arquivo de novo, não gravar 2 vezes.
   As outras gravam: cada ação leva 1 chave (rpc.js), e o banco recusa a repetição.
   Sem dependência de tela: os testes do Node importam este arquivo. */
export const LEITURAS = new Set(['listas_cadastro', 'municipios_buscar', 'conta_minha', 'meus_acessos', 'metricas', 'inicio', 'organizacao_resumo',
  'pessoas_listar', 'pessoa_abrir', 'rede_abrir', 'rede_de_fora', 'liderancas_listar', 'mapa_dados', 'populacao_listar', 'regiao_listar', 'link_listar', 'link_dias', 'slug_livre', 'perfil_listar',
  'equipe_listar', 'equipe_pedido_listar', 'historico_listar', 'plataforma_resumo', 'plataforma_acessos', 'plataforma_perfis', 'plataforma_historico', 'plataforma_emails', 'meta_listar',
  'campanha_abrir', 'aliado_listar', 'cenario_listar', 'cenario_calcular', 'gestao_resumo', 'planilhas_contar']);
export const REGISTRAM = new Set(['convite_abrir', 'acesso_abrir', 'entrar', 'sair', 'titular_listar', 'planilha', 'planilha_pagina', 'plataforma_planilha']);

// o arquivo inteiro vem numa resposta grande: a planilha espera mais
export const DEMORAM = new Set(['planilha', 'planilha_pagina', 'plataforma_planilha']);

// falhas em que o pedido pode ter chegado ao banco
const SEM_RESPOSTA = new Set(['rede', 'tempo', 'servidor', 'resposta_invalida']);
export const grava = (nome, args = {}) => !LEITURAS.has(nome) && !REGISTRAM.has(nome) && args.p_acao !== 'baixar_planilha';
export const ficouSemResposta = (nome, args, e) => grava(nome, args) && SEM_RESPOSTA.has(e.codigo);
