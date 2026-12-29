# publicacao/testes/aplicativo.py
# O aplicativo instalável no Chrome de verdade, com o Worker, a CSP e os cabeçalhos da publicação (servidor.mjs).
# Cada grupo tem servidor e cópia do pacote só dele: troca de versão, desligamento e queda da rede não passam para outro.
# Nada sai para a internet: o Supabase é simulado aqui, com o contrato do modo exemplo.
# Grupos: guarda (o que fica no cache), banco (resposta do banco fora do cache), convite (abre sem o service worker),
#   versao (aviso e troca), desligar, sem_rede, falha (site sem service worker), sair, instalar (evento, botão, critérios),
#   iphone (passo a passo), voltar (Voltar fecha a janela), area_segura, janela_propria, atalho,
#   pwabuilder (o analisador dele acha o service worker), versao_anterior (publicação anterior de volta no ar).
# Uso: py -3.12 publicacao/testes/aplicativo.py [grupo ...] [--capturas <pasta>]. Sem grupo: todos, 3 ao mesmo tempo.
import json
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "web" / "testes"))
from apoio import rolar_miolo  # noqa: E402

RAIZ = Path(__file__).resolve().parents[2]
PACOTE = RAIZ / "publicacao" / "pacote"
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1"
SUPABASE = re.search(r"SUPABASE_URL = '([^']+)'", (RAIZ / "web/js/config.js").read_text(encoding="utf-8")).group(1)
CAPTURAS = None
resultados = []


def caso(nome, ok, detalhe=""):
    resultados.append((nome, bool(ok)))
    print(("ok    " if ok else "FALHA ") + nome + (f"  ({detalhe})" if detalhe else ""), flush=True)


class Site:
    """Uma cópia do pacote e o servidor dela."""
    def __init__(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="multiplica-app-"))
        self.pasta = self.tmp / "pacote"
        shutil.copytree(PACOTE, self.pasta)
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.porta = s.getsockname()[1]
        self.url = f"http://127.0.0.1:{self.porta}"
        self.ligar()

    def ligar(self):
        self.proc = subprocess.Popen(["node", str(RAIZ / "publicacao/testes/servidor.mjs"), str(self.pasta), str(self.porta)], stdout=subprocess.PIPE, text=True)
        assert self.proc.stdout.readline().strip() == "pronto"

    def derrubar(self):
        self.proc.kill()
        self.proc.wait()

    def trocar(self, arquivo, de, para):
        f = self.pasta / arquivo
        t = f.read_text(encoding="utf-8")
        n = re.sub(de, para, t, count=1, flags=re.M)
        assert n != t, (arquivo, de)
        f.write_text(n, encoding="utf-8", newline="\n")

    def publicar(self, versao):
        self.trocar("sw.js", r"^const VERSAO = .*$", f"const VERSAO = '{versao}';")
        self.trocar("app/versao.json", r'"versao": "[^"]*"', f'"versao": "{versao}"')

    def fechar(self):
        self.derrubar()
        shutil.rmtree(self.tmp, ignore_errors=True)


def contexto(nav, largura=390, altura=844, tema="claro", modo="exemplo", **kw):
    ctx = nav.new_context(viewport={"width": largura, "height": altura}, reduced_motion="reduce", **kw)
    ctx.add_init_script(f"if (!localStorage.getItem('multiplica.tema')) localStorage.setItem('multiplica.tema', '{tema}'); sessionStorage.setItem('multiplica.modo', '{modo}');"
                        "addEventListener('securitypolicyviolation', (e) => console.error('csp-violacao: ' + e.violatedDirective + ' ' + e.blockedURI));")
    ctx.route("https://**", lambda r: r.abort())
    return ctx


def pagina(ctx):
    pg = ctx.new_page()
    pg.erros = []
    pg.on("console", lambda m: m.type == "error" and pg.erros.append(m.text))
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    return pg



def esperar(pg, expressao, limite=15):
    # wait_for_function usa eval, que a CSP bloqueia; aqui a pergunta vai pelo canal de depuração
    fim = time.monotonic() + limite
    while time.monotonic() < fim:
        try:
            if pg.evaluate(expressao):
                return True
        except Exception as e:  # a página trocou no meio da pergunta
            if "Execution context" not in str(e) and "navigat" not in str(e):
                raise
        pg.wait_for_timeout(50)
    return False


CONTROLADA = "navigator.serviceWorker.controller?.state === 'activated'"
CACHES = "(async () => { const s = {}; for (const n of await caches.keys()) s[n] = (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname); return s; })()"


def entrar(pg, site, perfil="Acesso total"):
    pg.goto(site.url + "/app/entrar.html")
    pg.locator(".perfil-teste").filter(has=pg.locator("b", has_text=re.compile(f"^{perfil}$"))).click()
    pg.locator("#entrar-ok").click()
    pg.locator(".cartao-acesso, .conteudo h1").first.wait_for()
    if pg.locator(".cartao-acesso").count():
        pg.locator(".cartao-acesso").first.click()
    pronta(pg)


