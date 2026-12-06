# web/ferramentas/contraste.py
# Mede o contraste WCAG dos pares de cor de tokens.css nos 2 temas.
# Uso: py -3.12 -I web/ferramentas/contraste.py web/css/tokens.css
import re
import sys


def ler(caminho):
    css = open(caminho, encoding="utf-8").read()
    blocos = {"claro": re.search(r":root \{(.*?)\n\}", css, re.S).group(1),
              "escuro": re.search(r':root\[data-tema="escuro"\] \{(.*?)\n\}', css, re.S).group(1)}
    temas = {}
    for nome, bloco in blocos.items():
        temas[nome] = dict(re.findall(r"--([a-z0-9-]+):\s*(#[0-9a-f]{6})", bloco))
    temas["escuro"] = {**temas["claro"], **temas["escuro"]}
    return temas


def lum(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def razao(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


# (texto ou traço, fundo, mínimo)
PARES = [
    ("tinta", "fundo", 4.5), ("tinta", "superficie", 4.5), ("tinta", "superficie-2", 4.5),
    ("tinta-2", "fundo", 4.5), ("tinta-2", "superficie", 4.5), ("tinta-2", "superficie-2", 4.5),
    ("tinta-3", "fundo", 4.5), ("tinta-3", "superficie", 4.5),
    ("multiplica", "fundo", 4.5), ("multiplica", "superficie", 4.5), ("multiplica", "multiplica-suave", 4.5),
    ("abraco", "fundo", 4.5), ("abraco", "superficie", 4.5), ("abraco", "abraco-suave", 4.5),
    ("alerta", "superficie", 4.5), ("critico", "superficie", 4.5), ("bom", "superficie", 4.5),
    ("na-multiplica", "multiplica-vivo", 4.5), ("fundo", "tinta", 4.5),
    ("linha-forte", "superficie", 3.0), ("linha-forte", "fundo", 3.0),
    ("tinta", "multiplica-suave", 4.5), ("tinta", "abraco-suave", 4.5),
]

if __name__ == "__main__":
    temas = ler(sys.argv[1])
    falhas = 0
    for tema, cores in temas.items():
        for a, b, minimo in PARES:
            r = razao(cores[a], cores[b])
            ok = r >= minimo
            falhas += not ok
            print(f"{tema:7} {a:16} sobre {b:17} {r:5.2f}:1  mínimo {minimo}  {'ok' if ok else 'FALHA'}")
    print(f"pares: {len(PARES) * 2}, falhas: {falhas}")
    sys.exit(1 if falhas else 0)
