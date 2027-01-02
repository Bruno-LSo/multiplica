# web/testes/entrada_estados.py
# Cada estado da tela Entrar, aberto 1 vez e medido nos 9 tamanhos: o cartão no centro exato da janela, nada rola, nada sai da
# janela, nenhum texto abaixo de 11 px. navegador.py roda os casos.
import apoio

TAMANHOS = ((280, 480), (360, 640), (390, 844), (844, 390), (768, 1024), (1366, 768), (1920, 1080), (2560, 1440), (3840, 2160))

# o bloco é a soma de tudo o que tem desenho na etapa: a marca, o cartão e o que estiver fora dele
MEDIR = r"""() => {
  const m = document.querySelector('body > main'), b = (e) => e.getBoundingClientRect(), p = [], ruim = (t) => p.push(t), px = (x) => Math.round(x * 10) / 10;
  const visto = (e) => e.checkVisibility({ visibilityProperty: true }) && getComputedStyle(e).clipPath === 'none' && !e.closest('.so-leitor');
  const tudo = [...m.querySelectorAll('*')].filter((e) => visto(e) && !e.closest('svg *')), nome = (e) => `${e.tagName}.${e.getAttribute('class') || e.id}`;
  const pecas = tudo.filter((e) => e.matches('.marca, .cartao, .estado, .bt, .campo'));
  const lado = { e: Math.min(...pecas.map((e) => b(e).left)), t: Math.min(...pecas.map((e) => b(e).top)), d: innerWidth - Math.max(...pecas.map((e) => b(e).right)), f: innerHeight - Math.max(...pecas.map((e) => b(e).bottom)) };
  if (Math.abs(lado.e - lado.d) > 2) ruim(`margens esquerda ${px(lado.e)} e direita ${px(lado.d)}`);
  if (Math.abs(lado.t - lado.f) > 2) ruim(`margens de cima ${px(lado.t)} e de baixo ${px(lado.f)}`);
  // a marca, o título, o botão principal e os textos no mesmo eixo; e-mail, senha e botão com a mesma largura
  const eixo = (e) => { const r = document.createRange(); r.selectNodeContents(e); const q = e.matches('h1, p') && !e.querySelector('.so-leitor') ? r.getBoundingClientRect() : b(e); return Math.abs((q.left + q.right) / 2 - innerWidth / 2); };
  for (const e of tudo.filter((x) => x.matches('.marca, h1, .apoio, .nota, .bt.cheio, .entrar-pe') && getComputedStyle(x).position !== 'absolute')) if (eixo(e) > 2) ruim(`fora do eixo em ${px(eixo(e))} px: ${nome(e)}`);
  const caixas = tudo.filter((e) => e.matches('.campo input, .senha-linha') && !e.closest('.senha-linha input') && !e.matches('.senha-linha input')).map(b), linhas = new Set(caixas.map((r) => Math.round(r.top)));
  const alturas = caixas.map((r) => r.height);
  if (Math.max(...alturas, 0) - Math.min(...alturas) > 1) ruim(`alturas diferentes: ${alturas.map(px)}`);
  if (innerHeight <= 560 && innerWidth >= 560 && linhas.size > 1) ruim('campos em linhas diferentes');
  const ok = tudo.find((e) => e.matches('[type=submit]')), larguras = [...caixas.map((r) => r.width), ...(ok && linhas.size === caixas.length ? [b(ok).width] : [])];
  if (larguras.length && Math.max(...larguras) - Math.min(...larguras) > 1) ruim(`larguras diferentes: ${larguras.map(px)}`);
  if (caixas.length && Math.abs((Math.min(...caixas.map((r) => r.left)) + Math.max(...caixas.map((r) => r.right))) / 2 - innerWidth / 2) > 2) ruim('campos fora do eixo');
  for (const e of [document.documentElement, document.body, m]) if (e.scrollHeight > e.clientHeight || e.scrollWidth > e.clientWidth) ruim(`${e.tagName} rola ${e.scrollWidth - e.clientWidth} x ${e.scrollHeight - e.clientHeight}`);
  const fora = tudo.filter((e) => { const r = b(e); return r.width && (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5); });
  if (fora.length) ruim(`fora da janela: ${fora.slice(0, 3).map(nome)}`);
  const vaza = tudo.filter((e) => e.matches('.cartao, .bt, p, h1, label') && e.scrollWidth > e.clientWidth + 1);
  if (vaza.length) ruim(`texto passa da caixa: ${vaza.slice(0, 3).map(nome)}`);
  const letra = Math.min(...tudo.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize)));
  if (letra < 11) ruim(`letra de ${letra} px`);
  const pequenos = tudo.filter((e) => e.matches('button, label.caixa, .campo input') && !e.disabled && (b(e).height < 43.5 || b(e).width < 43.5));
  if (pequenos.length) ruim(`toque menor que 44 px: ${pequenos.slice(0, 3).map(nome)}`);
  return { ...lado, letra, largura: b(tudo.find((e) => e.matches('.cartao, .estado'))).width, problemas: p };
}"""