def pronta(pg):
    pg.locator(".conteudo h1").first.wait_for()
    esperar(pg, "!document.querySelector('.conteudo [data-estado=carregando]')")


def ir(pg, rota):
    pg.evaluate("(r) => { location.hash = r; }", "#/" + rota)
    pg.wait_for_timeout(150)
    pronta(pg)


def capturar(pg, nome):
    if CAPTURAS:
        CAPTURAS.mkdir(parents=True, exist_ok=True)
        pg.wait_for_timeout(250)
        pg.screenshot(path=str(CAPTURAS / f"{nome}.png"))


QUADROS = [(l, a, t) for l, a in ((390, 844), (1366, 768)) for t in ("claro", "escuro")]


# ---------- service worker ----------
def guarda(nav, site):
    ctx = contexto(nav)
    pg = pagina(ctx)
    entrar(pg, site)
    caso("guarda: instala, ativa e passa a responder", esperar(pg, CONTROLADA))
    reg = pg.evaluate("navigator.serviceWorker.getRegistration().then((r) => ({ alcance: new URL(r.scope).pathname, arquivo: new URL(r.active.scriptURL).pathname }))")
    caso("guarda: 1 arquivo na raiz, com alcance só de /app/", reg == {"alcance": "/app/", "arquivo": "/sw.js"}, str(reg))
    caso("guarda: antes do mapa, nenhuma malha no cache", list(pg.evaluate(CACHES)) == [n for n in pg.evaluate(CACHES) if "casca" in n])
    for rota in ("rede?visao=lista", "rede?visao=mapa", "convites", "gestao", "equipe", "gastos", "hoje"):
        ir(pg, rota)
    pg.wait_for_timeout(500)
    tudo = pg.evaluate(CACHES)
    lista = json.loads(re.search(r"^const CASCA = (.*);$", (site.pasta / "sw.js").read_text(encoding="utf-8"), re.M).group(1))
    fora = [u for n, us in tudo.items() for u in us if u not in lista and not re.fullmatch(r"/dados/geo/[A-Z]{2}\.json", u)]
    caso("guarda: depois de 7 telas, o cache só tem a casca e a malha usada", not fora and sum(map(len, tudo.values())) > len(lista), f"{ {n: len(u) for n, u in tudo.items()} } fora: {fora[:3]}")
    versao = json.loads((site.pasta / "app/versao.json").read_text(encoding="utf-8"))["versao"]
    caso("guarda: o cache leva a versão da publicação", f"multiplica-casca-{versao}" in tudo, versao)
    pg.reload()
    pronta(pg)
    do_sw = pg.evaluate("performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.js') && !r.name.includes('exemplo')).map((r) => r.workerStart > 0)")
    caso("guarda: na segunda abertura, os módulos passam pelo service worker", len(do_sw) > 20 and all(do_sw), f"{sum(do_sw)} de {len(do_sw)}")
    caso("guarda: 0 erro e 0 violação de CSP", not pg.erros, str(pg.erros[:2]))
    ctx.close()


def banco(nav, site):
    # contrato do modo exemplo, servido como se fosse o Supabase, com um nome fácil de achar em qualquer cache
    apoio = contexto(nav)
    ajuda = apoio.new_page()
    ajuda.goto(site.url + "/app/entrar.html")
    MARCA = "Pessoa Que Nao Pode Ficar"
    pedidos = []

    def responder(route):
        r = route.request
        pedidos.append((r.method, r.url.rsplit("/", 1)[-1]))
        cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
        if r.method == "OPTIONS":
            return route.fulfill(status=204, headers=cors)
        saida = ajuda.evaluate("""async ([nome, args, sessao]) => { try { return { ok: await (await import('/js/exemplo/servidor.js')).chamar(nome, args, sessao) }; } catch (e) { return { erro: e.codigo }; } }""",
                               [r.url.rsplit("/", 1)[-1], json.loads(r.post_data or "{}"), r.headers.get("x-multiplica-sessao")])
        if "ok" in saida:
            corpo = re.sub(r'("nome(?:_completo|_exibicao)?": ")[^"]+', r"\g<1>" + MARCA, json.dumps(saida["ok"], ensure_ascii=False))
            return route.fulfill(status=200, headers={**cors, "cache-control": "public, max-age=600"}, content_type="application/json", body=corpo)
        route.fulfill(status=400, headers=cors, content_type="application/json", body=json.dumps({"code": "P0001", "message": saida["erro"]}))

    ctx = contexto(nav, modo="supabase")
    ctx.route(SUPABASE + "/**", responder)
    pg = pagina(ctx)
    pg.goto(site.url + "/app/entrar.html")
    esperar(pg, CONTROLADA)
    pg.locator("input[type=email]").fill("lideranca@exemplo.com.br")
    pg.locator("#senha").fill("exemplo-2026")
    pg.locator("#entrar-ok").click()
    pronta(pg)
    for rota in ("rede?visao=lista", "convites", "hoje"):
        ir(pg, rota)
    a_vista = MARCA in pg.locator("body").inner_text()
    achados = pg.evaluate("""async (marca) => { let textos = 0; const maus = []; for (const n of await caches.keys()) { const c = await caches.open(n);
        for (const r of await c.keys()) { textos++; if (new URL(r.url).origin !== location.origin || r.method !== 'GET' || (await (await c.match(r)).text()).includes(marca)) maus.push(r.url); } } return { textos, maus }; }""", MARCA)
    posts = [n for m, n in pedidos if m == "POST"]
    caso("banco: a tela usou o banco simulado com o service worker ligado", pg.evaluate(CONTROLADA) and len(posts) >= 6 and a_vista, f"{len(posts)} chamadas: {', '.join(sorted(set(posts)))}")
    caso("banco: 0 resposta do banco e 0 dado de pessoa no cache", achados["textos"] > 50 and not achados["maus"], f"{achados['textos']} respostas lidas, {len(achados['maus'])} com dado")
    ctx.close()
    apoio.close()


