# web/testes/apoio.py
# Serve a pasta web/ por interceptação de rota do Playwright (sem servidor), no endereço http://teste.local/.
# /<slug> entrega convite.html, como o Worker da Cloudflare vai fazer. O ViaCEP é simulado por padrão.
import math
import mimetypes
import os
import pathlib
import re
from fractions import Fraction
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

# a página não rola: quem rola é o miolo da tela. No endereço antigo, sem miolo, vale a página
MIOLO = "([...document.querySelectorAll('.rede-miolo, .conteudo, body > main')].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1) || document.scrollingElement)"


def rolar_miolo(pg, y):
    """rola o miolo até y e devolve quanto rolou"""
    return pg.evaluate(f"async (y) => {{ const m = {MIOLO}; m.scrollTo(0, y); await new Promise((ok) => setTimeout(ok, 200)); return m.scrollTop; }}", y)


def frase_ritmo(total, meta, entradas7, dias):
    """A frase do ritmo da meta escrita de novo, com fração exata: numeros.py e a prova real comparam a tela com esta.
    dias: do dia de hoje ao prazo. None: sem prazo ou meta batida."""
    if dias is None or not meta or total >= meta:
        return None

    def num(x):
        return f"{float(x):,.1f}".replace(",", "@").replace(".", ",").replace("@", ".").removesuffix(",0")

    def em_dias(n):
        return f"{num(n)} {'dia' if n == 1 else 'dias'}"
    falta, entra = meta - total, Fraction(entradas7, 7)
    chegada = math.ceil(falta / entra) if entra else None
    if dias < 0:
        return "O prazo passou. " + (f"No ritmo dos últimos 7 dias, a rede chega à meta em {em_dias(chegada)}." if entra else "Ninguém entrou nos últimos 7 dias.")
    precisa = Fraction(falta, max(1, dias))
    chega = entra >= precisa
    cima, baixo, perto = math.ceil, math.floor, lambda x: math.floor(x + Fraction(1, 2))
    def valor(v, n, arredonda):
        return Fraction(arredonda(v * n * 10), 10)

    # 1 unidade para a frase inteira: a 1ª em que todo número dito chega a 1
    def unidade(ditas):
        return next(((nome, n) for nome, n in (("dia", 1), ("semana", 7)) if all(valor(v, n, arr) >= 1 for v, arr in ditas)), ("mês", 30))
    por, n = unidade([(v, arr) for v, arr, sai in ((precisa, cima, dias > 0), (entra, baixo, entra > 0), (precisa - entra, cima, dias > 0 and entra > 0 and not chega)) if sai])
    a, b = valor(precisa, n, cima), valor(entra, n, baixo)
    if chega and dias > 0 and a > b:
        por, n = unidade([(precisa, perto), (entra, perto)])
        a, b = valor(precisa, n, perto), valor(entra, n, perto)

    def pessoas(x):
        return f"{num(x)} {'pessoa' if x < 2 else 'pessoas'} por {por}" if x >= 1 else f"menos de 1 pessoa por {por}"
    inicio = "O prazo é hoje." if dias == 0 else f"Até o prazo, {'precisam' if a >= 2 else 'precisa'} entrar {pessoas(a)}."
    if not entra:
        return f"{inicio} Ninguém entrou nos últimos 7 dias. Neste ritmo, a rede não chega à meta."
    texto = f"{inicio} {'Entram' if b >= 2 else 'Entra'} {num(b)} por {por}. Neste ritmo, a rede chega à meta "
    if chega:
        return texto + ("hoje." if dias == 0 else f"em {em_dias(chegada)}, {'antes do prazo' if chegada < dias else 'no dia do prazo'}.")
    texto += (f"em {em_dias(chegada)}, " if dias else "") + f"{em_dias(chegada - dias)} depois do prazo."
    f = valor(precisa - entra, n, cima)
    return texto + (f" Para chegar no prazo, {'faltam' if f >= 2 else 'falta'} mais {pessoas(f)}." if dias else "")


def ler_ritmo(texto):
    """A frase do ritmo que está na tela, ou None."""
    m = re.search(r"(?:Até o prazo, precisa|O prazo é hoje\.|O prazo passou\.).*", texto)
    return m.group().strip() if m else None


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


def convite_arrumado(pg):
    """o convite que não cabe inteiro vira passos logo depois de abrir: espera o arranjo final e diz se ele é em passos"""
    pg.locator("form.form-convite").wait_for()
    pg.evaluate("document.fonts.ready")
    pg.wait_for_timeout(150)
    return pg.locator("[data-continuar]").count() > 0


def perfis(pg, **filtro):
    """abre "Perfis para testar" na tela Entrar e devolve os botões. Tocar num deles volta ao formulário, preenchido"""
    pg.locator("[data-perfis]").click()
    return pg.locator(".perfil-teste", **filtro)


def falhar(pg, **funcoes):
    """Faz funções do exemplo falharem com um código, ou ficarem sem resposta com 'segurar'. Sem argumentos, limpa."""
    import json
    pg.evaluate("(v) => sessionStorage.setItem('multiplica.exemplo.falhar', v)", json.dumps(funcoes))
