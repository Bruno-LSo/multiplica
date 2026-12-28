# banco/cargas/gerar_cargas.py
# Gera o SQL das tabelas de referência do schema multiplica.
#   0100_uf_municipio.sql: 27 UFs e 5.571 municípios, de app/dados/municipios.json (IBGE), com a
#     população de populacao.json, que populacao_anual.py troca a cada ano.
#   0200_referencia.sql: ddd, pais, cargo, segmento, canal, tipo_gasto, palavra_reservada e termo.
# Uso: py -3.12 -I banco/cargas/gerar_cargas.py [caminho do municipios.json]
# A carga de partido fica em partido_tse.py, a partir do arquivo baixado do TSE.
import json
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
ENTRADA = Path(sys.argv[1]) if __name__ == "__main__" and len(sys.argv) > 1 else AQUI.parent.parent / "app" / "dados" / "municipios.json"


def q(v):
    """Literal SQL de texto, ou null."""
    if v is None:
        return "null"
    return "'" + str(v).replace("'", "''") + "'"


# DDDs da Anatel (67) e a UF de cada um. O 61 atende o DF e parte de GO; fica no DF.
DDD_UF = {
    "SP": [11, 12, 13, 14, 15, 16, 17, 18, 19], "RJ": [21, 22, 24], "ES": [27, 28],
    "MG": [31, 32, 33, 34, 35, 37, 38], "PR": [41, 42, 43, 44, 45, 46], "SC": [47, 48, 49],
    "RS": [51, 53, 54, 55], "DF": [61], "GO": [62, 64], "TO": [63], "MT": [65, 66], "MS": [67],
    "AC": [68], "RO": [69], "BA": [71, 73, 74, 75, 77], "SE": [79], "PE": [81, 87], "AL": [82],
    "PB": [83], "RN": [84], "CE": [85, 88], "PI": [86, 89], "PA": [91, 93, 94], "AM": [92, 97],
    "RR": [95], "AP": [96], "MA": [98, 99],
}
# Lista do protótipo (app/js/cadastro.js), para conferir a carga.
DDD_PROTOTIPO = {11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45,
                 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83,
                 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99}

# País e DDI. Brasil primeiro. O tamanho do número segue o padrão E.164 (norm_celular), sem faixa por país.
PAISES = [
    ("BR", "Brasil", "55"), ("PT", "Portugal", "351"), ("US", "Estados Unidos", "1"), ("AR", "Argentina", "54"),
    ("PY", "Paraguai", "595"), ("UY", "Uruguai", "598"), ("BO", "Bolívia", "591"), ("CL", "Chile", "56"),
    ("PE", "Peru", "51"), ("CO", "Colômbia", "57"), ("VE", "Venezuela", "58"), ("EC", "Equador", "593"),
    ("MX", "México", "52"), ("CA", "Canadá", "1"), ("ES", "Espanha", "34"), ("IT", "Itália", "39"),
    ("FR", "França", "33"), ("DE", "Alemanha", "49"), ("GB", "Reino Unido", "44"), ("IE", "Irlanda", "353"),
    ("NL", "Países Baixos", "31"), ("BE", "Bélgica", "32"), ("CH", "Suíça", "41"), ("PL", "Polônia", "48"),
    ("JP", "Japão", "81"), ("CN", "China", "86"), ("IN", "Índia", "91"), ("IL", "Israel", "972"),
    ("AU", "Austrália", "61"), ("ZA", "África do Sul", "27"), ("AO", "Angola", "244"), ("MZ", "Moçambique", "258"),
    ("CV", "Cabo Verde", "238"),
]

# Os 9 cargos do protótipo (app/js/nucleo.js).
CARGOS = [
    ("presidente", "Presidente da República", "pais"), ("governador", "Governador", "uf"),
    ("senador", "Senador", "uf"), ("depfed", "Deputado Federal", "uf"), ("depest", "Deputado Estadual", "uf"),
    ("prefeito", "Prefeito", "municipio"), ("vereador", "Vereador", "municipio"),
    ("conselho", "Conselho profissional (CREA, CONFEA, OAB, CRM e outros)", "entidade"),
    ("interna", "Eleição interna (partido, sindicato, associação)", "entidade"),
]

# Área de atuação: lista fechada.
SEGMENTOS = [
    ("educacao", "Educação"), ("saude", "Saúde"), ("seguranca", "Segurança pública"), ("comercio", "Comércio"),
    ("industria", "Indústria"), ("agro", "Agropecuária e agricultura familiar"), ("servicos", "Serviços"),
    ("construcao", "Construção civil"), ("transporte", "Transporte e logística"), ("tecnologia", "Tecnologia"),
    ("cultura", "Cultura e arte"), ("esporte", "Esporte e lazer"), ("religiao", "Comunidade religiosa"),
    ("assistencia", "Assistência social"), ("meio_ambiente", "Meio ambiente"), ("servico_publico", "Serviço público"),
    ("profissional_liberal", "Profissional liberal"), ("estudante", "Estudante"), ("aposentado", "Aposentado"),
    ("movimento_social", "Movimento social e sindical"), ("cuidado", "Trabalho doméstico e cuidado"),
]