def convite(nav, site):
    ctx = contexto(nav)
    pg = pagina(ctx)
    pg.goto(site.url + "/app/entrar.html")
    esperar(pg, CONTROLADA)
    pg.goto(site.url + "/paula-souza")
    pg.locator("h1.chamou").wait_for()
    pg.wait_for_timeout(1500)
    caso("convite: com o aplicativo no aparelho, o service worker não controla o convite", pg.evaluate("!navigator.serviceWorker.controller"))
    caso("convite: nenhum arquivo dele passa pelo service worker", pg.evaluate("performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation')).every((r) => !r.workerStart)"))
    caso("convite: não liga manifesto nem oferece instalação", pg.locator("link[rel=manifest], [data-instalar]").count() == 0)
    ctx.close()
    sem = contexto(nav, service_workers="block")
    pg = pagina(sem)
    pg.goto(site.url + "/paula-souza")
    pg.locator("h1.chamou").wait_for()
    pg.wait_for_timeout(1500)
    caso("convite: abre com o service worker proibido, sem registrar nada", pg.evaluate("navigator.serviceWorker.getRegistrations().then((r) => r.length)") == 0 and not pg.erros, str(pg.erros[:1]))
    sem.close()


def versao(nav, site):
    ctx = contexto(nav)
    a = pagina(ctx)
    entrar(a, site)
    esperar(a, CONTROLADA)
    caso("versão: a primeira instalação não mostra aviso", a.locator(".aviso.fixo").count() == 0)
    b = pagina(ctx)
    entrar(b, site)
    ir(b, "convites")
    b.locator("[data-acao=criar-link]").click()
    campo = b.locator("#lk-rotulo")
    campo.fill("Texto no meio do formulário")
    b.evaluate("window.mesma = true")
    site.trocar("css/tokens.css", r"^:root \{$", ":root { --versao-de-teste: 2;")
    site.publicar("v2")
    a.reload()
    aviso = a.locator(".aviso.fixo")
    aviso.wait_for()
    texto = aviso.inner_text()
    caso("versão: aparece 'Há uma versão nova' com 'Atualizar agora'", "Há uma versão nova" in texto and "Atualizar agora" in texto, " / ".join(texto.split("\n")))
    a.wait_for_timeout(700)
    caso("versão: sem o toque, continua a antiga, inteira", a.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--versao-de-teste')") == "")
    a.evaluate("window.antes = true")
    a.locator("[data-depois]").click()
    caso("versão: 'Depois' tira o aviso e não troca", aviso.count() == 0 and a.evaluate("window.antes === true"))
    a.reload()
    aviso.wait_for()
    a.evaluate("window.antes = true")
    a.locator("[data-agora]").click()
    caso("versão: 'Atualizar agora' recarrega na nova", esperar(a, "window.antes === undefined && getComputedStyle(document.documentElement).getPropertyValue('--versao-de-teste').trim() === '2'"))
    caso("versão: o cache da antiga foi apagado", [n for n in a.evaluate(CACHES) if "casca" in n] == ["multiplica-casca-v2"], str(list(a.evaluate(CACHES))))
    caso("versão: a outra aba não recarrega e o formulário fica", b.evaluate("window.mesma === true") and campo.input_value() == "Texto no meio do formulário")
    b.locator("dialog.janela[open] [data-fechar]").click()
    caso("versão: a outra aba também recebe o aviso", b.locator(".aviso.fixo").count() == 1)
    caso("versão: 0 erro", not a.erros and not b.erros, str((a.erros + b.erros)[:2]))
    ctx.close()
    n = 3
    for larg, alt, tema in QUADROS if CAPTURAS else []:
        ctx = contexto(nav, larg, alt, tema)
        pg = pagina(ctx)
        entrar(pg, site)
        esperar(pg, CONTROLADA)
        site.publicar(f"v{n}")
        n += 1
        pg.reload()
        pg.locator(".aviso.fixo").wait_for()
        pronta(pg)
        capturar(pg, f"versao-nova-{larg}-{tema}")
        ctx.close()


def desligar(nav, site):
    ctx = contexto(nav)
    pg = pagina(ctx)
    entrar(pg, site)
    esperar(pg, CONTROLADA)
    site.trocar("app/versao.json", '"ligado"', '"desligado"')
    pg.reload()
    pronta(pg)
    caso("desligar: o arquivo de versão desregistra e apaga o cache", esperar(pg, "(async () => !(await navigator.serviceWorker.getRegistrations()).length && !(await caches.keys()).length)()"))
    pg.reload()
    pronta(pg)
    pg.wait_for_timeout(1800)
    caso("desligar: o site segue sem ele e não registra de novo", pg.evaluate("navigator.serviceWorker.getRegistrations().then((r) => r.length)") == 0 and pg.locator(".conteudo h1").count() == 1 and not pg.erros, str(pg.erros[:1]))
    ctx.close()


def sem_rede(nav, site):
    for i, (larg, alt, tema) in enumerate(QUADROS if CAPTURAS else QUADROS[:1]):
        ctx = contexto(nav, larg, alt, tema)
        pg = pagina(ctx)
        entrar(pg, site)
        esperar(pg, CONTROLADA)
        ir(pg, "rede?visao=lista")
        total = pg.locator("[data-total]").first.get_attribute("data-total")
        site.derrubar()
        pg.reload()
        pg.locator("[data-estado=sem-conexao]").wait_for()
        capturar(pg, f"sem-conexao-{larg}-{tema}")
        if not i:
            texto = pg.locator("body").inner_text()
            caso("sem rede: mostra a tela própria, com o endereço pedido", "SEM CONEXÃO" in texto.upper() and pg.url.endswith("#/rede?visao=lista"), pg.url)
            caso("sem rede: nenhum número da rede na tela", total not in texto and not re.search(r"\d", texto))
            caso("sem rede: fonte e folhas de estilo saem do cache", pg.evaluate("document.fonts.ready.then(() => document.fonts.check('16px Geist')) ") and pg.evaluate("getComputedStyle(document.querySelector('.sem-conexao')).display") == "grid")
            pg.locator("#tentar").click()
            pg.locator("#retorno", has_text="Ainda sem internet").wait_for()
            caso("sem rede: 'Tentar de novo' diz que ainda não voltou", pg.locator("#tentar").is_enabled())
        site.ligar()
        if not i:
            pg.locator("#tentar").click()
            pronta(pg)
            caso("sem rede: com a rede de volta, 'Tentar de novo' abre a tela pedida", pg.locator("[data-total]").first.get_attribute("data-total") == total)
        ctx.close()


def falha(nav, site):
    site.trocar("sw.js", r"^const PREFIXO", "erro de sintaxe\nconst PREFIXO")
    ctx = contexto(nav)
    pg = pagina(ctx)
    entrar(pg, site)
    pg.wait_for_timeout(1800)
    caso("falha: service worker quebrado não derruba o site", pg.locator(".conteudo h1").count() == 1 and pg.evaluate("navigator.serviceWorker.getRegistrations().then((r) => r.length)") == 0)
    (site.pasta / "app/versao.json").unlink()
    pg.reload()
    pronta(pg)
    pg.wait_for_timeout(1500)
    caso("falha: sem o arquivo de versão, o site abre e não registra", pg.evaluate("navigator.serviceWorker.getRegistrations().then((r) => r.length)") == 0)
    ctx.close()


def sair(nav, site):
    ctx = contexto(nav)
    pg = pagina(ctx)
    pg.goto(site.url + "/app/entrar.html")
    pg.locator("#manter").check()
    pg.locator(".perfil-teste").first.click()
    pg.locator("#entrar-ok").click()
    pg.locator(".cartao-acesso").first.click()
    pronta(pg)
    esperar(pg, CONTROLADA)
    ir(pg, "rede?visao=mapa")
    pg.wait_for_timeout(600)
    guardado = "({ local: Object.keys(localStorage).sort(), aba: Object.keys(sessionStorage).sort() })"
    antes, caches_antes = pg.evaluate(guardado), list(pg.evaluate(CACHES))
    pg.locator("[data-conta]").click()
    pg.get_by_role("button", name="Sair").click()
    pg.locator(".form-entrar").wait_for()
    depois, caches_depois = pg.evaluate(guardado), list(pg.evaluate(CACHES))
    caso("sair: havia sessão, acesso e malha no aparelho", "multiplica.sessao" in antes["local"] and "multiplica.acesso" in antes["aba"] and "multiplica-malha" in caches_antes, f"{antes} {caches_antes}")
    caso("sair: só ficam o tema, o modo exemplo e a casca", depois["local"] == ["multiplica.tema"] and not {"multiplica.sessao", "multiplica.acesso", "multiplica.origem"} & set(depois["aba"]) and all("casca" in c for c in caches_depois), f"{depois} {caches_depois}")
    ctx.close()


# ---------- instalar ----------
def persistente(p, site, largura, altura, tema="claro", args=(), **kw):
    """Perfil próprio e temporário: em janela anônima o Chrome não oferece instalação."""
    pasta = tempfile.mkdtemp(prefix="multiplica-perfil-")
    ctx = p.chromium.launch_persistent_context(pasta, channel="chrome", viewport={"width": largura, "height": altura}, reduced_motion="reduce",
                                               args=["--bypass-app-banner-engagement-checks", *args], **kw)
    ctx.add_init_script(f"localStorage.setItem('multiplica.tema', '{tema}'); sessionStorage.setItem('multiplica.modo', 'exemplo');")
    ctx.route("https://**", lambda r: r.abort())
    ctx.pasta_do_perfil = pasta
    return ctx


def largar(ctx):
    ctx.close()
    shutil.rmtree(ctx.pasta_do_perfil, ignore_errors=True)


def instalar(p, site):
    for i, (larg, alt, tema) in enumerate(QUADROS if CAPTURAS else QUADROS[:1]):
        ctx = persistente(p, site, larg, alt, tema)
        ctx.add_init_script("addEventListener('beforeinstallprompt', () => { window.disparou = true; });")
        pg = pagina(ctx)
        pg.goto(site.url + "/")
        pg.locator(".form-entrar").wait_for()
        ok = esperar(pg, "window.disparou === true")
        if not i:
            caso("instalar: beforeinstallprompt dispara com o manifesto final, a partir de /", ok, pg.url)
            cdp = ctx.new_cdp_session(pg)
            erros = cdp.send("Page.getInstallabilityErrors")["installabilityErrors"]
            man = cdp.send("Page.getAppManifest")
            ident = cdp.send("Page.getAppId")
            caso("instalar: a auditoria do Chrome não acha impedimento", not erros and not man["errors"], json.dumps({"impedimentos": erros, "erros do manifesto": man["errors"], "id": ident}, ensure_ascii=False))
            if CAPTURAS:
                (CAPTURAS.parent / "provas" / "auditoria-chrome.json").write_text(json.dumps({"getInstallabilityErrors": erros, "getAppId": ident, "getAppManifest": {k: v for k, v in man.items() if k != "data"}}, ensure_ascii=False, indent=1), encoding="utf-8")
        botao = pg.locator("[data-instalar]")
        caso(f"instalar: o botão aparece na entrada ({larg}, {tema})", botao.is_visible())
        capturar(pg, f"instalar-entrada-{larg}-{tema}")
        entrar(pg, site)
        esperar(pg, "window.disparou === true")
        pg.locator("[data-conta]").click()
        pg.locator("dialog.janela[open] .conta-acoes").wait_for()  # a janela da conta chega por import()
        botao = pg.locator("dialog.janela[open] [data-instalar]")
        caso(f"instalar: o botão aparece na conta ({larg}, {tema})", botao.is_visible())
        capturar(pg, f"instalar-conta-{larg}-{tema}")
        if not i:
            pg.evaluate("dispatchEvent(new Event('appinstalled'))")
            caso("instalar: depois de instalado, o botão some", not botao.is_visible())
        largar(ctx)
    ctx = p.chromium.launch(channel="chrome").new_context()
    pg = ctx.new_page()
    pg.goto(site.url + "/app/entrar.html")
    pg.locator(".form-entrar").wait_for()
    caso("instalar: sem o evento, nenhum botão", not pg.locator("[data-instalar]").is_visible())
    ctx.browser.close()


def iphone(nav, site):
    for i, (larg, alt, tema) in enumerate(QUADROS if CAPTURAS else QUADROS[:1]):
        ctx = contexto(nav, larg, alt, tema, user_agent=IPHONE, has_touch=True)
        pg = pagina(ctx)
        pg.goto(site.url + "/app/entrar.html")
        pg.locator("[data-instalar]").click()
        d = pg.locator("dialog.janela[open]")
        if not i:
            caso("iPhone: o botão abre o passo a passo, com 4 passos", d.locator("li").count() == 4 and "Adicionar à Tela de Início" in d.inner_text())
            c = d.bounding_box()
            caso("iPhone: a janela fica no centro", abs(c["x"] + c["width"] / 2 - larg / 2) < 2 and abs(c["y"] + c["height"] / 2 - alt / 2) < 2, str(c))
        capturar(pg, f"iphone-passos-{larg}-{tema}")
        ctx.close()
    ctx = contexto(nav, user_agent=IPHONE)
    ctx.add_init_script("Object.defineProperty(navigator, 'standalone', { value: true })")
    pg = pagina(ctx)
    pg.goto(site.url + "/app/entrar.html")
    pg.locator(".form-entrar").wait_for()
    caso("iPhone: dentro do aplicativo instalado, o botão some", not pg.locator("[data-instalar]").is_visible())
    ctx.close()


def voltar(nav, site):
    aberta = "document.querySelectorAll('dialog.janela[open]').length"
    # 1. pedido de fechar do navegador: é o que o Voltar do Android manda à janela
    ctx = contexto(nav)
    pg = pagina(ctx)
    entrar(pg, site)
    ir(pg, "convites")
    pg.locator("[data-conta]").click()
    pg.get_by_role("button", name="Minha conta").click()
    pg.evaluate("document.querySelector('dialog.janela[open]').requestClose()")
    so_uma = pg.evaluate(aberta) == 1 and pg.locator("dialog.janela[open] h2:visible").inner_text() == "Conta"
    pg.evaluate("document.querySelector('dialog.janela[open]').requestClose()")
    caso("voltar: o pedido de fechar do navegador volta 1 página da janela e depois fecha", so_uma and pg.evaluate(aberta) == 0 and pg.url.endswith("#/convites"), pg.url)
    ctx.close()
    # 2. navegador sem CloseWatcher, aplicativo instalado
    ctx = contexto(nav)
    ctx.add_init_script("delete window.CloseWatcher; Object.defineProperty(navigator, 'standalone', { value: true })")
    pg = pagina(ctx)
    entrar(pg, site)
    ir(pg, "convites")
    pg.locator("[data-conta]").click()
    pg.get_by_role("button", name="Minha conta").click()
    pg.go_back()
    pg.wait_for_timeout(200)
    titulo = pg.locator("dialog.janela[open] h2:visible").inner_text() if pg.evaluate(aberta) else ""
    pg.go_back()
    pg.wait_for_timeout(200)
    caso("voltar: sem CloseWatcher, o Voltar volta a página da janela, depois fecha, e a tela fica", titulo == "Conta" and pg.evaluate(aberta) == 0 and pg.url.endswith("#/convites"), f"{titulo} {pg.url}")
    pg.go_back()
    pg.wait_for_timeout(300)
    caso("voltar: com a janela fechada, o Voltar troca de tela", pg.url.endswith("#/hoje"), pg.url)
    caso("voltar: 0 erro", not pg.erros, str(pg.erros[:2]))
    ctx.close()


def area_segura(nav, site):
    # recorte da câmera e barra de gestos de um iPhone, simulados pelo canal de depuração
    ctx = contexto(nav)
    pg = pagina(ctx)
    entrar(pg, site)
    ctx.new_cdp_session(pg).send("Emulation.setSafeAreaInsetsOverride", {"insets": {"top": 59, "topMax": 59, "bottom": 34, "bottomMax": 34, "left": 0, "right": 0}})
    pg.wait_for_timeout(200)
    m = pg.evaluate("({ topo: document.querySelector('.topo').getBoundingClientRect().top, barra: innerHeight - document.querySelector('.barra').getBoundingClientRect().bottom })")
    caso("área segura: o topo fica abaixo do recorte e a barra acima dos gestos", m["topo"] >= 59 and m["barra"] >= 34, str(m))
    # o topo fica parado em toda tela: só o miolo rola
    for tela, parado in (("hoje", ".topo"), ("rede?visao=lista", ".topo")):
        ir(pg, tela)
        rolou = rolar_miolo(pg, 600)
        alto = pg.evaluate("(q) => document.querySelector(q).getBoundingClientRect().top", parado)
        caso(f"área segura: rolando em {tela}, o que fica parado continua abaixo do recorte", rolou > 100 and 59 <= alto <= 90, f"rolou {rolou} px, {parado} a {alto} px")
    capturar(pg, "area-segura-390-claro")
    pg.locator("[data-buscar]").click()
    c = pg.locator("dialog.janela[open]").bounding_box()
    caso("área segura: a janela cabe entre as 2 áreas", c["height"] <= 844 - 59 - 34, str(c))
    ctx.close()


def janela_propria(p, site):
    # --app abre a janela sem barra do navegador, como o aplicativo instalado, sem gravar nada no Windows
    for i, (larg, alt, tema) in enumerate(QUADROS if CAPTURAS else QUADROS[:1]):
        pasta = tempfile.mkdtemp(prefix="multiplica-perfil-")
        ctx = p.chromium.launch_persistent_context(pasta, channel="chrome", no_viewport=True, reduced_motion="reduce", args=[f"--app={site.url}/app/entrar.html?modo=exemplo", f"--window-size={larg},{alt}"])
        ctx.pasta_do_perfil = pasta
        ctx.route("https://**", lambda r: r.abort())
        pg = ctx.pages[0]
        pg.locator(".form-entrar").wait_for()
        pg.evaluate("(t) => localStorage.setItem('multiplica.tema', t)", tema)
        pg.reload()
        cor = pg.evaluate("document.querySelector('[name=theme-color]').content")
        modo = pg.evaluate("matchMedia('(display-mode: standalone)').matches")
        caso(f"janela própria: modo standalone, sem botão de instalar, barra na cor do tema ({larg}, {tema})", modo and not pg.locator("[data-instalar]").is_visible() and cor == {"claro": "#e9f0f3", "escuro": "#0a1524"}[tema], f"standalone {modo}, {cor}, {pg.evaluate('[innerWidth, innerHeight, outerWidth, outerHeight]')}")
        entrar(pg, site)
        capturar(pg, f"janela-propria-{larg}-{tema}")
        largar(ctx)


def atalho(nav, site):
    ctx = contexto(nav)
    pg = pagina(ctx)
    entrar(pg, site)
    man = json.loads((site.pasta / "manifest.webmanifest").read_text(encoding="utf-8"))
    for s in man["shortcuts"]:
        pg.goto("about:blank")
        pg.goto(site.url + s["url"])
        pronta(pg)
        alvo = s["url"].split("#/")[1]
        ok = f"#/{alvo}" in pg.url and "acao=" not in pg.url
        if s["name"] == "Criar convite":
            pg.locator("dialog.janela[open]").wait_for()
        else:
            ok = ok and pg.locator("dialog.janela[open]").count() == 0
        caso(f"atalho {s['name']}: abre o lugar certo", ok, pg.url)
    ctx.close()


# ---------- PWABuilder ----------
# Cópia do que o analisador faz, lida em 23/12/2026 no commit 059265a de github.com/pwa-builder/PWABuilder:
#   apps/pwabuilder/Services/ServiceWorkerDetector.cs, PuppeteerService.cs e ServiceWorkerAnalyzer.cs.
# 1. Baixa o HTML, sem navegador, e procura este texto. Não abre os scripts ligados na página.
# 2. Só se não achar: abre no Chrome, espera o load e pergunta pelo registro a cada 500 ms, por 10 s.
#    Até 21/10/2026 perguntava 1 vez só, logo depois do load (espera 0).
AGENTE = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36 Edg/139.0.0.0 PWABuilderHttpAgent"
NO_HTML = r"""navigator\.serviceWorker\.register\(\s*(['"])(.*?)\1"""
PERGUNTA = """async (espera) => {
    if (!('serviceWorker' in navigator)) return null;
    const limite = Date.now() + espera;
    while (true) {
        const r = await navigator.serviceWorker.getRegistration();
        const w = r && (r.active || r.waiting || r.installing);
        if (w) return w.scriptURL;
        if (Date.now() >= limite) return null;
        await new Promise((ok) => setTimeout(ok, 500));
    }
}"""


def baixar(url, tipos):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENTE, "Accept": ", ".join(tipos)}), timeout=30) as r:
        return r.read().decode("utf-8") if r.headers.get_content_type() in tipos else None


