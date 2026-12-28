# integracao/conferir.py
# Cada número por 3 caminhos: o que a tela mostra, o total da lista que abre e uma consulta direta nas tabelas.
# A consulta anda na rede por indicado_por (recursiva) e não usa nenhuma função do schema: é um caminho separado do banco.
import json
import re

from comum import apoio, nv

DIA_SP = "(({}) at time zone 'America/Sao_Paulo')::date"


# autorização de mensagens dada e não retirada: a mesma regra, escrita direto na tabela
AUTORIZOU = " and exists (select 1 from consentimento k where k.pessoa_id = p.id and k.tipo = 'mensagens' and k.revogado_em is null)"


def consulta(chave, extra="", dentro="", raiz=None):
    """quantas pessoas (ou municípios) na regra do número. raiz: só a rede de uma pessoa, sem ela."""
    base = "p.removido_em is null and p.papel <> 'candidato'"  # a candidatura fica fora da conta

    def entrou(alias, dias):
        return f"{DIA_SP.format(alias + '.entrada_em')} >= {DIA_SP.format('now()')} - {dias - 1}"  # dias do calendário de São Paulo
    lider = "p.papel <> 'candidato' and (p.papel = 'lideranca' or (select count(*) from pessoa f where f.indicado_por = p.id and f.removido_em is null) >= 3)"
    regra = {
        "rede_total": "true", "diretas": f"p.indicado_por = '{raiz}'", "confirmados": "p.situacao = 'confirmado'", "pendentes": "p.situacao = 'pendente'",
        "novos_7d": entrou("p", 7), "novos_14d": entrou("p", 14), "novos_30d": entrou("p", 30), "liderancas": lider,
        "liderancas_ativas": lider + f" and exists (with recursive b as (select id, entrada_em, removido_em from pessoa where indicado_por = p.id union all select f.id, f.entrada_em, f.removido_em from pessoa f join b on f.indicado_por = b.id) select 1 from b where b.removido_em is null and {entrou('b', 14)})",
        "cidades": "true", "sem_contato": "not exists (select 1 from contato_feito k where k.pessoa_id = p.id)",
    }[chave]
    if raiz:
        dentro = f" and p.id in (with recursive d as (select id from pessoa where indicado_por = '{raiz}' union all select f.id from pessoa f join d on f.indicado_por = d.id) select id from d)"
    conta = "count(distinct p.municipio_cod)" if chave == "cidades" else "count(*)"
    return f"select {conta} from pessoa p where p.campanha_id = '%s' and {base} and ({regra}){dentro}{extra}"


def pelo_banco(p, campanha, chave, raiz=None, extra=""):
    if chave == "pedidos_abertos":
        return p.um(f"select count(*) from pedido_titular where campanha_id = '{campanha}' and tipo = 'excluir' and atendido_em is null")
    return p.um((consulta(chave, raiz=raiz, extra=extra) % campanha))


def chaves_da_tela(p, rotulo, funcao, campanha=None):
    """rótulo -> chave, da última resposta desta função para este aparelho"""
    r = p.chamadas(rotulo=rotulo, funcao=funcao, status=200)[-1]["resposta"]
    if campanha:
        r = next(c for c in r["candidaturas"] if c["campanha_id"] == campanha)
    return {n["rotulo"].lower(): n["chave"] for n in r["numeros"]}