CANAIS = [("link", "Link de convite"), ("qr", "QR do convite"), ("evento", "Evento"),
          ("presencial", "Indicação presencial"), ("importacao", "Importação de planilha")]

# Os 9 tipos de gasto do protótipo (CIC.OBJETOS).
TIPOS_GASTO = [
    ("coordenacao", "Coordenação de militância contratada (pessoal de campanha)"),
    ("mobilizacao", "Mobilização de rua contratada (pessoal de campanha)"),
    ("espaco", "Aluguel de espaço para comitê ou evento"),
    ("impulsionamento", "Impulsionamento nas redes sociais"),
    ("transporte", "Transporte e combustível para agenda"),
    ("material", "Produção ou distribuição de material de campanha"),
    ("evento", "Estrutura de evento (som, palco, alimentação)"),
    ("apoio", "Apoio político sem valor (compromisso de agenda e indicação)"),
    ("outros", "Outros gastos da campanha"),
]

# Município que o Censo 2022 não mede como ele é hoje: vale a 1ª estimativa do IBGE depois da instalação do município novo
# (SIDRA, tabela 6579, variável 9324, ano 2025). código: (população em app/dados/municipios.json, estimativa).
# Boa Esperança do Norte (MT) foi instalado em 01/01/2025, com área que era de Sorriso e de Nova Ubiratã.
POPULACAO_ESTIMADA = {5101837: (0, 5877), 5107925: (110635, 124665), 5106240: (11530, 9760)}

# Slugs proibidos: rotas, arquivos e pastas do site, pastas do projeto e nomes que confundem. É a única lista escrita à
# mão: publicacao/rotas.mjs e web/js/regras.js têm uma cópia, e os testes delas comparam com a carga gerada aqui.
RESERVADAS = [
    "app", "entrar", "sair", "api", "convite", "admin", "login", "logout", "cadastro", "conta", "ajuda", "suporte",
    "termos", "privacidade", "sobre", "contato", "index", "css", "js", "img", "imagens", "dados", "vendor", "assets",
    "static", "favicon", "robots", "sitemap", "manifest", "sw", "www", "mail", "status", "health", "multiplica",
    "multiplique", "multipliqueai", "partido", "frente", "campanha", "organizacao", "suporte-multiplica",
    "404", "erro", "exemplo", "fontes", "ferramentas", "integracao", "publicacao", "testes",
]

# Texto do consentimento, versão 1. Situação: a validar com advogado.
TERMOS = [
    ("cadastro", "Autorizo esta campanha a guardar o meu nome, o meu celular, a minha cidade e os outros dados que eu "
                 "informar aqui, para organizar a rede de apoio. Sei que estes dados mostram a minha opinião política. "
                 "Posso pedir a exclusão do meu cadastro quando quiser, pelo meu link. A campanha atende em até 48 horas."),
    ("mensagens", "Autorizo esta campanha a falar comigo por mensagem no celular que informei. Posso cancelar quando quiser."),
    ("organizacao", "Autorizo a organização que apoia esta candidatura a ver o meu cadastro. Posso cancelar quando quiser."),
]


def populacao_antiga():
    """população por município antes da 1ª troca anual: Censo 2022 e as 3 estimativas de POPULACAO_ESTIMADA"""
    pop = {}
    for lista in json.loads(ENTRADA.read_text(encoding="utf-8"))["municipios"].values():
        for m in lista:
            censo, estimada = POPULACAO_ESTIMADA.get(m[0], (m[2], m[2]))
            assert (m[2] or 0) == (censo or 0), f"{m[1]} mudou na base: confira POPULACAO_ESTIMADA"
            pop[m[0]] = estimada
    return pop


