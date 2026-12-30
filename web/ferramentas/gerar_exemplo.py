# web/ferramentas/gerar_exemplo.py
# Gera web/exemplo/base.json: a base fictícia que o servidor de exemplo (web/js/exemplo/servidor.js) usa para responder
# com o mesmo contrato das funções do banco (banco/LEIA-ME.md). Também grava municipios.json.
# listas.json é a resposta real de listas_cadastro() (só referência: países, DDDs, UFs, redes, segmentos).
# Tudo é fictício: nomes inventados, DDD real e número que começa com 9 0 (faixa sem uso em celular).
# Frente: nenhuma candidatura da Frente leva partido nem número de urna para a tela (o servidor decide, como apresentacao()).
# Uso: py -3.12 -I web/ferramentas/gerar_exemplo.py <pasta app/dados> <pasta web/exemplo>
import json
import random
import sys
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

random.seed(20261206)
FUSO = timezone(timedelta(hours=-3))
AGORA = datetime(2026, 12, 6, 11, 0, tzinfo=FUSO)
ORIGEM, DESTINO = Path(sys.argv[1]), Path(sys.argv[2])


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def slug(nome):
    s = "".join(c if c.isalnum() else "-" for c in sem_acento(nome).lower())
    while "--" in s:
        s = s.replace("--", "-")
    return s.strip("-")[:40]


