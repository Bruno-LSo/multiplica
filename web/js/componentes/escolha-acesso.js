/* web/js/componentes/escolha-acesso.js
   Escolha do acesso, numa janela no centro (8.4, item 24). Mostra os acessos diretos do login e, para quem administra
   a plataforma, a Plataforma. As candidaturas que a organização abre ficam na tela Candidaturas, não aqui. */
import { esc, html } from '../util.js';
import { abrirJanela } from './janela.js';

export const CHAVE_ACESSO = 'multiplica.acesso';
export const ACESSO_PLATAFORMA = 'plataforma';
export const DESTINOS_PLATAFORMA = ['organizacoes', 'plataforma_acessos', 'plataforma_historico'];

// os acessos que a pessoa escolhe: os diretos e, se administra, a plataforma
export function acessosDaConta(conta, acessos) {
  const lista = acessos.filter((a) => !a.via_organizacao);
  if (conta?.plataforma) lista.push({ acesso: ACESSO_PLATAFORMA, tipo: 'plataforma', nome: 'Plataforma Multiplica', perfil: 'Administração da plataforma', destinos: DESTINOS_PLATAFORMA });
  return lista;
}

const detalheDe = (a) => (a.tipo === 'plataforma' ? 'Organizações e acessos' : a.tipo === 'organizacao' ? 'Organização' : a.cargo || 'Candidatura');

export function escolherAcesso({ acessos, atual = null, origem = null, aoEscolher }) {
  const corpo = html('<div class="secao escolha-acesso"><p class="apoio">Escolha onde entrar. Você pode trocar depois, no botão com o seu nome.</p><div class="grade"></div></div>');
  const j = abrirJanela({ titulo: 'Onde você quer entrar', conteudo: corpo, origem });
  for (const a of acessos) {
    const aqui = a.acesso === atual;
    const b = html(`<button type="button" class="cartao-acesso" data-acesso="${esc(a.acesso)}"${aqui ? ' aria-current="true"' : ''}><span class="rotulo">${esc(a.perfil)}</span><b>${esc(a.nome)}</b><span>${esc(detalheDe(a))}${aqui ? '. Você está aqui' : ''}</span></button>`);
    b.addEventListener('click', () => { j.fechar(); aoEscolher(a); });
    corpo.querySelector('.grade').append(b);
  }
  return j;
}
