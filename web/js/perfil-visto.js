/* web/js/perfil-visto.js
   O nome do perfil que cada acesso vê na Equipe, nos Convites, nos Acessos e nas planilhas. O banco não manda o nome do
   perfil que tem uma permissão que o acesso não pode ver. Para a troca não apontar qual é, todo perfil criado que o acesso
   não pode dar sai com o mesmo texto. Os fixos aparecem sempre. */
import dados from './dados.js';
import { compararNomes } from './formato.js';

export const PERFIL_CRIADO = 'Perfil criado pela equipe';
const FIXOS = ['Acesso total', 'Liderança', 'Organização (só números)'];

// aVista: nomes que podem aparecer além dos fixos
export const esconderPerfis = (linhas, aVista = []) => linhas.map((l) => (!l.perfil || FIXOS.includes(l.perfil) || aVista.includes(l.perfil) ? l : { ...l, perfil: PERFIL_CRIADO }));

// quem vê todos os perfis recebe as linhas como vieram. perfis: a lista já lida, se a tela a tem
export async function comPerfilVisto(ctx, linhas, perfis = null) {
  if (ctx.pode.todosOsPerfis) return linhas;
  const lista = perfis || (ctx.pode.verEquipe && linhas.some((l) => l.perfil) ? await dados.perfil_listar(ctx.acesso) : []);
  return esconderPerfis(linhas, lista.filter(ctx.pode.cabe).map((p) => p.nome));
}
// as opções do filtro Perfil: os textos que aparecem na lista
export const opcoesDePerfil = (linhas) => [...new Set(linhas.map((l) => l.perfil))].sort(compararNomes).map((n) => [n, n]);