def medir(pg, largura, altura):
    pg.set_viewport_size({"width": largura, "height": altura})
    pg.evaluate("async ([w, h]) => { while (innerWidth !== w || innerHeight !== h) await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); }", [largura, altura])
    return pg.evaluate(MEDIR)


def erro(pg, seletor=".form-entrar .retorno.erro"):
    pg.wait_for_function("(s) => [...document.querySelectorAll(s)].some((e) => e.textContent.trim())", arg=seletor)


def tentar(pg, email, senha):
    pg.get_by_label("E-mail").fill(email); pg.locator("#senha").fill(senha); pg.locator("#entrar-ok").click()


def estados(b, tema, modo="exemplo"):
    """abre cada estado e devolve (nome, página). Com modo vazio, a tela como está no ar, sem os perfis de teste"""
    ctx = apoio.novo_contexto(b, 390, 844, tema, modo=modo)
    apoio.preparar(ctx)
    pg = ctx.new_page()
    url = apoio.BASE + "app/entrar.html"

    def abrir(fim=""):
        pg.goto(url + fim); pg.locator("[type=submit]").wait_for(); pg.evaluate("document.fonts.ready")
    abrir()
    yield "entrar", pg
    # o navegador avisa que dá para instalar: o botão aparece
    pg.evaluate("dispatchEvent(new Event('beforeinstallprompt', { cancelable: true }))")
    yield "entrar, com Instalar", pg
    if modo != "exemplo":
        pg.goto(apoio.BASE + "app/sem-conexao.html"); pg.locator("#tentar").wait_for()
        yield "sem conexão", pg
        pg.evaluate("document.querySelector('#retorno').textContent = 'Ainda sem internet. Confira o Wi-Fi ou os dados do celular e tente de novo.'")
        yield "sem conexão, depois de tentar", pg
        ctx.close()
        return
    abrir("?sessao=terminou")
    yield "sessão terminada", pg
    if pg.locator("[data-perfis]").count():
        pg.locator("[data-perfis]").click()
        yield "perfis para testar", pg
    abrir()
    pg.get_by_label("E-mail").fill("sem-arroba"); pg.locator("#entrar-ok").click(); erro(pg)
    yield "e-mail fora do formato", pg
    tentar(pg, "total@exemplo.com.br", "errada"); erro(pg, ".form-entrar [role=alert]")
    yield "senha errada", pg
    for _ in range(6):
        if pg.locator("[data-espera]").is_visible():
            break
        pg.locator("#senha").fill("errada"); pg.locator("#entrar-ok").click()
        pg.wait_for_function("!document.querySelector('#entrar-ok .carrega')"); pg.wait_for_timeout(50)
    pg.locator("[data-espera]").wait_for()
    yield "bloqueio, com a espera", pg
    apoio.falhar(pg, entrar="rede")
    abrir(); tentar(pg, "total@exemplo.com.br", "exemplo-2026"); erro(pg, ".form-entrar [role=alert]")
    yield "sem resposta do servidor", pg
    apoio.falhar(pg)
    # a mensagem mais longa da tela
    pg.evaluate("document.querySelector('.form-entrar [role=alert]').textContent = 'Este login ainda não tem acesso a nenhuma candidatura nem organização. Peça o acesso a quem administra a sua equipe.'")
    yield "login sem acesso", pg
    abrir(); pg.get_by_role("button", name="Esqueci a senha").click(); pg.locator("[data-senha-codigo]").wait_for()
    yield "esqueci a senha, e-mail", pg
    pg.get_by_label("E-mail").fill("lideranca@exemplo.com.br")
    apoio.falhar(pg, senha_codigo_pedir="email_nao_configurado"); pg.locator("[type=submit]").click(); erro(pg, "[role=alert]")
    yield "esqueci a senha, e-mail com erro", pg
    apoio.falhar(pg); pg.locator("[type=submit]").click(); pg.get_by_label("Código de 6 números").wait_for()
    yield "código e senha nova", pg
    pg.locator("[type=submit]").click(); pg.locator("#senha-nova").fill("curta"); erro(pg)
    yield "código e senha nova, com erro nos 2 campos", pg
    pg.get_by_label("Código de 6 números").fill("123456"); pg.locator("#senha-nova").fill("senha-nova-77"); pg.locator("[type=submit]").click(); erro(pg, "[role=alert]")
    yield "código errado", pg
    abrir(); tentar(pg, "novo@exemplo.com.br", "exemplo-2026"); pg.locator("#senha-repetir").wait_for()
    yield "trocar a senha inicial", pg
    pg.locator("#senha-nova").fill("curta"); pg.locator("[type=submit]").click(); erro(pg, "[role=alert]")
    yield "trocar a senha inicial, com erro", pg
    abrir("?trocar=1"); pg.locator("#senha-atual").wait_for()
    yield "trocar a senha, com a senha atual", pg
    pg.locator("#senha-atual").fill("x"); pg.locator("#senha-nova").fill("curta"); pg.locator("[type=submit]").click(); erro(pg, "[role=alert]")
    yield "trocar a senha, com a senha atual e erro", pg
    pg.evaluate("sessionStorage.clear(); localStorage.removeItem('multiplica.sessao')")
    abrir(); tentar(pg, "total@exemplo.com.br", "exemplo-2026"); pg.locator("dialog[open]").wait_for(); pg.keyboard.press("Escape")
    pg.wait_for_function("!document.querySelector('dialog[open]')")
    yield "escolher o acesso", pg
    ctx.close()