def hoje(p, pg, perfil, campanha, raiz=None):
    """tela Hoje: cada número abre a lista com o mesmo total, igual à consulta direta"""
    d = p.ver(pg, perfil, "hoje")
    chaves = chaves_da_tela(p, pg.rotulo, "inicio")
    botoes = pg.locator(".conteudo button.numero")
    for i in range(botoes.count()):
        n = botoes.nth(i)
        nome, valor = n.locator(".nome").inner_text(), int(n.get_attribute("data-valor"))
        chave = chaves[nome.lower()]
        n.click()
        if chave == "pedidos_abertos":
            pg.wait_for_function("location.hash.includes('pedidos=1')")
            nv.esperar_rede(pg)
            total = nv.contagem(pg)[0]
            p.ir(pg, "hoje")
        else:
            total = nv.total_da_janela(pg)[0]
            p.fechar_janelas(pg)
        p.igual(f"{perfil}, Hoje, {nome}: tela = lista = banco", valor, total, pelo_banco(p, campanha, chave, raiz))
    # chamar e dar boas-vindas: só quem autorizou, no texto, na lista e no banco
    p.ir(pg, "hoje")
    acoes = pg.locator(".fazer li", has_text=re.compile("^(Chame|Dê boas-vindas)"))
    p.caso(f"{perfil}, Hoje: toda ação de mensagem fala da autorização", all("autoriz" in t for t in acoes.locator("b").all_inner_texts()), acoes.locator("b").all_inner_texts())
    for li in acoes.all():
        t = li.locator("b").inner_text()
        li.locator("button").click()
        total = nv.total_da_janela(pg)[0]
        marcadas = pg.locator("dialog[open] .sem-mensagem").count()
        p.fechar_janelas(pg)
        p.igual(f"{perfil}, Hoje, {t} texto = lista = banco", nv.numero_do_texto(t), total, pelo_banco(p, campanha, "sem_contato" if t.startswith("Chame") else "novos_7d", raiz, AUTORIZOU))
        p.igual(f"{perfil}, Hoje, {t} ninguém sem autorização na lista", marcadas, 0)
    return d


def populacao(p, pg, perfil, campanha):
    """a taxa por 1.000 habitantes sai da população que o banco guarda, com a fonte e o ano dela. Sem a função no banco, a medida sai"""
    p.ir(pg, "rede?visao=mapa&cidade=3509502")
    pg.locator(".mapa-info .foco-nome").wait_for()
    texto, medida = pg.locator(".mapa-info").inner_text(), pg.locator(".indicadores .visao", has_text="Pessoas por 1.000").count()
    if p.banco < 71:
        p.igual(f"{perfil}, Mapa, banco sem a população por ano: sem a medida e sem o número", medida, texto.count("População"), 0)
        return
    pop, ano = p.um("select populacao from municipio where cod_ibge = '3509502'"), p.um("select max(ano) from populacao_base")
    p.igual(f"{perfil}, Mapa: população de Campinas e ano da base = banco", re.search(r"População: ([\d.]+) \(.*, (\d{4})\)", texto).groups(), (f"{pop:,}".replace(",", "."), str(ano)))
    p.igual(f"{perfil}, Mapa: a medida por 1.000 habitantes", medida, 1)


def mensagens(p, pg, perfil, campanha, raiz=None):
    """quem não autorizou: a ficha não abre conversa e o registro de contato não oferece Mensagem"""
    nega = AUTORIZOU.replace("exists", "not exists")
    ids = p.sql((consulta("rede_total", nega, raiz=raiz) % campanha).replace("count(*)", "string_agg(p.id::text, ' ')")).split()
    p.caso(f"{perfil}, mensagens: há quem não autorizou", len(ids) > 0, len(ids))
    p.ir(pg, "rede?visao=lista")
    na_lista = [i for i in ids if pg.locator(f".conteudo tr[data-k='{i}']").count()]
    if p.banco >= 60:
        p.igual(f"{perfil}, mensagens: a marca na linha = banco", sorted(pg.locator(".conteudo tbody tr", has=pg.locator(".sem-mensagem")).evaluate_all("(l) => l.map((x) => x.dataset.k)")), sorted(na_lista))
        p.igual(f"{perfil}, mensagens: filtro Não autorizou = banco", p.ver(pg, perfil, "rede?visao=lista&mensagens=sem_mensagens")["contagem"], len(ids))
        p.ir(pg, "rede?visao=lista")
    for i in na_lista[:2]:
        pg.locator(f".conteudo tr[data-k='{i}'] .linha-abrir").click()
        d = pg.locator("dialog.janela[open]")
        d.locator(".ficha-dados").wait_for()
        p.igual(f"{perfil}, ficha de quem não autorizou: links de conversa", d.locator("a[href*='wa.me'], a[href*='t.me']").count(), 0)
        ve = "Celular" in d.locator(".ficha-dados").inner_text()
        p.igual(f"{perfil}, ficha de quem não autorizou: o aviso no lugar do botão", d.locator("[data-sem-mensagem]").count(), int(ve))
        bt = d.get_by_role("button", name="Registrar contato feito")
        if bt.count():
            bt.click()
            tipos = d.get_by_label("Como foi o contato").locator("option").all_inner_texts()
            p.caso(f"{perfil}, contato com quem não autorizou: sem Mensagem", "Mensagem" not in tipos and "Ligação" in tipos, tipos)
        p.fechar_janelas(pg)


