# web/testes/numeros.py
# Confere cada número da aplicação por 2 caminhos, no modo exemplo: o que a tela mostra e a conta feita aqui, em Python,
# direto dos arquivos web/exemplo/*.json. Quando o número abre uma lista, o total da lista entra na conferência.
# A conta não usa o código da web nem o servidor de exemplo: as regras vêm de banco/LEIA-ME.md.
# Uso: py -3.12 web/testes/numeros.py [bloco ...] [--saida <arquivo.json>]   (sem bloco: todos, 1 depois do outro)
import json
import math
import re
import sys
import unicodedata
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from fractions import Fraction
from pathlib import Path
from urllib.parse import urlencode

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
import apoio  # noqa: E402
import navegador as nav  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
B = json.loads((RAIZ / "exemplo" / "base.json").read_text(encoding="utf-8"))
G = json.loads((RAIZ / "exemplo" / "gestao.json").read_text(encoding="utf-8"))
POP = json.loads((RAIZ / "exemplo" / "populacao.json").read_text(encoding="utf-8"))["municipios"]
CIDADE = {cod: nome for cod, nome, _ in json.loads((RAIZ / "exemplo" / "municipios.json").read_text(encoding="utf-8"))}
FUSO = timezone(timedelta(hours=-3))
AGORA = datetime.fromisoformat(B["agora"])
CAMPANHAS = {c["id"]: c for c in B["campanhas"] + G["candidaturas_extra"]}
PERFIS = {p["id"]: p for p in G["perfis"] + G["perfis_solo"]}
CLIQUE_LISTA = "dialog.janela[open]"
linhas = []


# ---------- a conta, a partir dos arquivos ----------
def quando(iso):
    return datetime.fromisoformat(iso.replace("Z", "+00:00"))


PESSOA = {p["id"]: p for p in B["pessoas"]}


def desde(n):
    """o 1º dos últimos n dias do calendário de São Paulo, com hoje na conta"""
    return (AGORA.astimezone(FUSO).date() - timedelta(days=n - 1)).isoformat()


def acima(p):
    ids = []
    while p["indicado_por"]:
        p = PESSOA[p["indicado_por"]]
        ids.append(p["id"])
    return ids


for _p in B["pessoas"]:
    _p["acima"], _p["em"] = acima(_p), quando(_p["entrada_em"])
    _p["dia"] = _p["em"].astimezone(FUSO).date().isoformat()
DIRETAS = Counter(p["indicado_por"] for p in B["pessoas"])


def da_regiao(rid):
    filhas = {rid}
    while True:
        mais = {r["id"] for r in B["regioes"] if r["pai"] in filhas} - filhas
        if not mais:
            break
        filhas |= mais
    return {m for r in B["regioes"] if r["id"] in filhas for m in r["municipios"]}


def autorizou(p):
    return any(k["tipo"] == "mensagens" and not k.get("revogado_em") for k in p["consentimentos"])


def lider(p):
    return p["papel"] != "candidato" and (p["papel"] == "lideranca" or DIRETAS[p["id"]] >= 3)


class Rede:
    """As pessoas que um acesso vê: a candidatura inteira, sem o candidato, só a rede abaixo de 1 pessoa, ou só as cidades de 1 região."""

    def __init__(self, campanha, raiz=None, regiao=None, eu=None):
        self.campanha, self.raiz, self.eu = campanha, raiz, eu
        self.cidades = {m for r in B["regioes"] if r["id"] == regiao for m in r["municipios"]} if regiao else None
        self.todas = [p for p in B["pessoas"] if p["campanha_id"] == campanha and p["papel"] != "candidato" and not p.get("removido_em") and (not raiz or raiz in p["acima"]) and self.dentro(p)]

    def dentro(self, p):
        return self.cidades is None or p["municipio_cod"] in self.cidades

    def grupo(self, chave, de=None):
        ps = self.todas if de is None else de
        d7, d14 = desde(7), desde(14)
        # liderança ativa: alguém entrou na rede dela em 14 dias
        com_entrada = {a for p in B["pessoas"] if p["dia"] >= d14 for a in p["acima"]} if chave == "liderancas_ativas" else ()
        return [p for p in ps if {
            "rede_total": True, "cidades": True, "diretas": p["indicado_por"] == self.raiz, "confirmados": p["situacao"] == "confirmado", "pendentes": p["situacao"] == "pendente",
            "novos_7d": p["dia"] >= d7, "novos_14d": p["dia"] >= d14, "liderancas": lider(p), "liderancas_ativas": lider(p) and p["id"] in com_entrada, "sem_contato": not p["contatos"]}[chave]]

    def valor(self, chave):
        if chave == "pedidos_abertos":
            return sum(1 for x in B["pedidos"] if x["campanha_id"] == self.campanha and not x["atendido_em"] and self.dentro(PESSOA[x["pessoa_id"]]))
        ps = self.grupo(chave)
        return len({p["municipio_cod"] for p in ps}) if chave == "cidades" else len(ps)

    def diretas(self, pid):
        return sum(p["indicado_por"] == pid and self.dentro(p) for p in B["pessoas"])

    def abaixo(self, pid):
        return [p for p in B["pessoas"] if pid in p["acima"] and self.dentro(p)]


def ritmo(perfil, codigo, texto, total, meta, d7, prazo):
    """a frase do prazo inteira, refeita em apoio.py com fração exata"""
    dias = (date.fromisoformat(prazo) - AGORA.astimezone(FUSO).date()).days if prazo else None
    conferir(codigo, perfil, "a frase do ritmo até o prazo", apoio.ler_ritmo(texto), apoio.frase_ritmo(total, meta, d7, dias))


def parte(total, meta):
    """parte da meta, com 1 casa para baixo e teto de 100"""
    return 100.0 if total >= meta else math.floor(total * 1000 / meta) / 10


def perc(v):
    if 0 < v < 0.05:
        return "menos de 0,1%"
    v = min(v, 99.9) if v < 100 else v
    return f"{arred(v, 1):.1f}".replace(".", ",") + "%"


def arred(v, casas=0):
    k = 10 ** casas
    return math.floor(v * k + 0.5 + 1e-9) / k


def inteiro(n):
    return f"{int(n):,}".replace(",", ".")


def reais(v):
    return "R$ " + f"{v:,.2f}".replace(",", "x").replace(".", ",").replace("x", ".")


def taxa(v):
    casas = 1 - math.floor(math.log10(v)) if 0 < v < 1 else 1  # abaixo de 1, 2 algarismos
    texto = f"{v:.{casas}f}" if 0 < v < 1 else f"{arred(v, 1):.1f}"
    return (texto.rstrip("0") if 0 < v < 1 else texto).replace(".", ",")


def ordem(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if not unicodedata.combining(c))


# ---------- a tela ----------
def conferir(id_, perfil, rotulo, tela, conta, lista=None):
    """tela: o que está escrito. conta: a de Python. lista: o total da lista que o número abre."""
    ok = tela == conta and (lista is None or lista == conta)
    linhas.append({"id": id_, "perfil": perfil, "rotulo": rotulo, "tela": tela, "conta": conta, "lista": lista, "ok": ok})
    if not ok:
        print(f"FALHA [{perfil}] {id_} {rotulo}: tela {tela!r}, conta {conta!r}, lista {lista!r}")


def num(texto):
    m = re.search(r"-?\d[\d.]*", texto)
    return int(m.group().replace(".", "")) if m else None


def abrir_total(pg, botao):
    """abre a lista do número, lê o total e a soma, e fecha"""
    botao.evaluate("(b) => b.click()")
    d = pg.locator(CLIQUE_LISTA).last
    d.locator("[data-total]:visible").wait_for()
    total, soma = nav.total_da_janela(pg)
    while pg.locator(CLIQUE_LISTA).count():  # a lista pode ter saído de outra janela: Esc volta 1 página de cada vez
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(50)
    return total, soma


def entrar_com(pg, email, acesso=None):
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.locator("input[type=email]").fill(email)
    pg.locator("form input[type=password]").first.fill(B["senha"])
    pg.locator("#entrar-ok").click()
    pg.wait_for_selector(".cartao-acesso, .conteudo h1")
    if acesso is not None and pg.locator(".cartao-acesso").count():
        pg.locator(".cartao-acesso", has_text=acesso).first.click()
    nav.esperar_tela(pg)


