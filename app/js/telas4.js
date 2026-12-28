/* telas4.js: Entrar, Equipe e acessos (administrador da campanha) e Acessos das campanhas (partido). */
'use strict';
(() => {
const { $, fN, fDH, esc, T } = CIC;

const senhaProvisoria = () => { const c = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let o = ''; for (let i = 0; i < 8; i++) o += c[Math.floor(Math.random() * c.length)]; return o.slice(0, 4) + '-' + o.slice(4); };
const auditCamp = (camp, acao, alvo, detalhe) => {
  const s = CIC.s;
  s.auditoria.unshift({ quando: Date.now(), quem: CIC.usuarioAtual(), perfil: CIC.PERFIS[s.perfil]?.nome || '-', camp, campNome: (s.store[camp] || CIC.CAMPANHAS_BASE[camp]).nome, uf: '', acao, alvo: alvo ?? '', detalhe: detalhe ?? '' });
  CIC.gravar();
};
const mostrarCredencial = (u, senha, quem) => CIC.dialogo(`<p class="rotulo">Acesso criado</p><h2>Entregue estes dados a ${esc(u.nome)}</h2>
  <dl class="dados credencial"><div><dt>Login</dt><dd><code>${esc(u.login)}</code></dd></div><div><dt>Senha provisória</dt><dd><code>${esc(senha)}</code></dd></div></dl>
  <p>${esc(quem)} No primeiro acesso, a pessoa cria a própria senha e liga o código pelo celular.</p>
  <div class="acoes-dl"><button class="bt" data-copiar="${esc(`Login: ${u.login}\nSenha provisória: ${senha}`)}">Copiar os dados</button><button class="bt sec" data-fechar>Fechar</button></div>`);

/* ---------- ENTRAR ---------- */
T.entrar = (main) => {
  const s = CIC.s;
  const camps = Object.keys(CIC.CAMPANHAS_BASE).map((k) => { if (!s.store[k]) s.store[k] = CIC.novaCamp(k); return [k, s.store[k]]; });
  const [k1, c1] = camps[0];
  const VE = { admin: 'Tudo da campanha: rede inteira, mapa, gastos e equipe.', lideranca: 'Só a própria rede: quem entrou pelo seu link e quem essas pessoas chamaram.' };
  // o convite de exemplo é o link da 1ª liderança da campanha de exemplo
  if (CIC.s.camp !== k1 || !CIC.idx) CIC.ativar(k1);
  const lid1 = c1.equipe.find((u) => u.perfil === 'lideranca');
  const apoiador = lid1 ? CIC.todas().find((p) => p.id === lid1.pessoas?.[c1.ufs[0]]) : null;
  const linha = (k, id, nome, perfil, ve, login) => `<button type="button" class="perfil-teste" data-camp="${k}" data-id="${id}" data-login="${esc(login)}"><span class="pt-perfil">${esc(perfil)}</span><span class="pt-nome">${esc(nome)}</span><span class="pt-ve">${esc(ve)}</span></button>`;
  main.innerHTML = `<div class="login">
    <section class="login-form" aria-labelledby="t-entrar">
      <div class="marca-cad">${CIC.SIMBOLO}<b>MultipliqueAi</b></div>
      <button type="button" class="aviso-demo" id="e-ver-perfis">Versão de exemplo: escolha um perfil para testar</button>
      <h1 id="t-entrar">Entrar</h1>
      <p class="login-sub">Use o login e a senha que você recebeu da sua campanha.</p>
      <form class="form" id="f-entrar" novalidate>
        <label>Login<input name="login" id="e-login" autocomplete="username" placeholder="nome@campanha"></label>
        <label>Senha<input name="senha" id="e-senha" type="password" autocomplete="current-password"></label>
        <p class="erro" id="e-erro" role="alert"></p>
        <button class="bt grande" id="e-ok">Entrar</button>
        <button type="button" class="link-simples" id="e-esqueci">Esqueci minha senha</button>
      </form>
    </section>
    <aside class="login-perfis" aria-labelledby="t-perfis">
      <p class="selo-demo">Versão de exemplo</p>
      <h2 id="t-perfis">Perfis para testar</h2>
      <p class="login-sub">Escolha um perfil. O login e a senha entram no formulário. Depois, toque em Entrar. A ordem vai do partido até o apoiador.</p>
      <p class="pt-grupo">1. Partido</p>
      <div class="pt-lista">${linha('partido', 'partido', 'Secretaria do partido', 'Partido', 'Compara os números de todas as campanhas. Cria o 1º acesso de cada uma.', 'secretaria@partido.exemplo')}</div>
      <p class="pt-grupo">2. ${esc(c1.nome)} · ${esc(CIC.CARGOS[c1.cargo].nome)}</p>
      <div class="pt-lista">${c1.equipe.slice().sort((a, b) => (a.perfil === 'admin' ? 0 : 1) - (b.perfil === 'admin' ? 0 : 1)).map((u) => linha(k1, u.id, u.nome, c1.perfis[u.perfil]?.nome || u.perfil, VE[u.perfil] || '', u.login)).join('')}</div>
      <p class="pt-grupo">3. Apoiador (sem login)</p>
      <div class="pt-lista">${apoiador ? `<a class="perfil-teste" href="#/cadastro?ref=${apoiador.cod}"><span class="pt-perfil">Apoiador</span><span class="pt-nome">Abrir o convite de ${esc(apoiador.nome)}</span><span class="pt-ve">A página que abre quando alguém toca no link. Quem se cadastra entra na rede de ${esc(apoiador.nome.split(' ')[0])}.</span></a>` : ''}</div>
      <details class="pt-outras"><summary class="pt-grupo">Outras campanhas (cada uma vê só a própria)</summary>
      <div class="pt-lista curta">${camps.slice(1).flatMap(([k, c]) => c.equipe.length ? c.equipe.map((u) => linha(k, u.id, u.nome, `${c.nome} · ${c.perfis[u.perfil]?.nome || u.perfil}`, '', u.login)) : [`<p class="pt-vazio">${esc(c.nome)}: sem acesso ainda. Entre como Partido para criar.</p>`]).join('')}</div></details>
    </aside>
  </div>`;
  let escolhido = null;
  main.querySelector('.login-perfis').addEventListener('click', (e) => {
    const b = e.target.closest('.perfil-teste'); if (!b || b.tagName === 'A') return;
    escolhido = { camp: b.dataset.camp, id: b.dataset.id };
    main.querySelectorAll('.perfil-teste').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    $('#e-login').value = b.dataset.login; $('#e-senha').value = 'exemplo123'; $('#e-erro').textContent = '';
    $('#e-ok').focus();
  });
  $('#e-ver-perfis').addEventListener('click', () => main.querySelector('.login-perfis').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  $('#e-esqueci').addEventListener('click', () => CIC.aviso('Na versão real, a pessoa recebe no e-mail um link para criar uma senha nova.'));
  $('#f-entrar').addEventListener('submit', (e) => {
    e.preventDefault();
    const login = $('#e-login').value.trim().toLowerCase(); const senha = $('#e-senha').value;
    if (!login || !senha) { $('#e-erro').textContent = 'Preencha o login e a senha.'; return; }
    if (login === 'secretaria@partido.exemplo') { CIC.entrar('partido', 'partido'); return; }
    const achou = camps.map(([k, c]) => [k, c.equipe.find((u) => u.login === login)]).find((x) => x[1]);
    if (achou) CIC.entrar(achou[0], achou[1].id); else $('#e-erro').textContent = 'Login não encontrado. Confira o que você digitou ou escolha um perfil ao lado.';
  });
};

/* ---------- EQUIPE E ACESSOS (administrador da campanha) ---------- */
T.equipe = (main) => {
  const s = CIC.s; const c = CIC.campAtual();
  const podeMudar = CIC.PERFIS[s.perfil].rotas.includes('equipe');
  const regioes = s.grupos.filter((g) => g.nivel === 0).sort((a, b) => a.nome.localeCompare(b.nome));
  const admins = () => c.equipe.filter((u) => u.perfil === 'admin');
  if (!c.perfis[T._perfilSel]) T._perfilSel = 'lideranca' in c.perfis ? 'lideranca' : Object.keys(c.perfis)[0];
  const sel = T._perfilSel;
  const salvar = (acao, alvo, detalhe) => { CIC.aplicarPerfis(); if (CIC.ligarEquipe()) CIC.indexar(); CIC.audit(acao, alvo, detalhe); CIC.gravar(); T.equipe(main); CIC.montarTopo(); };
  const opcoesPerfil = (sel) => Object.entries(c.perfis).map(([k, p]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(p.nome)}</option>`).join('');
  const opcoesRegiao = (sel) => regioes.map((g) => `<option value="${g.id}" ${g.id === sel ? 'selected' : ''}>${esc(g.nome)}</option>`).join('');
  main.innerHTML = `${CIC.cabecalho('Equipe e acessos', 'Quem entra na campanha e o que vê', 'Dê acesso a uma pessoa e escolha o perfil dela. O perfil decide as telas que ela abre. Só esta campanha aparece aqui: o partido e as outras campanhas não veem a sua equipe.',
    '<div class="cab-acoes"><button class="bt" id="novo-usu">Dar acesso a uma pessoa</button></div>')}
  <section class="cartao"><header><h2>Pessoas com acesso</h2><p>${fN.format(c.equipe.length)} pessoas. ${fN.format(admins().length)} administradores.</p></header>
    <div class="tab-rolagem"><table class="tab"><thead><tr><th>Pessoa</th><th>Perfil</th><th>O que alcança</th><th>Criado por</th><th></th></tr></thead><tbody>
    ${c.equipe.map((u) => `<tr data-u="${u.id}"><td><b>${esc(u.nome)}</b><small>${esc(u.login)}${u.id === s.usuario.id ? ' · você' : ''}</small></td>
      <td><select class="u-perfil" aria-label="Perfil de ${esc(u.nome)}">${opcoesPerfil(u.perfil)}</select></td>
      <td>${c.perfis[u.perfil]?.travaEscopo ? `<select class="u-regiao" aria-label="Região de ${esc(u.nome)}"><option value="">Escolha a região</option>${opcoesRegiao(u.regiao)}</select>` : `<span class="pend">${c.perfis[u.perfil]?.soPropriaRede ? 'só a própria rede' : 'toda a campanha'}</span>`}</td>
      <td>${esc(u.criadoPor || '-')}</td><td class="n">${u.id === s.usuario.id ? '' : '<button class="bt sec peq u-tirar">Tirar acesso</button>'}</td></tr>`).join('')}</tbody></table></div></section>
  <section class="cartao mt"><header><h2>Perfis e o que cada um vê</h2><p>Escolha um perfil e marque as telas dele. A mudança vale na hora para todas as pessoas do perfil. O perfil Acesso total vê tudo e não muda.</p></header>
    <div class="perfil-chips" role="tablist">${Object.entries(c.perfis).map(([k, p]) => { const n = c.equipe.filter((u) => u.perfil === k).length; return `<button role="tab" class="chip" data-sel="${k}" aria-selected="${k === sel}">${esc(p.nome)} <small>${fN.format(n)}</small></button>`; }).join('')}<button class="chip novo" id="novo-perfil">+ Criar perfil</button></div>
    ${(() => { const p = c.perfis[sel]; const n = c.equipe.filter((u) => u.perfil === sel).length; return `<article class="perfil-editor" data-p="${sel}"><p class="ajuda">${esc(p.desc || '')}</p>
      <div class="perfil-campos"><fieldset><legend>Telas que abre</legend><div class="marcas-grade">${CIC.AREAS.map(([a, nome]) => `<label class="marca"><input type="checkbox" data-area="${a}" ${p.rotas.includes(a) ? 'checked' : ''} ${p.fixo || a === 'painel' ? 'disabled' : ''}> ${esc(nome)}</label>`).join('')}</div></fieldset>
      <fieldset><legend>Regras</legend>${CIC.OPCOES_PERFIL.map(([o, nome, dica]) => `<label class="marca" title="${esc(dica)}"><input type="checkbox" data-op="${o}" ${p[o] ? 'checked' : ''} ${p.fixo ? 'disabled' : ''}> ${esc(nome)}</label>`).join('')}
      ${p.fixo ? '' : `<button class="bt sec peq p-apagar" ${n ? 'disabled title="Mude o perfil das pessoas antes"' : ''}>Apagar este perfil</button>`}</fieldset></div></article>`; })()}</section>`;
  main.querySelectorAll('[data-sel]').forEach((b) => b.addEventListener('click', () => { T._perfilSel = b.dataset.sel; T.equipe(main); main.querySelector(`[data-sel="${b.dataset.sel}"]`)?.focus(); }));
  if (!podeMudar) return;
  main.querySelectorAll('.u-perfil').forEach((sel) => sel.addEventListener('change', () => {
    const u = c.equipe.find((x) => x.id === sel.closest('tr').dataset.u);
    if (u.perfil === 'admin' && admins().length === 1) { sel.value = 'admin'; CIC.aviso('A campanha precisa de 1 administrador pelo menos. Crie outro antes de mudar este.'); return; }
    if (u.id === s.usuario.id && u.perfil === 'admin') { sel.value = 'admin'; CIC.aviso('Você não pode tirar o próprio perfil de administrador. Peça a outro administrador.'); return; }
    const antes = c.perfis[u.perfil].nome; u.perfil = sel.value; salvar('Mudou o perfil de um usuário', u.nome, `${antes} para ${c.perfis[u.perfil].nome}`);
  }));
  main.querySelectorAll('.u-regiao').forEach((sel) => sel.addEventListener('change', () => {
    const u = c.equipe.find((x) => x.id === sel.closest('tr').dataset.u); u.regiao = sel.value || null; salvar('Mudou a região de um usuário', u.nome, CIC.grupo(u.regiao)?.nome || '');
  }));
  main.querySelectorAll('.u-tirar').forEach((b) => b.addEventListener('click', () => {
    const u = c.equipe.find((x) => x.id === b.closest('tr').dataset.u);
    if (u.perfil === 'admin' && admins().length === 1) { CIC.aviso('A campanha precisa de 1 administrador pelo menos.'); return; }
    CIC.dialogo(`<p class="rotulo">Confirmar</p><h2>Tirar o acesso de ${esc(u.nome)}?</h2><p>A pessoa sai do sistema na hora e não entra mais. O histórico do que ela fez continua guardado.</p><div class="acoes-dl"><button class="bt perigo-cheio" id="dl-ok">Tirar o acesso</button><button class="bt sec" data-fechar>Cancelar</button></div>`,
      (el, fechar) => el.querySelector('#dl-ok').addEventListener('click', () => { fechar(); c.equipe = c.equipe.filter((x) => x !== u); salvar('Tirou o acesso de um usuário', u.nome, u.login); }));
  }));
  main.querySelectorAll('.perfil-editor input').forEach((i) => i.addEventListener('change', () => {
    const k = i.closest('.perfil-editor').dataset.p; const p = c.perfis[k];
    if (i.dataset.area) { p.rotas = i.checked ? [...new Set([...p.rotas, i.dataset.area])] : p.rotas.filter((x) => x !== i.dataset.area); salvar(i.checked ? 'Deu acesso a uma tela' : 'Tirou acesso a uma tela', p.nome, CIC.AREAS.find((a) => a[0] === i.dataset.area)[1]); }
    else { p[i.dataset.op] = i.checked; salvar('Mudou uma regra do perfil', p.nome, `${CIC.OPCOES_PERFIL.find((o) => o[0] === i.dataset.op)[1]}: ${i.checked ? 'sim' : 'não'}`); }
  }));
  main.querySelectorAll('.p-apagar').forEach((b) => b.addEventListener('click', () => { const k = b.closest('.perfil-editor').dataset.p; const nome = c.perfis[k].nome; delete c.perfis[k]; T._perfilSel = null; salvar('Apagou um perfil', nome); }));
  $('#novo-perfil').addEventListener('click', () => CIC.dialogo(`<p class="rotulo">Criar perfil</p><h2>Novo perfil</h2>
    <form class="form" id="np"><label>Nome do perfil<input name="nome" required placeholder="Por exemplo: Jurídico"></label>
    <label>Começar igual a<select name="base">${opcoesPerfil('lideranca')}</select></label><p class="ajuda">Depois, marque e desmarque as telas no cartão do perfil.</p>
    <div class="acoes-dl"><button class="bt">Criar</button><button type="button" class="bt sec" data-fechar>Cancelar</button></div></form>`,
    (el, fechar) => el.querySelector('#np').addEventListener('submit', (e) => {
      e.preventDefault(); const fd = new FormData(e.target); const nome = String(fd.get('nome')).trim(); if (!nome) return;
      const base = c.perfis[fd.get('base')]; const k = 'p' + Date.now().toString(36);
      c.perfis[k] = { ...JSON.parse(JSON.stringify(base)), nome, desc: `Criado pela campanha a partir de ${base.nome}.`, fixo: false }; T._perfilSel = k;
      fechar(); salvar('Criou um perfil', nome, `a partir de ${base.nome}`);
    })));
  $('#novo-usu').addEventListener('click', () => CIC.dialogo(`<p class="rotulo">Dar acesso</p><h2>Nova pessoa na equipe</h2>
    <form class="form" id="nu"><label>Nome<input name="nome" required autocomplete="off"></label>
    <label>Perfil<select name="perfil">${opcoesPerfil('lideranca')}</select></label>
    <label id="nu-reg" hidden>Região<select name="regiao">${opcoesRegiao()}</select></label>
    <p class="erro" id="nu-erro" role="alert"></p>
    <div class="acoes-dl"><button class="bt">Criar acesso</button><button type="button" class="bt sec" data-fechar>Cancelar</button></div></form>`,
    (el, fechar) => {
      const f = el.querySelector('#nu'); const reg = () => { el.querySelector('#nu-reg').hidden = !c.perfis[f.perfil.value].travaEscopo; }; reg();
      f.perfil.addEventListener('change', reg);
      f.addEventListener('submit', (e) => {
        e.preventDefault(); const nome = f.nome.value.trim().replace(/\s+/g, ' ');
        if (nome.split(' ').length < 2) { el.querySelector('#nu-erro').textContent = 'Digite nome e sobrenome.'; return; }
        let login = CIC.loginDe(nome, s.camp); let i = 2; while (c.equipe.some((u) => u.login === login)) login = login.replace(/(\d*)@/, `${i++}@`);
        const u = { id: s.camp + 'u' + Date.now().toString(36), nome, perfil: f.perfil.value, login, criadoPor: CIC.usuarioAtual(), regiao: c.perfis[f.perfil.value].travaEscopo ? f.regiao.value : null };
        c.equipe.push(u); fechar(); salvar('Deu acesso a uma pessoa', nome, `${c.perfis[u.perfil].nome} · ${login}`);
        setTimeout(() => mostrarCredencial(u, senhaProvisoria(), 'Entregue por um canal seguro, nunca em grupo.'), 200);
      });
    }));
};

/* ---------- ACESSOS DAS CAMPANHAS (partido) ---------- */
T.acessos = (main) => {
  const s = CIC.s;
  const camps = Object.keys(CIC.CAMPANHAS_BASE).map((k) => { if (!s.store[k]) s.store[k] = CIC.novaCamp(k); return [k, s.store[k]]; });
  main.innerHTML = `${CIC.cabecalho('Acessos das campanhas', 'O primeiro administrador de cada campanha', 'O partido cria só o primeiro administrador. Depois, cada campanha cuida da própria equipe. O partido não vê, não cria e não muda os outros usuários da campanha.')}
  <section class="cartao"><div class="tab-rolagem"><table class="tab"><thead><tr><th>Campanha</th><th>Estados</th><th>Primeiro administrador</th><th>Situação</th><th></th></tr></thead><tbody>
  ${camps.map(([k, c]) => { const a = c.equipe.find((u) => u.criadoPor === 'Partido') || c.equipe.find((u) => u.perfil === 'admin');
    return `<tr><td><b>${esc(c.nome)}</b><small>${esc(CIC.CARGOS[c.cargo].nome)}</small></td><td>${c.ufs.map(esc).join(', ')}</td>
    <td>${a ? `<b>${esc(a.nome)}</b><small>${esc(a.login)}</small>` : '<span class="pend">ainda não criado</span>'}</td>
    <td>${a ? 'A campanha cuida da equipe' : '<span class="ruim">Sem acesso</span>'}</td>
    <td class="n">${a ? '' : `<button class="bt peq" data-criar="${k}">Criar o primeiro administrador</button>`}</td></tr>`; }).join('')}</tbody></table></div>
  <p class="ajuda">Esqueceu a senha? O próprio administrador pede uma nova pelo e-mail. O partido não troca senha de ninguém.</p></section>`;
  main.querySelectorAll('[data-criar]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.criar; const c = s.store[k];
    CIC.dialogo(`<p class="rotulo">${esc(c.nome)}</p><h2>Criar o primeiro administrador</h2><p>Em geral, o próprio candidato ou o coordenador geral. Ele cria o resto da equipe.</p>
      <form class="form" id="pa"><label>Nome<input name="nome" required autocomplete="off"></label><p class="erro" id="pa-erro" role="alert"></p>
      <div class="acoes-dl"><button class="bt">Criar</button><button type="button" class="bt sec" data-fechar>Cancelar</button></div></form>`,
      (el, fechar) => el.querySelector('#pa').addEventListener('submit', (e) => {
        e.preventDefault(); const nome = e.target.nome.value.trim().replace(/\s+/g, ' ');
        if (nome.split(' ').length < 2) { el.querySelector('#pa-erro').textContent = 'Digite nome e sobrenome.'; return; }
        const u = { id: k + 'u' + Date.now().toString(36), nome, perfil: 'admin', login: CIC.loginDe(nome, k), criadoPor: 'Partido' };
        c.equipe.push(u); auditCamp(k, 'Partido criou o primeiro administrador', nome, u.login); fechar(); T.acessos(main);
        setTimeout(() => mostrarCredencial(u, senhaProvisoria(), 'Entregue ao administrador por um canal seguro.'), 200);
      }));
  }));
};
})();