# convite: o conjunto inteiro (marca, cartões e textos) no centro, sem rolar
BLOCO = r"""() => { const m = document.querySelector('body > main'), r = [...m.children].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()), p = [];
  const t = Math.min(...r.map((x) => x.top)), f = innerHeight - Math.max(...r.map((x) => x.bottom)), e = Math.min(...r.map((x) => x.left)), d = innerWidth - Math.max(...r.map((x) => x.right));
  if (Math.abs(t - f) > 2 || Math.abs(e - d) > 2) p.push(`margens: esquerda ${e}, direita ${d}, cima ${t}, baixo ${f}`);
  if (m.scrollHeight > m.clientHeight || m.scrollWidth > m.clientWidth) p.push(`rola ${m.scrollWidth - m.clientWidth} x ${m.scrollHeight - m.clientHeight}`);
  const letra = Math.min(...[...m.querySelectorAll('*')].filter((x) => x.checkVisibility() && !x.closest('.so-leitor') && [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((x) => parseFloat(getComputedStyle(x).fontSize)));
  if (letra < 11) p.push(`letra de ${letra} px`);
  return { passos: !!m.querySelector('.em-passos'), problemas: p }; }"""


def convites(pg):
    """o convite como ele abre, cada passo, o link pronto, Meus dados e os avisos de link que não vale"""
    def abrir(fim, seletor):
        pg.goto(apoio.BASE + fim); pg.locator(seletor).first.wait_for(); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(120)
    for slug in ("paula-souza", "equipe-renata"):
        pg.goto(apoio.BASE + slug); apoio.convite_arrumado(pg)
        yield f"{slug}, aberto", pg
        em_passos = pg.locator("[data-continuar]").count()
        for passo in range(1, 9):
            if pg.get_by_label("Nome completo").is_visible():
                pg.get_by_label("Nome completo").fill("Maria da Silva"); pg.get_by_label("Celular com WhatsApp").press_sequentially("19991234567" if slug == "paula-souza" else "19987654321")
            if pg.get_by_label("E-mail").is_visible() and slug == "equipe-renata":
                pg.get_by_label("E-mail").fill("maria.passos@exemplo.com.br")
            if pg.get_by_label("Cidade", exact=True).is_visible():
                pg.get_by_label("Cidade", exact=True).press_sequentially("campinas"); pg.locator("[role=option]", has_text="Campinas").first.click()
            pg.wait_for_timeout(60)
            yield f"{slug}, preenchido {passo}", pg
            if not em_passos or not pg.locator("[data-continuar]").is_visible():
                break
            pg.locator("[data-continuar]").click()
        pg.locator("form button[type=submit]").click()
        yield f"{slug}, autorização que falta", pg
        for c in pg.locator(".consentimentos input").all():
            c.check()
        pg.locator("form button[type=submit]").click(); pg.locator(".link-proprio .qr svg, [data-espera]").first.wait_for(); pg.wait_for_timeout(200)
        yield f"{slug}, link pronto", pg
    abrir("paula-souza?meus-dados=1", "form")
    yield "Meus dados", pg
    pg.locator("[type=submit]").click()
    yield "Meus dados, com erro", pg
    abrir("nao-existe-este", "[data-estado=vazio]")
    yield "convite que não existe", pg