def tem_tela(pg, chave):
    nav.ir(pg, "gestao")
    return pg.locator(f"[data-cartao={chave}]").count() == 1


ROTULO = {m["rotulo"]: m for m in B["metricas"]}


def cartoes(pg, dentro, perfil, prefixo, rede, organizacao=False):
    """os números que vêm da conta única: valor, medida e a lista de cada um"""
    for b in dentro.locator(".numero").all():
        rotulo = b.locator(".nome").text_content().strip()
        m = ROTULO[rotulo]
        conta = rede.valor(m["chave"])
        escrito = num(b.locator(".valor").inner_text())
        if m["lista"] == "pedidos":
            b.evaluate("(b) => b.click()")
            lista = nav.contagem(pg)[0]
            nav.ir(pg, "hoje")
        else:
            total, soma = abrir_total(pg, b)
            lista = total if m["chave"] == "cidades" or not organizacao else soma
        conferir(f"{prefixo}.{m['chave']}", perfil, rotulo, escrito, conta, lista)


def hoje(pg, perfil, rede, meta=None, fundo=True):
    nav.ir(pg, "hoje")
    cartoes(pg, pg.locator(".conteudo"), perfil, "hoje", rede)
    total, d7 = rede.valor("rede_total"), rede.valor("novos_7d")
    if meta:
        conferir("hoje.meta_parte", perfil, "% da meta", pg.locator(".anel b").inner_text(), perc(parte(total, meta)))
        t = pg.locator(".rede-texto").inner_text()
        conferir("hoje.meta", perfil, "Meta: N pessoas", num(re.search(r"Meta: ([\d.]+)", t).group()), meta)
        falta = re.search(r"Faltam? ([\d.]+)|passou da meta em ([\d.]+)|chegou à meta", t)
        conferir("hoje.meta_falta", perfil, "Faltam N pessoas", num(falta.group()) or 0, abs(meta - total))
        prazo = next((c.get("meta_ate") or G["metas_campanha"].get(c["id"]) for c in B["campanhas"] if c["id"] == rede.campanha), None)
        ritmo(perfil, "hoje.ritmo", t, total, meta, d7, prazo)
        dias = re.search(r"chega à meta em ([\d.]+) dias?", t)
        conferir("hoje.meta_previsao", perfil, "Dias até a meta no ritmo de 7 dias", num(dias.group(1)) if dias else None, math.ceil((meta - total) * 7 / d7) if d7 and total < meta else None)
    for li in pg.locator(".fazer li").all():
        texto, botao = li.locator("b").inner_text(), li.locator("button")
        chave = "pedidos_abertos" if "exclusão" in texto else "pedidos_acesso" if "acesso à equipe" in texto else "sem_contato" if "Chame" in texto else "pendentes" if "Confirme" in texto else "novos_7d"
        if chave == "pedidos_acesso":  # o botão abre a Equipe, sem número
            abertos = [x for x in G["pedidos_acesso"] if x["campanha_id"] == rede.campanha and x["situacao"] == "aberto"]
            conferir("hoje.fazer.pedidos_acesso", perfil, texto, num(texto), len(abertos))
            continue
        # chamar e dar boas-vindas contam só quem autorizou mensagens
        conta = rede.valor(chave) if chave not in ("sem_contato", "novos_7d") else sum(autorizou(p) for p in rede.grupo(chave))
        no_botao = num(botao.inner_text()) or 1
        if chave == "pedidos_abertos":
            prazo = min(quando(x["prazo_em"]) for x in B["pedidos"] if x["campanha_id"] == rede.campanha and not x["atendido_em"]).astimezone(FUSO)
            conferir("hoje.fazer.prazo", perfil, "Prazo até", re.search(r"\d\d/\d\d às \d\d:\d\d", li.inner_text()).group(), prazo.strftime("%d/%m às %H:%M"))
            conferir("hoje.fazer.pedidos_abertos", perfil, texto, no_botao, conta)
        else:
            conferir(f"hoje.fazer.{chave}", perfil, texto, num(re.sub(r" em 7 dias", "", texto)), conta, abrir_total(pg, botao)[0])
            conferir(f"hoje.fazer.{chave}.botao", perfil, botao.inner_text(), no_botao, conta)
    # entradas por dia
    d0 = AGORA.astimezone(FUSO).date()
    dias = [(d0 - timedelta(days=29 - i)).isoformat() for i in range(30)]
    por = Counter(p["dia"] for p in rede.todas)
    curto = lambda d: f"{d[8:]}/{d[5:7]}"  # noqa: E731
    c = pg.locator(".crescimento")
    soma = sum(por[d] for d in dias)
    b = c.locator("[data-soma-dias]")
    conferir("hoje.dias.soma", perfil, "N entradas em 30 dias", num(c.locator("figcaption").inner_text()), soma, abrir_total(pg, b)[0] if b.count() else None)
    barras = c.locator(".barra-dia").evaluate_all("(l) => l.map((e) => e.title)")
    conferir("hoje.dias.barras", perfil, "Barra de cada dia", barras, [f"{curto(d)}: {por[d]} {'entrada' if por[d] == 1 else 'entradas'}" for d in dias])
    maior = max(por[d] for d in dias)
    if maior:
        pico = next(d for d in dias if por[d] == maior)
        conferir("hoje.dias.pico", perfil, "Dia com mais entradas", re.search(r"entradas: (.+?), com ([\d.]+)", c.inner_text()).groups(), (curto(pico), str(maior)))
        lista = c.locator("details [data-dia]")
        valores = lista.evaluate_all("(l) => l.map((e) => [e.dataset.dia, parseInt(e.textContent)])")
        conferir("hoje.dias.lista", perfil, "Ver os dias", valores, [[d, por[d]] for d in reversed(dias) if por[d]], None)
        for i in range(lista.count() if fundo else 1):
            conferir("hoje.dias.lista.abre", perfil, f"Dia {valores[i][0]}", valores[i][1], por[valores[i][0]], abrir_total(pg, lista.nth(i))[0])
    # as 5 últimas e as fontes
    ult = sorted(rede.todas, key=lambda p: p["em"], reverse=True)[:5]
    horas = pg.locator(".recentes .t-legenda").all_inner_texts()
    conferir("hoje.ultimas", perfil, "Quem entrou agora, hora de cada uma", horas, [p["em"].astimezone(FUSO).strftime("%d/%m, %H:%M") for p in ult])
    fontes = pg.locator(".fontes li button")
    if fontes.count():
        cont = Counter()
        for p in rede.grupo("novos_14d"):
            if p["acima"]:
                fonte = p["acima"][-2] if len(p["acima"]) > 1 else p["id"]
                if fonte != p["id"] and (fonte == rede.eu or rede.dentro(PESSOA[fonte])):  # a fonte de fora da área não aparece; a própria pessoa do acesso, sim
                    cont[fonte] += 1
        esperado = sorted(cont.values(), reverse=True)[:5]
        for i, b in enumerate(fontes.all()):
            conferir("hoje.fontes", perfil, f"Fonte {i + 1}: entradas em 14 dias", num(b.inner_text().replace("+", "")), esperado[i], abrir_total(pg, b)[0])


