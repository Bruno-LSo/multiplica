# publicacao/testes/conferir_banco_real.py
# Prova com o banco real (modo supabase), só com funções que não gravam cadastro nem histórico de login:
# convite de slug que não existe (convite_abrir e listas_cadastro) e a entrada aberta, sem chamar "entrar".
# Toda outra função do banco é barrada antes de sair do navegador; a barrada aparece no resultado como falha.
# Uso: py -3.12 publicacao/testes/conferir_banco_real.py [--base http://teste.local/] [--servidor 127.0.0.1:8787]
#      Depois de publicar: py -3.12 publicacao/testes/conferir_banco_real.py --base https://multiplica.bruno-ls.workers.dev/
import json
import sys
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

args = sys.argv[1:]
def opcao(nome, padrao):
    return args[args.index(nome) + 1] if nome in args else padrao

BASE = opcao("--base", "http://teste.local/").rstrip("/") + "/"
SERVIDOR = opcao("--servidor", "127.0.0.1:8787")
LIBERADAS = {"convite_abrir", "listas_cadastro"}
SLUG = "nao-existe-prova-e1"
resultados, chamadas, barradas, erros = [], [], [], []


def caso(nome, ok, detalhe=""):
    resultados.append(bool(ok))
    print(("ok    " if ok else "FALHA ") + nome + (f"  ({detalhe})" if detalhe else ""))


def guarda(route):
    nome = urlparse(route.request.url).path.rsplit("/", 1)[-1]
    if nome in LIBERADAS:
        chamadas.append(nome)
        return route.continue_()
    barradas.append(nome)
    route.abort()


with sync_playwright() as p:
    extra = [f"--host-resolver-rules=MAP teste.local:80 {SERVIDOR}"] if "teste.local" in BASE else []
    nav = p.chromium.launch(channel="chrome", args=extra)
    ctx = nav.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script("addEventListener('securitypolicyviolation', (e) => console.error('csp-violacao: ' + e.violatedDirective + ' ' + (e.blockedURI || 'inline')))")
    ctx.route("**/rest/v1/rpc/**", guarda)
    pg = ctx.new_page()
    pg.on("console", lambda m: m.type == "error" and erros.append(m.text))
    pg.on("pageerror", lambda e: erros.append(str(e)))
    respostas = {}
    pg.on("response", lambda r: "/rest/v1/rpc/" in r.url and respostas.setdefault(r.url.rsplit("/", 1)[-1], r))

    r = pg.goto(BASE + SLUG)
    caso(f"/{SLUG}: código 200 e página do convite", r.status == 200 and "Convite" in pg.title(), f"{r.status} {pg.title()}")
    pg.wait_for_selector("[data-estado=vazio] h2, [data-estado=erro] h2", timeout=20000)
    titulo = pg.locator("#convite h2").first.inner_text()
    caso("convite de slug inexistente mostra 'Este convite não existe'", titulo == "Este convite não existe", titulo)
    caso("modo supabase: o convite chamou o banco real", "convite_abrir" in chamadas, ", ".join(chamadas))
    lc = respostas.get("listas_cadastro")
    corpo = lc.json() if lc and lc.ok else None
    caso("listas_cadastro responde 200 com dados", bool(corpo), f"{lc.status if lc else 'sem resposta'}; chaves: {', '.join(sorted(corpo)[:8]) if isinstance(corpo, dict) else type(corpo).__name__}")
    ca = respostas.get("convite_abrir")
    caso("convite_abrir responde pelo banco real", ca is not None, f"{ca.status if ca else 'sem resposta'} {ca.text()[:120] if ca else ''}")

    for caminho in ("", "entrar"):
        antes = len(chamadas) + len(barradas)
        r = pg.goto(BASE + caminho)
        pg.wait_for_selector("#entrar form, #entrar h1", timeout=20000)
        pg.wait_for_timeout(800)
        caso(f"/{caminho}: a entrada abre (200, formulário de e-mail e senha)", r.status == 200 and pg.locator("input[type=password]").count() == 1, str(r.status))
        caso(f"/{caminho}: sem perfis de teste no modo supabase", pg.locator(".perfil-teste").count() == 0)
        caso(f"/{caminho}: a entrada não chama o banco ao abrir", len(chamadas) + len(barradas) == antes)

    caso("nenhuma função fora das liberadas (entrar nunca foi chamada)", not barradas, ", ".join(barradas))
    csp = [e for e in erros if "csp-violacao" in e or "Content Security Policy" in e]
    caso("0 violação de CSP", not csp, " | ".join(csp)[:300])
    caso("0 erro de console", not erros, " | ".join(erros)[:300])
    ctx.close()
    nav.close()

print(f"\nBase: {BASE}" + (f" servida por {SERVIDOR}" if "teste.local" in BASE else ""))
print(f"Funções chamadas: {json.dumps(chamadas)}; barradas: {json.dumps(barradas)}")
print(f"Casos: {len(resultados)}, passaram: {sum(resultados)}, falharam: {len(resultados) - sum(resultados)}")
sys.exit(0 if all(resultados) else 1)