def ritmo(p, texto, campanha):
    """a frase do prazo na tela e a mesma frase refeita com os números do banco"""
    meta, dias = p.um(f"select meta_pessoas from campanha where id = '{campanha}'"), p.um(f"select meta_ate - {DIA_SP.format('now()')} from campanha where id = '{campanha}'")
    return apoio.ler_ritmo(texto), apoio.frase_ritmo(pelo_banco(p, campanha, "rede_total"), meta, pelo_banco(p, campanha, "novos_7d"), dias)


FILTROS_REDE = [("", "rede_total", ""), ("grupo=liderancas", "liderancas", ""), ("grupo=novos_7d", "novos_7d", ""), ("celular=pendente", "pendentes", ""), ("grupo=sem_contato", "sem_contato", ""),
                ("mensagens=mensagens", "rede_total", AUTORIZOU), ("cidade=3509502", "rede_total", " and p.municipio_cod = '3509502'"), ("papel=lideranca", "rede_total", " and p.papel = 'lideranca'"),
                ("grupo=novos_7d,sem_contato", "novos_7d", " and not exists (select 1 from contato_feito k where k.pessoa_id = p.id)")]


def rede(p, pg, perfil, campanha, raiz=None):
    """as 3 visões: a contagem do alto com cada filtro, a soma do mapa e as linhas da planilha"""
    for q, chave, extra in FILTROS_REDE:
        d = p.ver(pg, perfil, "rede?visao=lista" + ("&" + q if q else ""))
        linhas = pg.locator(".conteudo tbody tr").count()
        # Lideranças vem em cartões ou tabela, conforme a tela: a contagem do alto e a planilha bastam
        esperado = pelo_banco(p, campanha, chave, raiz, extra)
        p.igual(f"{perfil}, Rede, Lista {q or 'sem filtro'}: alto = banco", d["contagem"], esperado)
        if "liderancas" not in q:
            p.igual(f"{perfil}, Rede, Lista {q or 'sem filtro'}: linhas = banco", linhas, min(esperado, 50))
    d = p.ver(pg, perfil, "rede?visao=rede")
    p.igual(f"{perfil}, Rede, Quem trouxe quem: alto = banco", d["contagem"], pelo_banco(p, campanha, "rede_total", raiz))
    nota = pg.locator(".arvore-nota [data-soma]")
    if nota.count() and "até aqui" not in nota.inner_text():
        p.igual(f"{perfil}, Rede, Quem trouxe quem: soma da árvore = alto", int(nota.get_attribute("data-soma")), d["contagem"])
    if pg.locator(".rede-topo .visao", has_text="Mapa").count():
        d = p.ver(pg, perfil, "rede?visao=mapa")
        r = p.chamadas(rotulo=pg.rotulo, funcao="mapa_dados", status=200)[-1]["resposta"]
        p.igual(f"{perfil}, Rede, Mapa: alto = soma dos municípios = banco", d["contagem"], sum(m["valor"] for m in r["municipios"]), pelo_banco(p, campanha, "rede_total", raiz))
        for q, chave, extra in FILTROS_REDE[4:]:  # o filtro inteiro vale no Mapa e na árvore, com o mesmo total da Lista
            esperado = pelo_banco(p, campanha, chave, raiz, extra)
            p.igual(f"{perfil}, Rede, {q}: Mapa = árvore = banco", p.ver(pg, perfil, "rede?visao=mapa&" + q)["contagem"], p.ver(pg, perfil, "rede?visao=rede&" + q)["contagem"], esperado)
        p.igual(f"{perfil}, Rede, Mapa: municípios = banco", len([m for m in r["municipios"] if m["valor"]]), pelo_banco(p, campanha, "cidades", raiz))
        populacao(p, pg, perfil, campanha)
    if p.banco >= 73:
        esperado = pelo_banco(p, campanha, "rede_total", raiz, " and p.segmento = 'saude'")
        p.igual(f"{perfil}, Rede, Área de atuação: Lista = banco", p.ver(pg, perfil, "rede?visao=lista&area=saude")["contagem"], esperado)
    p.ir(pg, "rede?visao=lista")
    nome, csv = p.baixar(pg, lambda: pg.locator(".rede-topo [data-baixar]").click())
    linhas = nv.linhas_csv(csv)
    p.igual(f"{perfil}, Rede: linhas da planilha = banco", len(linhas) - 1, pelo_banco(p, campanha, "rede_total", raiz))
    i = linhas[0].split(";").index("Autorizou mensagens")
    sim = [x.split(";")[i] for x in linhas[1:]].count("Sim")
    p.igual(f"{perfil}, Rede: Autorizou mensagens na planilha = banco", sim, pelo_banco(p, campanha, "rede_total", raiz, AUTORIZOU) if p.banco >= 60 else 0)
    mensagens(p, pg, perfil, campanha, raiz)
    return csv