def rede_tela(pg, perfil, rede):
    n = rede.valor("rede_total")
    nav.abrir_rede(pg, "visao=lista")
    conferir("rede.contagem", perfil, "Rede: N pessoas", nav.contagem(pg)[0], n)
    if pg.locator(".rede-topo [data-total]").count() and pg.locator(".conteudo [data-pagina], .paginas").count():
        texto = pg.locator(".paginas").first.inner_text()
        m = re.search(r"(\d+) de (\d+)", texto)
        if m:
            conferir("rede.paginas", perfil, "Página X de Y", int(m.group(2)), math.ceil(n / 50))
    for chave, params, conta in [("liderancas", "grupo=liderancas", rede.valor("liderancas")), ("novos_7d", "grupo=novos_7d", rede.valor("novos_7d")), ("pendentes", "celular=pendente", rede.valor("pendentes")),
                                 ("sem_contato", "grupo=sem_contato", rede.valor("sem_contato")), ("mensagens", "mensagens=mensagens", sum(autorizou(p) for p in rede.todas)), ("sem_mensagens", "mensagens=sem_mensagens", sum(not autorizou(p) for p in rede.todas)), ("confirmados", "celular=confirmado", rede.valor("confirmados")), ("novos_14d", "grupo=novos_14d", rede.valor("novos_14d"))]:
        nav.abrir_rede(pg, f"visao=lista&{params}")
        total, base = nav.contagem(pg)
        conferir(f"rede.filtro.{chave}", perfil, f"N de M, filtro {chave}", (total, base), (conta, n))
    # lideranças: entraram em 14 dias e na rede, pessoa a pessoa
    nav.abrir_rede(pg, "visao=lista&grupo=liderancas")
    nav.contagem(pg)
    lids = {p["id"]: p for p in rede.grupo("liderancas")}
    lidas = pg.locator(".conteudo tbody tr[data-k]").evaluate_all("(l) => l.map((t) => [t.dataset.k, ...['novos_14d', 'rede'].map((c) => parseInt(t.querySelector(`[data-lider=${c}]`).textContent.replace('.', '')))])")
    d14 = desde(14)
    esperado = {k: [sum(p["dia"] >= d14 for p in rede.abaixo(k)), len(rede.abaixo(k))] for k in lids}
    conferir("rede.lideres.novos_14d", perfil, "Entraram em 14 dias, por liderança", {k: a for k, a, _ in lidas}, {k: esperado[k][0] for k, *_ in lidas})
    conferir("rede.lideres.rede", perfil, "Na rede, por liderança", {k: r for k, _, r in lidas}, {k: esperado[k][1] for k, *_ in lidas})
    if lidas:
        for campo, pos in (("novos_14d", 0), ("rede", 1)):
            b = pg.locator(f"tr[data-k='{lidas[0][0]}'] [data-lider={campo}]")
            conferir(f"rede.lideres.{campo}.abre", perfil, f"1ª liderança, {campo}", num(b.inner_text()), esperado[lidas[0][0]][pos], abrir_total(pg, b)[0])
    # quem trouxe quem
    nav.abrir_rede(pg, "visao=rede")
    nav.contagem(pg)
    pg.wait_for_selector(".arvore-nota [data-soma]")
    conferir("rede.arvore.soma", perfil, "Nesta árvore: N pessoas", int(pg.locator(".arvore-nota [data-soma]").get_attribute("data-soma")), n)
    # a árvore da Liderança começa por ela mesma
    maior = n if rede.raiz else max(len(rede.abaixo(p["id"])) for p in B["pessoas"] if p["campanha_id"] == rede.campanha and not p["acima"])
    conferir("rede.arvore.maior", perfil, "maior rede daqui, de N pessoas", num(re.search(r"maior rede daqui, de ([\d.]+)", pg.locator(".arvore-nota").inner_text()).group(1)), maior)
    pessoa = max((p for p in rede.todas if p["acima"]), key=lambda p: len(rede.abaixo(p["id"])))
    pid, sub = pessoa["id"], rede.abaixo(pessoa["id"])
    d7 = desde(7)
    if pessoa["indicado_por"] == rede.raiz or not rede.raiz:
        no = pg.locator(".no", has=pg.locator(".descer", has_text=re.compile("^" + re.escape(apelido(pessoa)) + "$"))).first
        no.wait_for()
        conferir("rede.arvore.no.diretas", perfil, "N diretas, no ramo", num(no.locator("[data-diretas]").inner_text()), rede.diretas(pid), abrir_total(pg, no.locator("[data-diretas]"))[0])
        conferir("rede.arvore.no.rede", perfil, "N na rede, no ramo", num(no.locator("[data-na-rede]").inner_text()), len(sub), abrir_total(pg, no.locator("[data-na-rede]"))[0])
    nav.abrir_rede(pg, f"visao=rede&rede_de={pid}")
    nav.contagem(pg)
    cartao = pg.locator(".no-aberto")
    cartao.wait_for()
    esperados = {"diretas": rede.diretas(pid), "rede": len(sub), "7": sum(p["dia"] >= d7 for p in sub), "cidades": len({p["municipio_cod"] for p in sub})}
    linhas_cartao = cartao.locator("dl > div").evaluate_all("(l) => l.map((e) => [e.querySelector('dt').textContent, e.querySelector('dd').textContent])")
    for dt, dd in linhas_cartao:
        k = "7" if "7 dias" in dt else "cidades" if "Munic" in dt else "diretas" if "diretas" in dt else "rede"
        b = cartao.locator("div", has=pg.locator("dt", has_text=re.compile("^" + re.escape(dt) + "$"))).locator("dd button")
        conferir(f"rede.arvore.cartao.{k}", perfil, dt, num(dd), esperados[k], abrir_total(pg, b.first)[0] if b.count() else None)


def apelido(p):
    return G["nomes_exibicao"]["pessoas"].get(p["id"]) or p["nome"]


def ficha(pg, perfil, rede, pid):
    p = PESSOA[pid]
    nav.abrir_rede(pg, "visao=lista&" + urlencode({"busca": p["nome"]}))
    nav.contagem(pg)
    pg.locator(f"tr[data-k='{pid}'] .linha-abrir").click()
    d = pg.locator(CLIQUE_LISTA).last
    d.locator("dl.ficha-dados").wait_for()
    for rotulo, conta in (("Rede desta pessoa", len(rede.abaixo(pid))), ("Convidadas por ela", rede.diretas(pid))):
        dd = d.locator("dl.ficha-dados > div", has=pg.locator("dt", has_text=re.compile(f"^{rotulo}$"))).locator("dd")
        lista = None
        if dd.locator("button").count():
            dd.locator("button").click()
            pg.wait_for_function("document.querySelectorAll('dialog.janela[open] [data-total]').length > 0")
            lista = nav.total_da_janela(pg)[0]
            pg.keyboard.press("Escape")
            pg.wait_for_function("!document.querySelector('dialog.janela[open] [data-total]')")
            if not d.locator("dl.ficha-dados").count():
                pg.locator(f"tr[data-k='{pid}'] .linha-abrir").click()
                d.locator("dl.ficha-dados").wait_for()
        conferir("ficha." + ("rede" if "Rede" in rotulo else "diretas"), perfil, rotulo, num(dd.inner_text()), conta, lista)
    nav.fechar_janela(pg)


def mapa(pg, perfil, rede):
    for ind, chave in (("pessoas", "rede_total"), ("novos_7d", "novos_7d"), ("liderancas", "liderancas"), ("por_mil", "rede_total")):
        nav.abrir_rede(pg, "visao=mapa" + (f"&grupo={chave}" if ind in ("novos_7d", "liderancas") else "&indicador=por_mil" if ind == "por_mil" else ""))
        nav.contagem(pg)
        pg.wait_for_selector(".mapa-cidades [data-soma]")
        por = Counter(p["municipio_cod"] for p in rede.grupo(chave))
        topo = pg.locator(".mapa-cidades [data-soma]")
        conferir(f"mapa.{ind}.soma", perfil, "Soma dos municípios", int(topo.get_attribute("data-soma")), sum(por.values()), nav.contagem(pg)[0])
        conferir(f"mapa.{ind}.municipios", perfil, "N municípios", num(topo.inner_text()), len(por))
        lidas = dict(pg.locator(".mapa-cidades li").evaluate_all("(l) => l.map((e) => [e.querySelector('button').dataset.cod, e.querySelector('.valor-cidade').textContent])"))
        conta = {c: taxa(v / POP[c] * 1000) if ind == "por_mil" else inteiro(v) for c, v in por.items()}
        conferir(f"mapa.{ind}.cidades", perfil, "Valor de cada município", lidas, conta)
        if ind != "por_mil":
            faixas = [num(x) for t in pg.locator(".legenda li").all_inner_texts()[:-1] for x in [re.split(" a ", t)[-1]]]
            conferir(f"mapa.{ind}.legenda", perfil, "Maior faixa da legenda", faixas[-1], max(por.values()))
    por = Counter(p["municipio_cod"] for p in rede.todas)
    cod, n = por.most_common(1)[0]
    nav.abrir_rede(pg, f"visao=mapa&cidade={cod}")
    nav.contagem(pg)
    info = pg.locator(".mapa-info")
    info.locator(".foco-nome").wait_for()
    t = info.inner_text()
    conferir("mapa.foco.pessoas", perfil, "Cidade em foco: N pessoas", num(re.search(r"([\d.]+) pessoas?,", t).group(1)), n, nav.contagem(pg)[0])
    conferir("mapa.foco.parte", perfil, "Cidade em foco: % das pessoas da rede", re.search(r"[\d,]+%", t).group(), perc(n / len(rede.todas) * 100))
    conferir("mapa.foco.taxa", perfil, "Cidade em foco: por 1.000 habitantes", re.search(r"([\d,]+) pessoas por 1\.000", t).group(1), taxa(n / POP[cod] * 1000))
    conferir("mapa.foco.populacao", perfil, "População do município", re.search(r"População: ([\d.]+)", t).group(1), inteiro(POP[cod]))
    conferir("mapa.foco.botao", perfil, "Ver as N pessoas", num(info.locator("[data-ver]").inner_text()), n)
    # regiões
    pg.locator("[data-acao=regioes]").click()
    pg.locator("[data-regioes] .regiao, [data-regioes] .estado").first.wait_for()
    for r in [r for r in B["regioes"] if r["campanha_id"] == rede.campanha]:
        card = pg.locator("[data-regioes] .regiao", has=pg.locator("b", has_text=re.compile("^" + re.escape(r["nome"]) + "$")))
        conferir("regioes.municipios", perfil, f"{r['nome']}: N municípios", num(card.locator(".apoio").inner_text()), len(r["municipios"]))
        dentro = sum(p["municipio_cod"] in da_regiao(r["id"]) for p in rede.todas)
        b = card.locator("[data-pessoas]")
        lista = None
        if b.count():
            b.click()
            pg.locator("dialog.janela[open] [data-total]").wait_for()
            lista = nav.total_da_janela(pg)[0]
            pg.locator(CLIQUE_LISTA).last.locator("button:visible", has_text=re.compile("^Voltar")).first.click()
            pg.locator("[data-regioes] .regiao").first.wait_for()
        conferir("regioes.pessoas", perfil, f"{r['nome']}: Ver as N pessoas", num(b.inner_text()) if b.count() else 0, dentro, lista)
    nav.fechar_janela(pg)


