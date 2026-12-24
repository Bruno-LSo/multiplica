# web/testes/peso.py
# Peso do primeiro carregamento de Entrar, App (Acesso total, tela inicial) e Convite, por tipo de arquivo.
# App conta até a tela pronta; "App inteiro" soma o que a tela Hoje adianta 1 segundo depois (lista e ficha).
# Conta cada arquivo 1 vez, com cache vazio. Os arquivos do modo exemplo ficam fora: em produção eles não carregam.
# "gzip" é a conta do arquivo compactado (nível 6), perto do que a Cloudflare manda; a fonte já vem compactada.
# Uso: py -3.12 web/testes/peso.py [--saida <arquivo.json>]
import gzip
import json
import sys
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
import apoio  # noqa: E402

TIPOS = {".html": "HTML", ".css": "CSS", ".js": "JavaScript", ".mjs": "JavaScript", ".woff2": "fonte"}


def arquivo_de(url):
    caminho = urlparse(url).path.lstrip("/") or "app/entrar.html"
    f = apoio.RAIZ / caminho
    return f if f.is_file() else apoio.RAIZ / "convite.html"


def medir(b, abrir):
    ctx = apoio.novo_contexto(b, 1366, 768)
    apoio.preparar(ctx)
    pg = ctx.new_page()
    vistos = []
    pg.on("requestfinished", lambda r: vistos.append(r.url) if r.url.startswith(apoio.BASE) else None)
    if not abrir(pg, vistos):
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(600)
    soma = {}
    for f in sorted({arquivo_de(u) for u in vistos}):
        rel = f.relative_to(apoio.RAIZ).as_posix()
        if rel.startswith(("exemplo/", "js/exemplo/")):
            continue
        corpo = f.read_bytes()
        t = TIPOS.get(f.suffix, "outro")
        bruto, gz, n = soma.get(t, (0, 0, 0))
        soma[t] = (bruto + len(corpo), gz + (len(corpo) if t == "fonte" else len(gzip.compress(corpo, 6))), n + 1)
    ctx.close()
    return soma


def entrar(pg, vistos):
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.wait_for_selector(".perfil-teste")


def convite(pg, vistos):
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")


def app(pg, vistos):
    entrar(pg, vistos)
    pg.locator(".perfil-teste").first.click()
    pg.locator("#entrar-ok").click()
    pg.locator(".cartao-acesso").first.wait_for()
    pg.locator(".cartao-acesso").first.click()
    pg.wait_for_selector(".conteudo .crescimento")
    pg.wait_for_load_state("networkidle")
    vistos.clear()  # daqui para a frente, só o app, com o cache vazio
    pg.context.new_cdp_session(pg).send("Network.clearBrowserCache")
    pg.reload()
    pg.wait_for_selector(".conteudo .crescimento")
    return True  # tela pronta: não espera o que vem depois


def app_inteiro(pg, vistos):
    app(pg, vistos)
    pg.wait_for_timeout(2500)
    return True


def main():
    saida = Path(sys.argv[sys.argv.index("--saida") + 1]) if "--saida" in sys.argv else None
    tudo = {}
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome")
        for nome, abrir in (("Entrar", entrar), ("App", app), ("App inteiro", app_inteiro), ("Convite", convite)):
            tudo[nome] = medir(b, abrir)
            print(nome)
            for t, (bruto, gz, n) in sorted(tudo[nome].items()):
                print(f"  {t:11} {n:3} arquivos {bruto:8} bytes  {gz:7} com gzip")
            print(f"  {'total':11} {sum(x[2] for x in tudo[nome].values()):3} arquivos {sum(x[0] for x in tudo[nome].values()):8} bytes  {sum(x[1] for x in tudo[nome].values()):7} com gzip")
        b.close()
    if saida:
        saida.write_text(json.dumps(tudo, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