def abrir_como_pwabuilder(nav, url, preso):
    ctx = nav.new_context(user_agent=AGENTE)
    ctx.route("https://**", lambda r: r.abort())
    if preso:
        ctx.route("**/app/versao.json", lambda r: None)  # o pedido sai e a resposta não chega
    pg = ctx.new_page()
    pg.goto(url, wait_until="load", timeout=30000)
    return ctx, pg


def detectar(nav, url, espera=10000, preso=False, no_html=True):
    """Devolve (endereço do service worker, por onde achou, código dele) ou None."""
    achado = no_html and re.search(NO_HTML, baixar(url, ["text/html"]) or "")
    if achado:
        sw = urljoin(url, achado.group(2))
        fonte = baixar(sw, ["application/javascript", "text/javascript", "application/x-javascript"])
        if fonte:
            return sw, "HTML", fonte
    ctx, pg = abrir_como_pwabuilder(nav, url, preso)
    try:
        sw = pg.evaluate(PERGUNTA, espera)
        return (sw, "navegador", pg.evaluate("(u) => fetch(u).then((r) => (r.ok ? r.text() : null)).catch(() => null)", sw)) if sw else None
    except Exception as e:  # como lá: erro na pergunta conta como não achado
        print(f"      pergunta interrompida: {str(e).splitlines()[0]}")
        return None
    finally:
        ctx.close()


