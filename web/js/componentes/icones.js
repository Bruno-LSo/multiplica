/* web/js/componentes/icones.js
   Ícones de traço feitos à mão, 1 por destino do menu, mais os da casca (busca, tema, conta, trocar, sair) e o do ramo da árvore. Grade de 24, traço de 1,75, ponta e canto redondos,
   cor do texto (currentColor). Sempre com aria-hidden: o nome do destino vem escrito ao lado. */

const TRACOS = {
  hoje: '<path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
  rede: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.5" cy="9" r="2.5"/><path d="M15.5 14.2c2.6-.4 4.6 1.2 5 4.3"/>',
  gestao: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  mapa: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.4"/>',
  convites: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  candidaturas: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  planilhas: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 10h16M4 15h16M10 4v16"/>',
  equipe: '<circle cx="10" cy="8" r="3.2"/><path d="M4 19c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><path d="M18 7v6M15 10h6"/>',
  metas: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>',
  aliados: '<path d="M8.5 12.5 11 15a1.8 1.8 0 0 0 2.6-2.5"/><path d="M3 8.5 7 6l5 1.5L17 6l4 2.5v6l-3 1.5-4.5 3.5L6 15l-3-1Z"/>',
  gastos: '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 10h17"/><circle cx="16" cy="14.5" r="1.3"/>',
  simular: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  historico: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  ajustes: '<path d="M5 7h9M18 7h1M5 17h3M12 17h7"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  acessos: '<circle cx="8" cy="14" r="3.5"/><path d="M10.5 11.5 19 3M15.5 6.5l2.5 2.5M13.5 8.5l2 2"/>',
  marca: '<path d="M5 21V4"/><path d="M5 5h11l-2 3.5 2 3.5H5"/>',
  tema: '<circle cx="12" cy="12" r="7.5"/><path d="M12 4.5v15a7.5 7.5 0 0 0 0-15Z" fill="currentColor"/>',
  conta: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6"/>',
  trocar: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  ramo: '<path d="m9 6 6 6-6 6"/>',
  baixar: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19.5h14"/>',
  compartilhar: '<path d="M12 14V3.5M8 7l4-3.5L16 7"/><path d="M8 10.5H6v10h12v-10h-2"/>',
  incluir: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>',
  ligado: '<rect x="2.5" y="6.5" width="19" height="11" rx="5.5"/><circle cx="16" cy="12" r="3" fill="currentColor"/>',
  certo: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  sair: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 8l-4 4 4 4M6 12h9"/>',
};

export const temIcone = (nome) => nome in TRACOS;

export const icone = (nome) => `<svg class="icone" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${TRACOS[nome] || ''}</svg>`;
