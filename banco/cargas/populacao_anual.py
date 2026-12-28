# banco/cargas/populacao_anual.py
# Troca anual da população dos municípios. Baixa do IBGE a estimativa do ano pedido (SIDRA, tabela 6579, variável 9324),
# confere e grava, de uma vez: a migração e a volta, banco/cargas/populacao.json, a carga 0100 e a cópia do modo exemplo.
# Conferências: os mesmos municípios da base, todos com valor; soma igual ao total do Brasil e ao de cada UF, que o IBGE
# publica em consultas separadas; e nenhum município com variação acima do limite contra a população em uso.
# Uso: py -3.12 banco/cargas/populacao_anual.py 2026                     gera os arquivos
#      py -3.12 banco/cargas/populacao_anual.py 2026 --conferir          baixa de novo e compara com os arquivos, sem gravar
#      --nome 202701010940     data e hora no nome da migração nova (padrão: agora)
#      --limite 20             variação máxima por município, em %, para mais ou para menos (padrão: 12 por ano desde a base em uso)
#      --aceitar 1400282,...   municípios acima do limite que já foram conferidos na fonte
import argparse
import datetime
import gzip
import json
import pathlib
import re
import sys
import urllib.request

AQUI = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))  # com o python em -I, a pasta do script não entra sozinha
import gerar_cargas

RAIZ = AQUI.parents[1]
MIGRACOES, VOLTAS = RAIZ / "banco" / "migracoes", RAIZ / "banco" / "voltas"
DADOS, EXEMPLO = AQUI / "populacao.json", RAIZ / "web" / "exemplo" / "populacao.json"
VALORES = "https://apisidra.ibge.gov.br/values/t/6579/{}/v/9324/p/{}?formato=json"
PERIODOS = "https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos"
ENDERECO = "https://sidra.ibge.gov.br/tabela/6579"
milhar = lambda n: f"{n:,}".replace(",", ".")