def convites(pg, perfil, rede):
    nav.ir(pg, "convites")
    nav.contagem(pg)
    ids = {p["id"] for p in rede.todas} | {rede.raiz}
    cards = pg.locator("[data-link]")
    slugs = cards.evaluate_all("(l) => l.map((e) => e.dataset.link)")
    todos = [x for x in B["links"] if x["campanha_id"] == rede.campanha and (not rede.raiz or x["dono_pessoa"] == rede.raiz)]
    seus = [x for x in todos if x["slug"] in slugs]
    conferir("convites.contagem", perfil, "Convites: N convites", nav.contagem(pg)[0], len(todos) if rede.raiz else len(slugs))
    ate = AGORA.astimezone(FUSO).date()
    vis, ent, dias_tela, dias_conta, origem_tela, origem_conta = {}, {}, {}, {}, {}, {}
    lidos = cards.evaluate_all("""(l) => l.map((e) => [e.dataset.link, ...[...e.querySelectorAll('.mini-numeros dd:not([data-origem])')].map((d) => d.textContent), e.querySelector('[data-origem]')?.textContent || ''])""")

    def por_dia_na_tela(slug):
        """abre a janela Ver por dia e lê a tabela dos últimos 30 dias"""
        cards.locator(f"xpath=self::*[@data-link='{slug}']").get_by_role("button", name="Ver por dia").evaluate("(b) => b.click()")
        d = pg.locator(CLIQUE_LISTA)
        d.locator("[data-dias] p").first.wait_for()
        return d, d.locator("tbody tr").evaluate_all("(l) => l.map((t) => [...t.children].map((c) => c.textContent))")
    entrou = Counter(p.get("link_slug") for p in B["pessoas"] if p["id"] in ids or not (rede.raiz or rede.cidades))
    por_dia = Counter((p.get("link_slug"), p["dia"]) for p in B["pessoas"] if p["id"] in ids or not (rede.raiz or rede.cidades))
    # quem entrou pelo QR do link entra na conta do QR; as 2 partes somam o total do cartão
    qr = Counter(p.get("link_slug") for p in B["pessoas"] if (p["id"] in ids or not (rede.raiz or rede.cidades)) and str(p.get("canal")).startswith("qr"))
    for slug, v, c, origem in lidos:
        origem_tela[slug] = [int(x) for x in re.findall(r"\d+", origem.replace(".", ""))]
        origem_conta[slug] = [entrou[slug] - qr[slug], qr[slug]] if entrou[slug] else []
        reg = [d for d in B["link_dia"] if d["slug"] == slug]
        vis[slug] = (num(v), sum(d["visitas"] for d in reg))
        ent[slug] = (num(c), entrou[slug])
        dias_tela[slug] = por_dia_na_tela(slug)[1]
        nav.fechar_janela(pg)
        conta = []
        for i in range(30):
            dia = (ate - timedelta(days=i)).isoformat()
            a, b = sum(d["visitas"] for d in reg if d["dia"] == dia), por_dia[(slug, dia)]
            if a or b:
                conta.append([f"{dia[8:]}/{dia[5:7]}/{dia[:4]}", inteiro(a), inteiro(b)])
        dias_conta[slug] = conta
    conferir("convites.visitas", perfil, "Visitas ao link, cada convite", {k: a for k, (a, _) in vis.items()}, {k: b for k, (_, b) in vis.items()})
    conferir("convites.entraram", perfil, "Pessoas que entraram, cada convite", {k: a for k, (a, _) in ent.items()}, {k: b for k, (_, b) in ent.items()})
    conferir("convites.origem", perfil, "Entradas pelo link e pelo QR, cada convite", origem_tela, origem_conta)
    conferir("convites.origem_soma", perfil, "Link mais QR dá o total do convite", {k: sum(v) for k, v in origem_tela.items()}, {k: a for k, (a, _) in ent.items()})
    conferir("convites.dias", perfil, "Visitas e Entraram, por dia", dias_tela, dias_conta)
    com = next((s for s in slugs if ent[s][1]), None)
    if com:
        card = pg.locator(f"[data-link='{com}']")
        dia = por_dia_na_tela(com)[0].locator("tbody [data-dia]").first
        if not dia.count():
            nav.fechar_janela(pg)
        else:
            conferir("convites.dias.abre", perfil, f"{com}, 1º dia com entrada", num(dia.text_content()), por_dia[(com, dia.get_attribute("data-dia"))], abrir_total(pg, dia)[0])
        b = card.locator("[data-entraram]")
        if pg.locator("a[href='#/rede']").count():
            b.evaluate("(b) => b.click()")
            pg.wait_for_function("location.hash.includes('link=')")
            lista = nav.contagem(pg)[0]
        else:
            lista = abrir_total(pg, b)[0]
        conferir("convites.entraram.abre", perfil, f"{com}: Pessoas que entraram", ent[com][0], ent[com][1], lista)
    return seus


# ---------- Gestão ----------
def cartoes_gestao(pg, perfil, esperado):
    nav.ir(pg, "gestao")
    pg.wait_for_function("!document.querySelector('.gestao [aria-busy]')")
    lidos = pg.locator("[data-cartao]").evaluate_all("(l) => l.map((e) => [e.dataset.cartao, (e.querySelector('.resumo .valor')?.textContent || '').trim(), (e.querySelector('.resumo .medida')?.textContent || '').trim()])")
    for k, valor, medida in lidos:
        conferir(f"gestao.{k}", perfil, f"Cartão {k}: {medida}", valor.replace("\xa0", " ") if isinstance(valor, str) else valor, esperado.get(k, "sem conta"))
    return [k for k, *_ in lidos]


def painel(pg, tela, perfil, conta, rotulo):
    nav.ir(pg, tela)
    conferir(f"{tela.split('?')[0]}.contagem", perfil, rotulo, nav.contagem(pg)[0], conta, pg.locator(".conteudo tbody tr, .conteudo article.cartao[class]").count() if conta <= 50 else None)


def dos_gastos(campanha):
    gs = [g for g in G["gastos"] if g["campanha_id"] == campanha]
    for g in gs:
        g["pago"] = round(sum(p["valor"] for p in g["pagamentos"]), 2)
        g["falta"] = round(g["valor_combinado"] - g["pago"], 2)
    return gs


