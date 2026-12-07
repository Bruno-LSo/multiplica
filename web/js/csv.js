/* web/js/csv.js
   Planilha em CSV para o Excel brasileiro: separador ";", UTF-8 com BOM, decimal com vírgula.
   Identificador (celular, CPF, CEP, código de município) vai como texto: ="00123", para o Excel não tirar zero nem
   virar número. Texto que começa com = + - @ ganha um apóstrofo na frente, para não virar fórmula.
   colunas: [{ campo, nome, tipo? }] com tipo 'id', 'reais', 'numero', 'data' ou texto. Só as colunas pedidas saem. */
const BOM = '﻿';
const aspas = (s) => (/[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function celula(valor, tipo = '') {
  if (valor === null || valor === undefined || valor === '') return '';
  if (tipo === 'id') return `="${String(valor).replace(/[^0-9A-Za-z+\-./]/g, '')}"`;
  if (tipo === 'reais') return Number(valor).toFixed(2).replace('.', ',');
  if (tipo === 'numero') return String(valor).replace('.', ',');
  if (tipo === 'data') return String(valor).slice(0, 10).split('-').reverse().join('/');
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  let s = typeof valor === 'object' ? JSON.stringify(valor) : String(valor);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return aspas(s);
}

export function montarCsv(colunas, linhas) {
  const cab = colunas.map((c) => aspas(c.nome)).join(';');
  const corpo = linhas.map((l) => colunas.map((c) => celula(typeof c.valor === 'function' ? c.valor(l) : l[c.campo], c.tipo)).join(';'));
  return BOM + [cab, ...corpo].join('\r\n') + '\r\n';
}

// baixa o texto como arquivo, sem servidor
export function baixar(nomeArquivo, texto) {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nomeArquivo });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