def convites(p, pg, perfil, campanha):
    d = p.ver(pg, perfil, "convites")
    # as entradas por link e por QR somam o total do cartão. O banco antes da migração 73 não manda a divisão
    for c in pg.locator("[data-link]").all():
        slug, origem = c.get_attribute("data-link"), c.locator("[data-origem]")
        por = p.sql(f"select count(*) filter (where canal is distinct from 'qr') || ' ' || count(*) filter (where canal = 'qr') from pessoa where link_slug = '{slug}' and removido_em is null and papel <> 'candidato'")
        tela = " ".join(re.findall(r"\d+", origem.inner_text().replace(".", ""))) if origem.count() else ""
        p.igual(f"{perfil}, Convites, {slug}: pelo link e pelo QR = banco", tela, por if p.banco >= 73 and por != "0 0" else "")
    p.igual(f"{perfil}, Convites: contagem = banco", d["contagem"], p.um(f"select count(*) from link where campanha_id = '{campanha}' and tipo <> 'pessoal'"))
    # o convite nomeado: visitas e quem entrou, e a lista que o número abre
    slug = p.e["slugs"]["nomeado_a"]
    c = pg.locator(f"[data-link={slug}]")
    entraram = nv.numero_do_texto(c.locator("[data-entraram]").inner_text())
    c.locator("[data-entraram]").click()
    pg.wait_for_function("location.hash.startsWith('#/rede')")
    p.assentar(pg)
    p.igual(f"{perfil}, Convites: quem entrou = lista = banco", entraram, nv.contagem(pg)[0], p.um(f"select count(*) from pessoa where link_slug = '{slug}' and removido_em is null"))


def metas(p, pg, perfil):
    p.ver(pg, perfil, "metas")
    botoes = pg.locator(".meta-item .num-bt")
    for i in range(botoes.count()):
        atual = int(botoes.nth(i).get_attribute("data-atual"))
        botoes.nth(i).click()
        total = nv.total_da_janela(pg)[0]
        p.fechar_janelas(pg)
        p.igual(f"{perfil}, Metas, meta {i + 1}: atual = lista = banco", atual, total, pelo_banco(p, p.e["ids"]["a"], "rede_total"))


LINHAS = {"metas": "select (select count(*) from meta where campanha_id = '%s') + (select count(*) from campanha where meta_pessoas is not null and id = '%s')", "cenarios": "select count(*) from cenario where campanha_id = '%s'",
          "aliados": "select count(*) from aliado where campanha_id = '%s'", "perfis": "select count(*) from perfil where campanha_id = '%s'",
          "links": "select count(*) from link where campanha_id = '%s' and tipo <> 'pessoal'", "gastos": "select count(*) from gasto where campanha_id = '%s'", "equipe": "select count(*) from membro where campanha_id = '%s'"}