def gastos(pg, perfil, campanha):
    gs = dos_gastos(campanha)
    painel(pg, "gastos", perfil, len(gs), "Gastos: N gastos")
    if not gs:
        conferir("gastos.vazio", perfil, "Sem gasto: nenhum total na tela", pg.locator(".totais .numero").count(), 0)
        return
    for rotulo, k in (("Combinado", "valor_combinado"), ("Pago", "pago"), ("A pagar", "falta")):
        b = pg.locator(".totais .numero", has=pg.locator(".nome", has_text=re.compile(f"^{rotulo}$")))
        escrito = b.locator(".valor").inner_text().replace("\xa0", " ")
        b.click()
        pg.locator("dialog.janela[open] [data-soma]").wait_for()
        soma = pg.locator("dialog.janela[open] [data-soma]").inner_text().replace("\xa0", " ")
        conferir(f"gastos.{k}", perfil, rotulo, escrito, reais(sum(g[k] for g in gs)), re.search(r"R\$ [\d.,]+", soma).group())
        nav.fechar_janela(pg)
    lidas = pg.locator(".conteudo tbody tr").evaluate_all("(l) => l.map((t) => [...t.querySelectorAll('td.num')].map((d) => d.textContent.replace(/\\u00a0/g, ' ')))")
    conferir("gastos.linhas", perfil, "Combinado, Pago e A pagar, cada gasto", sorted(lidas), sorted([reais(g["valor_combinado"]), reais(g["pago"]), reais(g["falta"])] for g in gs))
    nav.ir(pg, "gastos?por=pessoa")
    por = {}
    for g in gs:
        if g["pessoa_id"]:
            p = por.setdefault(g["pessoa_id"], [0, 0, 0, 0])
            for i, v in enumerate((1, g["valor_combinado"], g["pago"], g["falta"])):
                p[i] += v
    conferir("gastos.pessoas", perfil, "Por pessoa: N pessoas", nav.contagem(pg)[0], len(por))
    lidas = pg.locator(".conteudo tbody tr").evaluate_all("(l) => l.map((t) => [...t.querySelectorAll('td.num')].map((d) => d.textContent.replace(/\\u00a0/g, ' ')))")
    conferir("gastos.por_pessoa", perfil, "Gastos, Combinado, Pago e A pagar, por pessoa", sorted(lidas), sorted([inteiro(p[0]), *map(reais, p[1:])] for p in por.values()))
    sem = [g for g in gs if not g["pessoa_id"]]
    nota = pg.locator("[data-sem-pessoa]")
    if sem or nota.count():
        t = nota.inner_text().replace("\xa0", " ")
        conferir("gastos.sem_pessoa", perfil, "N gastos sem pessoa, R$ N combinados", (num(t), re.search(r"R\$ [\d.,]+", t).group().rstrip(",.")), (len(sem), reais(sum(g["valor_combinado"] for g in sem))), abrir_total(pg, nota.locator("button"))[0] and None)


def filtro_meta(rede, m):
    if m["alvo_tipo"] == "campanha":
        return rede.todas
    if m["alvo_tipo"] == "municipio":
        return [p for p in rede.todas if p["municipio_cod"] == m["alvo_id"]]
    if m["alvo_tipo"] == "regiao":
        return [p for p in rede.todas if p["municipio_cod"] in da_regiao(m["alvo_id"])]
    return rede.abaixo(m["alvo_id"])


def metas(pg, perfil, rede):
    ms = [{"id": None, "alvo_tipo": "campanha", "alvo_id": None, "pessoas": CAMPANHAS[rede.campanha]["meta_pessoas"]}] if CAMPANHAS[rede.campanha].get("meta_pessoas") else []
    ms += [m for m in G["metas"] if m["campanha_id"] == rede.campanha]
    painel(pg, "metas", perfil, len(ms), "Metas: N metas")
    lidos = pg.locator("[data-meta]").evaluate_all("(l) => l.map((e) => [e.dataset.meta, e.querySelector('.meta-linha').textContent])")
    for i, (mid, t) in enumerate(lidos):
        m = next((x for x in ms if x["id"] == mid), None) or ms[0]
        atual = len(filtro_meta(rede, m))
        tela = tuple(re.search(r"([\d.]+) pessoas?Meta: ([\d.]+) pessoas?\. ([\d,]+%)", t).groups())
        conferir("metas.linha", perfil, f"Meta de {m['alvo_tipo']}: hoje, meta e parte", tela, (inteiro(atual), inteiro(m["pessoas"]), perc(parte(atual, m["pessoas"]))))
        conferir("metas.atual", perfil, f"Meta de {m['alvo_tipo']}: pessoas hoje", num(t), atual, abrir_total(pg, pg.locator("[data-meta] .num-bt").nth(i))[0])
        texto = pg.locator("[data-meta]").nth(i).inner_text()
        ritmo(perfil, "metas.ritmo", texto, atual, m["pessoas"], len(rede.grupo("novos_7d", filtro_meta(rede, m))), m.get("ate") or G["metas_campanha"].get(rede.campanha))