def gerar():
    dados = json.loads(ENTRADA.read_text(encoding="utf-8"))
    estados = dados["estados"]
    municipios = [(uf, m) for uf, lista in dados["municipios"].items() for m in lista]
    assert len(estados) == 27, f"esperava 27 UFs, veio {len(estados)}"
    assert len(municipios) == 5571, f"esperava 5.571 municípios, veio {len(municipios)}"
    # a população vem da última troca anual (populacao_anual.py)
    base = json.loads((AQUI / "populacao.json").read_text(encoding="utf-8"))
    for _, m in municipios:
        m[2] = base["municipios"][str(m[0])]
    assert all(m[2] for _, m in municipios), "município sem população"
    ufs = {e["sigla"] for e in estados}
    assert all(uf in ufs for uf, _ in municipios), "município com UF fora da lista"

    linhas = [f"-- Gerado por banco/cargas/gerar_cargas.py. Fonte: IBGE, API de localidades e estimativa da população para {base['ano']} (SIDRA, tabela 6579).",
              "insert into multiplica.uf (sigla, cod_ibge, nome, regiao) values"]
    linhas.append(",\n".join(f"  ({q(e['sigla'])}, {q(str(e['id']))}, {q(e['nome'])}, {q(e['regiao'])})"
                             for e in sorted(estados, key=lambda e: e["id"])) + "\non conflict (sigla) do nothing;")
    linhas.append("insert into multiplica.municipio (cod_ibge, nome, uf, populacao, regiao_imediata, regiao_intermediaria) values")
    # Formato de cada município: [código IBGE, nome, população, cód. imediata, imediata, cód. intermediária, intermediária]
    linhas.append(",\n".join(f"  ({q(str(m[0]))}, {q(m[1])}, {q(uf)}, {m[2] if m[2] is not None else 'null'}, {q(m[4])}, {q(m[6])})"
                             for uf, m in sorted(municipios, key=lambda x: x[1][0])) + "\non conflict (cod_ibge) do nothing;")
    (AQUI / "0100_uf_municipio.sql").write_text("\n".join(linhas) + "\n", encoding="utf-8", newline="\n")

    ddds = sorted((d, uf) for uf, lista in DDD_UF.items() for d in lista)
    assert len(ddds) == 67 and {d for d, _ in ddds} == DDD_PROTOTIPO, "lista de DDD diferente da do protótipo"
    assert len(PAISES) >= 30 and PAISES[0][0] == "BR"
    assert 15 <= len(SEGMENTOS) <= 25

    r = ["-- Gerado por banco/cargas/gerar_cargas.py. Listas fixas de referência."]
    r.append("insert into multiplica.ddd (ddd, uf) values\n" +
             ",\n".join(f"  ({q(str(d))}, {q(uf)})" for d, uf in ddds) + "\non conflict (ddd) do nothing;")
    r.append("insert into multiplica.pais (iso2, nome, ddi, ordem) values\n" +
             ",\n".join(f"  ({q(i)}, {q(n)}, {q(d)}, {k})" for k, (i, n, d) in enumerate(PAISES, 1)) +
             "\non conflict (iso2) do nothing;")
    r.append("insert into multiplica.cargo (chave, nome, abrangencia, ordem) values\n" +
             ",\n".join(f"  ({q(c)}, {q(n)}, {q(a)}, {k})" for k, (c, n, a) in enumerate(CARGOS, 1)) +
             "\non conflict (chave) do nothing;")
    r.append("insert into multiplica.segmento (chave, nome, ordem) values\n" +
             ",\n".join(f"  ({q(c)}, {q(n)}, {k})" for k, (c, n) in enumerate(SEGMENTOS, 1)) +
             "\non conflict (chave) do nothing;")
    r.append("insert into multiplica.canal (chave, nome) values\n" +
             ",\n".join(f"  ({q(c)}, {q(n)})" for c, n in CANAIS) + "\non conflict (chave) do nothing;")
    r.append("insert into multiplica.tipo_gasto (chave, nome, ordem) values\n" +
             ",\n".join(f"  ({q(c)}, {q(n)}, {k})" for k, (c, n) in enumerate(TIPOS_GASTO, 1)) +
             "\non conflict (chave) do nothing;")
    r.append("insert into multiplica.palavra_reservada (palavra) values\n" +
             ",\n".join(f"  ({q(p)})" for p in sorted(set(RESERVADAS))) + "\non conflict (palavra) do nothing;")
    r.append("insert into multiplica.termo (tipo, versao, texto, situacao) values\n" +
             ",\n".join(f"  ({q(t)}, 1, {q(x)}, 'a validar com advogado')" for t, x in TERMOS) +
             "\non conflict (tipo, versao) do nothing;")
    (AQUI / "0200_referencia.sql").write_text("\n\n".join(r) + "\n", encoding="utf-8", newline="\n")

    print(f"UFs: {len(estados)}; municípios: {len(municipios)}; DDDs: {len(ddds)}; países: {len(PAISES)}; "
          f"cargos: {len(CARGOS)}; segmentos: {len(SEGMENTOS)}; canais: {len(CANAIS)}; tipos de gasto: {len(TIPOS_GASTO)}; "
          f"palavras reservadas: {len(set(RESERVADAS))}; termos: {len(TERMOS)}")


if __name__ == "__main__":
    gerar()
