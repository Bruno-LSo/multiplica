# publicacao/testes/navegador_publicado.py
# Roda a bateria web/testes/navegador.py contra um servidor de verdade (o wrangler dev), com a CSP ligada.
# As páginas, o Worker e os cabeçalhos vêm do servidor; só o ViaCEP continua simulado e a internet fica fechada.
# Conta toda violação de CSP (evento securitypolicyviolation e mensagem do console) e falha se houver alguma.
# A bateria confere o link com o nome teste.local; o Chrome resolve teste.local para o servidor (--servidor).
# Uso: py -3.12 publicacao/testes/navegador_publicado.py [--servidor 127.0.0.1:8787] [nome_do_grupo ...]
import runpy
import sys
import time
from pathlib import Path

WEB_TESTES = Path(__file__).resolve().parents[2] / "web" / "testes"
sys.path.insert(0, str(WEB_TESTES))
import apoio  # noqa: E402
from playwright.sync_api._generated import BrowserType, Page  # noqa: E402

args = sys.argv[1:]
servidor = "127.0.0.1:8787"
if "--servidor" in args:
    i = args.index("--servidor")
    servidor = args[i + 1]
    del args[i:i + 2]
# mesmo endereço da bateria (http://teste.local/), mas quem responde é o servidor
_launch = BrowserType.launch


def launch(self, *a, **kw):
    kw["args"] = [*(kw.get("args") or []), f"--host-resolver-rules=MAP teste.local:80 {servidor}"]
    return _launch(self, *a, **kw)


BrowserType.launch = launch


# O wait_for_function do Playwright avalia a expressão com eval dentro da página, e a CSP certa bloqueia eval.
# Aqui a mesma espera consulta pelo canal de depuração (pg.evaluate), que não passa pela CSP da página.
# Mesma regra do original: espera até a expressão dar verdadeiro, erro do JavaScript para na hora, 30 s por padrão.
def wait_for_function(self, expression, *, arg=None, timeout=None, polling=None):
    limite = time.monotonic() + (30000 if timeout is None else timeout) / 1000
    while True:
        if self.evaluate(expression, arg):
            return None
        if time.monotonic() > limite:
            raise TimeoutError(f"wait_for_function: {timeout or 30000} ms sem verdadeiro: {expression[:120]}")
        self.wait_for_timeout(30)


Page.wait_for_function = wait_for_function

# O Chrome só obedece este cabeçalho em endereço seguro, e avisa no console que o ignorou em http://teste.local.
# No ar é HTTPS. aplicativo.py roda em 127.0.0.1, que o Chrome trata como seguro, com o cabeçalho valendo.
SO_EM_HTTP = "The Cross-Origin-Opener-Policy header has been ignored, because the URL's origin was untrustworthy."
_on = Page.on


def on(self, event, f):
    return _on(self, event, (lambda m: None if m.text.startswith(SO_EM_HTTP) else f(m)) if event == "console" else f)


Page.on = on

VIOLACOES = []
AVISO_CSP = "csp-violacao:"
ESCUTA = """addEventListener('securitypolicyviolation', (e) => console.error('%s ' + e.violatedDirective + ' ' + (e.blockedURI || 'inline') + ' em ' + location.pathname));""" % AVISO_CSP


def registrar(m):
    t = m.text
    if AVISO_CSP in t or "Content Security Policy" in t:
        VIOLACOES.append(t)


_novo_contexto = apoio.novo_contexto


def novo_contexto(navegador, *a, **kw):
    ctx = _novo_contexto(navegador, *a, **kw)
    ctx.add_init_script(ESCUTA)
    ctx.on("console", registrar)
    return ctx


def preparar(ctx, viacep="ok", atraso_ms=0, falhar=()):
    # páginas do servidor; atraso e falha simulados só quando o grupo pede
    if atraso_ms or falhar:
        def servir(route):
            if any(f in route.request.url for f in falhar):
                return route.fulfill(status=500, body="")
            if atraso_ms:
                time.sleep(atraso_ms / 1000)
            route.continue_()
        ctx.route(apoio.BASE + "**", servir)
    if viacep == "ok":
        ctx.route("https://viacep.com.br/**", apoio.viacep_ok)
    elif viacep == "fora":
        ctx.route("https://viacep.com.br/**", lambda r: r.abort("timedout"))
    ctx.route("https://**", lambda r: r.abort() if "viacep" not in r.request.url and "wa.me" not in r.request.url else r.fallback())


apoio.novo_contexto = novo_contexto
apoio.preparar = preparar

print(f"Base: {apoio.BASE} servida por {servidor}")
sys.argv = [str(WEB_TESTES / "navegador.py"), *args]
codigo = 0
try:
    runpy.run_path(str(WEB_TESTES / "navegador.py"), run_name="__main__")
except SystemExit as e:
    codigo = e.code or 0
print(f"Violações de CSP: {len(VIOLACOES)}")
for v in VIOLACOES[:20]:
    print("  " + v[:200])
sys.exit(1 if codigo or VIOLACOES else 0)