def distribuir(votos, vagas, candidatos):
    """Resolução TSE 23.677/2021, arts. 8º, 11 e 12-A, em frações exatas. candidatos: votos por lista, ou None quando não informados.
    Devolve os votos válidos, o quociente, as cadeiras por lista e, por cadeira, a lista, a fase, a média e os votos do candidato."""
    validos = sum(votos)
    q = Fraction(validos, vagas)
    qe = max(1, math.floor(q) if q - math.floor(q) <= Fraction(1, 2) else math.ceil(q))
    filas = [sorted(c, reverse=True) if c else None for c in candidatos]
    saidas, tem, obtidas = [], [0] * len(votos), [v // qe for v in votos]

    def sentar(i, fase, media):
        saidas.append((i, fase, media, filas[i][tem[i]] if filas[i] and tem[i] < len(filas[i]) else None))
        tem[i] += 1

    def proximo(i, sem_dado):
        return sem_dado if filas[i] is None else filas[i][tem[i]] if tem[i] < len(filas[i]) else 0
    for i, v in enumerate(votos):
        for _ in range(v // qe):
            if proximo(i, qe) * 10 >= qe:
                sentar(i, "Quociente partidário", None)
    while len(saidas) < vagas:
        aptas = [i for i, v in enumerate(votos) if v * 10 >= 8 * qe and proximo(i, qe) * 5 >= qe]
        fase = "Sobras, com exigências" if aptas else "Sobras, fase final"
        i = max(aptas or range(len(votos)), key=lambda j: (Fraction(votos[j], obtidas[j] + 1), votos[j], proximo(j, 0), -j))
        sentar(i, fase, Fraction(votos[i], obtidas[i] + 1))
        obtidas[i] += 1
    return validos, qe, tem, saidas


def fases_na_tela(p, saidas):
    """a tabela "Fase de cada cadeira": as cadeiras seguidas do quociente da mesma lista ficam numa linha"""
    linhas, k = [], 0
    com = any(x.get("candidatos") for x in p["listas"])
    while k < len(saidas):
        i, fase, media, voto = saidas[k]
        z = k
        while media is None and z + 1 < len(saidas) and saidas[z + 1][0] == i and saidas[z + 1][2] is None:
            z += 1
        fim = saidas[z][3]
        votos = "-" if voto is None else inteiro(voto) if voto == fim else f"{inteiro(voto)} a {inteiro(fim)}"
        linhas.append([inteiro(k + 1) if k == z else f"{inteiro(k + 1)} a {inteiro(z + 1)}", p["listas"][i]["nome"], fase, "-" if media is None else inteiro(arred(float(media)))] + ([votos] if com else []))
        k = z + 1
    return linhas


def cenarios(pg, perfil, rede):
    cs = [c for c in G["cenarios"] if c["campanha_id"] == rede.campanha]
    painel_n = len(cs)
    nav.ir(pg, "simular")
    conferir("simular.contagem", perfil, "Cenários: N cenários", nav.contagem(pg)[0], painel_n)
    al = [a for a in G["aliados"] if a["campanha_id"] == rede.campanha]
    raizes = [r for r in B["regioes"] if r["campanha_id"] == rede.campanha and not r["pai"]]
    for c in cs:
        card = nav.marcar_so(pg, c["nome"])
        card.locator("summary").evaluate_all("(l) => l.forEach((s) => s.click())")
        tela = {a: b for a, b in card.locator("dl.grandes > div").evaluate_all("(l) => l.map((d) => [d.querySelector('dt').firstChild.textContent, d.querySelector('.valor').textContent])")}
        tabelas = card.locator("table").evaluate_all("(l) => l.map((t) => [...t.querySelectorAll('tbody tr')].map((r) => [...r.children].map((x) => x.textContent)))")
        p, tipo = c["parametros"], c["tipo"]
        if tipo == "quociente":
            votos, nossa, cands = [x["votos"] for x in p["listas"]], p["nossa"], [x.get("candidatos") for x in p["listas"]]
            validos, qe, cad, saidas = distribuir(votos, p["vagas"], cands)
            tem = cad[nossa]
            sobra = [sum(1 for x in saidas if x[0] == i and x[2] is not None) for i in range(len(votos))]

            def cadeiras(x):
                return distribuir([v + (x if i == nossa else 0) for i, v in enumerate(votos)], p["vagas"], cands)[2][nossa]
            falta, lo = None, 0
            for hi in (qe * k // 4 for k in range(1, 9)):
                if cadeiras(hi) > tem:
                    while hi - lo > 1:
                        m = (lo + hi) // 2
                        lo, hi = (lo, m) if cadeiras(m) > tem else (m, hi)
                    falta = hi
                    break
                lo = hi
            conta = {"Votos válidos": inteiro(validos), "Quociente eleitoral": inteiro(qe), "Cadeiras da sua lista": inteiro(tem), "Falta para a próxima cadeira": inteiro(falta) if falta else "-", "Corte das sobras": inteiro(math.ceil(qe * 0.8))}
            tab = [[[x["nome"], inteiro(x["votos"]), perc(x["votos"] / validos * 100), inteiro(cad[i]) + (f" ({sobra[i]} pelas sobras)" if sobra[i] else "")] for i, x in enumerate(p["listas"])], fases_na_tela(p, saidas)]
            conferir("simular.quociente.soma", perfil, f"{c['nome']}: soma das cadeiras das listas", sum(num(l[3]) for l in tabelas[0]), p["vagas"])
        elif tipo == "aliancas":
            tx = {"forte": 25, "media": 15, "fraca": 5, **p.get("taxas", {})}
            esp = {a["id"]: arred(a["base"] * tx[a["forca"]] / 100) for a in al}
            conta = {"Votos esperados da aliança": inteiro(sum(esp.values())), "Base somada dos aliados": inteiro(sum(a["base"] for a in al)), "Aliados fortes": inteiro(sum(a["forca"] == "forte" for a in al))}
            por = [(r["nome"], sum(esp[a["id"]] for a in al if a["municipio_cod"] in da_regiao(r["id"]))) for r in raizes]
            forca = {"forte": "Forte", "media": "Média", "fraca": "Fraca"}
            tab = [[[a["nome"], inteiro(a["base"]), forca[a["forca"]], inteiro(esp[a["id"]])] for a in sorted(al, key=lambda a: a["criado_em"], reverse=True)],
                   [[n, inteiro(v)] for n, v in sorted(por, key=lambda x: -x[1]) if v]]
        elif tipo == "dobradinha":
            ms = p["municipios"]
            sa, sb = sum(m["nossos"] for m in ms), sum(m["parceiro"] for m in ms)
            g = {m["cod"]: max(0, m["parceiro"] / sb - m["nossos"] / sa) * sb * p["transferencia"] / 100 for m in ms}
            xa, xb = [m["nossos"] / m["eleitores"] for m in ms], [m["parceiro"] / m["eleitores"] for m in ms]
            ma, mb = sum(xa) / len(xa), sum(xb) / len(xb)
            r = sum((a - ma) * (b - mb) for a, b in zip(xa, xb)) / math.sqrt(sum((a - ma) ** 2 for a in xa) * sum((b - mb) ** 2 for b in xb))
            conta = {"Ganho estimado": inteiro(arred(sum(g.values()))), "Base comum": perc(sum(min(m["nossos"] / sa, m["parceiro"] / sb) for m in ms) * 100), "Correlação": f"{arred(r, 2):.2f}".replace(".", ",")}
            por = [(x["nome"], arred(sum(v for k, v in g.items() if k in da_regiao(x["id"])))) for x in raizes]
            tab = [[[f"{CIDADE[m['cod']]} (SP)", inteiro(m["nossos"]), inteiro(m["parceiro"]), inteiro(arred(g[m["cod"]]))] for m in sorted(ms, key=lambda m: -g[m["cod"]])[:10]],
                   [[n, inteiro(v)] for n, v in sorted(por, key=lambda x: -x[1]) if v]]
        else:
            sem = [x for x in rede.todas if x["papel"] != "candidato"]
            conta = {"Contatos necessários": inteiro(math.ceil(p["votos"] / p["votos_por_contato"])), "Contatos hoje": inteiro(len(sem)),
                     "Lideranças necessárias": inteiro(math.ceil(p["votos"] / p["votos_por_contato"] / p["contatos_por_lideranca"])), "Lideranças hoje": inteiro(rede.valor("liderancas"))}
            ref = {r["id"]: sum(x["votos"] for x in p["referencia"] if x["cod"] in da_regiao(r["id"])) for r in raizes}
            por = []
            for r in raizes:
                meta = arred(p["votos"] * ref[r["id"]] / (sum(ref.values()) or 1))
                pc, hj = math.ceil(meta / p["votos_por_contato"]), sum(x["municipio_cod"] in da_regiao(r["id"]) for x in sem)
                por.append((r["nome"], meta, pc, hj, max(0, pc - hj)))
            tab = [[[x[0], *map(inteiro, x[1:])] for x in sorted(por, key=lambda x: -(x[2] - x[3]))]]
        for rotulo, valor in tela.items():
            conferir(f"simular.{tipo}.{ordem(rotulo).replace(' ', '_')}", perfil, f"{c['nome']}: {rotulo}", valor, conta.get(rotulo, "sem conta"))
        for i, t in enumerate(tabelas):
            conferir(f"simular.{tipo}.tabela{i + 1}", perfil, f"{c['nome']}: tabela {i + 1}", t, tab[i])


def quantos(campanha, organizacao=None):
    membros = B["membros"] + G["membros"] + G["membros_solo"]
    return [m for m in membros if (m["campanha_id"] == campanha if campanha else m["organizacao_id"] == organizacao)]


def perfis_de(campanha, organizacao=None):
    return [p for p in PERFIS.values() if (p.get("campanha_id") == campanha if campanha else p.get("organizacao_id") == organizacao)]


def gestao_total(pg, perfil, rede):
    c = rede.campanha
    eq = quantos(c)
    ativos = [m for m in eq if m.get("ativo", True)]
    al = [a for a in G["aliados"] if a["campanha_id"] == c]
    n_metas = len([m for m in G["metas"] if m["campanha_id"] == c]) + (1 if CAMPANHAS[c].get("meta_pessoas") else 0)
    aud = [a for a in G["auditoria"] if a.get("campanha_id") == c]
    n_perfis = len(perfis_de(c))
    esperado = {"equipe": str(len(ativos)), "perfis": str(n_perfis), "metas": str(n_metas), "simular": str(len([x for x in G["cenarios"] if x["campanha_id"] == c])), "aliados": str(len(al)),
                "gastos": reais(sum(g["falta"] for g in dos_gastos(c))), "planilhas": "9",  # a de pessoas e a de lideranças saem da Rede
                "historico": inteiro(len(aud)), "ajustes": "Ativa", "frente": "Ligada" if any(v["campanha_id"] == c for v in B["vinculos"]) else "Não ligada"}
    nav.ir(pg, "gestao")
    # a leitura do Histórico não conta no próprio Histórico; a sessão deste teste também não gravou nada antes daqui
    telas = cartoes_gestao(pg, perfil, esperado)
    if "equipe" in telas:
        painel(pg, "equipe", perfil, len(eq), "Equipe: N acessos")
    if "perfis" in telas:
        painel(pg, "perfis", perfil, n_perfis, "Perfis: N perfis")
    if "metas" in telas:
        metas(pg, perfil, rede)
    if "aliados" in telas:
        painel(pg, "aliados", perfil, len(al), "Aliados: N aliados")
        lidas = pg.locator(".conteudo tbody tr td.num").evaluate_all("(l) => l.map((d) => d.textContent)")
        conferir("aliados.base", perfil, "Votos na última eleição, cada aliado", sorted(lidas), sorted(inteiro(a["base"]) for a in al))
    if "simular" in telas:
        cenarios(pg, perfil, rede)
    if "gastos" in telas:
        gastos(pg, perfil, c)
    if "historico" in telas:
        nav.ir(pg, "historico")
        conferir("historico.contagem", perfil, "Histórico: N registros", nav.contagem(pg)[0], len(aud), pg.locator(".conteudo tbody tr").count() if len(aud) <= 50 else None)
    if "planilhas" in telas:
        nav.ir(pg, "planilhas")
        lidas = dict(pg.locator("[data-planilha]").evaluate_all("(l) => l.map((e) => [e.dataset.planilha, +e.querySelector('[data-linhas]').dataset.linhas])"))
        links = [x for x in B["links"] if x["campanha_id"] == c]
        nav.ir(pg, "convites")
        n_links = nav.contagem(pg)[0]
        conta = {"numeros": len([m for m in B["metricas"] if "acesso_total" in m["contextos"] and m["chave"] != "diretas"]), "links": n_links, "gastos": len(dos_gastos(c)), "equipe": len(eq), "historico": len(aud),
                 "metas": n_metas, "cenarios": len([x for x in G["cenarios"] if x["campanha_id"] == c]), "aliados": len(al), "perfis": n_perfis}
        conferir("planilhas.linhas", perfil, "N linhas, cada planilha", lidas, {k: conta[k] for k in lidas if k in conta})
        conferir("planilhas.links", perfil, "Links da planilha existem na base", n_links <= len(links), True)


# ---------- blocos ----------
def bloco_total(b):
    ctx, pg = nav.nova_pagina(b, 1366, 900)
    rede = Rede("c-renata")
    entrar_com(pg, "total@exemplo.com.br", "Renata Lobo")
    hoje(pg, "Acesso total", rede, CAMPANHAS["c-renata"]["meta_pessoas"])
    ctx.close()


def bloco_total_rede(b):
    ctx, pg = nav.nova_pagina(b, 1366, 900)
    rede = Rede("c-renata")
    entrar_com(pg, "total@exemplo.com.br", "Renata Lobo")
    rede_tela(pg, "Acesso total", rede)
    ficha(pg, "Acesso total", rede, "c-renata-1")
    ctx.close()


def bloco_total_mapa(b):
    ctx, pg = nav.nova_pagina(b, 1366, 900)
    rede = Rede("c-renata")
    entrar_com(pg, "total@exemplo.com.br", "Renata Lobo")
    mapa(pg, "Acesso total", rede)
    convites(pg, "Acesso total", rede)
    ctx.close()


def bloco_total_gestao(b):
    ctx, pg = nav.nova_pagina(b, 1366, 900)
    entrar_com(pg, "total@exemplo.com.br", "Renata Lobo")
    gestao_total(pg, "Acesso total", Rede("c-renata"))
    ctx.close()


def bloco_outras(b):
    """as outras candidaturas: a de 1 cidade só e a sem organização"""
    for email, acesso, camp in (("total@exemplo.com.br", "Caio Prado", "c-caio"), ("solo@exemplo.com.br", "Ana Solano", "c-solo")):
        ctx, pg = nav.nova_pagina(b, 1366, 900)
        rede = Rede(camp)
        entrar_com(pg, email, acesso)
        if rede.todas:
            hoje(pg, f"Acesso total, {acesso}", rede, CAMPANHAS[camp].get("meta_pessoas"), fundo=False)
            mapa(pg, f"Acesso total, {acesso}", rede)
        else:
            nav.ir(pg, "hoje")
            cartoes(pg, pg.locator(".conteudo"), f"Acesso total, {acesso}", "hoje", rede)
        gestao_total(pg, f"Acesso total, {acesso}", rede)
        ctx.close()


def bloco_lideranca(b):
    ctx, pg = nav.nova_pagina(b, 390, 844)
    rede = Rede("c-renata", "c-renata-1")
    entrar_com(pg, "lideranca@exemplo.com.br")
    hoje(pg, "Liderança", rede, fundo=False)
    rede_tela(pg, "Liderança", rede)
    convites(pg, "Liderança", rede)
    ctx.close()


def bloco_criados(b):
    """perfis criados: Financeiro e Coordenação regional"""
    for email, nome in (("otavio@exemplo.com.br", "Financeiro"), ("regiao@exemplo.com.br", "Coordenação regional")):
        ctx, pg = nav.nova_pagina(b, 1366, 900)
        presa = nome == "Coordenação regional"  # vê só a região dela, sem a meta da candidatura
        rede = Rede("c-renata", **({"regiao": "r-campinas", "eu": "c-renata-2"} if presa else {}))
        entrar_com(pg, email)
        hoje(pg, nome, rede, None if presa else CAMPANHAS["c-renata"]["meta_pessoas"], fundo=False)
        if nome == "Financeiro":
            cartoes_gestao(pg, nome, {"gastos": reais(sum(g["falta"] for g in dos_gastos("c-renata"))), "planilhas": PLANILHAS_FINANCEIRO})
            gastos(pg, nome, "c-renata")
        else:
            rede_tela(pg, nome, rede)
            mapa(pg, nome, rede)
            convites(pg, nome, rede)
        ctx.close()


PLANILHAS_FINANCEIRO = "5"  # pessoas, lideranças, números, links e gastos: quem vê os gastos baixa a planilha deles


def bloco_organizacoes(b):
    for email, org, nome in (("partido@exemplo.com.br", "o-partido", "Partido"), ("frente@exemplo.com.br", "o-frente", "Frente"), ("numeros@exemplo.com.br", "o-partido", "Organização (só números)")):
        ctx, pg = nav.nova_pagina(b, 1366, 900)
        entrar_com(pg, email)
        nav.ir(pg, "candidaturas")
        camps = [v["campanha_id"] for v in B["vinculos"] if v["organizacao_id"] == org]
        conferir("org.candidaturas", nome, "N candidaturas", num(re.search(r"\d+ candidatura", pg.locator(".t-abertura").inner_text()).group()), len(camps), pg.locator("[data-campanha]").count())
        for c in camps:
            cartoes(pg, pg.locator(f"[data-campanha='{c}']"), f"{nome}, {CAMPANHAS[c]['nome_urna']}", "org", Rede(c), organizacao=True)
        if nome != "Organização (só números)":
            aud = [a for a in G["auditoria"] if a.get("organizacao_id") == org]
            ativos = [m for m in quantos(None, org) if m.get("ativo", True)]
            links = [x for x in B["links"] if x["organizacao_id"] == org and x["tipo"] == "candidatura"]
            telas = cartoes_gestao(pg, nome, {"acessos": str(len(ativos)), "perfis": str(len(perfis_de(None, org))), "historico": str(len(aud)), "marca": {"marca": "A marca", "responsavel": "O responsável", "nada": "Nada"}[next(o for o in B["organizacoes"] if o["id"] == org)["exibicao"]]})
            nav.ir(pg, "convites")
            conferir("org.convites", nome, "Convites: N convites", nav.contagem(pg)[0], len(links))
            vis = pg.locator("[data-link] .mini-numeros dd").all_inner_texts()
            conferir("org.convites.visitas", nome, "Visitas ao link", sorted(map(num, vis)), sorted(sum(d["visitas"] for d in B["link_dia"] if d["slug"] == x["slug"]) for x in links))
            if "acessos" in telas:
                painel(pg, "acessos", nome, len(quantos(None, org)), "Acessos: N acessos")
        ctx.close()


def bloco_plataforma(b):
    ctx, pg = nav.nova_pagina(b, 1366, 900)
    nome = "Plataforma"
    entrar_com(pg, "plataforma@exemplo.com.br", "Plataforma MultipliqueAi")
    nav.ir(pg, "organizacoes")
    conferir("plataforma.organizacoes", nome, "Organizações: N organizações", nav.contagem(pg)[0], len(B["organizacoes"]), pg.locator("[data-organizacao]").count())
    vinc = {o["id"]: [v["campanha_id"] for v in B["vinculos"] if v["organizacao_id"] == o["id"]] for o in B["organizacoes"]}
    com_org = {c for l in vinc.values() for c in l}
    todas = list(CAMPANHAS)
    conferir("plataforma.soma_de", nome, "Soma de N candidaturas", int(pg.locator("[data-candidaturas]").get_attribute("data-candidaturas")), len(todas))

    def somados(dentro, camps, onde):
        for x in dentro.locator(".numero").all():
            rotulo = x.locator(".nome").text_content().strip()
            m = ROTULO[re.split(", somad[ao]s", rotulo)[0]]
            soma, aberta = sum(Rede(c).valor(m["chave"]) for c in camps), abrir_total(pg, x)[1]
            if m["chave"] == "cidades" and "somados" not in rotulo:  # o município em 2 candidaturas conta 1 vez; a lista mostra cada candidatura
                conferir(f"plataforma.{onde}.cidades.lista", nome, "Municípios de cada candidatura, na lista", aberta, soma)
                soma, aberta = len({p["municipio_cod"] for c in camps for p in Rede(c).todas}), None
            conferir(f"plataforma.{onde}.{m['chave']}", nome, rotulo, num(x.locator(".valor").inner_text()), soma, aberta)
    somados(pg.locator("section", has=pg.locator("[data-candidaturas]")).last, todas, "todas")
    for o in B["organizacoes"]:
        card = pg.locator(f"[data-organizacao={o['id']}]")
        conferir("plataforma.org.candidaturas", nome, f"{o['nome']}: N candidaturas", num(card.locator(".cab .apoio").inner_text()), len(vinc[o["id"]]), card.locator("details li").count())
        somados(card, vinc[o["id"]], "org")
    adm = [a for a in G["admins"] if a["ativo"]]
    lugares = len(B["organizacoes"]) + len(todas)
    nav.ir(pg, "plataforma_historico")
    n_hist = nav.contagem(pg)[0]
    conferir("plataforma.historico", nome, "Histórico: N registros", n_hist, len(G["auditoria"]))
    cartoes_gestao(pg, nome, {"plataforma_admins": str(len(adm)), "plataforma_acessos": str(lugares), "plataforma_historico": inteiro(len(G["auditoria"])), "emails": "5"})  # 1 e-mail a cada 5 horas no exemplo: 5 em 24 horas
    painel(pg, "plataforma_admins", nome, len(adm), "Administradores: N administradores")
    painel(pg, "plataforma_acessos", nome, lugares, "Acessos: N lugares")
    for alvo, conta in (("o-partido", len(quantos(None, "o-partido"))), ("c-renata", len(quantos("c-renata")))):
        painel(pg, f"plataforma_acessos?alvo={alvo}", nome, conta, f"Acessos de {alvo}: N acessos")
    conferir("plataforma.avulsas", nome, "Candidaturas sem organização", len(todas) - len(com_org), 1)
    ctx.close()


def bloco_janelas(b):
    """os números de janela, aviso e frase: busca, seleção, detalhe do gasto, Histórico, regiões, contador do texto e convite"""
    ctx, pg = nav.nova_pagina(b, 1366, 900)
    nome, rede = "Acesso total", Rede("c-renata")
    entrar_com(pg, "total@exemplo.com.br", "Renata Lobo")
    achadas = sum("ma" in ordem(p["nome"] + "|" + (G["nomes_exibicao"]["pessoas"].get(p["id"]) or "")) for p in rede.todas)
    pg.locator("[data-buscar]").click()
    pg.locator("#busca-tudo").press_sequentially("ma")
    ver = pg.locator(".busca-grupo[aria-label=Pessoas] [role=option]", has_text=re.compile(r"Ver as [\d.]+ pessoas na lista"))
    ver.wait_for()
    escrito = num(ver.inner_text())
    ver.click()
    pg.wait_for_function("location.hash.includes('busca=ma')")
    conferir("busca.pessoas", nome, "Busca: Ver as N pessoas na lista", escrito, achadas, nav.contagem(pg)[0])
    marcas = pg.locator(".conteudo tbody input[type=checkbox]")
    marcas.nth(0).check()
    marcas.nth(1).check()
    conferir("lista.selecionadas", nome, "N selecionadas", num(pg.locator(".quantas").first.inner_text()), pg.locator(".conteudo tbody input[type=checkbox]:checked").count())
    # o detalhe de cada gasto e os pagamentos dele
    nav.ir(pg, "gastos")
    nav.contagem(pg)
    tela, valores = [], lambda q, x: [t.replace("\xa0", " ") for t in x.locator(q).all_text_contents() if t.strip().startswith("R$")]
    for i in range(pg.locator(".conteudo tbody .linha-abrir").count()):
        pg.locator(".conteudo tbody .linha-abrir").nth(i).click()
        d = pg.locator(CLIQUE_LISTA)
        d.locator("dl").first.wait_for()
        tela.append((valores("dl dd", d), sorted(valores("table td.num", d))))
        nav.fechar_janela(pg)
    conta = [([reais(g["valor_combinado"]), reais(g["pago"]), reais(g["falta"])], sorted(reais(p["valor"]) for p in g["pagamentos"])) for g in dos_gastos("c-renata")]
    conferir("gasto.janela", nome, "Gasto: Combinado, Pago, A pagar e cada pagamento", sorted(tela), sorted(conta))
    # as frases do Histórico com valor
    nav.ir(pg, "historico")
    nav.contagem(pg)
    t = pg.locator(".conteudo tbody").inner_text().replace("\xa0", " ")
    aud = [a["detalhe"] for a in G["auditoria"] if a["campanha_id"] == "c-renata"]
    conferir("historico.frases", nome, "Valor e linhas na frase", sorted(re.findall(r"R\$ [\d.,]+\d|[\d.]+ linhas", t)),
             sorted([reais(d[k]) for d in aud for k in ("valor", "valor_combinado") if k in d] + [f"{inteiro(d['linhas'])} linhas" for d in aud if "linhas" in d]))
    # municípios na janela da região
    pg.goto(apoio.BASE + "app/app.html#/rede?visao=regioes")
    r = next(r for r in B["regioes"] if r["campanha_id"] == "c-renata")
    pg.locator("dialog[open] .regiao", has=pg.locator("b", has_text=re.compile("^" + re.escape(r["nome"]) + "$"))).get_by_role("button", name="Mudar municípios").click()
    pg.locator("dialog[open] .rg-atuais li").first.wait_for()
    conferir("regioes.janela", nome, "Na região: N municípios", num(pg.locator("dialog[open] .rg-titulo").inner_text()), len(r["municipios"]), pg.locator("dialog[open] .rg-atuais li").count())
    pg.reload()
    nav.ir(pg, "ajustes")
    texto = G["textos_convite"]["c-renata"]
    conferir("ajustes.contador", nome, "N de 140 caracteres", pg.locator("#aj-texto-c").text_content(), f"{len(texto)} de 140 caracteres.")
    ctx.close()
    # o prazo escrito no convite e o prazo que o pedido recebe
    ctx, pg = nav.nova_pagina(b, 390, 844)
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")
    pg.get_by_role("button", name="Meus dados").click()
    pg.wait_for_selector("h1:text('Meus dados')")
    prazo = {(quando(x["prazo_em"]) - quando(x["pedido_em"])).total_seconds() / 3600 for x in B["pedidos"]}
    conferir("convite.prazo", "Convite", "em até 48 horas", num(re.search(r"em até (\d+) horas", pg.locator("main").inner_text()).group()), int(prazo.pop()))
    ctx.close()


BLOCOS = {f[6:]: g for f, g in list(globals().items()) if f.startswith("bloco_")}


def main():
    if sys.argv[1:] == ["--blocos"]:  # paralelo.py pergunta quais são
        print("\n".join(BLOCOS))
        return
    saida = Path(sys.argv[sys.argv.index("--saida") + 1]) if "--saida" in sys.argv else None
    pedidos = [a for a in sys.argv[1:] if a in BLOCOS] or list(BLOCOS)
    falhas = 0
    with sync_playwright() as p:
        b = apoio.abrir(p)
        for nome in pedidos:
            try:
                BLOCOS[nome](b)
            except Exception as e:  # noqa: BLE001
                falhas += 1
                print(f"FALHA bloco {nome} terminou com exceção: {type(e).__name__}: {str(e)[:900]} (linha {next((t.tb_lineno for t in rastro(e.__traceback__)), 0)})")
        b.close()
    ruins = [x for x in linhas if not x["ok"]]
    if saida:
        saida.write_text(json.dumps(linhas, ensure_ascii=False, indent=1, default=list), encoding="utf-8")
    print(f"Números conferidos: {len(linhas)}, não conferem: {len(ruins)}, blocos com erro: {falhas}")
    sys.exit(1 if ruins or falhas else 0)


def rastro(tb):
    achados = []
    while tb:
        if tb.tb_frame.f_code.co_filename.endswith("numeros.py"):
            achados.append(tb)
        tb = tb.tb_next
    return reversed(achados)


if __name__ == "__main__":
    main()