def gravar(nome, dado):
    (DESTINO / nome).write_text(json.dumps(dado, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


iso = lambda d: d.isoformat()  # noqa: E731


# conta fictícia dentro da regra de cada rede: o Facebook não aceita sublinhado e o X vai até 15 caracteres
def conta_da_rede(rede, nome, i):
    separador, letras = {"facebook": (".", 20), "x": ("_", 14)}.get(rede, ("_", 20))
    return slug(nome).replace("-", separador)[:letras] + str(i)


# ---------- municípios ----------
base = json.loads((ORIGEM / "municipios.json").read_text(encoding="utf-8"))
municipios = [[str(m[0]), m[1], uf] for uf, ms in base["municipios"].items() for m in ms]
assert len(municipios) == 5571
gravar("municipios.json", municipios)
MUN = {m[0]: m[1] for m in municipios}
listas = json.loads((DESTINO / "listas.json").read_text(encoding="utf-8"))
SEGMENTOS = [s["chave"] for s in listas["segmentos"]]

# ---------- organizações e campanhas ----------
ORGS = [
    {"id": "o-partido", "tipo": "partido", "nome": "Partido Exemplo", "partido_sigla": "PEX", "exibicao": "marca",
     "marca_nome": "Partido Exemplo", "responsavel_nome": None, "slug": "partido-exemplo"},
    {"id": "o-frente", "tipo": "frente", "nome": "Frente Cidade Viva", "partido_sigla": None, "exibicao": "responsavel",
     "marca_nome": "Frente Cidade Viva", "responsavel_nome": "Marta Quintela", "slug": "frente-cidade-viva"},
]
PARTIDOS = {"PEX": "PARTIDO EXEMPLO", "PNX": "PARTIDO NOVO EXEMPLO"}
C1 = {"id": "c-renata", "nome": "Renata Lobo", "nome_urna": "Renata Lobo", "cargo": "Deputada Estadual", "numero": "99123",
      "partido_sigla": "PEX", "ufs": ["SP"], "municipio_cod": None, "meta_pessoas": 200, "slug": "renata-lobo",
      "campos_cadastro": ["email", "nascimento", "segmento", "endereco", "redes"], "situacao": "ativa", "eleicao_ano": 2026}
C2 = {"id": "c-caio", "nome": "Caio Prado", "nome_urna": "Caio Prado", "cargo": "Vereador", "numero": "99456",
      "partido_sigla": "PNX", "ufs": ["SP"], "municipio_cod": "3509502", "meta_pessoas": 60, "slug": "caio-prado",
      "campos_cadastro": ["email", "cpf", "nascimento", "segmento", "endereco", "redes"], "situacao": "ativa", "eleicao_ano": 2028}
VINCULOS = [{"organizacao_id": "o-partido", "campanha_id": "c-renata", "desde": iso(AGORA - timedelta(days=70))},
            {"organizacao_id": "o-frente", "campanha_id": "c-renata", "desde": iso(AGORA - timedelta(days=65))},
            {"organizacao_id": "o-frente", "campanha_id": "c-caio", "desde": iso(AGORA - timedelta(days=64))}]

CIDADES_C1 = ["3509502", "3552403", "3548500", "3537107", "3519071", "3556206", "3524709", "3545803", "3501608", "3533403",
              "3523404", "3525904", "3543402", "3549904", "3538709", "3554102", "3547809", "3550308", "3505708", "3520509"]
DDD_CIDADE = {"3509502": "19", "3552403": "15", "3548500": "13", "3537107": "19", "3519071": "19", "3556206": "19",
              "3524709": "11", "3545803": "19", "3501608": "19", "3533403": "19", "3523404": "19", "3525904": "11",
              "3543402": "16", "3549904": "12", "3538709": "19", "3554102": "12", "3547809": "11", "3550308": "11",
              "3505708": "11", "3520509": "19"}

PRIMEIROS = ["Ana", "Bruna", "Carla", "Daniela", "Elisa", "Fernanda", "Gabriela", "Helena", "Isabela", "Juliana", "Larissa",
             "Mariana", "Natália", "Olívia", "Priscila", "Raquel", "Sabrina", "Tatiane", "Vanessa", "Yara", "André", "Bruno",
             "Caio", "Diego", "Eduardo", "Felipe", "Gustavo", "Henrique", "Igor", "Jorge", "Leandro", "Marcelo", "Nelson",
             "Otávio", "Paulo", "Rafael", "Sérgio", "Tiago", "Vinícius", "Wagner"]
SOBRENOMES = ["Albuquerque", "Barros", "Campos", "Dantas", "Esteves", "Freitas", "Garcia", "Honorato", "Lacerda", "Macedo",
              "Nogueira", "Pacheco", "Quintana", "Rezende", "Sampaio", "Teixeira", "Valente", "Xavier", "Zanetti", "da Rocha",
              "de Paula", "do Prado", "Moura", "Siqueira"]
REDES = ["instagram", "tiktok", "facebook", "x"]
usados_nome, usados_cel, usados_slug = set(), set(), {"renata-lobo", "caio-prado", "festa-do-peao", "feira-de-campinas", "bairro-cambui", "equipe-renata", "partido-exemplo", "frente-cidade-viva"}


def novo_nome():
    while True:
        sobrenome = random.choice(SOBRENOMES)
        n = f"{random.choice(PRIMEIROS)} {sobrenome}"
        if random.random() < 0.3:
            n += " " + random.choice([s for s in SOBRENOMES if s != sobrenome])
        if n not in usados_nome:
            usados_nome.add(n)
            return n


def novo_celular(ddd):
    while True:
        c = f"+55{ddd}90{random.randint(0, 9999999):07d}"
        if c not in usados_cel:
            usados_cel.add(c)
            return c


def novo_slug(nome):
    s, n = slug(nome), 2
    while s in usados_slug:
        s, n = f"{slug(nome)}-{n}", n + 1
    usados_slug.add(s)
    return s


def gerar_campanha(camp, total, cidades, fixos, nomeados):
    """fixos: (nome, cidade) das pessoas de nível 1. nomeados: slugs de links nomeados que recebem parte das entradas."""
    cid = camp["id"]
    cand = {"id": f"{cid}-0", "nome": camp["nome"], "papel": "candidato", "indicado_por": None,
            "municipio_cod": camp["municipio_cod"] or cidades[0], "entrada_em": AGORA - timedelta(days=60),
            "situacao": "confirmado", "nivel": 0}
    pessoas = [cand]
    for nome, c in fixos:
        usados_nome.add(nome)
        pessoas.append({"id": f"{cid}-{len(pessoas)}", "nome": nome, "papel": "lideranca", "indicado_por": cand["id"], "nivel": 1,
                        "municipio_cod": c, "entrada_em": AGORA - timedelta(days=random.randint(40, 55)), "situacao": "confirmado"})
    filhos = {}
    while len(pessoas) < total + 1:
        aptos = [p for p in pessoas[1:] if p["nivel"] < 5]
        pai = random.choices(aptos, weights=[1 + filhos.get(p["id"], 0) + (4 if p is pessoas[1] else 0) for p in aptos])[0]
        filhos[pai["id"]] = filhos.get(pai["id"], 0) + 1
        dias = min((AGORA - pai["entrada_em"]).days, 30)
        entrada = AGORA - timedelta(days=random.randint(0, max(dias - 1, 0)), hours=random.randint(0, 20), minutes=random.randint(0, 59))
        if entrada <= pai["entrada_em"]:
            # entra depois de quem indicou, num horário qualquer entre a entrada do pai e agora
            entrada = pai["entrada_em"] + (AGORA - pai["entrada_em"]) * random.uniform(0.15, 0.95)
            entrada = entrada.replace(second=0, microsecond=0)
        c = pai["municipio_cod"] if random.random() < 0.6 else random.choice(cidades)
        pessoas.append({"id": f"{cid}-{len(pessoas)}", "nome": novo_nome(), "papel": "apoiador", "indicado_por": pai["id"],
                        "nivel": pai["nivel"] + 1, "municipio_cod": c, "entrada_em": entrada,
                        "situacao": "confirmado" if random.random() < 0.58 else "pendente"})
    por_id = {p["id"]: p for p in pessoas}
    for p in pessoas:
        p["campanha_id"] = cid
        p["uf"] = "SP"
        p["celular"] = novo_celular(DDD_CIDADE.get(p["municipio_cod"], "19"))
        p["slug"] = novo_slug(p["nome"]) if p["papel"] != "candidato" else None
        p["canal"] = "link" if random.random() < 0.8 else "qr"
        pai = por_id.get(p["indicado_por"])
        p["link_slug"] = (pai["slug"] if pai and pai["slug"] else camp["slug"]) if p["nivel"] else None
        if p["nivel"] >= 2 and random.random() < 0.12:
            p["link_slug"] = random.choice(nomeados)  # entrou por um link nomeado do indicador
        if random.random() < 0.35:
            p["email"] = f"{slug(p['nome']).replace('-', '.')}@exemplo.com.br"
        if random.random() < 0.5:
            p["segmento"] = random.choice(SEGMENTOS)
        if random.random() < 0.3:
            _ = random.randint(1950, 2004), random.randint(1, 12), random.randint(1, 28)  # a data não é mais guardada; o sorteio fica, para o resto não mudar
        p["redes"] = [{"rede": r, "identificador": conta_da_rede(r, p["nome"], i)}
                      for i, r in enumerate(random.sample(REDES, k=random.choice([0, 0, 1, 1, 2])))]
        t = iso(p["entrada_em"])
        p["consentimentos"] = [{"tipo": "cadastro", "versao": 1, "aceito_em": t, "revogado_em": None}]
        if random.random() < 0.7:
            p["consentimentos"].append({"tipo": "mensagens", "versao": 1, "aceito_em": t, "revogado_em": None})
        p["contatos"] = []
        if random.random() < 0.55 and p["papel"] != "candidato":
            q = p["entrada_em"] + timedelta(hours=random.randint(2, 60))
            if q < AGORA:
                p["contatos"].append({"tipo": random.choice(["mensagem", "ligacao", "visita"]),
                                      "resultado": random.choice(["respondeu", "sem_resposta", "confirmou_apoio"]), "quando": iso(q)})
        p["entrada_em"] = t
    return pessoas


p1 = gerar_campanha(C1, 160, CIDADES_C1, [("Paula Souza", "3509502"), ("Rui Bastos", "3552403"), ("Lúcia Ferraz", "3548500"),
                                          ("Otávio Lins", "3543402"), ("Cecília Amaral", "3549904")], ["festa-do-peao", "feira-de-campinas"])
p2 = gerar_campanha(C2, 40, ["3509502"], [("João Mendes", "3509502"), ("Tânia Rocha", "3509502")], ["bairro-cambui"])
pessoas = p1 + p2
assert len(pessoas) - 2 == 200
paula = next(p for p in p1 if p["nome"] == "Paula Souza")
joao = next(p for p in p2 if p["nome"] == "João Mendes")

# ---------- links e visitas por dia ----------
# parte das entradas dos últimos 30 dias veio pelo link da campanha: "Ver por dia" abre com entradas, e não só com o total
for camp, ps, quantas in ((C1, p1, 4), (C2, p2, 2)):
    recentes = [p for p in ps if p["nivel"] >= 2 and p["link_slug"] not in ("paula-souza", "joao-mendes", "festa-do-peao", "feira-de-campinas", "bairro-cambui")
                and iso(AGORA - timedelta(days=29)) <= p["entrada_em"] < iso(AGORA - timedelta(days=1))]
    for p in sorted(recentes, key=lambda p: p["entrada_em"])[::max(1, len(recentes) // quantas)][:quantas]:
        p["link_slug"] = camp["slug"]
links = []
for p in pessoas:
    if p["slug"]:
        links.append({"slug": p["slug"], "campanha_id": p["campanha_id"], "organizacao_id": None, "dono_pessoa": p["id"], "tipo": "pessoal",
                      "rotulo": None, "perfil": None, "validade": None, "ativo": True, "criado_em": p["entrada_em"]})
for camp in (C1, C2):
    links.append({"slug": camp["slug"], "campanha_id": camp["id"], "organizacao_id": None, "dono_pessoa": None, "tipo": "nomeado",
                  "rotulo": "Link da campanha", "perfil": None, "validade": None, "ativo": True, "criado_em": iso(AGORA - timedelta(days=60))})
NOMEADOS = [("festa-do-peao", C1, paula["id"], "Festa do Peão", iso(AGORA + timedelta(days=20))),
            ("feira-de-campinas", C1, None, "Feira de Campinas", None),
            ("bairro-cambui", C2, joao["id"], "Bairro Cambuí", None)]
for s, camp, dono, rot, val in NOMEADOS:
    links.append({"slug": s, "campanha_id": camp["id"], "organizacao_id": None, "dono_pessoa": dono, "tipo": "nomeado", "rotulo": rot,
                  "perfil": None, "validade": val, "ativo": True, "criado_em": iso(AGORA - timedelta(days=35))})
links.append({"slug": "equipe-renata", "campanha_id": C1["id"], "organizacao_id": None, "dono_pessoa": None, "tipo": "equipe",
              "rotulo": "Equipe de campo", "perfil": "Liderança", "validade": None, "ativo": True, "criado_em": iso(AGORA - timedelta(days=30))})
for o in ORGS:
    links.append({"slug": o["slug"], "campanha_id": None, "organizacao_id": o["id"], "dono_pessoa": None, "tipo": "candidatura",
                  "rotulo": "Convite de candidatura", "perfil": None, "validade": None, "ativo": True, "criado_em": iso(AGORA - timedelta(days=80))})

link_dia = {}
for p in pessoas:
    if p["link_slug"]:
        dia = p["entrada_em"][:10]
        x = link_dia.setdefault((p["link_slug"], dia), {"slug": p["link_slug"], "dia": dia, "visitas": 0, "cadastros": 0})
        x["cadastros"] += 1
for x in link_dia.values():
    x["visitas"] = x["cadastros"] + random.randint(0, 3 * x["cadastros"] + 2)
# o link da campanha também tem visita sem cadastro nos últimos 30 dias: "Ver por dia" abre com número
for camp in (C1, C2):
    for ha, visitas in ((1, 3), (4, 2), (11, 5), (19, 1)):
        dia = iso(AGORA - timedelta(days=ha))[:10]
        link_dia.setdefault((camp["slug"], dia), {"slug": camp["slug"], "dia": dia, "visitas": 0, "cadastros": 0})["visitas"] += visitas

# ---------- regiões ----------
REGIOES = [
    {"id": "r-campinas", "campanha_id": C1["id"], "nome": "Região de Campinas", "nivel": 0, "pai": None,
     "municipios": ["3509502", "3537107", "3519071", "3556206", "3545803", "3501608", "3533403", "3523404"]},
    {"id": "r-litoral", "campanha_id": C1["id"], "nome": "Litoral", "nivel": 0, "pai": None,
     "municipios": ["3548500", "3551009"]},
]

# ---------- pedido do titular aberto ----------
alvo = next(p for p in p1 if p["nivel"] == 3)
PEDIDOS = [{"id": "pt-1", "campanha_id": C1["id"], "pessoa_id": alvo["id"], "tipo": "excluir",
            "pedido_em": iso(AGORA - timedelta(hours=10)), "prazo_em": iso(AGORA + timedelta(hours=38)), "atendido_em": None}]

# ---------- contas e acessos ----------
TOTAL = {"nome": "Acesso total", "tipo": "acesso_total", "ver_dados": True, "editar": True,
         "destinos": ["inicio", "pessoas", "mapa", "convites", "equipe", "gastos", "simular", "planilhas", "historico", "ajustes"]}
LIDER = {"nome": "Liderança", "tipo": "lideranca", "ver_dados": True, "editar": False, "destinos": ["inicio", "minha_rede", "convites", "planilhas"]}
ORG = {"nome": "Acesso total", "tipo": "acesso_total", "ver_dados": False, "editar": True, "destinos": ["candidaturas", "convites", "acessos", "marca", "historico"]}
CONTAS = [
    {"email": "total@exemplo.com.br", "nome": "Equipe Renata", "trocar_senha": False},
    {"email": "lideranca@exemplo.com.br", "nome": "Paula Souza", "trocar_senha": False},
    {"email": "partido@exemplo.com.br", "nome": "Equipe do Partido", "trocar_senha": False},
    {"email": "frente@exemplo.com.br", "nome": "Equipe da Frente", "trocar_senha": False},
    {"email": "semacesso@exemplo.com.br", "nome": "Conta sem acesso", "trocar_senha": False},
    {"email": "novo@exemplo.com.br", "nome": "Pessoa nova", "trocar_senha": True},
]
MEMBROS = [
    {"id": "m-total-c1", "conta": "total@exemplo.com.br", "campanha_id": C1["id"], "organizacao_id": None, "perfil": TOTAL, "pessoa_id": None},
    {"id": "m-total-c2", "conta": "total@exemplo.com.br", "campanha_id": C2["id"], "organizacao_id": None, "perfil": TOTAL, "pessoa_id": None},
    {"id": "m-lider-c1", "conta": "lideranca@exemplo.com.br", "campanha_id": C1["id"], "organizacao_id": None, "perfil": LIDER, "pessoa_id": paula["id"]},
    {"id": "m-partido", "conta": "partido@exemplo.com.br", "campanha_id": None, "organizacao_id": "o-partido", "perfil": ORG, "pessoa_id": None},
    {"id": "m-frente", "conta": "frente@exemplo.com.br", "campanha_id": None, "organizacao_id": "o-frente", "perfil": ORG, "pessoa_id": None},
    {"id": "m-novo", "conta": "novo@exemplo.com.br", "campanha_id": C2["id"], "organizacao_id": None, "perfil": TOTAL, "pessoa_id": None},
]

# Registro dos números, igual à tabela metrica do banco (migração 10).
METRICAS = [
    ["rede_total", "Pessoas na rede", "pessoas", "turquesa", "pessoas", ["acesso_total", "lideranca", "organizacao"]],
    ["diretas", "Convidadas por você", "pessoas", "turquesa", "pessoas", ["lideranca"]],
    ["confirmados", "Celular confirmado", "pessoas", "turquesa", "pessoas", ["acesso_total", "lideranca", "organizacao"]],
    ["pendentes", "Celular a confirmar", "pessoas", "coral", "pessoas", ["acesso_total"]],
    ["novos_7d", "Entraram em 7 dias", "pessoas", "turquesa", "pessoas", ["acesso_total", "lideranca", "organizacao"]],
    ["novos_14d", "Entraram em 14 dias", "pessoas", "neutra", "pessoas", ["acesso_total", "organizacao"]],
    ["liderancas", "Lideranças", "pessoas", "turquesa", "pessoas", ["acesso_total", "organizacao"]],
    ["liderancas_ativas", "Lideranças ativas", "pessoas", "turquesa", "pessoas", ["acesso_total", "organizacao"]],
    ["cidades", "Cidades com pessoas", "municípios", "neutra", "municipios", ["acesso_total", "lideranca", "organizacao"]],
    ["sem_contato", "Sem contato", "pessoas", "coral", "pessoas", ["acesso_total", "lideranca"]],
    ["pedidos_abertos", "Pedidos do titular a atender", "pedidos", "coral", "pedidos", ["acesso_total"]],
]

TERMOS = [
    {"tipo": "cadastro", "versao": 2, "obrigatorio": True,
     "texto": "Autorizo esta campanha a guardar o meu nome, o meu celular e a minha cidade, para organizar a rede de apoio. Se eu informar, "
              "a campanha guarda também o CEP, o e-mail, o CPF, a área de atuação e as redes sociais. Sei que estes dados mostram a minha opinião política. Posso pedir a exclusão do meu "
              "cadastro quando quiser, pelo meu link. A campanha atende em até 48 horas. Texto de exemplo."},
    {"tipo": "mensagens", "versao": 1, "obrigatorio": False,
     "texto": "Autorizo esta campanha a falar comigo por mensagem no celular que informei. Posso cancelar quando quiser."},
]

for p in pessoas:
    p.pop("slug", None)
gravar("base.json", {
    "agora": iso(AGORA), "senha": "exemplo-2026", "organizacoes": ORGS, "partidos": PARTIDOS, "campanhas": [C1, C2],
    "vinculos": VINCULOS, "contas": CONTAS, "membros": MEMBROS, "pessoas": pessoas, "links": links,
    "link_dia": sorted(link_dia.values(), key=lambda x: (x["slug"], x["dia"])), "regioes": REGIOES, "pedidos": PEDIDOS,
    "metricas": [dict(zip(["chave", "rotulo", "medida", "cor", "lista", "contextos"], m)) for m in METRICAS], "termos": TERMOS,
    "exclusao": "Para parar as mensagens ou apagar o seu cadastro, use o seu link e escolha Meus dados.",
})
print("pessoas:", len(p1) - 1, "+", len(p2) - 1, "| links:", len(links), "| link_dia:", len(link_dia), "| pedido aberto de:", alvo["nome"])
