# web/ferramentas/gerar_exemplo.py
# Gera os dados de exemplo de web/exemplo/ com o mesmo contrato das funções da seção 3.7 do PROJETO.md.
# Tudo é fictício: nomes inventados, DDD real e número que começa com 9 0 (faixa sem uso em celular).
# As contas de cada número (liderança, ativa, cidades) ficam aqui, só para o exemplo. No banco, cada número tem 1 função.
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


def gravar(caminho, dado):
    alvo = DESTINO / caminho
    alvo.parent.mkdir(parents=True, exist_ok=True)
    alvo.write_text(json.dumps(dado, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


# ---------- listas de referência ----------
DDD_UF = {"SP": [11, 12, 13, 14, 15, 16, 17, 18, 19], "RJ": [21, 22, 24], "ES": [27, 28], "MG": [31, 32, 33, 34, 35, 37, 38],
          "PR": [41, 42, 43, 44, 45, 46], "SC": [47, 48, 49], "RS": [51, 53, 54, 55], "DF": [61], "GO": [62, 64], "TO": [63],
          "MT": [65, 66], "MS": [67], "AC": [68], "RO": [69], "BA": [71, 73, 74, 75, 77], "SE": [79], "PE": [81, 87], "AL": [82],
          "PB": [83], "RN": [84], "CE": [85, 88], "PI": [86, 89], "PA": [91, 93, 94], "AM": [92, 97], "RR": [95], "AP": [96], "MA": [98, 99]}
DDDS = sorted(({"ddd": str(d), "uf": uf} for uf, ds in DDD_UF.items() for d in ds), key=lambda x: x["ddd"])
assert len(DDDS) == 67

PAISES = [  # iso2, nome, ddi, mínimo e máximo de dígitos sem o DDI. Exemplo: a tabela real fica no banco.
    ("BR", "Brasil", "55", 11, 11), ("PT", "Portugal", "351", 9, 9), ("US", "Estados Unidos", "1", 10, 10),
    ("AR", "Argentina", "54", 10, 11), ("PY", "Paraguai", "595", 9, 9), ("UY", "Uruguai", "598", 8, 8),
    ("BO", "Bolívia", "591", 8, 8), ("CL", "Chile", "56", 9, 9), ("ES", "Espanha", "34", 9, 9),
    ("IT", "Itália", "39", 9, 10), ("DE", "Alemanha", "49", 10, 11), ("FR", "França", "33", 9, 9),
    ("GB", "Reino Unido", "44", 10, 10), ("JP", "Japão", "81", 10, 10)]

REDES = [  # chave, nome, prefixo, padrão, url_modelo, mensagem
    ("instagram", "Instagram", "@", "^[a-z0-9._]{1,30}$", "https://www.instagram.com/{id}", "Use até 30 letras, números, ponto ou sublinhado."),
    ("facebook", "Facebook", "facebook.com/", "^[a-z0-9.]{5,50}$", "https://www.facebook.com/{id}", "Use de 5 a 50 letras, números ou ponto."),
    ("tiktok", "TikTok", "@", "^[a-z0-9._]{2,24}$", "https://www.tiktok.com/@{id}", "Use de 2 a 24 letras, números, ponto ou sublinhado."),
    ("x", "X", "@", "^[a-z0-9_]{1,15}$", "https://x.com/{id}", "Use até 15 letras, números ou sublinhado."),
    ("youtube", "YouTube", "@", "^[a-z0-9._-]{3,30}$", "https://www.youtube.com/@{id}", "Use de 3 a 30 letras, números, ponto, hífen ou sublinhado."),
    ("linkedin", "LinkedIn", "linkedin.com/in/", "^[a-z0-9-]{3,100}$", "https://www.linkedin.com/in/{id}", "Use de 3 a 100 letras, números ou hífen."),
    ("kwai", "Kwai", "@", "^[a-z0-9._]{2,30}$", "https://www.kwai.com/@{id}", "Use de 2 a 30 letras, números, ponto ou sublinhado."),
    ("threads", "Threads", "@", "^[a-z0-9._]{1,30}$", "https://www.threads.net/@{id}", "Use até 30 letras, números, ponto ou sublinhado."),
    ("telegram", "Telegram", "@", "^[a-z0-9_]{5,32}$", "https://t.me/{id}", "Use de 5 a 32 letras, números ou sublinhado.")]

SEGMENTOS = ["Agro", "Comércio", "Cultura", "Educação", "Esporte", "Igreja e comunidade", "Indústria", "Saúde",
             "Serviço público", "Serviços", "Estudante", "Aposentado", "Autônomo", "Outro"]

base = json.loads((ORIGEM / "municipios.json").read_text(encoding="utf-8"))
ufs = [{"sigla": e["sigla"], "nome": e["nome"]} for e in sorted(base["estados"], key=lambda e: e["nome"])]
municipios = [[str(m[0]), m[1], uf] for uf, ms in base["municipios"].items() for m in ms]
assert len(municipios) == 5571
gravar("municipios.json", municipios)
gravar("listas.json", {
    "paises": [{"iso2": i, "nome": n, "ddi": d, "digitos_min": a, "digitos_max": b, "ordem": k} for k, (i, n, d, a, b) in enumerate(PAISES)],
    "ddds": DDDS,
    "redes": [{"chave": c, "nome": n, "prefixo": p, "padrao": r, "minusculo": True, "url_modelo": u, "mensagem": m, "ordem": k}
              for k, (c, n, p, r, u, m) in enumerate(REDES)],
    "segmentos": [{"chave": slug(s), "nome": s, "ordem": k} for k, s in enumerate(SEGMENTOS)],
    "ufs": ufs,
})

# ---------- organizações e campanhas ----------
PARTIDO = {"id": "o-partido", "tipo": "partido", "nome": "Partido Exemplo", "partido_sigla": "PEX", "exibicao": "marca", "marca_nome": "Partido Exemplo"}
FRENTE = {"id": "o-frente", "tipo": "frente", "nome": "Frente Cidade Viva", "partido_sigla": None, "exibicao": "responsavel",
          "marca_nome": "Frente Cidade Viva", "responsavel_nome": "Marta Quintela"}
C1 = {"id": "c-renata", "nome": "Renata Lobo", "nome_urna": "Renata Lobo", "cargo": "Deputada Estadual", "numero": "99123",
      "partido_sigla": "PEX", "uf": "SP", "meta_pessoas": 200, "slug": "renata-lobo"}
C2 = {"id": "c-caio", "nome": "Caio Prado", "nome_urna": "Caio Prado", "cargo": "Vereador", "numero": "99456",
      "partido_sigla": "PNX", "uf": "SP", "municipio_cod": "3509502", "meta_pessoas": 60, "slug": "caio-prado"}

MUN_SP = {m[0]: m[1] for m in municipios if m[2] == "SP"}
CIDADES_C1 = ["3509502", "3552403", "3548500", "3537107", "3519071", "3556206", "3524709", "3545803", "3501608", "3533403",
              "3523404", "3525904", "3543402", "3549904", "3538709", "3554102", "3547809", "3550308", "3505708", "3520509"]
DDD_CIDADE = {"3509502": "19", "3552403": "15", "3548500": "13", "3537107": "19", "3519071": "19", "3556206": "19",
              "3524709": "11", "3545803": "19", "3501608": "19", "3533403": "19", "3523404": "19", "3525904": "11",
              "3543402": "16", "3549904": "12", "3538709": "19", "3554102": "12", "3547809": "11", "3550308": "11",
              "3505708": "11", "3520509": "19"}
for c in CIDADES_C1:
    assert c in MUN_SP, c

PRIMEIROS = ["Ana", "Bruna", "Carla", "Daniela", "Elisa", "Fernanda", "Gabriela", "Helena", "Isabela", "Juliana", "Larissa",
             "Mariana", "Natália", "Olívia", "Priscila", "Raquel", "Sabrina", "Tatiane", "Vanessa", "Yara", "André", "Bruno",
             "Caio", "Diego", "Eduardo", "Felipe", "Gustavo", "Henrique", "Igor", "Jorge", "Leandro", "Marcelo", "Nelson",
             "Otávio", "Paulo", "Rafael", "Sérgio", "Tiago", "Vinícius", "Wagner"]
SOBRENOMES = ["Albuquerque", "Barros", "Campos", "Dantas", "Esteves", "Freitas", "Garcia", "Honorato", "Lacerda", "Macedo",
              "Nogueira", "Pacheco", "Quintana", "Rezende", "Sampaio", "Teixeira", "Valente", "Xavier", "Zanetti", "da Rocha",
              "de Paula", "do Prado", "Moura", "Siqueira"]
usados_nome, usados_cel = set(), set()


def novo_nome():
    while True:
        n = f"{random.choice(PRIMEIROS)} {random.choice(SOBRENOMES)}"
        if random.random() < 0.3:
            n += " " + random.choice(SOBRENOMES)
        if n not in usados_nome:
            usados_nome.add(n)
            return n


def novo_celular(ddd):
    while True:
        c = f"+55{ddd}90{random.randint(0, 9999999):07d}"
        if c not in usados_cel:
            usados_cel.add(c)
            return c


def gerar_campanha(camp, total, cidades, fixos):
    """fixos: lista de (nome, cidade) das primeiras pessoas (nível 1)."""
    pessoas = [{"id": camp["id"] + "-0", "nome": camp["nome"], "papel": "candidato", "indicado_por": None, "nivel": 0,
                "municipio_cod": cidades[0], "entrada_em": AGORA - timedelta(days=60), "situacao": "confirmado", "contato": True}]
    for nome, cid in fixos:
        usados_nome.add(nome)
        pessoas.append({"id": f"{camp['id']}-{len(pessoas)}", "nome": nome, "papel": "lideranca", "indicado_por": pessoas[0]["id"], "nivel": 1,
                        "municipio_cod": cid, "entrada_em": AGORA - timedelta(days=random.randint(40, 55)), "situacao": "confirmado", "contato": True})
    filhos = {}
    while len(pessoas) < total + 1:
        # quem já trouxe gente tende a trazer mais
        aptos = [p for p in pessoas[1:] if p["nivel"] < 5]
        # a primeira fonte (Paula, no exemplo) começa com peso maior, para ter uma rede de tamanho médio
        pai = random.choices(aptos, weights=[1 + filhos.get(p["id"], 0) + (4 if p is pessoas[1] else 0) for p in aptos])[0]
        filhos[pai["id"]] = filhos.get(pai["id"], 0) + 1
        dias = min((AGORA - pai["entrada_em"]).days, 30)
        entrada = AGORA - timedelta(days=random.randint(0, max(dias - 1, 0)), hours=random.randint(0, 20), minutes=random.randint(0, 59))
        if entrada <= pai["entrada_em"]:
            entrada = min(pai["entrada_em"] + timedelta(hours=3), AGORA)
        cid = pai["municipio_cod"] if random.random() < 0.6 else random.choice(cidades)
        pessoas.append({"id": f"{camp['id']}-{len(pessoas)}", "nome": novo_nome(), "papel": "apoiador", "indicado_por": pai["id"],
                        "nivel": pai["nivel"] + 1, "municipio_cod": cid, "entrada_em": entrada,
                        "situacao": "confirmado" if random.random() < 0.58 else "pendente", "contato": random.random() < 0.55})
    por_id = {p["id"]: p for p in pessoas}
    for p in pessoas:
        p["celular"] = novo_celular(DDD_CIDADE.get(p["municipio_cod"], "19"))
        p["diretas"] = [q["id"] for q in pessoas if q["indicado_por"] == p["id"]]
        p["slug"] = slug(p["nome"])
    # liderança = 3 indicações diretas ou mais (PROJETO.md, 3.7), salvo o candidato
    for p in pessoas[1:]:
        if len(p["diretas"]) >= 3:
            p["papel"] = "lideranca"
        # fonte inicial = ancestral de nível 1
        q = p
        while q["nivel"] > 1:
            q = por_id[q["indicado_por"]]
        p["fonte"] = q["id"]
    return pessoas, por_id


def sub_rede(pid, por_id, pessoas):
    fora = {pid}
    saida = []
    for p in sorted(pessoas, key=lambda x: x["nivel"]):
        if p["indicado_por"] in fora:
            fora.add(p["id"])
            saida.append(p)
    return saida


def linha(p, por_id):
    pai = por_id.get(p["indicado_por"]) if p["indicado_por"] else None
    return {"id": p["id"], "nome": p["nome"], "municipio": MUN_SP.get(p["municipio_cod"], ""), "uf": "SP",
            "municipio_cod": p["municipio_cod"], "papel": p["papel"], "situacao": p["situacao"],
            "entrada_em": p["entrada_em"].isoformat(), "indicado_por": pai["nome"] if pai else None}


def ordenar(ps):
    return sorted(ps, key=lambda p: p["entrada_em"], reverse=True)


def grava_lista(membro, chave, rotulo, ps, por_id):
    gravar(f"listas/{membro}/{chave.replace(':', '_')}.json", {"chave": chave, "rotulo": rotulo, "medida": "pessoas",
                                                                "linhas": [linha(p, por_id) for p in ordenar(ps)]})


def grava_mapa(nome_arquivo, ps):
    por_mun = {}
    for p in ps:
        por_mun.setdefault(p["municipio_cod"], []).append(p)
    for indicador, filtro in (("pessoas", lambda p: True), ("confirmados", lambda p: p["situacao"] == "confirmado"),
                              ("liderancas", lambda p: p["papel"] == "lideranca")):
        linhas = [{"municipio_cod": c, "nome": MUN_SP[c], "uf": "SP", "valor": sum(1 for p in g if filtro(p))} for c, g in por_mun.items()]
        linhas = sorted([x for x in linhas if x["valor"] > 0], key=lambda x: (-x["valor"], x["nome"]))
        gravar(f"mapa/{nome_arquivo}-{indicador}.json", {"indicador": indicador, "total": sum(x["valor"] for x in linhas), "linhas": linhas})


def num(chave, rotulo, valor, medida, abre):
    return {"chave": chave, "rotulo": rotulo, "valor": valor, "medida": medida, "abre": abre}


def abre_pessoas(chave):
    return {"lista": "pessoas", "filtro": {"chave": chave}}


def abre_mun(indicador, conta, campanha_id=None):
    a = {"lista": "municipios", "indicador": indicador, "conta": conta}
    if campanha_id:
        a["campanha_id"] = campanha_id
    return a


def recentes(ps, dias):
    return [p for p in ps if p["entrada_em"] >= AGORA - timedelta(days=dias)]


def inicio_total(membro, camp, pessoas, por_id):
    rede = [p for p in pessoas if p["papel"] != "candidato"]
    lid = [p for p in rede if p["papel"] == "lideranca"]
    ativas = {p["id"] for p in lid if recentes(sub_rede(p["id"], por_id, pessoas), 14)}
    paradas = [p for p in lid if p["id"] not in ativas]
    pend = [p for p in rede if p["situacao"] == "pendente"]
    conf = [p for p in rede if p["situacao"] == "confirmado"]
    sem = [p for p in rede if not p["contato"]]
    novos7 = recentes(rede, 7)
    for chave, rot, ps in (("rede", "Pessoas na rede", rede), ("liderancas", "Lideranças", lid), ("confirmados", "Celular confirmado", conf),
                           ("pendentes", "Celular a confirmar", pend), ("liderancas_paradas", "Lideranças sem entrada em 14 dias", paradas),
                           ("sem_contato", "Pessoas sem contato feito", sem), ("novos_7d", "Entraram em 7 dias", novos7)):
        grava_lista(membro, chave, rot, ps, por_id)
    dias = []
    for i in range(13, -1, -1):
        d = (AGORA - timedelta(days=i)).date()
        ps = [p for p in rede if p["entrada_em"].date() == d]
        grava_lista(membro, f"dia:{d.isoformat()}", f"Entraram em {d.strftime('%d/%m')}", ps, por_id)
        dias.append({"dia": d.isoformat(), "entradas": len(ps), "chave": f"dia:{d.isoformat()}"})
    fontes = []
    for f in [p for p in rede if p["nivel"] == 1]:
        novos = [p for p in recentes(sub_rede(f["id"], por_id, pessoas), 7)]
        grava_lista(membro, f"fonte:{f['id']}", f"Entraram pela rede de {f['nome']} em 7 dias", novos, por_id)
        fontes.append({"nome": f["nome"], "novos_7d": len(novos), "chave": f"fonte:{f['id']}"})
    fontes = sorted(fontes, key=lambda x: (-x["novos_7d"], x["nome"]))[:5]
    grava_mapa(membro, rede)
    cidades = len({p["municipio_cod"] for p in rede})
    gravar(f"inicio/{membro}.json", {
        "perfil": "total",
        "proximas": [x for x in [
            {"gravidade": "alerta", "titulo": "Celulares a confirmar", "texto": f"{len(pend)} pessoas da rede estão com o celular a confirmar.",
             "acao": {"rotulo": "Ver as pessoas", "filtro": {"chave": "pendentes"}}, "valor": len(pend)},
            {"gravidade": "alerta", "titulo": "Lideranças paradas", "texto": f"{len(paradas)} lideranças sem entrada nova na rede em 14 dias.",
             "acao": {"rotulo": "Ver as lideranças", "filtro": {"chave": "liderancas_paradas"}}, "valor": len(paradas)},
            {"gravidade": "info", "titulo": "Pessoas sem contato", "texto": f"{len(sem)} pessoas ainda sem contato feito pela equipe.",
             "acao": {"rotulo": "Ver as pessoas", "filtro": {"chave": "sem_contato"}}, "valor": len(sem)}] if x["valor"] > 0],
        "meta": {"valor": len(rede), "meta": camp["meta_pessoas"], "rotulo": "Pessoas na rede", "medida": "pessoas", "abre": abre_pessoas("rede")},
        "numeros": [num("liderancas", "Lideranças", len(lid), "liderancas", abre_pessoas("liderancas")),
                    num("cidades", "Cidades alcançadas", cidades, "cidades", abre_mun("pessoas", "linhas")),
                    num("confirmados", "Celular confirmado", len(conf), "pessoas", abre_pessoas("confirmados")),
                    num("novos_7d", "Entraram em 7 dias", len(novos7), "pessoas", abre_pessoas("novos_7d"))],
        "crescimento": dias,
        "ultimas": [linha(p, por_id) for p in ordenar(rede)[:5]],
        "fontes": fontes,
        "link": {"slug": camp["slug"]},
    })
    return {"rede": len(rede), "liderancas": len(lid), "cidades": cidades, "confirmados": len(conf)}


def inicio_lideranca(membro, lider, pessoas, por_id):
    rede = sub_rede(lider["id"], por_id, pessoas)
    diretas = [por_id[i] for i in lider["diretas"]]
    conf = [p for p in rede if p["situacao"] == "confirmado"]
    falta = [p for p in rede if not p["contato"]]
    for chave, rot, ps in (("rede", "Pessoas na sua rede", rede), ("diretas", "Convidadas por você", diretas),
                           ("confirmados", "Celular confirmado na sua rede", conf), ("falta_chamar", "Falta chamar", falta)):
        grava_lista(membro, chave, rot, ps, por_id)
    grava_mapa(membro, rede)
    gravar(f"inicio/{membro}.json", {
        "perfil": "lideranca",
        "link": {"slug": lider["slug"], "trouxe": len(diretas)},
        "falta_chamar": {"total": len(falta), "nomes": [p["nome"] for p in ordenar(falta)[:3]], "abre": abre_pessoas("falta_chamar")},
        "proximas": [{"gravidade": "info", "titulo": "Falta chamar", "texto": f"{len(falta)} pessoas da sua rede ainda sem contato feito.",
                      "acao": {"rotulo": "Ver quem falta", "filtro": {"chave": "falta_chamar"}}, "valor": len(falta)}],
        "numeros": [num("diretas", "Convidadas por você", len(diretas), "pessoas", abre_pessoas("diretas")),
                    num("rede", "Pessoas na sua rede", len(rede), "pessoas", abre_pessoas("rede")),
                    num("cidades", "Cidades alcançadas", len({p["municipio_cod"] for p in rede}), "cidades", abre_mun("pessoas", "linhas")),
                    num("confirmados", "Celular confirmado", len(conf), "pessoas", abre_pessoas("confirmados"))],
        "ultimas": [linha(p, por_id) for p in ordenar(rede)[:5]],
    })


# ---------- gerar ----------
p1, id1 = gerar_campanha(C1, 160, CIDADES_C1, [("Paula Souza", "3509502"), ("Rui Bastos", "3552403"), ("Lúcia Ferraz", "3548500"),
                                               ("Otávio Lins", "3543402"), ("Cecília Amaral", "3549904")])
p2, id2 = gerar_campanha(C2, 40, ["3509502"], [("João Mendes", "3509502"), ("Tânia Rocha", "3509502")])
paula = next(p for p in p1 if p["nome"] == "Paula Souza")
assert len(p1) - 1 + len(p2) - 1 == 200

r1 = inicio_total("m-total-c1", C1, p1, id1)
r2 = inicio_total("m-total-c2", C2, p2, id2)
inicio_lideranca("m-lider-c1", paula, p1, id1)


def numeros_org(camp_id, r):
    return [num("rede", "Pessoas na rede", r["rede"], "pessoas", abre_mun("pessoas", "soma", camp_id)),
            num("cidades", "Cidades alcançadas", r["cidades"], "cidades", abre_mun("pessoas", "linhas", camp_id)),
            num("confirmados", "Celular confirmado", r["confirmados"], "pessoas", abre_mun("confirmados", "soma", camp_id)),
            num("liderancas", "Lideranças", r["liderancas"], "liderancas", abre_mun("liderancas", "soma", camp_id))]


for membro, camp, ps in (("m-partido", C1, p1), ("m-frente", C1, p1), ("m-frente", C2, p2)):
    grava_mapa(f"{membro}-{camp['id']}", [p for p in ps if p["papel"] != "candidato"])


def camp_org(c, r, mostra_partido):
    return {"id": c["id"], "nome": c["nome_urna"], "cargo": c["cargo"], "numero": c["numero"],
            "partido_sigla": c["partido_sigla"] if mostra_partido else None, "numeros": numeros_org(c["id"], r)}


gravar("organizacao/o-partido.json", {"organizacao": {"id": "o-partido", "tipo": "partido", "nome": PARTIDO["nome"], "partido_sigla": "PEX"},
                                      "campanhas": [camp_org(C1, r1, True)]})
gravar("organizacao/o-frente.json", {"organizacao": {"id": "o-frente", "tipo": "frente", "nome": FRENTE["nome"], "exibicao": "responsavel",
                                                     "responsavel_nome": FRENTE["responsavel_nome"]},
                                     "campanhas": [camp_org(C1, r1, False), camp_org(C2, r2, False)]})

# ---------- convites ----------
TERMO = {"versao": "2026-12-01", "texto": [
    "A campanha guarda o seu nome, celular e cidade para organizar a rede de apoio.",
    "O cadastro mostra quem convidou você. A campanha usa esse dado para saber como a rede cresce.",
    "Os dados ficam só com esta campanha. Nenhuma outra campanha recebe o seu cadastro.",
    "Você pode pedir para ver, corrigir ou apagar o cadastro pelo seu link. A campanha atende em até 48 horas.",
    "Texto de exemplo. A versão final passa pela revisão de um advogado eleitoral."]}


def convite(slug_, tipo, quem, camp, org, opcionais):
    org_txt = None
    cons = [{"tipo": "cadastro", "texto": f"Aceito que a campanha de {camp['nome_urna']} guarde o meu cadastro.", "obrigatorio": True},
            {"tipo": "mensagens", "texto": "Aceito receber mensagens da campanha.", "obrigatorio": False}]
    if org is PARTIDO:
        org_txt = {"mostrar": "marca", "texto": PARTIDO["marca_nome"]}
        cons.append({"tipo": "organizacao", "texto": f"Aceito que o {PARTIDO['nome']} veja o meu cadastro.", "obrigatorio": False})
    elif org is FRENTE:
        org_txt = {"mostrar": "responsavel", "texto": f"Com o apoio de {FRENTE['responsavel_nome']}"}
        cons.append({"tipo": "organizacao", "texto": f"Aceito que a equipe de {FRENTE['responsavel_nome']} veja o meu cadastro.", "obrigatorio": False})
    return {"slug": slug_, "tipo": tipo, "quem_chamou": quem,
            "campanha": {"nome": camp["nome_urna"], "cargo": camp["cargo"], "numero": camp["numero"],
                         "partido_sigla": camp["partido_sigla"] if org is not FRENTE else None},
            "organizacao": org_txt, "campos_opcionais": opcionais, "termo": TERMO, "consentimentos": cons,
            "exclusao": f"Quem guarda o cadastro é a campanha de {camp['nome_urna']}. Para ver, corrigir ou apagar os seus dados, peça pelo seu link. A resposta vem em até 48 horas.",
            "texto_convite": f"Entrei na rede de apoio de {camp['nome_urna']}. Entre também pelo meu link:"}


joao = next(p for p in p2 if p["nome"] == "João Mendes")
convites = {
    "paula-souza": convite("paula-souza", "pessoal", "Paula", C1, PARTIDO, ["email", "nascimento", "segmento", "endereco", "redes"]),
    "festa-do-peao": convite("festa-do-peao", "nomeado", None, C1, PARTIDO, ["email", "redes"]),
    "joao-mendes": convite("joao-mendes", "pessoal", "João", C2, FRENTE, ["email", "cpf", "nascimento", "segmento", "endereco", "redes"]),
}
gravar("convites.json", convites)
# celulares já na rede, por campanha: o link que a pessoa já tem
gravar("cadastrados.json", {"c-renata": {p["celular"]: p["slug"] for p in p1}, "c-caio": {p["celular"]: p["slug"] for p in p2},
                            "por_convite": {"paula-souza": "c-renata", "festa-do-peao": "c-renata", "joao-mendes": "c-caio"},
                            "nivel_convite": {"paula-souza": paula["nivel"] + 1, "festa-do-peao": paula["nivel"] + 1, "joao-mendes": joao["nivel"] + 1}})
gravar("pessoas.json", [linha(p, id1) | {"celular": p["celular"]} for p in p1[1:]] + [linha(p, id2) | {"celular": p["celular"]} for p in p2[1:]])

# ---------- contas e acessos ----------
DEST_TOTAL = ["inicio", "pessoas", "mapa", "convites", "equipe", "gastos", "simular", "planilhas", "historico", "ajustes"]
DEST_LIDER = ["inicio", "rede", "convites", "planilhas"]
DEST_ORG = ["candidaturas", "convites", "acessos", "historico"]


def acesso(membro, tipo, perfil, nome, detalhe, destinos, **x):
    return {"membro_id": membro, "tipo": tipo, "perfil": perfil, "nome": nome, "detalhe": detalhe, "destinos": destinos, **x}


gravar("contas.json", {"senha_exemplo": "exemplo-2026", "contas": {
    "total@exemplo.com.br": [acesso("m-total-c1", "campanha", "Acesso total", C1["nome_urna"], "Deputada Estadual, SP", DEST_TOTAL, campanha_id=C1["id"]),
                             acesso("m-total-c2", "campanha", "Acesso total", C2["nome_urna"], "Vereador, Campinas", DEST_TOTAL, campanha_id=C2["id"])],
    "lideranca@exemplo.com.br": [acesso("m-lider-c1", "campanha", "Liderança", C1["nome_urna"], "Rede de Paula Souza", DEST_LIDER, campanha_id=C1["id"])],
    "partido@exemplo.com.br": [acesso("m-partido", "organizacao", "Organização", PARTIDO["nome"], "Partido", DEST_ORG, organizacao_id="o-partido")],
    "frente@exemplo.com.br": [acesso("m-frente", "organizacao", "Organização", FRENTE["nome"], "Frente", DEST_ORG + ["marca"], organizacao_id="o-frente")],
    "semacesso@exemplo.com.br": [],
}})
print("pessoas:", len(p1) - 1, "+", len(p2) - 1, "| rede Paula:", len(sub_rede(paula["id"], id1, p1)),
      "| lideranças c1:", r1["liderancas"], "| cidades c1:", r1["cidades"])
