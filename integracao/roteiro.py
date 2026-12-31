# integracao/roteiro.py
# O roteiro inteiro, pela tela, do banco vazio até a sessão terminada. rodar.mjs sobe a pilha e chama este arquivo.
# Uso: py -3.12 integracao/roteiro.py --banco 50 --saida <pasta> [--sem-longa] [bloco ...]
# Sem bloco, roda todos na ordem. Cada bloco guarda em estado.json o que o próximo precisa.
import argparse
import json
import os
import re
import subprocess
import sys
import time
import traceback
import urllib.request
from datetime import date, timedelta

import conferir
from comum import BANCO, PG, RAIZ, Prova, WEB, nv
from playwright.sync_api import sync_playwright

CORREIO = "http://127.0.0.1:8794"  # banco/testes/correio.mjs, aberto por pilha.mjs
ELENCO = {  # tudo fictício
    "plataforma": ("Pessoa Plataforma Teste", "plataforma@exemplo.com.br"),
    "frente": ("Fernanda Prado Teste", "frente@exemplo.com.br"),
    "partido": ("Pedro Nogueira Teste", "partido@exemplo.com.br"),
    "a": ("Ana Coordena Teste", "ana@exemplo.com.br"), "b": ("Beto Coordena Teste", "beto@exemplo.com.br"), "c": ("Clara Coordena Teste", "clara@exemplo.com.br"),
}
FRENTE, PARTIDO = "Frente Horizonte", "Partido da Ponte"
CANDIDATURAS = {  # chave: nome completo, nome de urna, cargo, cidade, número que o Partido grava
    "a": ("Renata Alves Moreira", "Renata Alves", "depest", None), "b": ("Caio Nunes Ferraz", "Caio Nunes", "vereador", "Campinas"), "c": ("Lia Torres Brandão", "Lia Torres", "depfed", None),
}


BARRA = ".app > .barra-acao"  # ações da seleção: fora do miolo, com linha própria


def escolher_partido(d, sigla):
    op = d.locator("[role=option]")
    op.filter(has=d.page.get_by_text(sigla, exact=True)).first.click()


def passo1_plataforma(p):
    nome, email = ELENCO["plataforma"]
    linha = p.sql(f"select (plataforma_iniciar('{nome}', '{email}'))::text", escrever=True)
    p.conta("plataforma", email, json.loads(linha)["senha_inicial"])
    pg = p.aparelho("plataforma")
    p.passo("A plataforma entra com a senha inicial, troca a senha e chega a Organizações")
    p.primeiro_acesso(pg, "plataforma")
    p.caso("plataforma: abre em Organizações, vazia", nv.titulo(pg) == "Organizações" and "Nenhuma organização ainda" in pg.locator(".conteudo").inner_text())
    p.passo("A plataforma escolhe como quer aparecer")
    d = nv.abrir_conta(pg)
    d.get_by_role("button", name="Minha conta").click()
    d = pg.locator("dialog.janela[open]").last
    d.get_by_label("Como quer aparecer").fill("Equipe Multiplica")
    d.get_by_role("button", name="Gravar", exact=True).click()
    pg.wait_for_function("[...document.querySelectorAll('.minha-conta .retorno')].some((e) => e.textContent.includes('Você aparece como Equipe Multiplica'))")
    p.igual("plataforma: o nome escolhido está no banco", p.sql("select nome_exibicao from conta where email = 'plataforma@exemplo.com.br'"), "Equipe Multiplica")
    p.fechar_janelas(pg)
    for tipo, chave, nome_org in (("Frente", "frente", FRENTE), ("Partido", "partido", PARTIDO)):
        p.passo(f"A plataforma cria 1 {tipo} com o primeiro acesso")
        pg.get_by_role("button", name=f"Criar {tipo}").click()
        d = pg.locator("dialog.janela[open]")
        d.locator("#og-nome").fill(nome_org)
        if tipo == "Partido":
            d.locator("#og-partido").press_sequentially("PSD")
            escolher_partido(d, "PSD")
        nv.continuar(pg)
        d.locator(f"[name=exibicao][value={'nada' if tipo == 'Frente' else 'marca'}]").check()
        nv.continuar(pg)
        d.locator("#og-adm-nome").fill(ELENCO[chave][0])
        d.locator("#og-adm-email").fill(ELENCO[chave][1])
        d.get_by_role("button", name=f"Criar {tipo}").click()
        p.inicial(pg, chave, ELENCO[chave][1])
        p.aparece(pg, f"{tipo}: entra na lista", nome_org)
    p.igual("organizações no banco: a Frente não aparece, o Partido aparece", p.sql("select string_agg(tipo || ':' || exibicao, ',' order by tipo) from organizacao"), "frente:nada,partido:marca")
    p.ver(pg, "plataforma", "organizacoes")
    p.igual("Organizações: contagem do alto = banco", p.telas[-1]["contagem"], p.um("select count(*) from organizacao"))
    pg.context.close()


def passo2_organizacoes(p):
    for org, chaves in (("frente", "ab"), ("partido", "c")):
        pg = p.aparelho(org)
        p.passo(f"O acesso total da organização {org} entra e troca a senha")
        p.primeiro_acesso(pg, org)
        for k in chaves:
            nome, urna, cargo, cidade = CANDIDATURAS[k]
            p.passo(f"{org}: cria a candidatura {urna} com o primeiro acesso")
            pg.get_by_role("button", name="Nova candidatura").click()
            d = pg.locator("dialog.janela[open]")
            d.locator("#nc-nome").fill(nome)
            d.locator("#nc-urna").fill(urna)
            nv.continuar(pg)
            d.locator("#nc-cargo").select_option(cargo)
            d.locator("#nc-uf").select_option("SP")
            ano = d.locator("#nc-ano").input_value()
            if p.banco >= 85 and k == chaves[0]:
                # a faixa vem do banco: a mesma da mudança
                d.locator("#nc-ano").fill("2100")
                nv.continuar(pg)
                p.igual(f"{org}: a criação recusa 2100 e diz a faixa do banco", d.locator("form [role=alert]").inner_text(), p.sql("select format('O ano da eleição vai de %s a %s.', de, ate) from eleicao_faixa()"))
                d.locator("#nc-ano").fill(ano)
            if cidade:
                d.locator("#nc-cidade").press_sequentially(cidade)
                d.locator("[role=option]", has_text=re.compile(f"^{cidade}")).first.click()
            if org == "partido":
                d.locator("#nc-numero").fill("5577")
            else:
                p.caso(f"{org}: a janela não tem partido nem número", d.locator("#nc-numero").count() == 0 and "partido" not in d.locator("form").evaluate("(f) => { const c = f.cloneNode(true); c.querySelectorAll('option').forEach((o) => o.remove()); return c.textContent.toLowerCase(); }"))
            nv.continuar(pg)
            d.locator("#nc-adm-nome").fill(ELENCO[k][0])
            d.locator("#nc-adm-email").fill(ELENCO[k][1])
            p.e["slugs"][f"campanha_{k}"] = d.locator("#nc-slug").input_value()
            d.get_by_role("button", name="Criar candidatura").click()
            p.inicial(pg, k, ELENCO[k][1])
            p.e["ids"][k] = p.sql(f"select id from campanha where nome_urna = '{urna}'")
            p.guardar()
            if p.banco >= 80:
                p.igual(f"{urna}: a tela mostra e o banco grava o ano da próxima eleição do cargo", [ano, p.sql(f"select eleicao_ano from campanha where id = '{p.e['ids'][k]}'")], [p.sql(f"select eleicao_proxima('{cargo}')")] * 2)
            p.aparece(pg, f"{org}: {urna} entra na lista", urna)
        pg.context.close()


def mudar(p, pg, nome, preencher):
    d = nv.abrir_mudar(pg, nome)
    preencher(d)
    d.get_by_role("button", name="Gravar os dados").click()
    nv.aviso(pg, "gravados")
    p.fechar_janelas(pg)
    p.assentar(pg)


def passo3_partidos(p):
    # a Frente nunca vê partido nem número: quem grava é a plataforma
    pg = p.aparelho("plataforma")
    p.abrir(pg, "plataforma")
    for k, sigla, numero in (("a", "PSD", "55123"), ("b", "MDB", "15456")):
        urna = CANDIDATURAS[k][1]
        p.passo(f"A plataforma grava o partido e o número de {urna}")
        pg.locator("[data-organizacao]", has_text=FRENTE).locator("details:not([open]) summary").click()
        def preencher(d):
            d.locator("#md-partido").press_sequentially(sigla)
            escolher_partido(d, sigla)
            d.locator("#md-numero").fill(numero)
        mudar(p, pg, urna, preencher)
        p.igual(f"{urna}: partido e número no banco", p.sql(f"select partido_sigla || ' ' || numero from campanha where id = '{p.e['ids'][k]}'"), f"{sigla} {numero}")
    pg.context.close()


def criar_perfil(p, pg, nome, destinos, permissoes):
    p.ir(pg, "perfis")
    pg.locator("[data-acao=criar-perfil]").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#pf-nome").fill(nome)
    for x in destinos:
        d.locator(f"[name=destino][value={x}]").check()
    nv.continuar(pg)
    for x in permissoes:
        d.locator(f"[name={x}]").check()
    d.get_by_role("button", name="Criar perfil").click()
    pg.locator(".perfil-cartao", has_text=nome).wait_for()


def incluir_equipe(p, pg, chave, nome, email, perfil, pessoa=None):
    p.ir(pg, "equipe")
    pg.locator("[data-acao=incluir-pessoa]").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#eq-nome").fill(nome)
    d.locator("#eq-email").fill(email)
    d.locator("#eq-perfil").select_option(label=perfil)
    if pessoa:
        d.locator("#eq-pessoa").press_sequentially(pessoa)
        d.locator("[role=option]", has_text=pessoa).first.click()
    d.get_by_role("button", name="Incluir", exact=True).click()
    p.inicial(pg, chave, email)
    p.aparece(pg, f"Equipe: {nome} entra na lista", email)


def passo4_preparar(p):
    """cada candidatura: primeiro acesso, ajustes do convite, link nomeado, região e, em A, 2 perfis criados com 1 pessoa em cada"""
    for k in "abc":
        urna = CANDIDATURAS[k][1]
        pg = p.aparelho(f"total {k}")
        p.passo(f"Acesso total de {urna}: entra e troca a senha")
        p.primeiro_acesso(pg, k)
        p.caso(f"{urna}: abre em Hoje", nv.titulo(pg) == "Hoje")
        p.passo(f"{urna}: ajusta o convite")
        p.ir(pg, "ajustes")
        pg.locator(".passos-topo .visao", has_text="Texto").click()
        texto = f"Venha construir com {urna}"
        pg.locator("#aj-texto").fill(texto)
        pg.locator(".passos-topo .visao", has_text="Campos").click()
        for c in pg.locator("[name=campo]").all():
            c.check()
        pg.get_by_role("button", name="Gravar os ajustes").click()
        pg.wait_for_function("document.querySelector('.avisos')?.innerText.trim()")
        p.igual(f"{urna}: o banco guarda os campos marcados", p.um(f"select cardinality(campos_cadastro) from campanha where id = '{p.e['ids'][k]}'"), pg.locator("[name=campo]").count())
        p.passo(f"{urna}: cria o convite nomeado")
        p.ir(pg, "convites")
        pg.locator("[data-acao=criar-link]").click()
        d = pg.locator("dialog.janela[open]")
        d.locator("#lk-rotulo").press_sequentially(f"Feira de {urna.split()[0]}")
        pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('Livre')")
        p.e["slugs"][f"nomeado_{k}"] = d.locator("#lk-slug").input_value()
        p.guardar()
        d.get_by_role("button", name="Criar convite").click()
        pg.locator(f"[data-link={p.e['slugs'][f'nomeado_{k}']}]").wait_for()
        p.fechar_janelas(pg)
        p.passo(f"{urna}: cria a região e inclui os municípios")
        p.ir(pg, "rede?visao=mapa&regioes=1")
        pg.locator("dialog.janela[open] [data-acao=criar-regiao]").click()
        d = pg.locator("dialog.janela[open]")
        d.locator("#rg-nome").fill("Região de Campinas")
        d.locator("form button[type=submit]").last.click()
        pg.locator("dialog.janela[open]").get_by_role("button", name="Mudar municípios").first.click()
        for m in ("Campinas", "Americana"):
            d.locator("#rg-busca").fill("")
            d.locator("#rg-busca").press_sequentially(m)
            d.locator(".rg-achados li", has_text=re.compile(f"^{m} - SP")).get_by_role("button", name="Incluir").click()
            d.locator(".rg-atuais li", has_text=re.compile(f"^{m} - SP")).wait_for()
        p.fechar_janelas(pg)
        p.igual(f"{urna}: a região tem 2 municípios no banco", p.um(f"select count(*) from regiao_municipio m join regiao r on r.id = m.regiao_id where r.campanha_id = '{p.e['ids'][k]}'"), 2)
        if k == "a":
            p.passo("Renata Alves: cria o perfil Financeiro, o que só olha e o sem dados pessoais")
            criar_perfil(p, pg, "Financeiro", ["gastos"], ["financeiro", "editar"])
            criar_perfil(p, pg, "Mobilização sem nomes", ["inicio", "pessoas", "mapa", "convites", "simular", "planilhas"], [])
            p.passo("Renata Alves: inclui 1 pessoa em cada perfil criado")
            incluir_equipe(p, pg, "financeiro", "Fabio Prado Teste", "fabio@exemplo.com.br", "Financeiro")
            criar_perfil(p, pg, "Consulta", ["inicio", "pessoas", "mapa", "convites", "simular", "equipe", "planilhas", "historico", "ajustes"], ["ver_dados_pessoais"])
            incluir_equipe(p, pg, "consulta", "Celso Olha Teste", "consulta@exemplo.com.br", "Consulta")
            incluir_equipe(p, pg, "semnomes", "Sonia Rua Teste", "semnomes@exemplo.com.br", "Mobilização sem nomes")
        pg.context.close()


