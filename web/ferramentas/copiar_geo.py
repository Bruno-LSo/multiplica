# web/ferramentas/copiar_geo.py
# Copia a malha dos municípios de app/dados/geo/ para web/dados/geo/, um arquivo por UF,
# com o nome e a população (Censo 2022) de cada município, de app/dados/municipios.json.
# A UF com município mais novo que a malha do protótipo sai inteira de malha_ibge/<UF>.json, a malha atual do IBGE: os
# vizinhos cederam área, e misturar as 2 deixaria um por cima do outro. Hoje, só MT (Boa Esperança do Norte, de 2025).
# O mapa da web carrega só a UF que a campanha usa, na hora em que a pessoa abre o Mapa.
# Uso: py -3.12 web/ferramentas/copiar_geo.py
#      py -3.12 web/ferramentas/copiar_geo.py --baixar MT   (busca de novo a malha da UF no IBGE)
import gzip
import json
import pathlib
import sys
import urllib.request

RAIZ = pathlib.Path(__file__).resolve().parents[2]
ORIGEM = RAIZ / "app" / "dados" / "geo"
NOVA = pathlib.Path(__file__).resolve().parent / "malha_ibge"
DESTINO = RAIZ / "web" / "dados" / "geo"
IBGE = "https://servicodados.ibge.gov.br/api/v4/malhas/estados/{}?formato=application/vnd.geo%2Bjson&qualidade=minima&intrarregiao=municipio"
# município sem Censo 2022, e os que cederam área a ele: (população, ano da estimativa do IBGE). Igual a POPULACAO_ESTIMADA, em banco/cargas/gerar_cargas.py
ESTIMADA = {"5101837": (5877, 2025), "5106240": (9760, 2025), "5107925": (124665, 2025)}


def baixar(uf):
    with urllib.request.urlopen(IBGE.format(uf), timeout=60) as r:
        corpo = r.read()
    if corpo[:2] == b"\x1f\x8b":
        corpo = gzip.decompress(corpo)
    n = len(json.loads(corpo)["features"])
    (NOVA / f"{uf}.json").write_bytes(corpo)
    print(f"{uf}: malha do IBGE com {n} municípios")


def anel(pontos):
    """3 casas, como o resto da malha, sem repetir o ponto que o arredondamento juntou"""
    saida = []
    for p in pontos:
        q = [round(p[0], 3), round(p[1], 3)]
        if not saida or q != saida[-1]:
            saida.append(q)
    return saida


def arredondar(g):
    pol = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
    # anel com menos de 4 pontos perdeu a área no arredondamento
    pol = [[a for a in map(anel, p) if len(a) >= 4] for p in pol]
    pol = [p for p in pol if p]
    return {"type": "Polygon", "coordinates": pol[0]} if len(pol) == 1 else {"type": "MultiPolygon", "coordinates": pol}


def malha(arq):
    nova = NOVA / arq.name
    if not nova.exists():
        return [(str(f["id"]), f["geometry"]) for f in json.loads(arq.read_text(encoding="utf-8"))["features"]]
    fs = json.loads(nova.read_text(encoding="utf-8"))["features"]
    return sorted((str(f["properties"]["codarea"]), arredondar(f["geometry"])) for f in fs)


def main():
    base = json.loads((RAIZ / "app" / "dados" / "municipios.json").read_text(encoding="utf-8"))
    # municipios: { UF: [[cod, nome, populacao, ...], ...] }
    info = {str(m[0]): (m[1], m[2]) for lista in base["municipios"].values() for m in lista}
    DESTINO.mkdir(parents=True, exist_ok=True)
    total, sem = 0, []
    for arq in sorted(ORIGEM.glob("*.json")):
        saida = []
        for cod, geometria in malha(arq):
            if cod not in info:
                sem.append(cod)
                continue
            nome, pop = info[cod]
            dados = {"nome": nome, "pop": pop}
            if cod in ESTIMADA:
                dados["pop"], dados["ano"] = ESTIMADA[cod]
            saida.append({"type": "Feature", "id": cod, "properties": dados, "geometry": geometria})
        (DESTINO / arq.name).write_text(json.dumps({"type": "FeatureCollection", "uf": arq.stem, "features": saida},
                                                   ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")
        total += len(saida)
        print(f"{arq.stem}: {len(saida)} municípios")
    print(f"Total: {total} municípios em {len(list(DESTINO.glob('*.json')))} arquivos.")
    if sem:
        print(f"Sem nome ou população: {len(sem)} ({', '.join(sem[:10])})")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--baixar"]:
        for uf in sys.argv[2:]:
            baixar(uf)
    main()