def planilhas(p, pg, perfil, campanha):
    p.ver(pg, perfil, "planilhas")
    for q in [e.get_attribute("data-planilha") for e in pg.locator("[data-planilha]").all()]:
        item = pg.locator(f"[data-planilha={q}]")
        dita = int(item.locator("[data-linhas]").get_attribute("data-linhas"))
        if not dita:
            continue
        _, csv = p.baixar(pg, lambda: item.locator("button", has_text="Baixar").click())
        linhas = len(nv.linhas_csv(csv)) - 1
        if q == "cenarios":  # 1 linha por número informado: o cartão conta os cenários
            cenarios(p, perfil, campanha, csv, dita)
        elif q in LINHAS:
            p.igual(f"{perfil}, Planilhas, {q}: linhas ditas = arquivo = banco", dita, linhas, p.um(LINHAS[q].replace("%s", campanha)))
        else:  # o download entra no histórico depois da contagem
            p.caso(f"{perfil}, Planilhas, {q}: linhas ditas = arquivo", dita <= linhas <= dita + 8, f"{dita} x {linhas}")


def cenarios(p, perfil, campanha, csv, dita):
    """a planilha de cenários contra os parâmetros gravados: cada número, a lista ou a cidade e a fonte"""
    linhas = list(nv.leitor_csv(csv))[1:]
    gravados = json.loads(p.sql(f"select coalesce(json_agg(json_build_object('nome', nome, 'tipo', tipo, 'p', parametros)), '[]') from cenario where campanha_id = '{campanha}' and removido_em is null"))
    p.igual(f"{perfil}, Planilhas, cenarios: cenários ditos = arquivo = banco", dita, len({l[0] for l in linhas}), len(gravados))
    for c in gravados:
        dela = [(l[3], l[5], l[7]) for l in linhas if l[0] == c["nome"]]
        if c["tipo"] == "quociente":
            fonte = c["p"].get("fonte") or "não informada"
            certo = [("", str(c["p"]["vagas"]), fonte)] + [(x["nome"], str(x["votos"]), fonte) for x in c["p"]["listas"]]
            p.igual(f"{perfil}, Planilhas, cenário {c['nome']}: números e fonte = banco", dela, certo)
        else:
            p.caso(f"{perfil}, Planilhas, cenário {c['nome']}: tem linhas", bool(dela), str(dela)[:80])


def historico(p, pg, perfil, campanha):
    d = p.ver(pg, perfil, "historico")
    p.igual(f"{perfil}, Histórico: contagem = banco", d["contagem"], p.um(f"select count(*) from auditoria where campanha_id = '{campanha}'"))


def organizacao(p, pg, org, campanha, urna):
    card = pg.locator(f"[data-campanha='{campanha}']")
    chaves = chaves_da_tela(p, pg.rotulo, "organizacao_resumo", campanha)
    for i in range(card.locator("button.numero").count()):
        n = card.locator("button.numero").nth(i)
        nome, valor = n.locator(".nome").inner_text(), int(n.get_attribute("data-valor"))
        n.click()
        total, soma = nv.total_da_janela(pg)
        p.fechar_janelas(pg)
        p.igual(f"{org}, {urna}, {nome}: tela = lista por município = banco", valor, total if soma is None else soma, pelo_banco(p, campanha, chaves[nome.lower()]))


def plataforma(p, pg, perfil="Plataforma"):
    p.ver(pg, perfil, "organizacoes")
    r = p.chamadas(rotulo=pg.rotulo, funcao="plataforma_resumo", status=200)[-1]["resposta"]
    chaves = {n["rotulo"].lower(): n["chave"] for o in r["organizacoes"] for c in o["candidaturas"] for n in c["numeros"]}
    ids = p.sql("select id from campanha").split()
    botoes = pg.locator(".conteudo .numeros").first.locator("button.numero")
    for i in range(botoes.count()):
        n = botoes.nth(i)
        nome, valor = n.locator(".nome").inner_text(), int(n.get_attribute("data-valor"))
        chave = next(v for k, v in chaves.items() if nome.lower().startswith(k))
        n.click()
        _, soma = nv.total_da_janela(pg)
        p.fechar_janelas(pg)
        somado = sum(pelo_banco(p, c, chave) for c in ids)
        if chave == "cidades":  # o município em 2 candidaturas conta 1 vez no total; a lista mostra cada candidatura
            p.igual(f"{perfil}, {nome}: tela = banco, sem repetir município", valor, p.um("select count(distinct municipio_cod) from pessoa where removido_em is null and papel <> 'candidato'"))
            valor = somado
        p.igual(f"{perfil}, {nome}: tela = soma da lista = banco", valor, soma, somado)
