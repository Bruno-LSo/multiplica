/* web/js/telas/emails-enviados.js
   E-mails enviados (plataforma_emails, migração 88): janela no centro, aberta pelo cartão de Gestão da plataforma. Só leitura.
   Os filtros são os do Painel, como em Gestão: faixa, etiqueta com "x" e, no celular, "Filtros (N)", que troca o conteúdo desta janela.
   1 linha por e-mail, 50 por página. O banco manda o endereço mascarado e nunca o corpo nem o código. */
import dados from '../dados.js';
import { fNum, fDataHora } from '../formato.js';
import { esc, html, nomeDe } from '../util.js';
import { abrirJanela } from '../componentes/janela.js';
import { Painel } from '../componentes/cabecalho.js';
import { AJUDAS } from './ajudas.js';

export const TIPOS_EMAIL = [['senha_codigo', 'Código de senha'], ['conta_nova', 'Conta criada'], ['senha_nova', 'Senha nova'], ['acesso_novo', 'Acesso novo']];
export const SITUACOES_EMAIL = [['enviado', 'Enviado'], ['pedido', 'Esperando resposta'], ['falhou', 'Falhou'], ['recusado_limite', 'Recusado pelo limite'], ['nao_configurado', 'Envio desligado']];

export function janelaEmails(origem) {
  const corpo = html('<div class="secao emails-enviados"><p class="apoio" data-dia aria-live="polite"></p></div>');
  corpo.append(Painel({
    ctx: {}, emJanela: true, nome: 'E-mails enviados', ajuda: AJUDAS.emailsEnviados,
    fonte: (filtro, pagina) => dados.plataforma_emails(filtro, pagina), medida: ['e-mail', 'e-mails'], oQue: 'os e-mails enviados',
    escolhas: [{ campo: 'tipo', nome: 'Tipo', opcoes: TIPOS_EMAIL }, { campo: 'situacao', nome: 'Situação', opcoes: SITUACOES_EMAIL }],
    colunas: [{ campo: 'tipo', nome: 'Tipo', principal: true, formato: (l) => esc(nomeDe(TIPOS_EMAIL, l.tipo)) }, { campo: 'para', nome: 'Para', formato: (l) => esc(l.para || 'Sem conta') },
      { campo: 'situacao', nome: 'Situação', formato: (l) => esc(nomeDe(SITUACOES_EMAIL, l.situacao)) }, { campo: 'quando', nome: 'Data e hora', data: true, formato: (l) => esc(fDataHora(l.quando)) }],
    aoContar: (r) => { corpo.querySelector('[data-dia]').innerHTML = `Em 24 horas: ${fNum(r.pedidos_24h)} de ${fNum(r.limite_24h)} <span class="palavra">e-mails</span> do limite.${r.ligado ? '' : ' O envio está desligado.'}`; },
  }));
  return abrirJanela({ titulo: 'E-mails enviados', conteudo: corpo, origem });
}
