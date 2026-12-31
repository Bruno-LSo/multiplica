/* web/js/permissoes.js
   O que o acesso pode fazer, num lugar só. Entra a linha de meus_acessos; sai o que a tela mostra. As regras são as do
   banco (banco/LEIA-ME.md, 8.9 e 8.10): pode_area, exigir_area, link_criar e perfil_cabe. O banco confere tudo de novo.
   so_propria_rede e preso_a_regiao chegam com a migração 53. Sem eles, o perfil conta como quem vê a rede inteira, e a
   recusa do banco aparece na tela. mais: o banco com 90 migrações só manda a chave a quem tem
   partes a mais (a-mais.js).
   Sem dependência de tela: os testes do Node importam este arquivo. */
import { EXTRAS } from './extras.js';

export function permissoesDe({ perfil_tipo = null, dado_pessoal = false, editar = false, destinos = [],
  mais = false, so_propria_rede = false, preso_a_regiao = false } = {}) {
  const total = perfil_tipo === 'acesso_total', lider = perfil_tipo === 'lideranca';
  // área da equipe: o Acesso total e o perfil criado que tem o destino
  const area = (...nomes) => total || (perfil_tipo === 'personalizado' && nomes.some((n) => destinos.includes(n)));
  // quem vê só uma parte da rede não grava no que vale para a candidatura inteira
  const gravar = (...nomes) => editar && !so_propria_rede && !preso_a_regiao && area(...nomes);
  return {
    verDados: dado_pessoal, editar, total,
    // só o Acesso total: papel, quem indicou, regiões, entrar numa organização e criar candidatura
    tudo: total && editar,
    contato: editar || lider,
    pedidos: area('pessoas'), atender: gravar('pessoas'),
    // convite de qualquer dono. Sem isto, quem tem pessoa ligada cria só o convite em nome próprio (o perfil da própria
    // rede sempre tem)
    convites: gravar('convites'), criarConvite: gravar('convites') || lider || so_propria_rede, convitesDeEquipe: gravar('convites') && gravar('equipe'),
    verEquipe: area('equipe', 'acessos'), equipe: gravar('equipe', 'acessos'), ajustes: gravar('ajustes'), marca: gravar('marca'),
    // não combina com quem vê só uma parte da rede
    mais: mais === true && !so_propria_rede && !preso_a_regiao,
    todosOsPerfis: total || mais === true, // o banco manda o nome de todos
    abrirCandidatura: total || perfil_tipo === 'personalizado',
    // o teto do perfil: quem não é Acesso total só dá, cria ou muda perfil com o mesmo ou menos
    cabe: (p) => total || !(p.tipo === 'acesso_total' || (p.ver_dados_pessoais && !dado_pessoal) || (p.editar && !editar) || EXTRAS.acima.some((passa) => passa(p))
      || (p.destinos || []).some((d) => !destinos.includes(d) && !(d === 'minha_rede' && destinos.includes('pessoas')))),
  };
}
