# web/ferramentas/copiar_geo.py
# Copia a malha dos municípios de app/dados/geo/ para web/dados/geo/, um arquivo por UF,
# com o nome e a população (Censo 2022) de cada município, de app/dados/municipios.json.
# O mapa da web carrega só a UF que a campanha usa, na hora em que a pessoa abre o Mapa.
# Uso: py -3.12 web/ferramentas/copiar_geo.py
import json
import pathlib

RAIZ = pathlib.Path(__file__).resolve().parents[2]
ORIGEM = RAIZ / "app" / "dados" / "geo"
DESTINO = RAIZ / "web" / "dados" / "geo"


def main():
    base = json.loads((RAIZ / "app" / "dados" / "municipios.json").read_text(encoding="utf-8"))
    # municipios: { UF: [[cod, nome, populacao, ...], ...] }
    info = {str(m[0]): (m[1], m[2]) for lista in base["municipios"].values() for m in lista}
    DESTINO.mkdir(parents=True, exist_ok=True)
    total, sem = 0, []
    for arq in sorted(ORIGEM.glob("*.json")):
        geo = json.loads(arq.read_text(encoding="utf-8"))
        saida = []
        for f in geo["features"]:
            cod = str(f["id"])
            if cod not in info:
                sem.append(cod)
                continue
            nome, pop = info[cod]
            saida.append({"type": "Feature", "id": cod, "properties": {"nome": nome, "pop": pop}, "geometry": f["geometry"]})
        (DESTINO / arq.name).write_text(json.dumps({"type": "FeatureCollection", "uf": arq.stem, "features": saida},
                                                   ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        total += len(saida)
        print(f"{arq.stem}: {len(saida)} municípios")
    print(f"Total: {total} municípios em {len(list(DESTINO.glob('*.json')))} arquivos.")
    if sem:
        print(f"Sem nome ou população: {len(sem)} ({', '.join(sem[:10])})")


if __name__ == "__main__":
    main()
