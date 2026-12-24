# integracao/roteiro.py
# O roteiro inteiro, pela tela, do banco vazio até a sessão terminada. rodar.mjs sobe a pilha e chama este arquivo.
# Uso: py -3.12 integracao/roteiro.py --banco 30 --saida <pasta> [--sem-longa] [bloco ...]
# Sem bloco, roda todos na ordem. Cada bloco guarda em estado.json o que o próximo precisa.
import argparse
import json
import re
import sys
import traceback

import conferir
from comum import Prova, WEB, nv
from playwright.sync_api import sync_playwright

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
        p.caso(f"{tipo}: entra na lista", nome_org in pg.locator(".conteudo").inner_text())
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
            p.caso(f"{org}: {urna} entra na lista", urna in pg.locator(".conteudo").inner_text())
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
    p.caso(f"Equipe: {nome} entra na lista", email in pg.locator(".conteudo").inner_text())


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
            p.passo("Renata Alves: cria o perfil Financeiro e o perfil sem dados pessoais")
            criar_perfil(p, pg, "Financeiro", ["gastos"], ["financeiro", "editar"])
            criar_perfil(p, pg, "Mobilização sem nomes", ["inicio", "pessoas", "mapa", "convites", "simular", "planilhas"], [])
            p.passo("Renata Alves: inclui 1 pessoa em cada perfil criado")
            incluir_equipe(p, pg, "financeiro", "Fabio Caixa Teste", "financeiro@exemplo.com.br", "Financeiro")
            incluir_equipe(p, pg, "semnomes", "Sonia Rua Teste", "semnomes@exemplo.com.br", "Mobilização sem nomes")
        pg.context.close()


# nome, celular, cidade, quem convidou (posição; 0 é o convite nomeado), extras
PESSOAS_A = [
    ("Marcos Vilela Prado", "11990000101", "São Paulo", 0, {}),
    ("Joana Peixoto Lima", "19990000102", "Campinas", 1, {"exibicao": "Jô Peixoto"}),
    ("Rafael Dantas Moura", "19990000103", "Americana", 2, {"rede": "@rafael.dantas"}),
    ("Beatriz Salles Rocha", "13990000104", "Santos", 3, {}),
    ("Otávio Brandão Reis", "11990000105", "São Paulo", 4, {"exibicao": "Tavinho"}),
    ("Miguel Lisboa Couto", "912000106", "Campinas", 5, {"pais": "PT"}),
    ("Helena Castro Nery", "19990000107", "Campinas", 6, {"cep": "13010111"}),
    ("Diego Farias Lobo", "12990000108", "São José dos Campos", 7, {}),
    ("Paula Menezes Cruz", "16990000109", "Ribeirão Preto", 8, {"exibicao": "Paulinha"}),
    ("Igor Tavares Pinto", "19990000110", "Americana", 2, {}),
    ("Lívia Ramos Teles", "19990000111", "Campinas", 2, {}),
    ("Nelson Aguiar Braga", "15990000112", "Sorocaba", 2, {}),
]
PESSOAS_B = [("Tânia Borges Leal", "19990000201", "Campinas", 0, {}), ("Vitor Hugo Seabra", "19990000202", "Campinas", 1, {}), ("Yara Fontes Dias", "19990000203", "Campinas", 2, {})]
PESSOAS_C = [("Wagner Pires Melo", "11990000301", "São Paulo", 0, {}), ("Zilda Ramos Couto", "11990000302", "Guarulhos", 1, {})]


def cadastrar(p, slug, pessoa, rotulo, enviar=True):
    nome, celular, cidade, _, x = pessoa
    pg = p.aparelho(rotulo, 390, 844, cep="ok" if x.get("cep") else "fora")
    pg.goto(WEB + slug)
    pg.wait_for_selector("form.form-convite")
    pg.get_by_label("Nome completo").fill(nome)
    if x.get("pais"):
        pg.get_by_label("País do celular").select_option(x["pais"])
    pg.get_by_label("Celular com WhatsApp").press_sequentially(celular)
    pg.locator("summary", has_text="Mais sobre você").click()
    if x.get("exibicao"):
        pg.get_by_label("Como quer aparecer").fill(x["exibicao"])
    if x.get("rede"):
        pg.locator(".rede-linha input").first.fill(x["rede"])
    pg.get_by_label("CEP da sua casa").press_sequentially(x.get("cep") or "13010000")
    if x.get("cep"):
        pg.wait_for_function("(c) => [...document.querySelectorAll('input')].some((i) => i.value.startsWith(c))", arg=cidade)
    else:
        pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('não respondeu')")
        nv.escolher_cidade(pg, cidade, cidade)
    pg.locator("[name=cons-cadastro]").check()
    if pg.locator("[name=cons-mensagens]").count():
        pg.locator("[name=cons-mensagens]").check()
    pg.locator("form button[type=submit]").click()
    return pg


def passo5_convite(p):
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