# nome, celular, cidade, quem convidou (posição; 0 é o convite nomeado), extras
PESSOAS_A = [
    ("Marcos Vilela Prado", "11990000101", "São Paulo", 0, {}),
    ("Joana Peixoto Lima", "19990000102", "Campinas", 1, {"exibicao": "Jô Peixoto"}),
    ("Rafael Dantas Moura", "19990000103", "Americana", 2, {"rede": "@rafael.dantas"}),
    ("Beatriz Salles Rocha", "13990000104", "Santos", 3, {"email": "beatriz.salles@exemplo.com.br"}),
    ("Otávio Brandão Reis", "11990000105", "São Paulo", 4, {"exibicao": "Tavinho"}),
    ("Miguel Lisboa Couto", "912000106", "Campinas", 5, {"pais": "PT", "sem_mensagens": True}),
    ("Helena Castro Nery", "19990000107", "Campinas", 6, {"cep": "13010111", "area": "Saúde"}),
    ("Diego Farias Lobo", "12990000108", "São José dos Campos", 7, {"area": "Saúde", "qr": True}),
    ("Paula Menezes Cruz", "16990000109", "Ribeirão Preto", 8, {"exibicao": "Paulinha"}),
    ("Igor Tavares Pinto", "19990000110", "Americana", 2, {"sem_mensagens": True}),
    ("Lívia Ramos Teles", "19990000111", "Campinas", 2, {}),
    ("Nelson Aguiar Braga", "15990000112", "Sorocaba", 2, {}),
]
PESSOAS_B = [("Tânia Borges Leal", "19990000201", "Campinas", 0, {}), ("Vitor Hugo Seabra", "19990000202", "Campinas", 1, {}), ("Yara Fontes Dias", "19990000203", "Campinas", 2, {})]
PESSOAS_C = [("Wagner Pires Melo", "11990000301", "São Paulo", 0, {}), ("Zilda Ramos Couto", "11990000302", "Guarulhos", 1, {})]


def cadastrar(p, slug, pessoa, rotulo, enviar=True):
    nome, celular, cidade, _, x = pessoa
    pg = p.aparelho(rotulo, 390, 844, cep="ok" if x.get("cep") else "fora")
    pg.goto(WEB + slug + ("?canal=qr" if x.get("qr") else ""))
    pg.wait_for_selector("form.form-convite")
    pg.get_by_label("Nome completo").fill(nome)
    if x.get("pais"):
        pg.get_by_label("País do celular").select_option(x["pais"])
    pg.get_by_label("Celular com WhatsApp").press_sequentially(celular)
    pg.locator("summary", has_text="Mais sobre você").click()
    if x.get("exibicao"):
        pg.get_by_label("Como quer aparecer").fill(x["exibicao"])
    if x.get("email"):
        pg.get_by_label("E-mail").fill(x["email"])
    if x.get("rede"):
        pg.locator(".rede-linha input").first.fill(x["rede"])
    if x.get("area"):
        pg.get_by_label("Área de atuação").press_sequentially(x["area"])
        pg.locator("[role=option]:visible", has_text=re.compile(f"^{x['area']}$")).first.click()
    pg.get_by_label("CEP da sua casa").press_sequentially(x.get("cep") or "13010000")
    if x.get("cep"):
        pg.wait_for_function("(c) => [...document.querySelectorAll('input')].some((i) => i.value.startsWith(c))", arg=cidade)
    else:
        pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('não respondeu')")
        nv.escolher_cidade(pg, cidade, cidade)
    nv.aceitar(pg)
    if pg.locator("[name=cons-mensagens]").count() and not x.get("sem_mensagens"):
        pg.locator("[name=cons-mensagens]").check()
    pg.locator("form button[type=submit]").click()
    return pg


def passo5_convite(p):
    ida = p.e["ids"]["a"]
    p.passo("Renata Alves: liga no convite a declaração de idade, a área de atuação e o CEP")
    pg = p.aparelho("total a")
    p.abrir(pg, "a")
    p.ir(pg, "ajustes")
    for campo in ("nascimento", "segmento", "endereco"):
        pg.locator(f"[name=campo][value={campo}]").evaluate("(e) => { if (!e.checked) e.click(); }")
    pg.get_by_role("button", name="Gravar os ajustes").last.click()
    esperar_banco(p, pg, f"select cardinality(campos_cadastro) from campanha where id = '{ida}'", p.um(f"select count(distinct x) from campanha, unnest(campos_cadastro || array['nascimento', 'segmento', 'endereco']) x where id = '{ida}'"), "campos do convite gravados")
    pg.context.close()
    for k, pessoas in (("a", PESSOAS_A), ("b", PESSOAS_B), ("c", PESSOAS_C)):
        urna, slugs = CANDIDATURAS[k][1], [p.e["slugs"][f"nomeado_{k}"]]
        p.passo(f"{urna}: {len(pessoas)} pessoas entram pelo convite, cada uma pelo link de quem chamou")
        for i, x in enumerate(pessoas, 1):
            pg = cadastrar(p, slugs[x[3]], x, f"convite {k}{i}")
            pg.locator("#meu-link").wait_for()
            slugs.append(pg.locator("#meu-link").inner_text().split("/")[-1].strip())
            chamado = x[4].get("exibicao") or x[0].split()[0]
            p.caso(f"{x[0]}: agradece pelo nome que aparece", pg.locator("h1").inner_text() == f"Agora é a sua vez, {chamado}", pg.locator("h1").inner_text())
            pg.context.close()
        p.e["slugs"][f"pessoas_{k}"] = slugs
        p.guardar()
        p.igual(f"{urna}: pessoas no banco pelo convite", p.um(f"select count(*) from pessoa where campanha_id = '{p.e['ids'][k]}' and link_slug is not null and removido_em is null"), len(pessoas))
    ida = p.e["ids"]["a"]
    p.igual("convite: a data de nascimento e a rua não ficam no banco; o CEP e a área de atuação, sim", p.sql(f"select count(nascimento) || ' ' || count(logradouro) || ' ' || count(bairro) || ' ' || (count(cep) > 0)::text || ' ' || count(segmento) from pessoa where campanha_id = '{ida}'"), "0 0 0 true 2")
    p.igual("convite: 1 entrada pelo QR", p.um(f"select count(*) from pessoa where campanha_id = '{ida}' and canal = 'qr'"), 1)
    p.igual("A: a cadeia chega ao nível 9", p.um(f"select max(nlevel(caminho)) - min(nlevel(caminho)) + 1 from pessoa where campanha_id = '{ida}' and link_slug is not null"), 9)
    p.igual("A: 3 nomes de exibição, 1 rede social e 1 celular de fora do Brasil", p.sql(f"select (select count(*) from pessoa where campanha_id = '{ida}' and nome_exibicao is not null) || ' ' || (select count(*) from pessoa_rede where campanha_id = '{ida}') || ' ' || (select count(*) from pessoa where campanha_id = '{ida}' and celular_e164 like '+351%')"), "3 1 1")
    p.passo("Convite: celular repetido com outro nome, com o mesmo nome, endereço que não existe")
    s = p.e["slugs"]["pessoas_a"]
    antes = p.um("select count(*) from pessoa")
    pg = cadastrar(p, s[0], ("Outra Pessoa Qualquer",) + PESSOAS_A[3][1:3] + (0, {}), "convite repetido")
    pg.wait_for_function("document.querySelector('.erro-form').textContent.length > 0")
    p.caso("celular repetido e outro nome: diz e não mostra link", "já está na rede" in pg.locator(".erro-form").inner_text() and pg.locator("#meu-link").count() == 0, pg.locator(".erro-form").inner_text())
    pg.context.close()
    pg = cadastrar(p, s[0], ("Beatriz Salles",) + PESSOAS_A[3][1:3] + (0, {}), "convite repetido")
    pg.locator("#meu-link").wait_for()
    p.igual("celular repetido e mesmo primeiro nome: o link é o que a pessoa já tem", pg.locator("#meu-link").inner_text().split("/")[-1], s[4])
    pg.context.close()
    p.igual("celular repetido: nenhuma pessoa a mais no banco", p.um("select count(*) from pessoa"), antes)
    pg = p.aparelho("convite inexistente", 390, 844)
    pg.goto(WEB + "convite-que-nao-existe")
    pg.get_by_text("Este convite não existe").wait_for()
    p.caso("endereço que não existe: a tela diz", True)
    pg.context.close()
    p.passo("Convite desativado: o Acesso total pausa e o endereço fecha")
    pg = p.aparelho("total b")
    p.abrir(pg, "b")
    p.ir(pg, "convites")
    slug = p.e["slugs"]["nomeado_b"]
    pg.locator(f"[data-link={slug}]").get_by_role("button", name="Pausar").click()
    pg.wait_for_function("(s) => document.querySelector(`[data-link=${s}]`)?.innerText.includes('Pausado')", arg=slug, timeout=12000)
    pg.context.close()
    pg = p.aparelho("convite pausado", 390, 844)
    pg.goto(WEB + slug)
    pg.get_by_text("Este convite foi desativado").wait_for()
    p.caso("convite pausado: a tela diz e não pede dado", pg.locator("form").count() == 0)
    pg.context.close()


def ids_da_rede(p, raiz):
    return set(p.sql(f"with recursive d as (select id from pessoa where indicado_por = '{raiz}' union all select f.id from pessoa f join d on f.indicado_por = d.id) select id from d").split())


