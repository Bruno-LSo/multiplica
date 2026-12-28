# web/ferramentas/gerar_icones.py
# Gera os ícones de web/imagens/, o favicon.svg e o favicon.ico a partir dos SVG de web/ferramentas/icones/.
# O desenho é feito pelo Chrome da máquina, o mesmo dos testes. Nenhuma biblioteca vai ao ar.
#   icone.svg          desenho final, com volume. Dele saem "any", "maskable" e apple-touch-icon.
#   simples.svg        o mesmo desenho em poucas formas, para a aba do navegador.
#   monocromatico.svg  só a silhueta, para o ícone temático do Android.
#   nome.svg           o nome em contorno (desenhar_nome.py). Com o símbolo de js/componentes/tema.js e as cores de
#                      css/tokens.css, vira a logo: horizontal e empilhada, em imagens/logo-*.svg, nos 2 temas.
#   compartilhar.png   a figura da prévia do link (og:image), 1200 x 630: a logo empilhada no fundo claro, no meio, para
#                      caber também no corte quadrado do WhatsApp.
# Com --provas <pasta>: grava também as folhas para conferir (tamanho real, máscaras e área segura).
# Uso: py -3.12 web/ferramentas/gerar_icones.py [--provas <pasta>]
import base64
import re
import struct
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parents[1]
FONTE = WEB / "ferramentas" / "icones"
SAIDA = WEB / "imagens"
TAMANHOS = (48, 72, 96, 128, 144, 152, 167, 180, 192, 256, 384, 512, 1024)
COMPARTILHAR = (1200, 630)
ATALHOS = ("hoje", "rede", "convites", "criar")


def ate_a_borda(svg, escala=1.0):
    """O vidro vai até a borda, sem canto nem aro: o aparelho corta. escala encolhe a marca para a área segura."""
    svg = svg.replace('rx="236"', 'rx="0"')
    svg = re.sub(r'(?s)<g class="borda".*?</g>', "", svg)
    return svg.replace('<g id="marca">', f'<g id="marca" transform="translate(512 512) scale({escala}) translate(-512 -518)">')


def atalho(nome):
    """Ícone de atalho: o traço do menu, em turquesa, sobre o vidro da marca."""
    traco = '<path d="M12 5v14M5 12h14"/>' if nome == "criar" else re.search(rf"^  {nome}: '(.*)',$", (WEB / "js/componentes/icones.js").read_text(encoding="utf-8"), re.M).group(1)
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><linearGradient id="v" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1c7c8a"/><stop offset=".5" stop-color="#0d2c50"/><stop offset="1" stop-color="#0a1a30"/></linearGradient></defs>'
            f'<rect width="48" height="48" rx="24" fill="url(#v)"/><g transform="translate(10.8 10.8) scale(1.1)" fill="none" stroke="#8ff5e4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{traco}</g></svg>')


def cores(tema):
    """As cores do tema, lidas de css/tokens.css. O escuro troca só o que muda."""
    texto = (WEB / "css/tokens.css").read_text(encoding="utf-8")
    claro, escuro = texto.split('[data-tema="escuro"]', 1)
    ler = lambda t: dict(re.findall(r"--([\w-]+):\s*(#[0-9a-f]{6});", t))
    return {**ler(claro), **(ler(escuro) if tema == "escuro" else {})}


def logo(tema, empilhada=False):
    """A logo em SVG, sem fonte e sem variável: símbolo de 28 e nome de 17 px, as medidas de .marca em css/base.css."""
    cor = cores(tema)
    simbolo = re.search(r"SIMBOLO = '<svg[^>]*>(.*)</svg>'", (WEB / "js/componentes/tema.js").read_text(encoding="utf-8")).group(1)
    simbolo = re.sub(r'style="(fill|stroke):var\(--([\w-]+)\)"', lambda m: f'{m[1]}="{cor[m[2]]}"', simbolo)
    nome = (FONTE / "nome.svg").read_text(encoding="utf-8")
    larg, alt = map(int, re.search(r'viewBox="0 0 (\d+) (\d+)"', nome).groups())
    titulo, traco = re.search(r"<title>(.*?)</title>", nome).group(1), re.search(r'd="([^"]+)"', nome).group(1)
    n = lambda v: f"{v:.2f}".rstrip("0").rstrip(".")
    # descida do p e do q: 0,22 em abaixo da linha de base
    if empilhada:
        lado, corpo = 56, 20
        l, a = larg * corpo / 1000, alt * corpo / 1000
        caixa, xs, ys, xn, yn = (l, lado + 14 + a + 0.22 * corpo), (l - lado) / 2, 0, 0, lado + 14
    else:
        lado, corpo = 28, 17
        l, a = larg * corpo / 1000, alt * corpo / 1000
        caixa, xs, ys, xn, yn = (lado + 8 + l, lado), 0, 0, lado + 8, (lado - a) / 2
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n(caixa[0])} {n(caixa[1])}" role="img"><title>{titulo}</title>'
            f'<g transform="translate({n(xs)} {n(ys)}) scale({n(lado / 32) if empilhada else lado / 32})">{simbolo}</g>'
            f'<path transform="translate({n(xn)} {n(yn)}) scale({corpo / 1000})" fill="{cor["tinta"]}" d="{traco}"/></svg>\n')


