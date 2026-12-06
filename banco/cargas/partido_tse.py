# banco/cargas/partido_tse.py
# Gera 0300_partido.sql a partir do arquivo de candidaturas dos dados abertos do TSE.
# Fonte: https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_<ANO>.zip
# Limite: o arquivo traz os partidos com candidatura no ano, não o cadastro de partidos registrados.
# Uso: py -3.12 -I banco/cargas/partido_tse.py <consulta_cand_ANO.zip> <data do download AAAA-MM-DD>
# O zip fica fora do repositório: traz dado pessoal de candidato. O script lê só NR, SG e NM do partido.
import csv
import io
import re
import sys
import zipfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
URL = "https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_{ano}.zip"


def q(v):
    return "'" + str(v).replace("'", "''") + "'"


def partidos(z, nomes):
    """Valores distintos de (NR_PARTIDO, SG_PARTIDO, NM_PARTIDO) nos CSVs indicados."""
    achados = set()
    for nome in nomes:
        with z.open(nome) as bruto:
            leitor = csv.DictReader(io.TextIOWrapper(bruto, encoding="latin-1", newline=""), delimiter=";")
            for r in leitor:
                achados.add((r["NR_PARTIDO"].strip(), r["SG_PARTIDO"].strip(), r["NM_PARTIDO"].strip()))
    return achados


def main():
    if len(sys.argv) != 3:
        sys.exit("Uso: partido_tse.py <consulta_cand_ANO.zip> <data do download AAAA-MM-DD>")
    arquivo, data = Path(sys.argv[1]), sys.argv[2]
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", data):
        sys.exit("Data no formato AAAA-MM-DD.")
    ano = re.search(r"consulta_cand_(\d{4})\.zip$", arquivo.name)
    if not ano:
        sys.exit("O nome do arquivo deve ser consulta_cand_<ANO>.zip.")
    ano = ano.group(1)
    with zipfile.ZipFile(arquivo) as z:
        todos = [n for n in z.namelist() if n.lower().endswith(".csv")]
        brasil = [n for n in todos if n.endswith("_BRASIL.csv")]
        estados = [n for n in todos if not n.endswith("_BRASIL.csv")]
        if not brasil and not estados:
            sys.exit("O zip não tem CSV de candidaturas.")
        # 1º caminho: o CSV do Brasil. 2º caminho: a soma dos CSVs por UF. Os dois têm de bater.
        a = partidos(z, brasil) if brasil else None
        b = partidos(z, estados) if estados else None
    if a is not None and b is not None and a != b:
        sys.exit(f"O CSV do Brasil e os CSVs por UF não batem: só no Brasil {sorted(a - b)}, só nas UFs {sorted(b - a)}.")
    linhas = sorted(a if a is not None else b, key=lambda t: int(t[0]) if t[0].isdigit() else 0)
    erros = [t for t in linhas if not re.fullmatch(r"[1-9]\d", t[0]) or not t[1] or not t[2]]
    if erros:
        sys.exit(f"{len(erros)} partido(s) sem sigla, nome ou número de 2 dígitos. Primeiro: {erros[0]}")
    if len({t[0] for t in linhas}) != len(linhas):
        sys.exit("Número de partido repetido com sigla ou nome diferente.")
    if len({t[1] for t in linhas}) != len(linhas):
        sys.exit("Sigla de partido repetida com número ou nome diferente.")
    fonte = URL.format(ano=ano)
    sql = [f"-- Gerado por banco/cargas/partido_tse.py. Fonte: {fonte}, baixado em {data}.",
           f"-- Partidos com candidatura em {ano}: {len(linhas)}. Não é o cadastro de partidos registrados.",
           "insert into multiplica.partido (sigla, nome, numero) values",
           ",\n".join(f"  ({q(sg)}, {q(nm)}, {q(nr)})" for nr, sg, nm in linhas),
           "on conflict (sigla) do update set nome = excluded.nome, numero = excluded.numero;"]
    (AQUI / "0300_partido.sql").write_text("\n".join(sql) + "\n", encoding="utf-8")
    print(f"Ano {ano}. CSV do Brasil: {len(a) if a is not None else '-'}. CSVs por UF: {len(b) if b is not None else '-'}. Partidos gravados: {len(linhas)}")


if __name__ == "__main__":
    main()