def pwabuilder(nav, site):
    def conferir(nome, r):
        caso(f"PWABuilder: {nome}", r and r[0] == site.url + "/sw.js" and r[2], f"{r[0]}, pelo {r[1]}" if r else "não achou")
    for pag in ("app", "entrar"):
        url = f"{site.url}/app/{pag}.html"
        conferir(f"acha a partir de {pag}.html, como faz hoje", detectar(nav, url))
        conferir(f"acha a partir de {pag}.html, como fazia até 21/10/2026", detectar(nav, url, espera=0))
        conferir(f"acha a partir de {pag}.html com a resposta de versao.json presa", detectar(nav, url, preso=True))
        conferir(f"o caminho pelo navegador também acha a partir de {pag}.html", detectar(nav, url, no_html=False))
    conferir("acha a partir da raiz do site, o endereço que se cola lá", detectar(nav, site.url + "/", espera=0))
    # uso sem rede: espera o service worker ativo (até 60 s), corta a rede e recarrega
    ctx, pg = abrir_como_pwabuilder(nav, site.url + "/app/app.html", False)
    ativo = esperar(pg, "navigator.serviceWorker.getRegistration().then((r) => !!r?.active)", 60)
    ctx.set_offline(True)
    r = pg.reload(wait_until="load", timeout=20000)
    caso("PWABuilder: sem rede, a página recarrega com resposta boa", ativo and r and r.ok, f"ativo {ativo}, resposta {r and r.status}")
    ctx.close()