def main():
    provas = Path(sys.argv[sys.argv.index("--provas") + 1]) if "--provas" in sys.argv else None
    SAIDA.mkdir(exist_ok=True)
    icone, simples, mono = ((FONTE / f).read_text(encoding="utf-8") for f in ("icone.svg", "simples.svg", "monocromatico.svg"))
    for tema in ("claro", "escuro"):
        for nome, empilhada in (("logo", False), ("logo-empilhada", True)):
            (SAIDA / f"{nome}-{tema}.svg").write_text(logo(tema, empilhada), encoding="utf-8", newline="\n")
    # a marca inteira cabe no círculo de 80% do lado, com a lateral das barras
    seguro = ate_a_borda(icone, 0.94)
    pedidos = [(f"icone-{t}.png", icone, t) for t in TAMANHOS]
    pedidos += [(f"icone-maskable-{t}.png", seguro, t) for t in (192, 512)]
    pedidos += [("icone-monochrome-512.png", mono, 512), ("apple-touch-icon.png", ate_a_borda(icone), 180)]
    pedidos += [(f"atalho-{n}.png", atalho(n), 96) for n in ATALHOS]

    with sync_playwright() as p:
        # sem placa de vídeo: com ela, o mesmo desenho sai com pontos diferentes a cada vez
        nav = p.chromium.launch(channel="chrome", args=["--disable-gpu"])
        pg = nav.new_page(viewport={"width": 1024, "height": 1024})
        dados = lambda corpo, tipo: f"data:{tipo};base64,{base64.b64encode(corpo).decode()}"

        def desenhar(svg, lado):
            pg.set_content(f'<body style="margin:0"><img id="i" style="display:block" width="{lado}" height="{lado}" src="{dados(svg.encode(), "image/svg+xml")}">')
            pg.evaluate("document.getElementById('i').decode()")
            # o que vai até a borda sai sem canal de transparência: o iPhone pinta de preto o que for transparente
            return pg.screenshot(clip={"x": 0, "y": 0, "width": lado, "height": lado}, omit_background='class="borda"' in svg or svg in (mono, simples) or "<g transform" in svg)

        for nome, svg, lado in pedidos:
            (SAIDA / nome).write_bytes(desenhar(svg, lado))
        larg, alt = COMPARTILHAR
        pg.set_viewport_size({"width": larg, "height": alt})
        pg.set_content(f'<body style="margin:0;height:100vh;display:grid;place-items:center;background:{cores("claro")["fundo"]}"><img id="i" height="300" src="{dados(logo("claro", True).encode(), "image/svg+xml")}">')
        pg.evaluate("document.getElementById('i').decode()")
        (SAIDA / "compartilhar.png").write_bytes(pg.screenshot())
        pg.set_viewport_size({"width": 1024, "height": 1024})
        # ICO com 1 imagem PNG de 32 px dentro
        png = desenhar(icone, 32)
        (WEB / "favicon.ico").write_bytes(struct.pack("<HHH", 0, 1, 1) + struct.pack("<BBBBHHII", 32, 32, 0, 0, 1, 32, len(png), 22) + png)
        (WEB / "favicon.svg").write_text(simples.strip(), encoding="utf-8", newline="\n")

        if provas:
            provas.mkdir(parents=True, exist_ok=True)
            img = lambda nome, lado, estilo="": f'<figure><img width="{lado}" height="{lado}" style="{estilo}" src="{dados((SAIDA / nome).read_bytes(), "image/png")}"><figcaption>{nome}</figcaption></figure>'
            base = "<style>body{margin:0;padding:24px;background:linear-gradient(90deg,#e9f0f3 50%,#0a1524 50%);font:13px system-ui;color:#7a8b92;display:flex;flex-wrap:wrap;gap:20px;align-items:end}figure{margin:0;position:relative}figcaption{margin-top:6px}</style>"

            def folha(nome, corpo, largura, altura):
                pg.set_viewport_size({"width": largura, "height": altura})
                pg.set_content(base + corpo)
                pg.wait_for_timeout(150)
                pg.screenshot(path=str(provas / nome))

            pequenos = [t for t in TAMANHOS if t <= 256]
            folha("icones-pequenos.png", "".join(img(f"icone-{t}.png", t) for t in pequenos), 1180, 660)
            folha("icones-escuro.png", "<style>body{background:#0a1524}</style>" + "".join(img(f"icone-{t}.png", t) for t in pequenos), 1180, 660)
            circulo = '<i style="position:absolute;left:51.2px;top:51.2px;width:409.6px;height:409.6px;border-radius:50%;outline:2px dashed #fff"></i>'
            mask = lambda e: img("icone-maskable-512.png", 512, e)
            folha("maskable-mascaras.png", mask("border-radius:50%") + mask("border-radius:22%") + mask("border-radius:50% 50% 8% 50%") + mask("").replace("</figure>", circulo + "</figure>"), 1120, 1160)
            folha("monochrome-e-apple.png", img("icone-monochrome-512.png", 512, "background:#14606b;border-radius:50%") + img("apple-touch-icon.png", 180) + img("apple-touch-icon.png", 180, "border-radius:22%") + "".join(img(f"atalho-{n}.png", 96) for n in ATALHOS), 1180, 720)
            pg.set_viewport_size({"width": 512, "height": 512})
            for t in (512, 1024):
                (provas / f"icone-{t}.png").write_bytes((SAIDA / f"icone-{t}.png").read_bytes())
            for escuro in (False, True):
                fundo = "#0a1524" if escuro else "#e9f0f3"
                folha(f"simples-{'escuro' if escuro else 'claro'}.png", f"<style>body{{background:{fundo}}}</style>" + "".join(f'<img width="{t}" height="{t}" src="{dados(simples.encode(), "image/svg+xml")}">' for t in (16, 24, 32, 48, 96)), 420, 150)
        nav.close()
    for f in sorted([*SAIDA.glob("*.png"), *SAIDA.glob("logo*.svg"), WEB / "favicon.ico", WEB / "favicon.svg"]):
        print(f"{f.name:28} {f.stat().st_size:8} bytes")


if __name__ == "__main__":
    main()
