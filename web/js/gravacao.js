/* web/js/gravacao.js
   O que cada função do banco faz com o dado, declarado só aqui.
   LEITURAS: rpc.js tenta de novo sozinho quando a conexão falha. Função fora da lista é chamada 1 vez só.
   REGISTRAM: não mudam o que a pessoa vê, mas o banco anota a chamada (visita, download, entrada). Também 1 vez só.
   As outras gravam. Quando a resposta não chega, ninguém sabe se o banco gravou: a tela avisa e a pessoa tenta de novo.
   O banco recusa a repetição da maioria (endereço, e-mail e nome de perfil em uso) ou grava o mesmo valor por cima.
   CONFERIR cobre as que ele aceitaria 2 vezes: antes do reenvio, dados.js lê a lista e procura a linha nova.
   Sem dependência de tela: os testes do Node importam este arquivo. */
import { ErroDados } from './erros.js';

export const LEITURAS = new Set(['listas_cadastro', 'municipios_buscar', 'conta_minha', 'meus_acessos', 'metricas', 'inicio', 'organizacao_resumo',
  'pessoas_listar', 'pessoa_abrir', 'rede_abrir', 'mapa_dados', 'regiao_listar', 'link_listar', 'slug_livre', 'perfil_listar', 'equipe_listar',
  'gasto_listar', 'historico_listar', 'plataforma_resumo', 'plataforma_acessos', 'plataforma_historico', 'meta_listar', 'campanha_abrir',
  'aliado_listar', 'cenario_listar', 'cenario_calcular']);
export const REGISTRAM = new Set(['convite_abrir', 'entrar', 'sair', 'titular_listar', 'planilha']);

// falhas em que o pedido pode ter chegado ao banco
const SEM_RESPOSTA = new Set(['rede', 'tempo', 'servidor', 'resposta_invalida']);
const grava = (nome, args) => !LEITURAS.has(nome) && !REGISTRAM.has(nome) && args.p_acao !== 'baixar_planilha';
export const ficouSemResposta = (nome, args, e) => grava(nome, args) && SEM_RESPOSTA.has(e.codigo);

const iguais = (linha, pedido, campos) => campos.every((c) => String(linha[c] ?? '') === String(pedido[c] ?? ''));
const FOLGA_MS = 5 * 60 * 1000; // o relógio do aparelho pode estar errado
// ler: a função que traz as linhas. linhas: as que podem ser a nova. igual: a linha é a do pedido.
const CONFERIR = {
  gasto_incluir: { ler: 'gasto_listar', linhas: (r) => r.gastos, igual: (l, a) => l.tipo_gasto === a.p_dados.tipo_gasto && (l.pessoa_id || null) === (a.p_dados.pessoa || null) && Number(l.valor_combinado) === a.p_dados.valor_combinado },
  pagamento_incluir: { ler: 'gasto_listar', linhas: (r) => r.gastos.flatMap((g) => g.pagamentos.map((p) => ({ ...p, gasto: g.id }))), igual: (l, a) => l.gasto === a.p_gasto && Number(l.valor) === a.p_dados.valor && iguais(l, a.p_dados, ['data', 'forma']) },
  regiao_criar: { ler: 'regiao_listar', linhas: (r) => r, igual: (l, a) => l.nome === a.p_nome },
  aliado_gravar: { ler: 'aliado_listar', linhas: (r) => r, igual: (l, a) => iguais(l, a.p_dados, ['nome', 'base']) },
  cenario_gravar: { ler: 'cenario_listar', linhas: (r) => r, igual: (l, a) => iguais(l, a.p_dados, ['nome', 'tipo']) },
  pessoa_acao: { ler: 'pessoa_abrir', args: (a) => ({ p_acesso: a.p_acesso, p_pessoa: a.p_ids[0] }), linhas: (r) => r.contatos || [],
    igual: (l, a, desde) => iguais(l, a.p_valor, ['tipo', 'resultado']) && new Date(l.quando).getTime() >= desde - FOLGA_MS },
};
const precisaConferir = (nome, a) => nome in CONFERIR && (nome === 'pessoa_acao' ? a.p_acao === 'registrar_contato' : !a.p_dados?.id);

/* Guarda, enquanto a página está aberta, só os ids que a tela já leu e os envios sem resposta. */
export function criarConferencia() {
  const vistos = new Map(); // função de leitura e acesso -> ids que já existiam
  const pendentes = new Map(); // envio sem resposta -> { ids, desde }
  const envio = (nome, args) => JSON.stringify([nome, args]);
  const lugar = (ler, args) => `${ler}:${args.p_acesso}`;
  return {
    // cada lista lida diz o que já existia antes do envio
    leu(nome, args, r) {
      const quem = Object.values(CONFERIR).filter((c) => c.ler === nome && !c.args);
      if (quem.length) vistos.set(lugar(nome, args), new Set(quem.flatMap((c) => c.linhas(r).map((l) => l.id))));
    },
    falhou(nome, args, desde) {
      const k = envio(nome, args);
      if (precisaConferir(nome, args) && !pendentes.has(k)) pendentes.set(k, { ids: vistos.get(lugar(CONFERIR[nome].ler, args)), desde });
    },
    terminou: (nome, args) => pendentes.delete(envio(nome, args)),
    // antes de repetir um envio sem resposta: a linha que o banco já gravou, ou null. chamar(nome, args) faz a leitura.
    async jaGravou(nome, args, chamar) {
      const p = pendentes.get(envio(nome, args));
      if (!p) return null;
      const c = CONFERIR[nome];
      // sem saber o que já existia, uma linha igual e antiga passaria por nova: quem confere é a pessoa
      if (!c.args && !p.ids) throw new ErroDados('conferir_antes');
      const linhas = c.linhas(await chamar(c.ler, c.args ? c.args(args) : { p_acesso: args.p_acesso }));
      return linhas.find((l) => !p.ids?.has(l.id) && c.igual(l, args, p.desde)) || null;
    },
  };
}