def passo6_lideranca(p):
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
    for rota in ("equipe", "gastos", "historico", "ajustes"):
        d = p.ver(pg, "Liderança", rota)
        p.caso(f"Liderança: {rota} não abre", "não abre" in d["texto"] or "sem permissão" in d["texto"].lower() or "acesso" in d["texto"].lower(), d["texto"][:200])
    fora = ids_de_pessoa(p, "lideranca") - ids_da_rede(p, joana) - {joana}
    # rede_abrir diz quem convidou a própria liderança: 1 pessoa acima, que ela já conhece pelo convite
    acima = p.sql(f"select indicado_por from pessoa where id = '{joana}'")
    p.igual("Liderança: de fora da rede dela, só quem a convidou, e só em rede_abrir", sorted(fora), [acima])
    p.igual("Liderança: quem a convidou só aparece em rede_abrir", sorted({x["funcao"] for x in p.chamadas(rotulo="lideranca") if acima in json.dumps(x["resposta"])}), ["rede_abrir"])
    pg.context.close()


def marcar(pg, nome):
    pg.locator(".conteudo tbody tr", has=pg.locator(".linha-abrir", has_text=re.compile(f"^{nome}$"))).locator("input[type=checkbox]").check()


def passo7_total(p):
    ida = p.e["ids"]["a"]
    pg = p.aparelho("total a")
    p.abrir(pg, "a")
    lista = pg.locator(".conteudo")
    p.passo("Acesso total: registra contato para 2 pessoas")
    p.ir(pg, "rede?visao=lista")
    for nome in ("Beatriz Salles Rocha", "Diego Farias Lobo"):
        marcar(pg, nome)
    lista.get_by_role("button", name="Registrar contato feito").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Como foi o contato").select_option("ligacao")
    d.get_by_label("Resultado").select_option("respondeu")
    d.get_by_role("button", name="Registrar contato", exact=True).click()
    esperar_banco(p, pg, f"select count(*) from contato_feito where campanha_id = '{ida}'", 2, "contato registrado 1 vez para cada pessoa")
    p.passo("Acesso total: marca 1 celular confirmado")
    p.ir(pg, "rede?visao=lista")
    marcar(pg, "Diego Farias Lobo")
    lista.get_by_role("button", name="Marcar celular confirmado").click()
    esperar_banco(p, pg, f"select count(*) from pessoa where campanha_id = '{ida}' and situacao = 'confirmado'", 1, "celular confirmado")
    p.passo("Acesso total: muda o papel de 1 pessoa para Liderança")
    p.ir(pg, "rede?visao=lista")
    marcar(pg, "Beatriz Salles Rocha")
    lista.get_by_role("button", name="Mudar papel").click()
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
    p.passo("Acesso total: grava a meta da candidatura")
    p.ir(pg, "hoje")
    pg.get_by_role("button", name="Gravar a meta").click()
    d.locator("#mt-pessoas").press_sequentially("40")
    d.get_by_role("button", name="Gravar a meta").click()
    esperar_banco(p, pg, f"select coalesce(meta_pessoas, 0) from campanha where id = '{ida}'", 40, "meta gravada")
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
    d.get_by_role("button", name="Criar cenário").click()
    pg.locator(".cenario-item", has_text="Conta de listas").wait_for()
    p.igual("cenário no banco", p.um(f"select count(*) from cenario where campanha_id = '{ida}'"), 1)
    pg.context.close()


def esperar_banco(p, pg, consulta, valor, nome, limite=15):
    """a gravação com Desfazer sai quando o aviso some: espera o banco chegar ao valor"""
    for _ in range(limite * 4):
        agora = p.um(consulta)
        if agora == valor:
            break
        pg.wait_for_timeout(250)
    p.igual(nome, agora, valor)


BLOCOS = [passo1_plataforma, passo2_organizacoes, passo3_partidos, passo4_preparar, passo5_convite, passo6_lideranca, passo7_total]


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--banco", type=int, required=True)
    a.add_argument("--saida", required=True)
    a.add_argument("--sem-longa", action="store_true")
    a.add_argument("blocos", nargs="*")
    o = a.parse_args()
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="chrome", args=["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"])
        p = Prova(b, o.banco, o.saida)
        p.sem_longa = o.sem_longa
        for bloco in BLOCOS:
            if o.blocos and not any(bloco.__name__.startswith(x) for x in o.blocos):
                continue
            print(f"\n-- {bloco.__name__}")
            try:
                bloco(p)
            except Exception as e:
                p.caso(f"{bloco.__name__} parou", False, " | ".join(str(e).splitlines()[:8]) + " em " + str([f"{f.name}:{f.lineno}" for f in traceback.extract_tb(e.__traceback__) if "integracao" in f.filename]))
                for i, c in enumerate(b.contexts):
                    for pg in c.pages:
                        pg.screenshot(path=str(p.saida / f"parou-{bloco.__name__}-{i}.png"))
                    c.close()
                break  # o próximo bloco depende deste
        p.terminar()
        b.close()
    falhas = [c for c in p.casos if not c[1]]
    print(f"\nBanco {o.banco}. Passos: {len(p.passos)}. Conferências: {len(p.casos)}, passaram {len(p.casos) - len(falhas)}, falharam {len(falhas)}.")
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
