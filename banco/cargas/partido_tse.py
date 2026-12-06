# banco/cargas/partido_tse.py
# Gera 0300_partido.sql a partir da lista de partidos registrados no TSE.
# Fonte oficial: https://www.tse.jus.br/partidos/partidos-registrados-no-tse
# Em 06/12/2026 a página recusou o acesso automático (403). Passo manual:
#   1. Abrir a página no navegador e copiar a tabela (sigla, nome, número) para um CSV com ";" e cabeçalho
#      sigla;nome;numero, em UTF-8.
#   2. Rodar: py -3.12 -I banco/cargas/partido_tse.py <arquivo.csv> <data da consulta AAAA-MM-DD>
# O script não tem lista própria: sem o arquivo do TSE, não gera nada.
import csv
import re
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
FONTE = "https://www.tse.jus.br/partidos/partidos-registrados-no-tse"


def q(v):
    return "'" + str(v).replace("'", "''") + "'"


def main():
    if len(sys.argv) != 3:
        sys.exit("Uso: partido_tse.py <arquivo.csv> <data da consulta AAAA-MM-DD>")
    arquivo, data = Path(sys.argv[1]), sys.argv[2]
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", data):
        sys.exit("Data no formato AAAA-MM-DD.")
    with arquivo.open(encoding="utf-8-sig", newline="") as f:
        linhas = [{k.strip().lower(): (v or "").strip() for k, v in r.items()} for r in csv.DictReader(f, delimiter=";")]
    erros = [r for r in linhas if not r.get("sigla") or not r.get("nome") or not re.fullmatch(r"[1-9]\d", r.get("numero", ""))]
    if erros:
        sys.exit(f"{len(erros)} linha(s) sem sigla, nome ou número de 2 dígitos. Primeira: {erros[0]}")
    if len({r['numero'] for r in linhas}) != len(linhas) or len({r['sigla'] for r in linhas}) != len(linhas):
        sys.exit("Sigla ou número repetido no arquivo.")
    sql = [f"-- Gerado por banco/cargas/partido_tse.py. Fonte: {FONTE}, consultada em {data}. Partidos: {len(linhas)}.",
           "insert into multiplica.partido (sigla, nome, numero) values",
           ",\n".join(f"  ({q(r['sigla'])}, {q(r['nome'])}, {q(r['numero'])})" for r in linhas),
           "on conflict (sigla) do update set nome = excluded.nome, numero = excluded.numero;"]
    (AQUI / "0300_partido.sql").write_text("\n".join(sql) + "\n", encoding="utf-8")
    print(f"Partidos: {len(linhas)}")


if __name__ == "__main__":
    main()
