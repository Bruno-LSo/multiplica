/* web/js/csv.js
   Planilha em CSV para o Excel brasileiro: separador ";", UTF-8 com BOM, decimal com vírgula.
   Identificador (celular, CPF, CEP, código de município) vai como texto: ="00123", para o Excel não tirar zero nem
   virar número. Texto que começa com = + - @ ganha um apóstrofo na frente, para não virar fórmula.
   colunas: [{ campo, nome, tipo? }] com tipo 'id', 'reais', 'numero', 'data' ou texto. Só as colunas pedidas saem. */
import { fReaisPlanilha, fData } from './formato.js';
const BOM = '﻿';
const aspas = (s) => (/[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function celula(valor, tipo = '') {
  if (valor === null || valor === undefined || valor === '') return '';
  if (tipo === 'id') return `="${String(valor).replace(/[^0-9A-Za-z+\-./]/g, '')}"`;
  if (tipo === 'reais') return fReaisPlanilha(Number(valor));
  if (tipo === 'numero') return String(valor).replace('.', ',');
  if (tipo === 'data') return fData(valor);
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  // o espaço que não quebra é da tela; na planilha ele atrapalharia a busca
  let s = (typeof valor === 'object' ? JSON.stringify(valor) : String(valor)).replace(/\u00a0/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return aspas(s);
}

export const cabecalhoCsv = (colunas) => `${BOM}${colunas.map((c) => aspas(c.nome)).join(';')}\r\n`;
export const linhasCsv = (colunas, linhas) => linhas.map((l) => `${colunas.map((c) => celula(typeof c.valor === 'function' ? c.valor(l) : l[c.campo], c.tipo)).join(';')}\r\n`).join('');

// baixa os pedaços (texto ou Blob) como 1 arquivo, sem servidor
export function baixar(nomeArquivo, partes) {
  const url = URL.createObjectURL(new Blob(partes, { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nomeArquivo });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
