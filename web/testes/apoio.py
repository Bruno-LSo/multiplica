# web/testes/apoio.py
# Serve a pasta web/ por interceptação de rota do Playwright (sem servidor), no endereço http://teste.local/.
# /<slug> entrega convite.html, como o Worker da Cloudflare vai fazer. O ViaCEP é simulado por padrão.
import mimetypes
import os
import pathlib
from urllib.parse import urlparse, unquote

RAIZ = pathlib.Path(__file__).resolve().parents[1]
BASE = "http://teste.local/"
# a chave da gravação (crypto.randomUUID) só existe em página segura. No ar é HTTPS; aqui o Chrome trata o endereço como seguro
SEGURO = "--unsafely-treat-insecure-origin-as-secure=http://teste.local"
TIPOS = {".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
         ".html": "text/html; charset=utf-8", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json"}
CEPS = {  # respostas de exemplo do ViaCEP
    "13010111": {"cep": "13010-111", "logradouro": "Rua Barão de Jaguara", "bairro": "Centro", "localidade": "Campinas", "uf": "SP", "ibge": "3509502"},
    "13465000": {"cep": "13465-000", "logradouro": "", "bairro": "", "localidade": "Americana", "uf": "SP", "ibge": "3501608"},
}


def abrir(p):
    """O Chrome da máquina. Com MULTIPLICA_WS (paralelo.py), usa o navegador que já está aberto nesse endereço."""
    ws = os.environ.get("MULTIPLICA_WS")
    return p.chromium.connect(ws) if ws else p.chromium.launch(channel="chrome", args=[SEGURO])


def servir(route, atraso_ms=0, falhar=()):
    caminho = unquote(urlparse(route.request.url).path).lstrip("/") or "app/entrar.html"
    if any(f in caminho for f in falhar):
        return route.fulfill(status=500, body="")
    f = RAIZ / caminho
    if not f.is_file() and "/" not in caminho and "." not in caminho:
        f = RAIZ / "convite.html"  # /<slug>
    if not f.is_file():
        return route.fulfill(status=404, body="")
    tipo = TIPOS.get(f.suffix) or mimetypes.guess_type(str(f))[0] or "application/octet-stream"
    if atraso_ms:
        import time
        time.sleep(atraso_ms / 1000)
    route.fulfill(status=200, body=f.read_bytes(), content_type=tipo)


def viacep_ok(route):
    import json
    cep = urlparse(route.request.url).path.split("/")[2]
    corpo = CEPS.get(cep, {"erro": "true"})
    route.fulfill(status=200, body=json.dumps(corpo), content_type="application/json")


def preparar(ctx, viacep="ok", atraso_ms=0, falhar=()):
    ctx.route(BASE + "**", lambda r: servir(r, atraso_ms, falhar))
    if viacep == "ok":
        ctx.route("https://viacep.com.br/**", viacep_ok)
    elif viacep == "fora":
        ctx.route("https://viacep.com.br/**", lambda r: r.abort("timedout"))
    # nenhuma outra saída para a internet no teste; o WhatsApp é simulado
    ctx.route("https://**", lambda r: r.abort() if "viacep" not in r.request.url else r.fallback())
    ctx.route("https://wa.me/**", lambda r: r.fulfill(status=200, body="WhatsApp simulado", content_type="text/plain"))


def novo_contexto(navegador, largura=390, altura=844, tema="claro", movimento="reduce", modo="exemplo"):
    ctx = navegador.new_context(viewport={"width": largura, "height": altura}, reduced_motion=movimento)
    ctx.add_init_script(f"localStorage.setItem('multiplica.tema', '{tema}')")
    # o padrão do site é o banco real; o teste usa o exemplo, com os mesmos contratos
    if modo == "exemplo":
        ctx.add_init_script("sessionStorage.setItem('multiplica.modo', 'exemplo')")
    return ctx


def falhar(pg, **funcoes):
    """Faz funções do exemplo falharem com um código, ou ficarem sem resposta com 'segurar'. Sem argumentos, limpa."""
    import json
    pg.evaluate("(v) => sessionStorage.setItem('multiplica.exemplo.falhar', v)", json.dumps(funcoes))
