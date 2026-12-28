/* web/js/componentes/previa.js
   Prévia do convite: o alto da tela, como quem abre o link vai ver. Serve a Ajustes (texto curto e campos)
   e à Marca da Frente (o que aparece da organização). Muda na hora, a cada tecla.
   a: { contexto, organizacao, candidatura } como apresentacao() do banco. */
import { esc, html } from '../util.js';
import { linhaCandidatura, textoOrganizacao } from '../apresentacao.js';

// os campos que o convite pede hoje, com o nome do banco (campanha_abrir.campos_opcionais)
export const NOMES_CAMPOS = { email: 'E-mail', cpf: 'CPF', nascimento: 'Declaração de 16 anos ou mais', segmento: 'Área de atuação', endereco: 'CEP', redes: 'Redes sociais' };

export function PreviaConvite() {
  const el = html('<aside class="previa-convite" aria-label="Prévia do convite"><p class="rotulo">Prévia do convite</p><div class="previa-corpo"></div></aside>');
  const corpo = el.querySelector('.previa-corpo');
  el.mostrar = ({ a = {}, texto = '', campos = [], quem = 'Paula' }) => {
    const c = a.candidatura || {};
    const org = textoOrganizacao(a);
    // no convite, a declaração de idade fica junto das autorizações; os outros campos, em "Mais sobre você"
    const idade = campos.includes('nascimento'), recolhidos = campos.filter((k) => k !== 'nascimento');
    corpo.innerHTML = `<p class="chamou">${esc(quem)} te chamou</p>
      <div class="candidatura"><span class="nome-c">${esc(c.nome_urna || c.nome || '')}</span><span class="cargo">${esc(linhaCandidatura(c))}</span></div>
      ${org ? `<p class="organizacao">${esc(org)}</p>` : ''}${texto ? `<p class="apoio">${esc(texto)}</p>` : ''}
      <p class="t-legenda">Pede nome, celular${idade ? ', cidade e a declaração de 16 anos ou mais' : ' e cidade'}${recolhidos.length ? `. Em "Mais sobre você": ${recolhidos.map((k) => `<span class="palavra">${esc(NOMES_CAMPOS[k] || k)}</span>`).join(', ')}` : ''}.</p>`;
  };
  return el;
}