def ids_de_pessoa(p, rotulo, desde=0):
    """todo identificador de pessoa do banco que apareceu em alguma resposta para este aparelho"""
    todos = set(p.sql("select id from pessoa").split())
    texto = json.dumps([x["resposta"] for x in p.chamadas(desde, rotulo=rotulo)])
    return todos & set(re.findall(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", texto))


def como_inexistente(p, pg, rota):
    """mesma página, mesmo endereço final e mesmo título de um endereço que não existe"""
    vistos = []
    for r in ("rota-que-nao-existe", rota):
        pg.goto(WEB + "app/entrar.html#x")
        p.ir(pg, r)
        vistos.append((pg.locator(".conteudo").inner_text(), pg.url.replace(r, "?"), pg.title()))
    return vistos[0] == vistos[1]


def passo6_lideranca(p):
    abrir_longa(p)
    ida, slugs = p.e["ids"]["a"], p.e["slugs"]["pessoas_a"]
    joana = p.e["ids"]["joana"] = p.sql(f"select id from pessoa where nome = 'Joana Peixoto Lima'")
    pg = p.aparelho("total a")
    p.abrir(pg, "a")
    p.passo("Renata Alves: inclui 1 pessoa na Equipe com o perfil Liderança, ligada à 2ª pessoa da rede")
    incluir_equipe(p, pg, "lideranca", "Joana Peixoto Lima", "lideranca@exemplo.com.br", "Liderança", "Jô Peixoto")
    p.igual("Equipe: o acesso ficou ligado à pessoa certa", p.sql(f"select pessoa_id from membro m join conta c on c.id = m.usuario where c.email = 'lideranca@exemplo.com.br'"), joana)
    pg.context.close()
    p.passo("Liderança: entra, troca a senha e vê só a própria rede")
    pg = p.aparelho("lideranca", 390, 844)
    p.primeiro_acesso(pg, "lideranca")
    p.igual("Liderança: a barra", nv.destinos_a_vista(pg), ["Hoje", "Rede", "Convites"])
    p.caso("Liderança: o alto da tela Hoje tem o link dela", slugs[2] in pg.locator(".conteudo").inner_text())
    conferir.hoje(p, pg, "Liderança", ida, joana)
    conferir.rede(p, pg, "Liderança", ida, joana)
    p.ver(pg, "Liderança", "convites")
    p.ver(pg, "Liderança", "planilhas")
    p.caso("Liderança: o endereço de Gastos responde como o que não existe", como_inexistente(p, pg, "gastos"))
    for rota in ("equipe", "historico", "ajustes"):
        d = p.ver(pg, "Liderança", rota)
        p.caso(f"Liderança: {rota} não abre", "não abre" in d["texto"] or "sem permissão" in d["texto"].lower() or "acesso" in d["texto"].lower(), d["texto"][:200])
    fora = ids_de_pessoa(p, "lideranca") - ids_da_rede(p, joana) - {joana}
    # antes da migração 64, rede_abrir dizia quem convidou a própria liderança, e pessoa_abrir o id da fonte inicial, sem nome
    acima = p.sql(f"select indicado_por from pessoa where id = '{joana}'")
    p.igual("Liderança: de fora da rede dela, só quem a convidou, e só em rede_abrir" if p.banco < 64 else "Liderança: nenhuma pessoa de fora da rede dela, em nenhuma resposta", sorted(fora), [acima] if p.banco < 64 else [])
    onde = {x["funcao"] for x in p.chamadas(rotulo="lideranca") if acima in json.dumps(x["resposta"])}
    p.igual("Liderança: quem a convidou só aparece em rede_abrir", sorted(onde - {"pessoa_abrir"}), ["rede_abrir"] if p.banco < 64 else [])
    conferencia = p.caso if p.banco >= 64 else lambda *x: p.defeito("fonte_inicial", *x)
    conferencia("Liderança: a ficha não traz o id da fonte inicial acima da rede dela", "pessoa_abrir" not in onde)
    pg.context.close()


def marcar(pg, nome):
    pg.locator(".conteudo tbody tr", has=pg.locator(".linha-abrir", has_text=re.compile(f"^{nome}$"))).locator("input[type=checkbox]").check()


def pediu_para_sair(p, pg, ida):
    """a equipe grava "Pediu para sair": a autorização sai na mesma gravação (migração 67) e só volta pelo convite, por ato da pessoa"""
    p.passo("Acesso total: grava Pediu para sair para 1 pessoa")
    quem = "Paula Menezes Cruz"
    vale = f"select count(*) from consentimento k join pessoa p on p.id = k.pessoa_id where p.campanha_id = '{ida}' and p.nome = '{quem}' and k.tipo = 'mensagens' and k.revogado_em is null"
    p.igual("Pediu para sair: antes, a pessoa autoriza", p.um(vale), 1)
    p.ir(pg, "rede?visao=lista")
    marcar(pg, "Paulinha")  # a lista mostra o nome que aparece
    pg.locator(BARRA).get_by_role("button", name="Registrar contato feito").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Como foi o contato").select_option("ligacao")
    d.get_by_label("Resultado").select_option("pediu_para_sair")
    d.get_by_role("button", name="Registrar contato", exact=True).click()
    esperar_banco(p, pg, f"select count(*) from contato_feito where campanha_id = '{ida}' and resultado = 'pediu_para_sair'", 1, "Pediu para sair registrado")
    novo = p.banco >= 67
    p.igual("Pediu para sair: autorizações de mensagens que valem", p.um(vale), 0 if novo else 1)
    p.ir(pg, "rede?visao=lista")
    linha = pg.locator(".conteudo tbody tr", has_text="Paulinha")
    p.igual("Pediu para sair: a marca na linha", linha.locator(".sem-mensagem").count(), int(novo))
    if novo:
        s = p.e["slugs"]["pessoas_a"]
        x = next(x for x in PESSOAS_A if x[0] == quem)
        cv = cadastrar(p, s[0], x, "convite repetido")
        cv.locator("#meu-link").wait_for()
        cv.context.close()
        p.igual("Pediu para sair: a pessoa volta a autorizar pelo convite, com 1 linha na auditoria", p.um(vale), p.um(f"select count(*) from auditoria where campanha_id = '{ida}' and acao = 'titular_autorizar_mensagens'"), 1)


def passo7_total(p):
    ida = p.e["ids"]["a"]
    pg = p.aparelho("total a")
    p.abrir(pg, "a")
    lista = pg.locator(".conteudo")
    p.passo("Acesso total: registra contato para 2 pessoas")
    p.ir(pg, "rede?visao=lista")
    for nome in ("Beatriz Salles Rocha", "Diego Farias Lobo"):
        marcar(pg, nome)
    pg.locator(BARRA).get_by_role("button", name="Registrar contato feito").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Como foi o contato").select_option("ligacao")
    d.get_by_label("Resultado").select_option("respondeu")
    d.get_by_role("button", name="Registrar contato", exact=True).click()
    esperar_banco(p, pg, f"select count(*) from contato_feito where campanha_id = '{ida}'", 2, "contato registrado 1 vez para cada pessoa")
    pediu_para_sair(p, pg, ida)
    p.passo("Acesso total: marca 1 celular confirmado")
    p.ir(pg, "rede?visao=lista")
    marcar(pg, "Diego Farias Lobo")
    pg.locator(BARRA).get_by_role("button", name="Marcar celular confirmado").click()
    esperar_banco(p, pg, f"select count(*) from pessoa where campanha_id = '{ida}' and situacao = 'confirmado'", 1, "celular confirmado")
    p.passo("Acesso total: muda o papel de 1 pessoa para Liderança")
    p.ir(pg, "rede?visao=lista")
    marcar(pg, "Beatriz Salles Rocha")
    pg.locator(BARRA).get_by_role("button", name="Mudar papel").click()
    d.get_by_label("Papel novo").select_option("lideranca")
    d.get_by_role("button", name="Mudar papel").click()
    esperar_banco(p, pg, f"select count(*) from pessoa where campanha_id = '{ida}' and papel = 'lideranca'", 1, "papel mudado")
    p.passo("Acesso total: lança 1 gasto de R$ 1.500,00 e 1 pagamento de R$ 500,00")
    p.ir(pg, "gastos")
    pg.locator("[data-acao=incluir-gasto]").click()
    d.locator("#gs-tipo").select_option("evento")
    d.locator("#gs-pessoa").press_sequentially("Marcos")
    d.locator("[role=option]", has_text="Marcos Vilela").first.click()
    d.get_by_label("Valor combinado").press_sequentially("150000")
    d.get_by_role("button", name="Incluir gasto").click()
    pg.locator(".conteudo tbody .linha-abrir").first.wait_for()
    pg.locator(".conteudo tbody .linha-abrir").first.click()
    d.get_by_role("button", name="Registrar pagamento").click()
    d.get_by_label("Valor pago").fill("")
    d.get_by_label("Valor pago").press_sequentially("50000")
    d.get_by_role("button", name="Registrar pagamento").last.click()
    esperar_banco(p, pg, "select coalesce(sum(valor), 0)::int from pagamento", 500, "pagamento gravado")
    p.assentar(pg)
    d2 = p.ver(pg, "Acesso total", "gastos")
    p.igual("Gastos: combinado, pago e a pagar = banco", sorted(v for _, v in d2["numeros"]), sorted(p.um(q) for q in ("select sum(valor_combinado)::int from gasto", "select sum(valor)::int from pagamento", "select ((select sum(valor_combinado) from gasto) - (select sum(valor) from pagamento))::int")))
    p.passo("Acesso total: marca o gasto como lançado na prestação de contas, onde o banco aceita")
    pg.locator(".conteudo tbody .linha-abrir").first.click()
    d.locator("[data-spce]").wait_for()
    p.igual("Gasto: a janela diz se foi lançado", d.locator("[data-spce]").inner_text(), "Não")
    bt_spce = d.get_by_role("button", name="Marcar como lançado")
    p.igual("Gasto: o botão de marcar, conforme a versão do banco", bt_spce.count(), int(p.banco >= 62))
    if bt_spce.count():
        bt_spce.click()
        esperar_banco(p, pg, "select count(*) from gasto where lancado_spce", 1, "gasto marcado no banco")
        p.igual("Gasto: a marca ficou na auditoria, com antes e depois", p.sql("select (detalhe -> 'antes' ->> 'lancado_spce') || ' ' || (detalhe -> 'depois' ->> 'lancado_spce') from auditoria where acao = 'gasto_mudar'"), "false true")
    p.fechar_janelas(pg)
    p.passo("Acesso total: grava a meta da candidatura")
    p.ir(pg, "hoje")
    pg.get_by_role("button", name="Gravar a meta").click()
    d.locator("#mt-pessoas").press_sequentially("40")
    d.locator("#mt-ate").fill((date.today() + timedelta(days=30)).isoformat())
    d.get_by_role("button", name="Gravar a meta").click()
    esperar_banco(p, pg, f"select coalesce(meta_pessoas, 0) from campanha where id = '{ida}'", 40, "meta gravada")
    for rota, onde in (("hoje", ".rede-texto"), ("metas", ".meta-item")):
        p.ir(pg, rota)
        tela, banco = conferir.ritmo(p, pg.locator(onde).first.inner_text(), ida)
        p.igual(f"Ritmo até o prazo em {rota}: tela = banco", tela, banco if p.banco >= 61 else None)
    p.passo("Acesso total: cria 1 cenário")
    p.ir(pg, "simular")
    pg.locator("[data-acao=novo-cenario]").click()
    d.get_by_label("Nome do cenário").fill("Conta de listas")
    d.get_by_label("Tipo de conta").select_option(label="Quociente eleitoral")
    nv.continuar(pg)
    d.get_by_label("Vagas em disputa").press_sequentially("10")
    for i, (nome, votos) in enumerate((("Lista Um", "50000"), ("Lista Dois", "30000"))):
        d.locator("[data-nome]").nth(i).fill(nome)
        d.locator("[data-votos]").nth(i).press_sequentially(votos)
    d.get_by_label("A sua lista").select_option(label="Lista Um")
    d.locator("#cn-fonte").fill("Votos de teste")
    d.get_by_role("button", name="Criar cenário").click()
    pg.locator(".cenario-item", has_text="Conta de listas").wait_for()
    p.igual("cenário no banco", p.um(f"select count(*) from cenario where campanha_id = '{ida}'"), 1)
    p.igual("cenário: a fonte no banco e na tela", p.sql(f"select parametros ->> 'fonte' from cenario where campanha_id = '{ida}'"), "Votos de teste", pg.locator("[data-fonte]").inner_text().split(": ")[1])
    pg.context.close()


def esperar_banco(p, pg, consulta, valor, nome, limite=15):
    """a gravação com Desfazer sai quando o aviso some: espera o banco chegar ao valor"""
    for _ in range(limite * 4):
        agora = p.um(consulta)
        if agora == valor:
            break
        pg.wait_for_timeout(250)
    p.igual(nome, agora, valor)


GESTAO_TOTAL = ["gestao", "equipe", "perfis", "metas", "simular", "aliados", "gastos", "planilhas", "historico", "ajustes", "frente"]


def passo8_perfis(p):
    ida = p.e["ids"]["a"]
    p.passo("Acesso total: cada número de Hoje e da Rede, e cada tela de Gestão")
    pg = p.aparelho("total a")
    p.abrir(pg, "a")
    conferir.hoje(p, pg, "Acesso total", ida)
    csv = conferir.rede(p, pg, "Acesso total", ida)
    p.caso("Acesso total: a planilha traz o celular", "+5519990000102" in csv or "19990000102" in re.sub(r"\D", "", csv))
    conferir.convites(p, pg, "Acesso total", ida)
    conferir.metas(p, pg, "Acesso total")
    for r in GESTAO_TOTAL:
        p.ver(pg, "Acesso total", r)
    conferir.planilhas(p, pg, "Acesso total", ida)
    conferir.historico(p, pg, "Acesso total", ida)
    # a planilha da equipe e a do histórico não trazem senha
    senhas = [c["inicial"] for c in p.e["contas"].values()] + [c["senha"] for c in p.e["contas"].values()]
    achadas = [k for k, t in p.csvs.items() if any(x in t for x in senhas)]
    p.igual("nenhuma senha em planilha nenhuma", achadas, [])
    pg.context.close()

    p.passo("Financeiro: entra, troca a senha, vê Gastos e não o resto")
    pg = p.aparelho("financeiro")
    p.primeiro_acesso(pg, "financeiro")
    p.igual("Financeiro: a barra", nv.destinos_a_vista(pg), ["Gestão"])
    d = p.ver(pg, "Financeiro", "gastos")
    p.igual("Financeiro: os totais de Gastos = banco", sorted(v for _, v in d["numeros"]), sorted(p.um(q) for q in ("select sum(valor_combinado)::int from gasto", "select sum(valor)::int from pagamento", "select ((select sum(valor_combinado) from gasto) - (select sum(valor) from pagamento))::int")))
    for r in ("hoje", "rede", "convites", "equipe", "perfis", "metas", "simular", "historico", "ajustes", "planilhas"):
        d = p.ver(pg, "Financeiro", r)
        p.caso(f"Financeiro: {r} não abre", "Voltar para" in d["texto"] or "não abre" in d["texto"] or "Acesso total" in d["texto"], d["texto"][:200])
    p.igual("Financeiro: nenhuma função fora de Gestão, de Gastos e da própria conta", sorted({x["funcao"] for x in p.chamadas(rotulo="financeiro")} - {"entrar", "senha_trocar", "conta_minha", "meus_acessos"}), ["acesso_abrir", "gasto_listar", "gestao_resumo"])
    pg.context.close()

    for org, chave, ks in (("Frente", "frente", "ab"), ("Partido", "partido", "c")):
        p.passo(f"{org}: cada número de cada candidatura")
        pg = p.aparelho(chave)
        p.abrir(pg, chave)
        p.ver(pg, org, "candidaturas")
        for k in ks:
            conferir.organizacao(p, pg, org, p.e["ids"][k], CANDIDATURAS[k][1])
        for r in ("convites", "gestao", "acessos", "perfis", "marca", "historico"):
            p.ver(pg, org, r)
        pg.context.close()
    p.passo("Plataforma: os números somados e as telas de Gestão")
    pg = p.aparelho("plataforma")
    p.abrir(pg, "plataforma")
    conferir.plataforma(p, pg)
    for r in ("gestao", "plataforma_admins", "plataforma_acessos", "plataforma_historico"):
        p.ver(pg, "Plataforma", r)
    org = p.um("select id from organizacao where tipo = 'partido'")
    for r, qual, consulta in (("plataforma_admins", "administradores", "select count(*) from plataforma_admin"),
                              (f"plataforma_acessos?alvo={org}", "acessos", f"select count(*) from membro where organizacao_id = '{org}'")):
        p.ir(pg, r)
        _, csv = p.baixar(pg, lambda: pg.locator(".rede-topo [data-baixar]").click())
        p.igual(f"Plataforma, planilha de {qual}: linhas do arquivo = banco", len(nv.linhas_csv(csv)) - 1, p.um(consulta))
        p.caso(f"Plataforma, planilha de {qual}: nenhuma coluna vazia", all(c.strip('" ') for x in nv.linhas_csv(csv) for c in x.split(";")), csv[:300])
    pg.context.close()


def passo9_titular(p):
    ida, slugs = p.e["ids"]["a"], p.e["slugs"]["pessoas_a"]
    p.passo("Convite: 1 titular pede para parar as mensagens e outro pede para apagar o cadastro")
    for i, valor in ((11, "parar_mensagens"), (12, "excluir")):
        pg = p.aparelho(f"titular {i}", 390, 844)
        pg.goto(WEB + slugs[i])
        pg.get_by_role("button", name="Meus dados").click()
        pg.get_by_label("Celular do seu cadastro").press_sequentially(PESSOAS_A[i - 1][1])
        pg.locator(f"[name=pedido][value={valor}]").check()
        pg.get_by_role("button", name="Enviar o pedido").click()
        pg.get_by_role("heading", name="Pedido enviado").wait_for()
        pg.context.close()
    p.igual("titular: 1 autorização de mensagens retirada no banco", p.um(f"select count(*) from consentimento k join pessoa x on x.id = k.pessoa_id where x.nome = 'Lívia Ramos Teles' and k.tipo = 'mensagens' and k.revogado_em is not null"), 1)
    pg = p.aparelho("total a")
    p.abrir(pg, "a")
    conferir.hoje(p, pg, "Acesso total com pedido", ida)
    p.passo("Acesso total: atende o pedido e apaga o cadastro")
    p.ir(pg, "rede?visao=lista&pedidos=1")
    pg.locator(".conteudo .fazer li", has_text="Nelson").get_by_role("button", name="Atender").click()
    pg.get_by_role("button", name="Apagar o cadastro").click()
    esperar_banco(p, pg, "select count(*) from pedido_titular where tipo = 'excluir' and atendido_em is null", 0, "pedido atendido")
    p.igual("cadastro apagado: nome, celular e e-mail saíram do banco", p.um("select count(*) from pessoa where nome like 'Nelson%' or celular_e164 = '+5515990000112'"), 0)
    p.assentar(pg)
    conferir.hoje(p, pg, "Acesso total sem o titular", ida)
    pg.context.close()
    pg = p.aparelho("titular 12", 390, 844)
    pg.goto(WEB + slugs[12])
    pg.wait_for_function("/não existe|desativado/.test(document.querySelector('main, #convite').innerText)")
    p.caso("o link pessoal de quem saiu fechou", pg.locator("form").count() == 0)
    pg.context.close()


def porta(**estado):
    urllib.request.urlopen(urllib.request.Request(BANCO + "/_prova", method="POST", data=json.dumps(estado).encode())).read()


def passo10_queda(p):
    """A rede cai no meio da gravação: antes de o pedido chegar ao banco e depois de o banco gravar.
    Com conexão nova, a queda chega à página e a tela trata. Com conexão reutilizada, o Chrome reenvia o POST sozinho
    (HttpNetworkTransaction::ShouldResendRequest). A chave única de cada gravação deixa 1 registro nos 2 casos."""
    pg = p.aparelho("total a")
    p.abrir(pg, "a")
    d = pg.locator("dialog.janela[open]")
    gastos, contatos, pessoas = ("select count(*) from gasto", "select count(*) from contato_feito", "select count(*) from pessoa")

    def gasto(reais):
        pg.locator("[data-acao=incluir-gasto]").click()
        d.locator("#gs-tipo").select_option("outros")
        d.get_by_label("Valor combinado").press_sequentially(reais)
        d.get_by_role("button", name="Incluir gasto").click()

    def contato(nome):
        marcar(pg, nome)
        pg.locator(BARRA).get_by_role("button", name="Registrar contato feito").click()
        d.get_by_label("Como foi o contato").select_option("mensagem")
        d.get_by_label("Resultado").select_option("sem_resposta")
        d.get_by_role("button", name="Registrar contato", exact=True).click()

    for modo, reais, nome in (("antes", "11100", "Rafael Dantas Moura"), ("depois", "22200", "Helena Castro Nery")):
        p.passo(f"Queda da rede {modo} da gravação: incluir gasto e tentar de novo")
        p.ir(pg, "gastos")
        pg.reload()
        nv.esperar_tela(pg)
        antes, m = p.um(gastos), p.marca()
        porta(fechar=True)
        p.ir(pg, "hoje")
        p.ir(pg, "gastos")  # as conexões abertas antes do fechar terminam aqui
        porta(falha={"funcao": "gasto_incluir", "modo": modo, "vezes": 1})
        gasto(reais)
        pg.wait_for_function("document.querySelector('dialog[open] [role=alert]')?.textContent.trim()")
        p.caso(f"gasto, queda {modo}: a tela diz que pode ter gravado", "pode ter sido gravado" in d.locator("[role=alert]").last.inner_text(), d.locator("[role=alert]").last.inner_text())
        p.igual(f"gasto, queda {modo}: o pedido saiu 1 vez", len(p.chamadas(m, funcao="gasto_incluir")), 1)
        p.igual(f"gasto, queda {modo}: registros antes de repetir", p.um(gastos) - antes, int(modo == "depois"))
        d.get_by_role("button", name="Incluir gasto").click()
        nv.aviso(pg, "incluído")
        p.igual(f"gasto, queda {modo}: depois de repetir, 1 registro", p.um(gastos) - antes, 1)
        p.passo(f"Queda da rede {modo} da gravação: registrar contato e Tentar de novo no aviso")
        p.ir(pg, "rede?visao=lista")
        antes, m = p.um(contatos), p.marca()
        porta(falha={"funcao": "pessoa_acao", "modo": modo, "vezes": 1})
        contato(nome)
        nv.aviso(pg, "Não foi possível confirmar a gravação")
        p.igual(f"contato, queda {modo}: o pedido saiu 1 vez", len(p.chamadas(m, funcao="pessoa_acao")), 1)
        p.igual(f"contato, queda {modo}: registros antes de repetir", p.um(contatos) - antes, int(modo == "depois"))
        m = p.marca()
        pg.locator(".avisos").get_by_role("button", name="Tentar de novo").click()
        for _ in range(40):
            if p.chamadas(m, funcao="pessoa_abrir") and (modo == "depois" or p.chamadas(m, funcao="pessoa_acao")):
                break
            pg.wait_for_timeout(100)
        pg.wait_for_timeout(500)
        p.igual(f"contato, queda {modo}: depois de Tentar de novo, 1 registro", p.um(contatos) - antes, 1)
    p.passo("Queda da rede numa leitura: a tela tenta de novo sozinha")
    m = p.marca()
    porta(falha={"funcao": "inicio", "modo": "antes", "vezes": 1})
    p.ir(pg, "hoje")
    p.caso("leitura: a tela abriu depois de 1 queda", pg.locator(".conteudo button.numero").count() > 0 and [x["status"] for x in p.chamadas(m, funcao="inicio")] == [0, 200], [x["status"] for x in p.chamadas(m, funcao="inicio")])

    p.passo("Queda da rede depois da gravação: convite público")
    antes, m = p.um(pessoas), p.marca()
    porta(falha={"funcao": "convite_cadastrar", "modo": "depois", "vezes": 1})
    cv = cadastrar(p, p.e["slugs"]["nomeado_c"], ("Xênia Lopes Duarte", "11990000303", "São Paulo", 0, {}), "convite queda")
    cv.wait_for_function("document.querySelector('.erro-form')?.textContent.trim()")
    p.igual("convite, queda depois: o pedido saiu 1 vez", len(p.chamadas(m, funcao="convite_cadastrar")), 1)
    cv.locator("form button[type=submit]").click()
    cv.locator("#meu-link").wait_for()
    p.igual("convite, queda depois: repetir mostra o link e não cria outra pessoa", p.um(pessoas) - antes, 1)
    cv.context.close()

    p.passo("Queda da rede com a conexão reutilizada: o Chrome reenvia sozinho")
    porta(fechar=False)
    for modo, reais in (("antes", "33300"), ("depois", "44400")):
        p.ir(pg, "hoje")
        p.ir(pg, "gastos")
        pg.reload()
        nv.esperar_tela(pg)
        antes, m = p.um(gastos), p.marca()
        porta(falha={"funcao": "gasto_incluir", "modo": modo, "vezes": 1})
        gasto(reais)
        nv.aviso(pg, "incluído")
        idas, novos = len(p.chamadas(m, funcao="gasto_incluir")), p.um(gastos) - antes
        # sem 2 chegadas, o Chrome não reenviou e o caso não provou nada
        p.igual(f"reenvio do Chrome, queda {modo} da gravação, conexão reutilizada: 2 chegadas e 1 registro", [idas, novos], [2, 1])
    antes, m = p.um(pessoas), p.marca()
    porta(falha={"funcao": "convite_cadastrar", "modo": "depois", "vezes": 1})
    cv = cadastrar(p, p.e["slugs"]["nomeado_c"], ("Úrsula Pinho Veras", "11990000304", "São Paulo", 0, {}), "convite reenvio")
    cv.locator("#meu-link").or_(cv.get_by_role("heading", name="Cadastro recebido")).first.wait_for()
    p.igual("reenvio do Chrome no convite público: 2 chegadas e 1 pessoa", [len(p.chamadas(m, funcao="convite_cadastrar")), p.um(pessoas) - antes], [2, 1])
    cv.context.close()

    p.passo("Queda da rede ao incluir pessoa na Equipe: a senha se perde e a tela gera outra")
    p.ir(pg, "equipe")
    antes, m = p.um("select count(*) from membro"), p.marca()
    porta(falha={"funcao": "equipe_incluir", "modo": "depois", "vezes": 1})
    pg.locator("[data-acao=incluir-pessoa]").click()
    d.locator("#eq-nome").fill("Sergio Queda Teste")
    d.locator("#eq-email").fill("queda@exemplo.com.br")
    d.locator("#eq-perfil").select_option(label="Consulta")
    d.get_by_role("button", name="Incluir", exact=True).click()
    d.locator("[data-gerar]").wait_for()
    p.caso("equipe, queda depois: a janela diz que a senha se perdeu", "se perdeu" in d.inner_text(), d.inner_text()[:200])
    p.igual("equipe, queda depois: 1 acesso", p.um("select count(*) from membro") - antes, 1)
    d.locator("[data-gerar]").click()
    p.inicial(pg, "queda", "queda@exemplo.com.br")
    porta(falha=None)
    q = p.aparelho("equipe queda")
    p.primeiro_acesso(q, "queda")
    p.caso("equipe, queda depois: a pessoa entra com a senha gerada", nv.titulo(q) == "Hoje", nv.titulo(q))
    q.context.close()
    c = p.chamadas()
    p.igual("toda gravação levou a chave e nenhuma leitura levou", sorted({x["funcao"] for x in c if x["chave"] != (x["funcao"] in GRAVAM)}), [])
    pg.context.close()


DADO_PESSOAL = """select n from (
  select nome as n from pessoa where campanha_id = '%s' union select nome_exibicao from pessoa where campanha_id = '%s'
  union select substr(celular_e164, 4) from pessoa where campanha_id = '%s' union select email from pessoa where campanha_id = '%s'
  union select slug from link where campanha_id = '%s' and tipo = 'pessoal'
  union select c.nome from membro m join conta c on c.id = m.usuario where m.campanha_id = '%s' and c.email <> 'semnomes@exemplo.com.br'
  union select c.email from membro m join conta c on c.id = m.usuario where m.campanha_id = '%s' and c.email <> 'semnomes@exemplo.com.br') x where n is not null"""


def achar(valor, procurados, caminho=""):
    """(caminho do campo, valor) de cada texto da resposta que contém 1 dos procurados"""
    if isinstance(valor, dict):
        for k, v in valor.items():
            yield from achar(v, procurados, f"{caminho}.{k}")
    elif isinstance(valor, list):
        for v in valor:
            yield from achar(v, procurados, caminho + "[]")
    elif isinstance(valor, str):
        for x in procurados:
            if x.lower() in valor.lower():
                yield caminho, x
                return


def varrer(p, rotulos, procurados, fora=()):
    """{função e campo: exemplo} das respostas destes aparelhos que trazem 1 dos procurados"""
    r = {}
    for x in p.chamadas():
        if x["rotulo"] in rotulos and x["funcao"] not in fora:
            for campo, exemplo in achar(x["resposta"], procurados):
                r.setdefault(f"{x['funcao']}{campo}", exemplo)
    return r


def passo11_semnomes(p):
    ida = p.e["ids"]["a"]
    p.passo("Perfil sem a permissão de ver dados pessoais: todas as telas, a ficha, a busca e as planilhas")
    pg = p.aparelho("semnomes")
    p.primeiro_acesso(pg, "semnomes")
    conferir.hoje(p, pg, "Sem nomes", ida)
    conferir.rede(p, pg, "Sem nomes", ida)
    p.ir(pg, "rede?visao=lista")
    pg.locator(".conteudo tbody .linha-abrir").first.click()
    pg.locator("dialog[open] .ficha-dados").wait_for()
    p.e["ficha_semnomes"] = pg.locator("dialog[open]").inner_text()
    p.fechar_janelas(pg)
    for r in ("convites", "gestao", "simular", "aliados", "equipe", "gastos", "historico", "ajustes", "metas"):
        p.ver(pg, "Sem nomes", r)
    p.ir(pg, "convites")
    p.igual("Sem nomes, que não edita: nenhum Pausar nem Reativar em Convites", pg.locator("[data-link] button", has_text=re.compile("^(Pausar|Reativar)$")).count(), 0)
    conferir.planilhas(p, pg, "Sem nomes", ida)
    p.ir(pg, "hoje")
    respostas = []
    for nome in ("Joana", "Zuleica Xavante"):
        pg.keyboard.press("Control+k")
        pg.locator("#busca-tudo").fill(nome)
        pg.wait_for_function("(() => { const t = document.querySelector('dialog[open] .retorno').textContent; return t && !t.startsWith('Buscando'); })()")
        respostas.append(pg.locator("dialog[open]").inner_text())
        pg.keyboard.press("Escape")
        pg.wait_for_function("!document.querySelector('dialog[open]')")
    p.igual("Sem nomes: a busca responde igual para quem está e para quem não está na rede", *respostas)
    pg.context.close()
    procurados = p.sql(DADO_PESSOAL % ((ida,) * 7)).splitlines()
    p.caso("Sem nomes: a varredura procura todos os dados da candidatura", len(procurados) >= 40, len(procurados))
    achados = varrer(p, {"semnomes"}, procurados)
    p.e["vazou_semnomes"] = achados
    for k, t in {**{x["rota"]: x["texto"] for x in p.telas if x["perfil"] == "Sem nomes"}, **{k: t for k, t in p.csvs.items() if k.startswith("semnomes")}, "ficha": p.e["ficha_semnomes"]}.items():
        a = [x for x in procurados if x.lower() in t.lower()]
        p.caso(f"Sem nomes: nenhum dado pessoal em {k}", not a, a)
    p.caso("Sem nomes: nenhum dado pessoal nas respostas da rede", not achados, achados)


def passo12_organizacao(p):
    p.passo("Frente: abre a candidatura Renata Alves, vê a rede e volta")
    pg = p.aparelho("frente")
    p.abrir(pg, "frente")
    urna = CANDIDATURAS["a"][1]
    pg.get_by_role("button", name=f"Abrir candidatura de {urna}").click()
    pg.locator(".faixa-via").wait_for()
    nv.esperar_tela(pg)
    p.caso("Frente: a faixa diz onde está e pela organização", f"Você está em {urna}" in pg.locator(".faixa-via").inner_text() and FRENTE in pg.locator(".faixa-via").inner_text(), pg.locator(".faixa-via").inner_text())
    conferir.hoje(p, pg, "Frente na candidatura", p.e["ids"]["a"])
    for r in ("rede?visao=lista", "convites", "equipe", "gastos", "ajustes", "frente", "historico"):
        p.ver(pg, "Frente na candidatura", r)
    pg.get_by_role("button", name="Voltar à organização").click()
    pg.wait_for_function("document.querySelector('.conteudo h1')?.textContent === 'Candidaturas'")
    p.assentar(pg)
    p.passo("Frente: muda o cargo e a cidade de Caio Nunes")

    def preencher(d):
        d.locator("#md-cargo").select_option("prefeito")
        d.locator("#md-cidade").fill("")
        d.locator("#md-cidade").press_sequentially("Americana")
        d.locator("[role=option]", has_text=re.compile("^Americana")).first.click()
        if p.banco >= 84:
            sugerido = d.locator("#md-ano").input_value()
            p.igual("Frente: o cargo novo sugere o ano da próxima eleição dele", sugerido, p.sql("select eleicao_proxima('prefeito')"))
            d.locator("#md-ano").fill("1999")
            d.get_by_role("button", name="Gravar os dados").click()
            d.get_by_text(re.compile(r"O ano da eleição vai de \d{4} a \d{4}")).first.wait_for()
            d.locator("#md-ano").fill(sugerido)
    mudar(p, pg, CANDIDATURAS["b"][1], preencher)
    if p.banco >= 84:
        p.igual("Frente: o ano no banco é o da tela, depois de recusar 1999", p.sql(f"select eleicao_ano from campanha where id = '{p.e['ids']['b']}'"), p.sql("select eleicao_proxima('prefeito')"))
    p.igual("Frente: cargo e cidade no banco, e o partido e o número ficam", p.sql(f"select cargo || ' ' || municipio_cod || ' ' || partido_sigla || ' ' || numero from campanha where id = '{p.e['ids']['b']}'"), "prefeito 3501608 MDB 15456")
    pg.context.close()

    p.passo("Plataforma: suspende Caio Nunes e o convite fecha; ativa e o convite volta")
    pg = p.aparelho("plataforma")
    p.abrir(pg, "plataforma")
    slug = p.e["slugs"]["campanha_b"]
    # quem já é da rede B: o link pessoal da 1ª pessoa
    pessoal = p.e["slugs"]["pessoas_b"][1]
    for texto, situacao, abre in (("Suspender", "suspensa", False), ("Ativar", "ativa", True)):
        p.ir(pg, "organizacoes")
        pg.locator("[data-organizacao]", has_text=FRENTE).locator("details:not([open]) summary").click()
        pg.get_by_role("button", name=f"{texto} a candidatura de {CANDIDATURAS['b'][1]}").first.click()
        esperar_banco(p, pg, f"select situacao from campanha where id = '{p.e['ids']['b']}'", situacao, f"candidatura {situacao} no banco")
        cv = p.aparelho("convite b suspensa" if not abre else "convite b ativa", 390, 844)
        cv.goto(WEB + pessoal)
        cv.wait_for_function("document.querySelector('form.form-convite') || /não existe|desativad|não recebe/.test(document.querySelector('#convite').innerText)")
        p.igual(f"candidatura {situacao}: o convite pede cadastro", cv.locator("form.form-convite").count() == 1, abre)
        p.e[f"convite_{situacao}"] = cv.locator("#convite").inner_text()[:200]
        cv.context.close()
        a = p.aparelho("total b")
        p.login(a, "b")
        a.wait_for_timeout(400)
        p.e[f"total_b_{situacao}"] = a.locator("body").inner_text()[:300]
        a.context.close()
    p.passo("Plataforma: desativa a Frente e o acesso dela fecha; ativa e volta")
    for texto, ativo in (("Desativar", "false"), ("Ativar", "true")):
        p.ir(pg, "organizacoes")
        pg.get_by_role("button", name=f"{texto} {FRENTE}").click()
        esperar_banco(p, pg, "select ativo::text from organizacao where tipo = 'frente'", ativo, f"Frente com ativo = {ativo} no banco")
        a = p.aparelho("frente")
        p.login(a, "frente")
        a.wait_for_timeout(400)
        entrou = a.locator(".conteudo h1").count() == 1
        p.igual(f"Frente com ativo = {ativo}: o acesso dela entra", entrou, ativo == "true")
        p.e[f"frente_{ativo}"] = a.locator("body").inner_text()[:300]
        a.context.close()
    pg.context.close()


def passo13_sessao(p):
    p.passo("Gerar senha nova: a sessão aberta termina e a senha antiga não vale")
    aberta = p.aparelho("financeiro")
    p.abrir(aberta, "financeiro")
    p.ir(aberta, "gastos")
    pg = p.aparelho("total a")
    p.abrir(pg, "a")
    p.ir(pg, "equipe")
    pg.locator(".conteudo tbody tr", has_text="fabio@exemplo.com.br").locator(".linha-abrir").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_role("button", name="Gerar senha nova").click()
    d.get_by_role("button", name="Gerar senha nova").last.click()
    antiga = p.e["contas"]["financeiro"]["senha"]
    nova = nv.senha_da_janela(pg)
    nv.concluir_senha(pg)
    p.e["contas"]["financeiro"].update(senha=nova, inicial=nova)
    p.guardar()
    aberta.goto(WEB + "app/app.html#/gestao")
    aberta.locator(".conteudo a", has_text="Gastos").first.click()
    aberta.wait_for_function("location.pathname.endsWith('/entrar.html')")
    aberta.get_by_text("A sua sessão terminou").wait_for()
    p.caso("sessão terminada: volta para a entrada com o aviso", "sessao=terminou" in aberta.url)
    p.login(aberta, "financeiro", senha=antiga)
    p.caso("a senha antiga não entra", aberta.locator(".form-entrar .erro").first.inner_text() != "" or "não confere" in aberta.locator("body").inner_text(), aberta.locator("body").inner_text()[:200])
    aberta.context.close()
    f = p.aparelho("financeiro")
    p.primeiro_acesso(f, "financeiro")
    p.caso("com a senha nova, troca de novo e entra em Gestão", nv.titulo(f) in ("Gestão", "Gastos"), nv.titulo(f))
    f.context.close()
    # aparelho: nada do banco em Cache Storage; ao sair, nada da pessoa
    p.passo("Aplicativo: nenhuma resposta do banco em Cache Storage; ao sair, o aparelho fica limpo")
    p.ir(pg, "rede?visao=mapa")
    pg.wait_for_function("navigator.serviceWorker.getRegistration('/app/').then((r) => !!r?.active)")
    pg.reload()
    nv.esperar_tela(pg)
    for r in ("rede?visao=mapa", "hoje", "convites", "gastos"):
        p.ir(pg, r)
    cofre = """async () => { const r = []; for (const n of await caches.keys()) for (const q of await (await caches.open(n)).keys()) r.push(n + ' ' + q.url); return r; }"""
    antes = pg.evaluate(cofre)
    p.caso("Cache Storage: a casca está guardada", len(antes) > 10, len(antes))
    p.igual("Cache Storage: nenhuma resposta do banco", [x for x in antes if ":8791" in x or "/rest/" in x or "rpc" in x.split("/")[-1].replace("rpc.js", "")], [])
    d = nv.abrir_conta(pg)
    d.get_by_role("button", name="Sair").click()
    pg.wait_for_function("location.pathname.endsWith('/entrar.html') && document.querySelector('#senha')")
    guardado = pg.evaluate("({ s: { ...sessionStorage }, l: { ...localStorage } })")
    p.igual("ao sair: só o tema fica no aparelho", sorted([*guardado["s"], *guardado["l"]]), ["multiplica.tema"])
    p.igual("ao sair: a malha dos estados sai", [n for n in pg.evaluate("caches.keys()") if "malha" in n], [])
    pg.goto(WEB + "app/app.html#/hoje")
    pg.wait_for_function("location.pathname.endsWith('/entrar.html')")
    p.caso("depois de sair, o app volta para a entrada", True)
    p.igual("sair: a sessão terminou no banco", p.um("select count(*) from sessao s join conta c on c.id = s.conta_id where c.email = 'ana@exemplo.com.br' and s.encerrada_em is not null") >= 1, True)
    pg.context.close()


def abrir_longa(p):
    """2 sessões abertas cedo, para passar de 1 minuto e de 15 minutos paradas"""
    p.longas = []
    for chave, perfil in (("a", "Acesso total"), ("partido", "Partido")):
        pg = p.aparelho(f"longa {chave}")
        p.abrir(pg, chave)
        p.longas.append((pg, perfil, time.monotonic()))


def usar_longa(p, minimo, nome):
    for pg, perfil, t0 in p.longas:
        falta = minimo - (time.monotonic() - t0)
        if falta > 0:
            print(f"  espero {falta:.0f} s para a sessão passar de {nome}")
            pg.wait_for_timeout(falta * 1000)
        m = p.marca()
        rotas = ["hoje", "rede?visao=lista", "rede?visao=rede", "rede?visao=mapa", "convites", *GESTAO_TOTAL] if perfil == "Acesso total" else ["candidaturas", "convites", "acessos", "perfis", "marca", "historico"]
        for r in rotas:
            d = p.ver(pg, f"{perfil} depois de {nome}", r)
            p.caso(f"sessão de {perfil} com mais de {nome}: {r} abre", not re.search("Tente de novo|Tentar de novo|sessão terminou", d["texto"]), d["texto"][:200])
        c = p.chamadas(m, rotulo=pg.rotulo)
        # populacao_listar nasce na migração 70: antes dela a resposta é 404, e o Mapa abre sem a taxa por 1.000 habitantes
        ausentes = {"populacao_listar"} if p.banco < 70 else set()
        p.igual(f"sessão com mais de {nome}: todas as {len(c)} chamadas de {perfil} com a resposta esperada", {(x["funcao"], x["status"]) for x in c if x["status"] != (404 if x["funcao"] in ausentes else 200)}, set())
        p.longas[p.longas.index((pg, perfil, t0))] = (pg, perfil, time.monotonic())
    p.igual(f"sessão com mais de {nome}: o banco marcou o uso", p.um("select count(*) from sessao where encerrada_em is null and usada_em > now() - interval '1 minute' and criada_em < now() - interval '1 minute'") >= len(p.longas), True)


def passo14_longa(p):
    p.passo("Sessão parada por mais de 1 minuto: todas as telas abrem")
    usar_longa(p, 65, "1 minuto")
    if not p.sem_longa:
        p.passo("Sessão parada por mais de 15 minutos: todas as telas abrem")
        usar_longa(p, 15 * 60 + 5, "15 minutos")
    for pg, *_ in p.longas:
        pg.context.close()


ASSUNTO = re.compile(r"gasto|financeir|pagament|spce|prestação de contas|comprovante", re.I)


def passo15_varreduras(p):
    p.passo("Varredura de todas as respostas, telas e planilhas do roteiro")
    # a Frente e as candidaturas dela: 0 partido e 0 número
    rotulos = {x["rotulo"] for x in p.chamadas()}
    da_a = {r for r in rotulos if r in ("total a", "total b", "longa a", "lideranca", "financeiro", "semnomes", "consulta", "equipe pedido", "equipe queda") or re.match(r"convite [ab]\d|convite (repetido|pausado|b )|titular", r)}
    proibidos = ["PSD", "MDB", "55123", "15456", "SOCIAL DEMOCRÁTICO", "MOVIMENTO DEMOCRÁTICO BRASILEIRO"]
    p.caso("varredura: os aparelhos da Frente e das candidaturas dela", len(da_a) >= 20, len(da_a))
    p.igual("Frente: 0 partido e 0 número em resposta do banco", varrer(p, {"frente"}, proibidos), {})
    # a própria candidatura vê os 2 só em Ajustes, que é onde ela confere o dado dela (banco/LEIA-ME.md, seção 10)
    p.igual("candidaturas da Frente: 0 partido e 0 número em resposta do banco, fora de Ajustes", varrer(p, da_a, proibidos, {"campanha_abrir", "campanha_ajustar"}), {})
    for k in "a":  # o convite de b foi desativado no bloco 5
        pg = p.aparelho(f"convite b3 {k}")
        pg.goto(WEB + p.e["slugs"][f"nomeado_{k}"])
        pg.wait_for_selector(".candidatura .cargo")
        linha = pg.locator(".candidatura .cargo").first.inner_text()
        p.caso(f"convite público da candidatura {k}, da Frente: 0 partido e 0 número na tela", not any(x in linha for x in proibidos), linha)
        pg.context.close()
    telas = [t for t in p.telas if t["perfil"].split(",")[0] not in ("Plataforma", "plataforma", "Partido") and not t["perfil"].startswith("Partido")]
    achados = sorted({(t["perfil"], t["rota"], x) for t in telas for x in proibidos if x in t["texto"]})
    p.igual("Frente e candidaturas dela: 0 partido e 0 número em tela, fora de Ajustes da candidatura", [x for x in achados if x[1] != "ajustes" or x[0].startswith("Frente")], [])
    p.igual("Frente e candidaturas dela: 0 partido e 0 número em planilha", [(k, x) for k, t in p.csvs.items() if not k.startswith(("plataforma", "partido", "longa partido")) for x in proibidos if x in t], [])
    p.igual("Frente que não aparece: 0 vez o nome dela para a candidatura e no convite", varrer(p, da_a, [FRENTE]), {})
    p.igual("Frente que não aparece: 0 vez o nome dela em tela da candidatura", [(t["perfil"], t["rota"]) for t in telas if not t["perfil"].startswith("Frente") and FRENTE in t["texto"]], [])
    # candidatura A não recebe nada de B nem de C
    de_a = {r for r in rotulos if r in ("total a", "longa a", "lideranca", "financeiro", "semnomes")}
    alheios = p.sql(f"select id from pessoa where campanha_id <> '{p.e['ids']['a']}' union select id from campanha where id <> '{p.e['ids']['a']}' union select id from membro where campanha_id <> '{p.e['ids']['a']}' union select id from regiao where campanha_id <> '{p.e['ids']['a']}' union select id from perfil where campanha_id <> '{p.e['ids']['a']}'").split()
    p.igual(f"candidatura A: 0 de {len(alheios)} identificadores das outras em resposta", varrer(p, de_a, alheios), {})
    # senha inicial: 1 vez, na resposta de quem criou (a porta mascara: confere que ela não vem em outro campo)
    iniciais = [c["inicial"] for c in p.e["contas"].values()]
    p.igual("senha inicial: fora de lista, histórico e qualquer outro campo", varrer(p, rotulos, iniciais), {})
    p.igual("senha inicial: em nenhuma tela", [(t["perfil"], t["rota"]) for t in p.telas for x in iniciais if x in t["texto"]], [])
    # Gastos: nenhuma resposta, tela nem planilha de quem não tem a permissão fala do assunto
    sem = {r for r in rotulos if r in ("lideranca", "semnomes", "equipe pedido", "equipe queda", "plataforma") or r.startswith(("convite", "titular"))}
    if p.banco >= 69:
        achados = [(x["rotulo"], x["funcao"], ASSUNTO.search(json.dumps(x["resposta"], ensure_ascii=False)).group()) for x in p.chamadas() if x["rotulo"] in sem and x["resposta"] and ASSUNTO.search(json.dumps(x["resposta"], ensure_ascii=False))]
        p.igual(f"Gastos: 0 menção nas respostas de {len(sem)} aparelhos sem a permissão", achados, [])
        p.igual("Gastos: 0 menção nas telas de quem não tem a permissão", [(t["perfil"], t["rota"]) for t in p.telas if t["perfil"].split(",")[0] in ("Liderança", "Sem nomes", "Consulta", "Plataforma") and ASSUNTO.search(t["texto"])], [])
        p.igual("Gastos: 0 menção nas planilhas de quem não tem a permissão", [k for k, t in p.csvs.items() if k.startswith(("lideranca", "semnomes", "consulta", "plataforma")) and ASSUNTO.search(t)], [])
    c = p.chamadas()
    p.igual(f"0 resposta 5xx em {len(c)} chamadas", [(x["rotulo"], x["funcao"]) for x in c if x["status"] >= 500], [])
    recusas = {}
    for x in c:
        if 400 <= x["status"] < 500:
            k = f"{x['funcao']} {(x['resposta'] or {}).get('message')}"
            recusas.setdefault(k, set()).add(x["rotulo"])
    p.e["recusas"] = {k: sorted(v) for k, v in recusas.items()}
    p.igual("0 violação de CSP", [e for e in p.erros if "csp-violacao" in e["texto"] or "Content Security Policy" in e["texto"]], [])
    # CEP sem resposta, queda simulada, recusa do banco e, antes da migração 70, a população que o banco não tem
    esperados = re.compile("ERR_TIMED_OUT|ERR_EMPTY_RESPONSE|status of 400" + ("|status of 404" if p.banco < 70 else ""))
    # e, antes da 77, 1 resposta 404 ao pedir o código da senha: a função não existe
    sem_codigo = next((e for e in p.erros if p.banco < 77 and e["aparelho"] == "esqueci" and "status of 404" in e["texto"] and e["url"].endswith("/rpc/senha_codigo_pedir")), None)
    # e, antes da 79, o 404 dos perfis do lugar em Incluir acesso: a tela cai para a lista antiga
    sem_perfis = [e for e in p.erros if p.banco < 79 and "status of 404" in e["texto"] and e["url"].endswith("/rpc/plataforma_perfis")]
    p.igual("0 erro no console fora do que o roteiro provoca", sorted({e["texto"][:120] for e in p.erros if not esperados.search(e["texto"]) and e is not sem_codigo and e not in sem_perfis}), [])
    p.igual("0 pedido para fora do aparelho", sorted(k for k in p.enderecos if not re.search(r"127\.0\.0\.1|^(blob|data):", k)), ["https://viacep.com.br"])


def passo16_relogio(p):
    """O roteiro não consegue esperar dias nem criar pessoa com papel de candidatura: estes ajustes vão direto no banco local.
    3 pessoas passam a ter entrado há 7, 14 e 30 dias, às 23h50 de São Paulo, e nasce 1 pessoa com papel de candidatura."""
    p.passo("Relógio (ajuste direto no banco local): entradas no limite de 7, 14 e 30 dias e 1 pessoa com papel de candidatura")
    ida = p.e["ids"]["a"]
    p.sql(f"""insert into pessoa (campanha_id, nome, nome_busca, celular_e164, municipio_cod, uf, papel, caminho, nivel)
      select '{ida}', 'Renata Alves Moreira', '', '+5511990000100', '3550308', 'SP', 'candidato', 'x', 0 where not exists (select 1 from pessoa where campanha_id = '{ida}' and papel = 'candidato');
      update pessoa p set entrada_em = ((now() at time zone 'America/Sao_Paulo')::date - x.dias + time '23:50') at time zone 'America/Sao_Paulo'
        from (values ('Igor Tavares Pinto', 7), ('Lívia Ramos Teles', 14), ('Rafael Dantas Moura', 30)) x(nome, dias) where p.nome = x.nome;""", escrever=True)
    pg = p.aparelho("total a")
    p.abrir(pg, "a")
    conferir.hoje(p, pg, "Relógio, Acesso total", ida)
    conferir.rede(p, pg, "Relógio, Acesso total", ida)
    # o gráfico de 30 dias: a soma escrita na legenda e a lista que ela abre
    p.ir(pg, "hoje")
    b = pg.locator("[data-soma-dias]")
    dita = nv.numero_do_texto(b.inner_text())
    b.click()
    lista = nv.total_da_janela(pg)[0]
    p.fechar_janelas(pg)
    p.igual("Relógio, entradas em 30 dias: gráfico = lista", dita, lista)
    pg.context.close()
    pg = p.aparelho("frente")
    p.abrir(pg, "frente")
    p.ver(pg, "Relógio, Frente", "candidaturas")
    conferir.organizacao(p, pg, "Relógio, Frente", ida, CANDIDATURAS["a"][1])
    pg.context.close()
    pg = p.aparelho("plataforma")
    p.abrir(pg, "plataforma")
    conferir.plataforma(p, pg, "Relógio, Plataforma")
    pg.context.close()


# perfil, tela, o que fotografar
CAPTURAS = [("a", "total", ["hoje", "rede?visao=lista", "rede?visao=rede", "rede?visao=mapa", "convites", "gestao", "equipe", "gastos", "simular", "historico"]), ("lideranca", "lideranca", ["hoje", "rede?visao=rede"]), ("financeiro", "financeiro", ["gastos"]),
            ("semnomes", "sem-nomes", ["hoje", "rede?visao=lista"]), ("frente", "frente", ["candidaturas", "marca"]), ("partido", "partido", ["candidaturas"]), ("plataforma", "plataforma", ["organizacoes", "plataforma_acessos"])]


def passo17_capturas(p):
    p.passo("Capturas das telas principais de cada perfil, 2 temas, 390 e 1366 px")
    pasta = p.saida / "capturas"
    pasta.mkdir(exist_ok=True)
    for largura, altura in ((390, 844), (1366, 900)):
        for tema in ("claro", "escuro"):
            def foto(pg, nome):
                pg.wait_for_timeout(250)
                pg.screenshot(path=str(pasta / f"{nome}-{largura}-{tema}.jpg"), type="jpeg", quality=80)
                larga = pg.evaluate("document.documentElement.scrollWidth - innerWidth")
                p.caso(f"captura {nome} {largura} {tema}: sem rolagem lateral", larga <= 0, larga)
            pg = p.aparelho("convite captura", largura, altura, tema)
            pg.goto(WEB + p.e["slugs"]["pessoas_a"][2])
            pg.wait_for_selector("form.form-convite")
            foto(pg, "convite")
            pg.goto(WEB + "app/entrar.html")
            pg.wait_for_selector("#senha")
            foto(pg, "entrar")
            pg.context.close()
            for chave, nome, rotas in CAPTURAS:
                pg = p.aparelho(chave + " captura", largura, altura, tema)
                p.abrir(pg, chave)
                for r in rotas:
                    p.ir(pg, r)
                    foto(pg, f"{nome}-{r.replace('?visao=', '-')}")
                pg.context.close()


TEMPO = [("a", "Acesso total", ["hoje", "rede?visao=lista", "rede?visao=lista&grupo=liderancas", "rede?visao=lista&busca=almeida", "rede?visao=rede", "rede?visao=mapa", "convites", "equipe", "metas", "simular", "aliados", "gastos", "planilhas", "historico", "ajustes"]),
         ("lideranca", "Liderança", ["hoje", "rede?visao=lista", "rede?visao=rede", "rede?visao=mapa", "convites"]), ("frente", "Frente", ["candidaturas"]), ("plataforma", "Plataforma", ["organizacoes", "plataforma_historico"])]
PRONTA = "!document.querySelector('[aria-busy=true], [data-estado=carregando]') && !!document.querySelector('.conteudo h1')"


def tempo(p):
    """bloco à parte (rodar.mjs --tempo): enche a candidatura A e mede cada tela aberta do zero, 5 vezes, com a mediana"""
    ida = p.e["ids"]["a"]
    for n in p.quantas:
        p.passo(f"Tempo com {n} pessoas")
        t0 = time.monotonic()
        subprocess.run([f"{PG}/psql", "-X", "-q", "-o", os.devnull, "-v", "ON_ERROR_STOP=1", "-v", f"campanha={ida}", "-v", f"quantas={n}", "-h", "127.0.0.1", "-p", "5479", "-U", "postgres", "-d", f"multiplica_{p.banco}", "-f", str(RAIZ / "integracao" / "gerar.sql")], check=True, env={**os.environ, "PGCLIENTENCODING": "UTF8"})
        print(f"  gerado em {time.monotonic() - t0:.0f} s; na rede: {p.um((conferir.consulta('rede_total') % ida))}")
        medidas = p.e.setdefault("tempo", {}).setdefault(str(n), [])
        medidas.clear()
        for chave, perfil, rotas in TEMPO:
            pg = p.aparelho(f"tempo {chave}")
            p.abrir(pg, chave)
            for r in rotas:
                vezes, ruim = [], []
                for v in range(5):
                    m, t0 = p.marca(), time.monotonic()
                    pg.goto(WEB + f"app/app.html?m={n}{v}#/{r}")
                    pg.wait_for_function(PRONTA)
                    ms = (time.monotonic() - t0) * 1000
                    pg.wait_for_load_state("networkidle")  # a chamada que a tela faz por trás termina antes da próxima medida
                    pg.wait_for_timeout(50)
                    todas = p.chamadas(m, rotulo=pg.rotulo)
                    ruim += [f"{x['funcao']} {x['status']} {(x['resposta'] or {}).get('code')} em {x['ms']:.0f} ms" for x in todas if x["status"] != 200]
                    c = [x for x in todas if x["funcao"] not in ("conta_minha", "meus_acessos")]
                    vezes.append((ms, max(c, key=lambda x: x["ms"]) if c else None, len(c)))
                vezes.sort(key=lambda x: x[0])
                ms, pior, quantas = vezes[2]
                medidas.append({"perfil": perfil, "tela": r, "pronta_ms": round(ms), "chamadas": quantas, "pior": pior and pior["funcao"], "pior_ms": pior and round(pior["ms"]), "pior_kb": pior and round(pior["bytes"] / 1024)})
                print("  ", medidas[-1])
                nome = f"tempo, {n} pessoas, {perfil}, {r}: todas as chamadas com 200"
                p.caso(nome, not ruim, ruim)
            # planilha inteira, em páginas de 10.000 linhas: o maior download
            if chave == "a":
                p.ir(pg, "rede?visao=lista")
                m, t0 = p.marca(), time.monotonic()
                try:
                    _, csv = p.baixar(pg, lambda: pg.locator(".rede-topo [data-baixar]").click())
                    linhas = len(nv.linhas_csv(csv)) - 1
                except Exception:
                    linhas = -1
                c = p.chamadas(m, funcao="planilha_pagina")
                medidas.append({"perfil": perfil, "tela": "Baixar planilha da Rede", "pronta_ms": round((time.monotonic() - t0) * 1000), "chamadas": len(c), "pior": "planilha_pagina", "pior_ms": round(max(x["ms"] for x in c)) if c else None, "pior_kb": round(c[-1]["bytes"] / 1024) if c else None})
                print("  ", medidas[-1])
                nome = f"tempo, {n} pessoas: linhas da planilha = banco"
                p.igual(nome, linhas, p.um(conferir.consulta("rede_total") % ida))
                p.igual(f"tempo, {n} pessoas: páginas da planilha", len(c), -(-linhas // 10000))
                p.igual(f"tempo, {n} pessoas: cada página entrou no Histórico, e a soma é a do arquivo", p.um(f"select sum((x.detalhe->>'linhas')::int) from (select detalhe from auditoria where campanha_id = '{ida}' and acao = 'planilha' and alvo_id = 'pessoas' order by quando desc limit {len(c)}) x"), linhas)
                if len(c) > 1:
                    cancelar_planilha(p, pg, n)
            pg.context.close()
        p.guardar()
    p.csvs.clear()


def arvore(p):
    """bloco à parte, depois da sonda, com a conta presa à região que ela cria: alto = soma dos ramos = pessoas na árvore = Lista = banco"""
    ida, fora_dela = p.e["ids"]["a"], "not exists (select 1 from regiao_municipio m join regiao r on r.id = m.regiao_id where r.campanha_id = p.campanha_id and m.municipio_cod = {}.municipio_cod)"
    certo = p.um((conferir.consulta("rede_total", " and not " + fora_dela.format("p")) % ida))
    de_fora = p.um((conferir.consulta("rede_total", " and not " + fora_dela.format("p") + " and exists (select 1 from pessoa i where i.id = p.indicado_por and " + fora_dela.format("i") + ")") % ida))
    p.conta("preso", "sonda.regiao@exemplo.com.br", "regiao-da-sonda-2026")
    p.passo("Perfil preso à região: Quem trouxe quem, ramo a ramo, e a Lista")
    pg = p.aparelho("preso", 390, 844)
    p.abrir(pg, "preso")
    d = p.ver(pg, "Preso à região", "rede?visao=rede")
    p.caso("Preso à região: há gente trazida por pessoa de fora", de_fora > 0, f"{de_fora} de {certo}")
    if p.banco >= 66:
        nv.abrir_arvore(pg)
        r = pg.evaluate(nv.LER_ARVORE)
        p.igual("Preso à região: alto = soma dos ramos = pessoas na árvore = banco", d["contagem"], r["total"], len(r["nos"]), certo)
        p.igual("Preso à região: cada ramo soma o próprio número", r["ruins"], [])
        p.caso("Preso à região: o grupo diz de onde vieram", any("de fora da sua área" in g for g in r["grupos"]), r["grupos"])
    else:
        p.igual("Preso à região: alto = banco", d["contagem"], certo)
        p.caso("Preso à região, banco sem o grupo: a tela diz quantas não aparecem", re.search(r"não aparece|fora da árvore", d["texto"]), d["texto"][:400])
        p.igual("Preso à região, banco sem o grupo: nenhum grupo", pg.locator(".no.grupo").count(), 0)
    p.igual("Preso à região: a Lista tem o mesmo total", p.ver(pg, "Preso à região", "rede?visao=lista")["contagem"], certo)
    lidas = pg.locator("td[data-rotulo='Quem trouxe']").all_inner_texts()
    if p.banco >= 64 and certo <= 50:  # antes da 64, o banco ainda dizia o nome de quem está fora
        p.igual("Preso à região: a Lista diz pessoa de fora só em quem veio por ela", sum(nv.FORA in x for x in lidas), de_fora)
    if certo <= 50:
        p.igual("Preso à região: Quem trouxe só fica vazio em quem está no topo da rede", sum(not x.strip() for x in lidas), p.um((conferir.consulta("rede_total", " and p.indicado_por is null and not " + fora_dela.format("p")) % ida)))
    p.igual("Preso à região: nenhum rótulo sem valor à vista", pg.evaluate(nv.ROTULO_SOZINHO), [])
    pg.context.close()


def cancelar_planilha(p, pg, n):
    p.passo(f"Planilha com {n} pessoas: o progresso fica à vista e Cancelar para o download")
    baixados, m = [], p.marca()
    pg.on("download", lambda x: baixados.append(x))
    pg.locator(".rede-topo [data-baixar]").click()
    d = pg.locator("dialog.janela[open]")
    d.locator(".baixando").wait_for()
    p.caso("planilha em páginas: o progresso diz quantas linhas de quantas", re.search(r"^[\d.]+ de [\d.]+ linhas\.$", d.locator("[role=status]").inner_text()), d.locator("[role=status]").inner_text())
    d.get_by_role("button", name="Cancelar").click()
    nv.aviso(pg, "Download cancelado")
    pg.wait_for_timeout(2500)
    p.igual("planilha em páginas: cancelada, nenhum arquivo", len(baixados), 0)
    p.caso("planilha em páginas: cancelada, o resto das páginas não é pedido", len(p.chamadas(m, funcao="planilha_pagina")) < -(-n // 10000), len(p.chamadas(m, funcao="planilha_pagina")))


# as funções que gravam: a conta daqui, separada da lista de web/js/rpc.js
GRAVAM = {"convite_cadastrar", "titular_pedir", "conta_nome_mudar", "senha_trocar", "pessoa_acao", "pessoa_trocar_indicador", "titular_atender", "regiao_criar", "regiao_mudar", "regiao_municipio_incluir", "regiao_municipio_tirar",
          "link_criar", "link_mudar", "link_final_mudar", "link_desativar", "link_reativar", "perfil_criar", "perfil_mudar", "equipe_incluir", "equipe_mudar", "equipe_senha_nova", "equipe_pedido_aprovar", "equipe_pedido_recusar", "gasto_incluir", "gasto_mudar",
          "gasto_aprovar", "pagamento_incluir", "meta_gravar", "meta_tirar", "campanha_ajustar", "aliado_gravar", "aliado_tirar", "cenario_gravar", "cenario_tirar", "organizacao_campanha_incluir", "organizacao_ajustar",
          "organizacao_candidatura_criar", "organizacao_candidatura_ajustar", "plataforma_organizacao_criar", "plataforma_organizacao_mudar", "plataforma_candidatura_mudar", "plataforma_acesso_incluir", "plataforma_acesso_tirar",
          "plataforma_senha_nova", "plataforma_admin_incluir", "plataforma_admin_tirar", "senha_codigo_pedir", "senha_codigo_usar"}


def passo7b_pedidos(p):
    """link de equipe: a pessoa pede, a equipe aprova, a senha aparece 1 vez, a pessoa entra e troca. Outra é recusada."""
    ida = p.e["ids"]["a"]
    p.passo("Renata Alves: cria o convite de equipe e muda o nome e a validade dele")
    pg = p.aparelho("total a")
    p.abrir(pg, "a")
    p.ir(pg, "convites")
    pg.locator("[data-acao=criar-link]").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("[name=tipo][value=equipe]").check()
    d.locator("#lk-perfil option", has_text="Consulta").wait_for(state="attached")
    d.locator("#lk-perfil").select_option(label="Consulta")
    d.locator("#lk-rotulo").press_sequentially("Equipe de rua")
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('Livre')")
    slug = d.locator("#lk-slug").input_value()
    d.get_by_role("button", name="Criar convite").click()
    cartao = pg.locator(f"[data-link={slug}]")
    cartao.wait_for()
    cartao.get_by_role("button", name="Mudar convite").click()
    d.locator("#lm-rotulo").fill("Equipe de bairro")
    d.locator("#lm-validade").fill("2030-12-31")
    d.get_by_role("button", name=re.compile("^Gravar")).click()
    nv.aviso(pg, "gravado")
    p.igual("convite mudado: nome e último dia em São Paulo, no banco", p.sql(f"select rotulo || ' ' || (validade at time zone 'America/Sao_Paulo')::date from link where slug = '{slug}'"), "Equipe de bairro 2030-12-31")
    for i, (nome, celular, email) in enumerate((("Rosa Equipe Nova", "11990000401", "rosa@exemplo.com.br"), ("Raul Equipe Nova", "11990000402", "raul@exemplo.com.br"))):
        p.passo(f"Convite de equipe: {nome} se cadastra com o e-mail")
        cv = p.aparelho(f"equipe pedido", 390, 844)
        cv.goto(WEB + slug)
        cv.wait_for_selector("form.form-convite")
        if not i:
            p.caso("convite de equipe: a tela diz que a equipe confirma o acesso", "a equipe confirma o seu acesso" in cv.locator("form.form-convite").inner_text())
        cv.get_by_label("Nome completo").fill(nome)
        cv.get_by_label("Celular com WhatsApp").press_sequentially(celular)
        cv.get_by_label("E-mail").fill(email)
        nv.escolher_cidade(cv, "campinas", "Campinas")
        nv.aceitar(cv)
        cv.locator("form button[type=submit]").click()
        cv.locator("[data-espera]").wait_for()
        cv.context.close()
    p.igual("convite de equipe: 2 pedidos abertos e nenhum acesso", p.sql(f"select (select count(*) from pedido_acesso where campanha_id = '{ida}' and situacao = 'aberto') || ' ' || (select count(*) from conta where email in ('rosa@exemplo.com.br', 'raul@exemplo.com.br'))"), "2 0")
    p.passo("Renata Alves: vê os 2 pedidos em Gestão, aprova 1 e recusa 1")
    d2 = p.ver(pg, "Acesso total com pedidos", "gestao")
    p.caso("Gestão: o cartão Equipe diz 2 pedidos de acesso", "2 pedidos de acesso" in d2["texto"], d2["texto"][:300])
    p.igual("Gestão: 1 chamada de resumo", [x["funcao"] for x in d2["chamadas"] if x["funcao"] not in ("conta_minha", "meus_acessos")], ["gestao_resumo"])
    # da versão 9 em diante, "Fazer agora" traz os pedidos e o botão leva até eles; na versão 8 a tarefa não vem
    p.ver(pg, "Acesso total com pedidos", "hoje")
    tarefa = pg.locator(".conteudo .fazer li", has_text="acesso à equipe")
    p.igual("Hoje: tarefas de pedido de acesso, conforme a versão do banco", tarefa.count(), 1 if p.banco >= 52 else 0)
    if tarefa.count():
        p.caso("Hoje: a tarefa diz 2 pedidos", tarefa.inner_text().startswith("2 pedidos de acesso"), tarefa.inner_text())
        tarefa.get_by_role("button", name="Abrir os pedidos").click()
        pg.locator("[data-pedido]", has_text="Rosa").wait_for()
        p.igual("Hoje: o botão chega a Equipe com os 2 pedidos na tela", pg.locator("[data-pedido]").count(), 2)
    else:
        p.ir(pg, "equipe")
    pg.locator("[data-pedido]", has_text="Rosa").get_by_role("button", name="Aprovar").click()
    d.get_by_role("button", name="Aprovar o acesso").click()
    p.inicial(pg, "rosa", "rosa@exemplo.com.br")
    pg.locator("[data-pedido]", has_text="Raul").get_by_role("button", name="Recusar").click()
    esperar_banco(p, pg, f"select count(*) from pedido_acesso where campanha_id = '{ida}' and situacao = 'aberto'", 0, "os 2 pedidos foram decididos")
    p.igual("recusado: sem conta e sem e-mail guardado no pedido", p.sql("select (select count(*) from conta where email = 'raul@exemplo.com.br') || ' ' || (select count(*) from pedido_acesso where email = 'raul@exemplo.com.br')"), "0 0")
    pg.context.close()
    p.passo("Rosa: entra com a senha inicial e troca")
    pg = p.aparelho("equipe pedido")
    p.primeiro_acesso(pg, "rosa")
    p.caso("pedido aprovado: a pessoa chega em Hoje com a senha dela", nv.titulo(pg) == "Hoje", nv.titulo(pg))
    pg.context.close()


def caixa():
    """o que chegou ao correio de prova, depois de levar a fila do banco"""
    with urllib.request.urlopen(CORREIO + "/caixa") as r:
        return json.loads(r.read())


def passo7c_senha_por_codigo(p):
    """Esqueci a senha: o código chega por e-mail, vale 1 vez, grava a senha nova e encerra as sessões"""
    c = p.e["contas"]["rosa"]
    antiga = p.aparelho("equipe pedido antiga")
    p.abrir(antiga, "rosa")
    p.passo("Rosa: esquece a senha e pede o código")
    pg = p.aparelho("esqueci", 390, 844)
    pg.goto(WEB + "app/entrar.html")
    pg.get_by_label("E-mail").fill(c["email"])
    pg.get_by_role("button", name="Esqueci a senha").click()
    form = pg.locator("[data-senha-codigo]")
    form.get_by_role("button", name="Enviar código").click()
    if p.banco < 77:  # a web nova no banco que ainda não tem a função
        pg.wait_for_function("document.querySelector('[data-senha-codigo] [role=alert]').textContent.length > 0")
        p.igual("banco antigo: a tela manda falar com a equipe", form.locator("[role=alert]").inner_text(), "Peça uma senha nova a quem administra a sua equipe.")
        pg.context.close()
        antiga.context.close()
        return
    campo = form.get_by_label("Código de 6 números")
    campo.wait_for()
    p.caso("código: a tela não traz a nota do exemplo", "000000" not in form.inner_text())
    chegou = caixa()
    dela = [x for x in chegou if x["to"] == [c["email"]]]
    p.igual("e-mail: Rosa recebeu 1 aviso de conta e 1 código", len(dela), 2)
    p.caso("e-mail: a senha inicial não vai em nenhum", not any(k["inicial"] in json.dumps(chegou, ensure_ascii=False) for k in p.e["contas"].values()))
    nomes = [FRENTE, PARTIDO, *(x for v in CANDIDATURAS.values() for x in v[:2]), "Rosa Equipe"]
    p.igual("e-mail: nenhum cita candidatura, Frente, partido nem pessoa", [n for n in nomes if n in json.dumps(chegou, ensure_ascii=False)], [])
    codigo = re.search(r"\b\d{6}\b", dela[-1]["text"]).group()
    nova = p.senha_nova("rosa")
    campo.fill(f"{(int(codigo) + 1) % 1000000:06d}")
    form.locator("input[autocomplete=new-password]").fill(nova)
    form.get_by_role("button", name="Gravar a senha nova").click()
    pg.wait_for_function("document.querySelector('[data-senha-codigo] [role=alert]').textContent.length > 0")
    p.caso("código errado: recusado, e a senha antiga continua", "código" in form.locator("[role=alert]").inner_text().lower() and p.um("select count(*) from sessao s join conta c on c.id = s.conta_id where c.email = 'rosa@exemplo.com.br' and s.encerrada_em is null") > 0)
    campo.fill(codigo)
    form.get_by_role("button", name="Gravar a senha nova").click()
    nv.esperar_tela(pg)
    c["senha"] = nova
    p.guardar()
    p.igual("código certo: grava a senha e entra", nv.titulo(pg), "Hoje")
    p.igual("código usado: não sobra código guardado que valha", p.um("select count(*) from senha_codigo where usado_em is null"), 0)
    p.passo("Rosa: a sessão aberta com a senha antiga termina")
    antiga.goto(WEB + "app/app.html#/hoje")
    antiga.reload()
    antiga.wait_for_url(re.compile(r"entrar\.html\?sessao=terminou"))
    p.caso("senha nova: as sessões antigas terminam", True)
    p.caso("registro das chamadas: o código e a senha não ficam escritos", codigo not in "".join(json.dumps(x["args"]) for x in p.chamadas(funcao="senha_codigo_usar")) and len(p.chamadas(funcao="senha_codigo_usar")) == 2)
    antiga.context.close()
    pg.context.close()


def passo11b_consulta(p):
    """perfil que vê os dados e não edita: nenhum botão de gravar, e o banco recusa a gravação"""
    p.passo("Perfil Consulta: vê os nomes e não acha botão que grave")
    pg = p.aparelho("consulta")
    p.primeiro_acesso(pg, "consulta")
    for r in ("hoje", "rede?visao=lista", "convites", "gestao", "metas", "simular", "aliados", "equipe", "perfis", "historico", "ajustes", "planilhas"):
        d = p.ver(pg, "Consulta", r)
        gravam = pg.locator(".conteudo button:visible").filter(has_text=re.compile("^(Criar|Incluir|Mudar|Pausar|Reativar|Atender|Aprovar|Recusar|Tirar|Gravar|Registrar)")).all_inner_texts()
        p.igual(f"Consulta, {r}: nenhum botão de gravar", gravam, [])
        p.caso(f"Consulta, {r}: abre", not pg.locator("[data-estado=sem-permissao], [data-estado=erro]").count(), d["texto"][:160])
    p.igual("Consulta: nenhuma recusa do banco nas telas", sorted({x["funcao"] for x in p.chamadas(rotulo="consulta") if x["status"] != 200}), [])
    pg.context.close()


def passo13b_espera(p):
    p.passo("Entrar: 5 erros seguidos, a tela conta a espera e libera o botão")
    pg = p.aparelho("espera", 390, 844)
    pg.goto(WEB + "app/entrar.html")
    pg.get_by_label("E-mail").fill("ninguem@exemplo.com.br")
    ok = pg.locator("#entrar-ok")
    for i in range(5):
        m = p.marca()
        pg.locator("#senha").fill(f"senha-errada-{i}")
        ok.click()
        while not p.chamadas(m, funcao="entrar"):
            pg.wait_for_timeout(50)
        pg.wait_for_timeout(150)
    s = p.chamadas(m, funcao="entrar")[-1]["resposta"].get("espere_segundos")
    texto = pg.locator("[data-espera]").inner_text()
    p.caso("espera: o banco manda os segundos, a tela conta e segura o botão", s and "Espere" in texto and ok.is_disabled(), f"{s} s, {texto}")
    pg.wait_for_function("!document.querySelector('#entrar-ok').disabled", timeout=(s + 5) * 1000)
    p.caso("espera: no fim, o botão volta", "já pode tentar" in pg.locator("[data-espera]").inner_text())
    pg.context.close()


def passo18_final_do_link(p):
    """o final do link muda pela tela, o antigo segue com cadastro e tudo, e quem já tem login recebe 1 e-mail do acesso novo"""
    if p.banco < 83:
        return
    for chave, rota, tabela in (("a", "ajustes", "campanha"), ("frente", "convites", "organizacao")):
        onde = f"campanha where id = '{p.e['ids']['a']}'" if chave == "a" else "organizacao where tipo = 'frente'"
        antigo, novo = p.sql(f"select slug from {onde}"), f"final-novo-{chave}"
        p.passo(f"Final do link ({tabela}): muda pela tela, e o antigo continua a abrir")
        pg = p.aparelho(f"final {chave}")
        p.abrir(pg, chave)
        p.ir(pg, rota)
        pg.get_by_role("button", name="Mudar o final do link").first.click()
        d = pg.locator("dialog.janela[open]")
        d.get_by_label("Final do link").fill(p.sql(f"select slug from campanha where id = '{p.e['ids']['c']}'"))
        d.get_by_role("button", name="Gravar o link").click()
        pg.wait_for_function("document.querySelector('dialog[open] form [role=alert]').textContent.includes('já foi de outro convite')")
        p.caso(f"{tabela}: final de outra candidatura é recusado, com o motivo", True)
        d.get_by_label("Final do link").fill(novo)
        d.get_by_role("button", name="Gravar o link").click()
        nv.aviso(pg, "Link mudado")
        p.igual(f"{tabela}: o final novo está no banco e na tela", [p.sql(f"select slug from {onde}"), novo in pg.locator(".conteudo .link-endereco").first.inner_text()], [novo, True])
        p.igual(f"{tabela}: a mudança está na auditoria", p.sql(f"select detalhe ->> 'antes' from auditoria where acao = 'link_final_mudar' and alvo_id = '{novo}'"), antigo)
        pg.context.close()
        cv = p.aparelho(f"final antigo {chave}", 390, 844)
        for s in (antigo, novo):
            cv.goto(WEB + s)
            cv.wait_for_function("document.querySelector('form.form-convite') || /para candidaturas|não existe/.test(document.querySelector('#convite').innerText)")
            p.caso(f"{tabela}: o final {'antigo' if s == antigo else 'novo'} abre o convite pela tela", "não existe" not in cv.locator("#convite").inner_text() and (chave != "a" or cv.locator("form.form-convite").count() == 1))
        cv.context.close()
    p.passo("Acesso novo: quem já tem login recebe 1 e-mail, sem senha e sem código")
    # conta que não é pessoa cadastrada: a sonda procura pessoa da candidatura A nas respostas da C
    email = p.e["contas"]["queda"]["email"]
    antes = len([x for x in caixa() if x["to"] == [email]])
    pg = p.aparelho("acesso novo")
    p.abrir(pg, "c")
    p.ir(pg, "equipe")
    pg.locator("[data-acao=incluir-pessoa]").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#eq-nome").fill("Queda Teste")
    d.locator("#eq-email").fill(email)
    d.locator("#eq-perfil").select_option(label="Acesso total")
    d.get_by_role("button", name="Incluir", exact=True).click()
    d.locator("[data-aviso]").wait_for()
    p.caso("acesso novo: a janela diz que o e-mail saiu, sem senha", "acesso novo" in d.inner_text() and d.locator(".senha-caixa").count() == 0)
    dela = [x for x in caixa() if x["to"] == [email]][antes:]
    p.igual("acesso novo: 1 e-mail", len(dela), 1)
    t = dela[0]["text"]
    p.caso("acesso novo: o e-mail diz o perfil, a candidatura e a entrada, sem código", all(x in t for x in ("Perfil: Acesso total.", f"candidatura de {CANDIDATURAS['c'][1]}", "/entrar")) and not re.search(r"\d{6}", t) and FRENTE not in t and PARTIDO not in t, t)
    pg.context.close()


BLOCOS = [passo1_plataforma, passo2_organizacoes, passo3_partidos, passo4_preparar, passo5_convite, passo6_lideranca, passo7_total, passo7b_pedidos, passo7c_senha_por_codigo, passo8_perfis, passo9_titular, passo10_queda,
          passo11_semnomes, passo11b_consulta, passo12_organizacao, passo13_sessao, passo13b_espera, passo14_longa, passo15_varreduras, passo16_relogio, passo17_capturas, passo18_final_do_link]
A_PARTE = [arvore, tempo]  # só quando chamado pelo nome


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--banco", type=int, required=True)
    a.add_argument("--saida", required=True)
    a.add_argument("--sem-longa", action="store_true")
    a.add_argument("--quantas", default="3000,30000")
    a.add_argument("blocos", nargs="*")
    o = a.parse_args()
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="chrome", args=["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"])
        p = Prova(b, o.banco, o.saida)
        p.sem_longa, p.longas = o.sem_longa, []
        p.quantas = [int(x) for x in o.quantas.split(",")]
        for bloco in [*BLOCOS, *(x for x in A_PARTE if x.__name__ in o.blocos)]:
            if o.blocos and not any(bloco.__name__.startswith(x) for x in o.blocos):
                continue
            print(f"\n-- {bloco.__name__}")
            try:
                bloco(p)
            except Exception as e:
                p.caso(f"{bloco.__name__} parou", False, " | ".join(str(e).splitlines()[:8]) + " em " + str([f"{f.name}:{f.lineno}" for f in traceback.extract_tb(e.__traceback__) if "integracao" in f.filename]))
                for i, c in enumerate(b.contexts):
                    for pg in c.pages:
                        try:
                            pg.screenshot(path=str(p.saida / f"parou-{bloco.__name__}-{i}.png"))
                        except Exception as x:  # página travada: a rodada segue até a soma das conferências
                            print(f"  sem captura de {pg.url}: {str(x).splitlines()[0]}")
                    c.close()
                break  # o próximo bloco depende deste
        p.terminar(o.blocos)
        p.guardar()
        b.close()
    falhas = [c for c in p.casos if not c[1]]
    print(f"\nBanco {o.banco}. Passos: {len(p.passos)}. Conferências: {len(p.casos)}, passaram {len(p.casos) - len(falhas)}, falharam {len(falhas)}. Aberturas presas pelo servidor local: {len(p.segurados)} {p.segurados or ''}")
    for c, nome, ok, detalhe in p.defeitos:
        print(f"  {'passou' if ok else 'DEFEITO DO BANCO'} {c} {nome}: {detalhe}")
    for f in falhas:
        print(f"  FALHA {f[0]}: {f[2][:300]}")
    vistos = {}
    for e in p.erros:
        vistos.setdefault(e["texto"][:160], []).append(f"{e['aparelho']} {e['tela'][len(WEB):]}")
    for t, onde in vistos.items():
        print(f"  console ({len(onde)}): {t} em {onde[:4]}")
    sys.exit(1 if falhas else 0)


if __name__ == "__main__":
    main()
