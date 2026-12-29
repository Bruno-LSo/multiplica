# web/ferramentas/contraste.py
# Mede o contraste WCAG de tokens.css nos 2 temas, sobre o PIOR fundo.
# O vidro é translúcido: a cor real sai da soma fundo + luz do fundo vivo (na força máxima, no centro dela)
# + vidro + brilho de dentro + luz do ponteiro. O script mede sem luz e com cada uma das 3 luzes, e guarda a menor razão.
# O brilho vale inteiro na borda e some no meio: cada superfície é medida com ele e sem ele.
# As manchas de luz se cruzam nas pontas; navegador.py confere isso no pixel (grupo fundo).
# Mede também a superfície opaca do navegador sem backdrop-filter (bloco @supports).
# Uso: py -3.12 -I web/ferramentas/contraste.py web/css/tokens.css [--tabela]
import re
import sys


def cor(v):
    v = v.strip()
    if re.fullmatch(r"#[0-9a-f]{6}", v):
        return tuple(int(v[i:i + 2], 16) for i in (1, 3, 5)) + (1.0,)
    m = re.fullmatch(r"rgba\((\d+), (\d+), (\d+), ([\d.]+)\)", v)
    return (int(m[1]), int(m[2]), int(m[3]), float(m[4])) if m else None


def declaracoes(bloco):
    return {k: v for k, v in re.findall(r"--([a-z0-9-]+):\s*([^;]+);", bloco)}


def ler(caminho):
    css = open(caminho, encoding="utf-8").read()
    claro = declaracoes(re.search(r":root \{(.*?)\n\}", css, re.S).group(1))
    escuro = {**claro, **declaracoes(re.search(r':root\[data-tema="escuro"\] \{(.*?)\n\}', css, re.S).group(1))}
    sem = re.search(r"@supports not .*?\{\n(.*?)\n\}", css, re.S).group(1)
    op_claro = {**claro, **declaracoes(re.search(r":root \{(.*?)\}", sem).group(1))}
    op_escuro = {**escuro, **declaracoes(re.search(r':root\[data-tema="escuro"\] \{(.*?)\}', sem).group(1))}
    return {"claro": claro, "escuro": escuro, "claro opaco": op_claro, "escuro opaco": op_escuro}


def sobre(topo, base):
    a = topo[3]
    return tuple(topo[i] * a + base[i] * (1 - a) for i in range(3)) + (1.0,)


def lum(c):
    x = [v / 255 for v in c[:3]]
    x = [v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4 for v in x]
    return 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2]


def razao(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def fundos(t):
    """As cores que podem estar atrás do vidro: o fundo sem luz e o centro de cada luz, na força máxima."""
    luzes = [cor(t[f"luz-{i}"])[:3] + (float(t[f"luz-{i}-forca"]),) for i in (1, 2, 3)]
    return [cor(t["fundo"])] + [sobre(luz, cor(t["fundo"])) for luz in luzes]


# pilha de superfícies, de baixo para cima, sobre cada fundo possível
SUPERFICIES = {
    "fundo": [],
    "vidro": ["vidro"],
    "vidro com ponteiro": ["vidro", "luz-ponteiro"],
    "vidro com brilho": ["vidro", "brilho"],
    "peça no vidro": ["vidro", "vidro-2"],
    "cheio no vidro": ["vidro", "cheio"],
    "campo no vidro": ["vidro", "campo"],
    "marca suave no vidro": ["vidro", "multiplica-suave"],
    "coral suave no vidro": ["vidro", "abraco-suave"],
    "vidro forte": ["vidro-forte"],
    "vidro forte com brilho": ["vidro-forte", "brilho"],
    "peça no vidro forte": ["vidro-forte", "vidro-2"],
    "cheio no vidro forte": ["vidro-forte", "cheio"],
    "campo no vidro forte": ["vidro-forte", "campo"],
    "marca suave no vidro forte": ["vidro-forte", "multiplica-suave"],
    "coral suave no vidro forte": ["vidro-forte", "abraco-suave"],
}
TUDO = [s for s in SUPERFICIES if "suave" not in s]
SO_VIDRO = [s for s in TUDO if s != "fundo"]
# (cor, superfícies, mínimo): 4,5 para texto e estado; 3 para borda de controle e ícone
PARES = [
    # direto sobre o fundo com luz só vão a tinta cheia e a borda de controle na tinta 2 (bloco "material" de base.css)
    ("tinta", list(SUPERFICIES), 4.5), ("tinta-2", [s for s in SUPERFICIES if s != "fundo"], 4.5), ("tinta-2", ["fundo"], 3.0), ("tinta-3", SO_VIDRO, 4.5),
    ("multiplica", SO_VIDRO + ["marca suave no vidro", "marca suave no vidro forte"], 4.5),
    ("abraco", SO_VIDRO + ["coral suave no vidro", "coral suave no vidro forte"], 4.5),
    ("alerta", SO_VIDRO, 4.5), ("critico", SO_VIDRO, 4.5), ("bom", SO_VIDRO, 4.5),
    ("linha-forte", SO_VIDRO, 3.0), ("foco", TUDO, 3.0),
    ("grafico-1", ["vidro", "vidro com ponteiro"], 3.0), ("grafico-2", ["vidro", "vidro com ponteiro"], 3.0), ("grafico-foco", ["vidro", "vidro com ponteiro"], 3.0),
]
# pares de cor cheia, sem vidro
CHEIOS = [("no-botao", "botao", 4.5), ("na-critico", "critico", 4.5), ("na-multiplica", "multiplica-vivo", 4.5),
          ("tinta", "solido", 4.5), ("tinta-2", "solido", 4.5), ("tinta-3", "solido", 4.5)] + [("na-avatar", f"avatar-{i}", 4.5) for i in range(1, 6)]


def medir(temas):
    linhas = []
    for tema, t in temas.items():
        base = fundos(t)
        # atrás da barra e da janela passa conteúdo: o pior é o botão cheio
        atras = base + [cor(t["botao"]), cor(t["solido"])]
        for nome, supers, minimo in PARES:
            for s in supers:
                pior = min(razao(cor(t[nome]), _pilha(t, s, b)) for b in (atras if "forte" in s else base))
                linhas.append((tema, nome, s, pior, minimo))
        for a, b, minimo in CHEIOS:
            linhas.append((tema, a, b, razao(cor(t[a]), cor(t[b])), minimo))
    return linhas


def _pilha(t, superficie, base):
    c = base
    for camada in SUPERFICIES[superficie]:
        c = sobre(cor(t[camada]), c)
    return c


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    linhas = medir(ler(sys.argv[1]))
    falhas = [x for x in linhas if x[3] < x[4]]
    virgula = lambda n: f"{n:.2f}".replace(".", ",")  # noqa: E731
    if "--tabela" in sys.argv:
        print("| Tema | Cor | Sobre | Menor razão | Mínimo |\n|---|---|---|---:|---:|")
        for tema, a, b, r, m in linhas:
            print(f"| {tema} | {a} | {b} | {virgula(int(r * 100) / 100)}:1 | {virgula(m)}:1 |")
    else:
        for tema, a, b, r, m in linhas:
            print(f"{tema:13} {a:14} sobre {b:27} {r:5.2f}:1  mínimo {m}  {'ok' if r >= m else 'FALHA'}")
    print(f"\nPares medidos: {len(linhas)}. Abaixo do mínimo: {len(falhas)}.")
    sys.exit(1 if falhas else 0)
