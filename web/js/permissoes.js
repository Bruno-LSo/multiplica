/* web/js/permissoes.js
   O que o acesso pode fazer, num lugar só. Entra a linha de meus_acessos (dado_pessoal, editar, perfil_tipo e destinos);
   sai o que a tela mostra. As regras são as do banco (banco/LEIA-ME.md, 8.9 e 8.10): pode_area, exigir e perfil_cabe.
   O banco confere tudo de novo. meus_acessos não diz se o perfil é preso à própria rede ou a uma região: nesse caso, a
   recusa do banco aparece na tela.
   Sem dependência de tela: os testes do Node importam este arquivo. */
export function permissoesDe({ perfil_tipo = null, dado_pessoal = false, editar = false, destinos = [] } = {}) {
  const total = perfil_tipo === 'acesso_total', lider = perfil_tipo === 'lideranca';
  // área da equipe: o Acesso total e o perfil criado que tem o destino
  const area = (...nomes) => total || (perfil_tipo === 'personalizado' && nomes.some((n) => destinos.includes(n)));
  const gravar = (...nomes) => editar && area(...nomes);
  return {
    verDados: dado_pessoal, editar, total,
    // só o Acesso total: papel, quem indicou, regiões, entrar numa organização e criar candidatura
    tudo: total && editar,
    contato: editar || lider,
    pedidos: area('pessoas'), atender: gravar('pessoas'),
    // convite de qualquer dono. Sem isto, quem tem pessoa ligada cria só o convite em nome próprio
    convites: gravar('convites'), criarConvite: gravar('convites') || lider, convitesDeEquipe: gravar('convites') && gravar('equipe'),
    equipe: gravar('equipe', 'acessos'), ajustes: gravar('ajustes'), marca: gravar('marca'),
    abrirCandidatura: total || perfil_tipo === 'personalizado',
    // o teto do perfil: quem não é Acesso total só dá, cria ou muda perfil com o mesmo ou menos
    cabe: (p) => total || !(p.tipo === 'acesso_total' || (p.ver_dados_pessoais && !dado_pessoal) || (p.editar && !editar) || (p.financeiro && !destinos.includes('gastos'))
      || (p.destinos || []).some((d) => !destinos.includes(d) && !(d === 'minha_rede' && destinos.includes('pessoas')))),
  };
}