def versao_anterior(nav, site):
    # a publicação de antes volta ao ar: o HTML vem dela, sem registrarServico, e o JS ainda sai do cache da nova
    ctx = contexto(nav)
    pg = pagina(ctx)
    entrar(pg, site)
    esperar(pg, CONTROLADA)
    site.trocar("app/app.html", r"^<script>globalThis\.registrarServico.*\n", "")
    site.publicar("anterior")
    pg.reload()
    pg.locator(".aviso.fixo").wait_for()
    caso("versão anterior: a página sem o registro ainda oferece a troca", pg.evaluate("!globalThis.registrarServico"))
    pg.locator("[data-agora]").click()
    caso("versão anterior: 'Atualizar agora' troca o cache", esperar(pg, f"({CACHES}).then((c) => Object.keys(c).filter((n) => n.includes('casca')).join() === 'multiplica-casca-anterior')"))
    ctx.close()


COM_PLAYWRIGHT = {instalar, janela_propria}  # abrem o próprio navegador
GRUPOS = [versao, instalar, janela_propria, sem_rede, guarda, banco, iphone, voltar, convite, desligar, falha, sair, area_segura, atalho, pwabuilder, versao_anterior]


def main():
    global CAPTURAS
    args = sys.argv[1:]
    if "--capturas" in args:
        i = args.index("--capturas")
        CAPTURAS = Path(args[i + 1]).resolve()
        (CAPTURAS.parent / "provas").mkdir(parents=True, exist_ok=True)
        del args[i:i + 2]
    if len(args) != 1:
        nomes = args or [g.__name__ for g in GRUPOS]
        extra = ["--capturas", str(CAPTURAS)] if CAPTURAS else []
        inicio = time.monotonic()
        with ThreadPoolExecutor(3) as fila:
            partes = list(fila.map(lambda n: subprocess.run([sys.executable, "-X", "utf8", __file__, n, *extra], capture_output=True, text=True, encoding="utf-8"), nomes))
        ruins = 0
        total = 0
        for n, r in zip(nomes, partes):
            print(r.stdout, end="")
            m = re.search(r"^\[(\d+) casos, (\d+) falhas\]$", r.stdout, re.M)
            total += int(m.group(1)) if m else 0
            ruins += int(m.group(2)) if m else 1
            if not m:
                print(f"FALHA {n} parou:\n{r.stderr[-1500:]}")
        print(f"\nCasos: {total}, falharam: {ruins}. {len(nomes)} grupos, {time.monotonic() - inicio:.0f} s.")
        sys.exit(1 if ruins else 0)
    grupo = next(g for g in GRUPOS if g.__name__ == args[0])
    site = Site()
    try:
        with sync_playwright() as p:
            try:
                if grupo in COM_PLAYWRIGHT:
                    grupo(p, site)
                else:
                    nav = p.chromium.launch(channel="chrome")
                    grupo(nav, site)
                    nav.close()
            except Exception as e:  # registra e fecha
                caso(f"{grupo.__name__} terminou com exceção", False, " | ".join(str(e).splitlines()[:6]))
    finally:
        site.fechar()
    ruins = sum(not ok for _, ok in resultados)
    print(f"[{len(resultados)} casos, {ruins} falhas]")
    sys.exit(1 if ruins else 0)


if __name__ == "__main__":
    main()
