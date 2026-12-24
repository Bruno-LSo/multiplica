# web/testes/tempo.py
# Tempo até cada tela ficar pronta e chamadas ao banco, com rede e CPU reduzidas: 150 ms de ida e volta, 1,6 Mbit/s e
# CPU 4 vezes mais lenta. O servidor de exemplo faz a conta do banco dentro do navegador, e isso não existe em produção:
# a 1a volta, sem limite, grava as respostas dele; nas voltas medidas, cada chamada vai à rede e recebe a resposta gravada.
# Pronta: sem esqueleto, sem número em carga e sem aviso "carregando". O valor é a mediana das rodadas.
# Uso: py -3.12 web/testes/tempo.py [--raiz <pasta web ou publicacao/pacote>] [--rodadas 3] [--saida <arquivo.json>]
import gzip
import json
import statistics
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


def opcao(nome, padrao):
    return sys.argv[sys.argv.index(nome) + 1] if nome in sys.argv else padrao


RAIZ = Path(opcao("--raiz", Path(__file__).resolve().parents[1]))
RODADAS = int(opcao("--rodadas", 3))
ALVO = "export async function chamar(nome, args, token, chave) {"
TIPOS = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2"}
TELAS = ["rede?visao=lista", "rede?visao=rede", "rede?visao=mapa", "convites", "gestao", "equipe", "perfis", "metas", "simular", "aliados", "gastos", "planilhas", "historico", "ajustes", "frente"]
PRONTA = """() => { const c = document.querySelector('.conteudo') || document.querySelector('#convite');
  return !!c && c.children.length > 0 && !c.querySelector('[data-estado=carregando], .esqueleto, [aria-busy=true]') && !/\\bcarregando\\b/.test(c.textContent); }"""


GRAVAR = """export async function chamar(nome, args, token, chave) {
  const r = await original(nome, args, token, chave);
  await fetch('/gravar', { method: 'POST', body: JSON.stringify([nome + JSON.stringify(args ?? {}), r]) });
  return r;
}
async function original(nome, args, token, chave) {"""
DE_VOLTA = """export async function chamar(nome, args) {
  (globalThis.chamadas ||= []).push(nome);
  const r = await fetch('/rpc/' + nome, { method: 'POST', body: JSON.stringify(args ?? {}) });
  if (!r.ok) throw new Error('sem resposta gravada: ' + nome);
  return r.json();
}"""
respostas, gravando = {}, [True]


class Servidor(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_):
        pass

    def mandar(self, corpo, tipo, codigo=200):
        # texto vai compactado, como a Cloudflare manda
        self.send_response(codigo)
        if not tipo.startswith("font"):
            corpo = gzip.compress(corpo, 6)
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def do_GET(self):
        caminho = self.path.split("?")[0]
        f = RAIZ / caminho.lstrip("/")
        if not f.is_file():
            self.mandar(b"", "text/plain", 404)
            return
        corpo = f.read_bytes()
        if caminho == "/js/exemplo/servidor.js":
            assert ALVO.encode() in corpo
            corpo = corpo.replace(ALVO.encode(), GRAVAR.encode()) if gravando[0] else DE_VOLTA.encode()
        self.mandar(corpo, TIPOS.get(f.suffix, "application/octet-stream"))

    def do_POST(self):
        corpo = self.rfile.read(int(self.headers["Content-Length"])).decode()
        if self.path == "/gravar":
            chave, r = json.loads(corpo)
            respostas[chave] = json.dumps(r, ensure_ascii=False).encode()
            self.mandar(b"{}", "application/json")
            return
        r = respostas.get(self.path.split("/")[-1] + corpo)
        self.mandar(r or b"{}", "application/json", 200 if r else 500)


def esperar(pg, inicio):
    # pronta 2 vezes seguidas: a tela que acabou de trocar ainda pode começar outra leitura
    pg.wait_for_function(f"() => {{ const p = ({PRONTA})(); window.desde = p ? window.desde || performance.now() : 0; return p && performance.now() - window.desde > 250; }}", polling=50, timeout=60000)
    ms = pg.evaluate("window.desde") - inicio
    n = pg.evaluate("(() => { const c = window.chamadas || []; window.chamadas = []; window.desde = 0; return c; })()")
    return round(ms), n


def rodada(b, base, tudo, limitar=True):
    ctx = b.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    ctx.add_init_script("sessionStorage.setItem('multiplica.modo', 'exemplo')")
    pg = ctx.new_page()
    cdp = ctx.new_cdp_session(pg)
    cdp.send("Network.enable")
    if limitar:
        cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150, "downloadThroughput": 200000, "uploadThroughput": 90000})
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})

    def anotar(nome, r):
        tudo.setdefault(nome, []).append(r)

    pg.goto(base + "convite.html?c=paula-souza")
    pg.wait_for_selector("h1.chamou")
    anotar("Convite público", esperar(pg, 0))
    cdp.send("Network.clearBrowserCache")
    pg.goto(base + "app/entrar.html")
    pg.wait_for_selector(".perfil-teste")
    anotar("Entrar", (round(pg.evaluate("performance.now()")), []))
    pg.locator(".perfil-teste").first.click()
    pg.locator("#entrar-ok").click()
    pg.locator(".cartao-acesso").first.click()
    pg.wait_for_selector(".conteudo .crescimento")
    cdp.send("Network.clearBrowserCache")
    pg.reload()
    pg.wait_for_selector(".conteudo .crescimento")
    anotar("Hoje (abrir o app)", esperar(pg, 0))
    for tela in TELAS:
        inicio = pg.evaluate("(t) => { window.chamadas = []; window.desde = 0; const i = performance.now(); location.hash = '#/' + t; return i; }", tela)
        pg.wait_for_timeout(120)
        anotar(tela, esperar(pg, inicio))
    ctx.close()


def main():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), Servidor)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    tudo, t0 = {}, time.monotonic()
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome")
        base = f"http://127.0.0.1:{srv.server_port}/"
        rodada(b, base, {}, limitar=False)
        gravando[0] = False
        for _ in range(RODADAS):
            rodada(b, base, tudo)
        b.close()
    srv.shutdown()
    saida = {nome: {"ms": round(statistics.median(m for m, _ in r)), "chamadas": len(r[-1][1]), "quais": r[-1][1]} for nome, r in tudo.items()}
    for nome, v in saida.items():
        print(f"{nome:22} {v['ms']:6} ms  {v['chamadas']:3} chamadas  {', '.join(v['quais'])}")
    print(f"{RODADAS} rodadas, {time.monotonic() - t0:.0f} s")
    if "--saida" in sys.argv:
        Path(opcao("--saida", "")).write_text(json.dumps(saida, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