def baixar(endereco):
    pedido = urllib.request.Request(endereco, headers={"User-Agent": "consulta-dados", "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(pedido, timeout=120) as r:
        corpo = r.read()
    return json.loads(gzip.decompress(corpo) if corpo[:2] == b"\x1f\x8b" else corpo)


def nivel(n, ano):
    return {l["D1C"]: l["V"] for l in baixar(VALORES.format(n, ano))[1:]}


def em_uso(ano):
    """população de cada município antes do ano pedido, e o ano dela: a base antiga e as migrações dos anos anteriores, na ordem"""
    pop, base = {str(cod): n for cod, n in gerar_cargas.populacao_antiga().items()}, 2022
    for arq in sorted(MIGRACOES.glob("*_populacao_[0-9][0-9][0-9][0-9].sql")):
        if int(arq.stem[-4:]) < ano:
            pop.update((c, int(n)) for c, n in re.findall(r"\('(\d{7})', (\d+)\)", arq.read_text(encoding="utf-8")))
            base = int(arq.stem[-4:])
    return pop, base


def conferir(ano, municipios, antes, limite, aceitos):
    erros = []
    if set(municipios) != set(antes):
        erros.append(f"municípios diferentes da base: a mais {sorted(set(municipios) - set(antes))[:9]}, a menos {sorted(set(antes) - set(municipios))[:9]}")
    sem = [c for c, v in municipios.items() if not str(v).isdigit() or int(v) <= 0]
    if sem:
        sys.exit(f"PAROU. {len(sem)} municípios sem população em {ano}: {sem[:9]}")
    pop = {c: int(v) for c, v in municipios.items()}
    soma, brasil = sum(pop.values()), int(nivel("n1/all", ano)["1"])
    if soma != brasil:
        erros.append(f"soma dos municípios {milhar(soma)}, total do Brasil {milhar(brasil)}")
    ufs = nivel("n3/all", ano)
    for uf, total in ufs.items():
        dela = sum(n for c, n in pop.items() if c[:2] == uf)
        if dela != int(total):
            erros.append(f"UF {uf}: soma {milhar(dela)}, total {milhar(int(total))}")
    variacao = sorted(((pop[c] / antes[c] - 1) * 100, c) for c in pop if antes.get(c))
    for v, c in variacao:
        if abs(v) > limite and c not in aceitos:
            erros.append(f"município {c}: de {milhar(antes[c])} para {milhar(pop[c])} ({v:+.1f}%), acima do limite de {limite:g}%")
    print(f"{milhar(len(pop))} municípios. Soma: {milhar(soma)}. Brasil: {milhar(brasil)}. UFs conferidas: {len(ufs)}.")
    print(f"Menor variação: {variacao[0][1]}, {variacao[0][0]:+.1f}%. Maior variação: {variacao[-1][1]}, {variacao[-1][0]:+.1f}%.")
    if erros:
        sys.exit("PAROU. Nada foi gravado.\n" + "\n".join(erros))
    return pop, soma


def valores(pop):
    """linhas de ('código', população), 6 por linha do arquivo"""
    pares = [f"('{c}', {n})" for c, n in sorted(pop.items())]
    return ",\n".join("  " + ", ".join(pares[i:i + 6]) for i in range(0, len(pares), 6))


def troca(pop):
    return ("update multiplica.municipio m set populacao = v.populacao\n  from (values\n" + valores(pop)
            + "\n) as v (cod_ibge, populacao)\n where m.cod_ibge = v.cod_ibge and m.populacao is distinct from v.populacao;\n")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    a = argparse.ArgumentParser()
    a.add_argument("ano", type=int)
    a.add_argument("--conferir", action="store_true")
    a.add_argument("--nome", default=datetime.datetime.now().strftime("%Y%m%d%H%M"))
    a.add_argument("--limite", type=float)
    a.add_argument("--aceitar", default="")
    a = a.parse_args()
    ano = a.ano

    periodo = next((p for p in baixar(PERIODOS) if p["id"] == str(ano)), None)
    if not periodo:
        sys.exit(f"PAROU. O IBGE ainda não publicou a estimativa de {ano} na tabela 6579.")
    publicada = datetime.datetime.strptime(periodo["modificacao"], "%d/%m/%Y").date().isoformat()
    antes, base = em_uso(ano)
    limite = a.limite or 12 * (ano - base)
    print(f"Base em uso: {base}. Limite de variação por município: {limite:g}%.")
    pop, soma = conferir(ano, nivel("n6/all", ano), antes, limite, set(a.aceitar.split(",")))

    ja = next(iter(MIGRACOES.glob(f"*_populacao_{ano}.sql")), None)
    nome = ja.name if ja else f"{a.nome}_populacao_{ano}.sql"
    migracao = f"""-- População dos municípios: estimativa do IBGE para {ano}. Gerado por banco/cargas/populacao_anual.py.
-- Fonte: SIDRA, tabela 6579, variável 9324. {milhar(len(pop))} municípios, {milhar(soma)} pessoas.

insert into multiplica.populacao_base (ano, publicada_em, fonte, endereco, municipios, soma)
values ({ano}, '{publicada}', 'IBGE, Estimativas de População', '{ENDERECO}', {len(pop)}, {soma});

{troca(pop)}
do $$ begin
  -- Banco novo: a tabela ainda está vazia, e a carga 0100 já traz estes valores.
  if exists (select 1 from multiplica.municipio)
     and (select (count(*), sum(populacao)) from multiplica.municipio) is distinct from (select (b.municipios::bigint, b.soma) from multiplica.populacao_base b where b.ano = {ano}) then
    raise exception 'a soma da população não confere com a do IBGE para {ano}';
  end if;
end $$;
"""
    volta = f"""-- Volta da população de {ano}: os valores que estavam em uso antes.
{troca({c: n for c, n in antes.items() if n != pop.get(c)})}
delete from multiplica.populacao_base where ano = {ano};
"""
    dados = json.dumps({"ano": ano, "fonte": "IBGE, Estimativas de População", "endereco": ENDERECO, "publicada_em": publicada,
                        "soma": soma, "municipios": dict(sorted(pop.items()))}, ensure_ascii=False, separators=(",", ":")) + "\n"
    saidas = {MIGRACOES / nome: migracao, VOLTAS / nome: volta, DADOS: dados, EXEMPLO: dados}

    if a.conferir:
        diferentes = [str(p.relative_to(RAIZ)) for p, texto in saidas.items() if not p.exists() or p.read_bytes() != texto.encode("utf-8")]
        if diferentes:
            sys.exit("DIFERENTE do que está gravado: " + ", ".join(diferentes))
        print(f"Os {len(saidas)} arquivos são iguais aos gravados.")
        return
    for p, texto in saidas.items():
        p.write_text(texto, encoding="utf-8", newline="\n")
        print(f"gravado: {p.relative_to(RAIZ)}")
    gerar_cargas.gerar()


if __name__ == "__main__":
    main()
