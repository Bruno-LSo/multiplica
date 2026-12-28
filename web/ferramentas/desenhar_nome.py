# web/ferramentas/desenhar_nome.py
# Desenha o nome do produto em contorno (sem depender da fonte) e grava web/ferramentas/icones/nome.svg, a origem da logo.
# Só roda quando o nome ou a fonte muda. Fonte: web/fontes/Geist-Variable.woff2, peso 700, espaço entre letras de -0,02 em,
# igual a .marca em web/css/base.css. Nome: NOME_PRODUTO, em web/js/config.js.
# Precisa de fonttools e brotli. Uso: py -3.12 web/ferramentas/desenhar_nome.py
import re
from pathlib import Path

from fontTools.misc.transform import Transform
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

WEB = Path(__file__).resolve().parents[1]
ESPACO = -20  # milésimos de em


def main():
    nome = re.search(r"NOME_PRODUTO = '([^']+)'", (WEB / "js/config.js").read_text(encoding="utf-8")).group(1)
    fonte = instantiateVariableFont(TTFont(WEB / "fontes/Geist-Variable.woff2"), {"wght": 700})
    letras, mapa, largura = fonte.getGlyphSet(), fonte.getBestCmap(), 0
    altura = fonte["OS/2"].sCapHeight
    caneta = SVGPathPen(letras, ntos=lambda n: f"{n:.0f}")
    for x in nome:
        # o eixo y da fonte sobe; o do SVG desce. A linha de base fica na altura da maiúscula
        letras[mapa[ord(x)]].draw(TransformPen(caneta, Transform(1, 0, 0, -1, largura, altura)))
        largura += letras[mapa[ord(x)]].width + ESPACO
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {largura - ESPACO} {altura}">'
           f'<title>{nome}</title><path d="{caneta.getCommands()}"/></svg>\n')
    (WEB / "ferramentas/icones/nome.svg").write_text(svg, encoding="utf-8", newline="\n")
    print(f"{nome}: {largura - ESPACO} x {altura}, {len(svg)} bytes")


if __name__ == "__main__":
    main()
