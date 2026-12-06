# web/testes/navegador.py
# Teste de ponta a ponta no modo exemplo, com Playwright e o Chrome da máquina.
# Uso: py -3.12 web/testes/navegador.py
# Casos: convite completo, Frente sem partido, link nomeado, slug inexistente, celular repetido, ViaCEP fora do ar,
# entrada com cada perfil, senha errada, login sem acesso, cada número do Início abre a lista com o total igual,
# seleção e "Desfazer", filtro "x de y", Janela (arrastar de dentro para fora, Esc, Fechar, clique fora), estados.
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
import apoio  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
resultados = []


def caso(nome, ok, detalhe=""):
    resultados.append((nome, bool(ok), detalhe))
    print(("ok    " if ok else "FALHA ") + nome + (f"  ({detalhe})" if detalhe else ""))


def sem_rolagem(pg):
    return pg.evaluate("document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth")


def nova_pagina(b, largura=390, altura=844, viacep="ok", **kw):
    ctx = apoio.novo_contexto(b, largura, altura)
    apoio.preparar(ctx, viacep=viacep, **kw)
    pg = ctx.new_page()
    pg.erros = []
    pg.on("console", lambda m: m.type == "error" and pg.erros.append(m.text))
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    return ctx, pg


def entrar(pg, perfil, escolher=0):
    pg.goto(apoio.BASE + "entrar.html")
    pg.locator(".perfil-teste").filter(has=pg.locator("b", has_text=re.compile(f"^{perfil}$"))).click()
    pg.locator("#entrar-ok").click()
    # já estamos em entrar.html: espera o resultado do login, que é a escolha de acesso ou o app
    pg.wait_for_selector(".cartao-acesso, .conteudo h1")
    if escolher is not None and pg.locator(".cartao-acesso").count():
        pg.locator(".cartao-acesso").nth(escolher).click()
    pg.wait_for_selector(".conteudo h1")
    pg.wait_for_function("!document.querySelector('.conteudo [data-estado=carregando]')")


def teste_convite(b):
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")
    caso("convite passo 1: 'Paula te chamou'", pg.locator("h1").inner_text() == "Paula te chamou")
    caso("convite passo 1 sem rolagem em 390 x 844", sem_rolagem(pg))
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.wait_for_selector("form.form-convite")
    caso("convite passo 2 sem rolagem em 390 x 844", sem_rolagem(pg))
    caso("consentimentos nunca já marcados", pg.locator(".consentimentos input:checked").count() == 0)
    # envio vazio: não deixa enviar
    pg.locator("form button[type=submit]").click()
    caso("envio vazio fica no passo 2 e foca o nome", pg.evaluate("document.activeElement.closest('.campo')?.querySelector('label')?.textContent") == "Nome completo")
    pg.get_by_label("Nome completo").fill("maria da silva")
    cel = pg.get_by_label("Celular com WhatsApp")
    cel.press_sequentially("00")
    caso("DDD 00 mostra o erro na hora", "DDD 00 não existe" in pg.locator(".campo", has=cel).locator(".retorno").inner_text())
    cel.fill("")
    cel.press_sequentially("1981234567")
    caso("celular sem o 9 mostra o erro na hora", "começa com 9" in pg.locator(".campo", has=cel).locator(".retorno").inner_text())
    pg.locator("form button[type=submit]").click()
    caso("não envia com celular fora do formato", pg.locator("form.form-convite").count() == 1)
    cel.fill("")
    cel.press_sequentially("19991234567")
    caso("máscara do celular", cel.input_value() == "(19) 9 9123-4567", cel.input_value())
    pg.get_by_label("CEP da sua casa").press_sequentially("13010111")
    pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('Campinas - SP')")
    caso("CEP preenche a cidade", True)
    pg.locator("summary").click()
    rua = pg.get_by_label("Rua", exact=True)
    caso("rua travada quando o CEP traz rua", rua.input_value() == "Rua Barão de Jaguara" and rua.get_attribute("readonly") is not None)
    pg.get_by_label("E-mail").fill("Maria@Exemplo.COM")
    pg.get_by_label("Sem número").check()
    caso("passo 2 aberto: rede com @ como prefixo", pg.locator(".com-prefixo .prefixo").first.inner_text() == "@")
    usuario = pg.locator(".rede-linha input").first
    usuario.fill("https://www.tiktok.com/@maria")
    caso("rede recusa link de outra rede", "link é do TikTok" in pg.locator(".rede-linha .retorno").first.inner_text())
    usuario.fill("https://www.instagram.com/Maria.Silva/?igsh=x")
    caso("rede mostra como fica gravado", "@maria.silva" in pg.locator(".rede-linha .retorno").first.inner_text())
    pg.get_by_role("button", name="Incluir outra rede").click()
    sel2 = pg.locator(".rede-linha select").nth(1)
    caso("1 conta por rede: Instagram fica bloqueado na 2ª linha", sel2.locator("option[value=instagram]").is_disabled())
    pg.locator(".rede-linha").nth(1).get_by_role("button", name="Tirar").click()
    pg.locator("form button[type=submit]").click()
    caso("autorização do cadastro é obrigatória", "marque a autorização" in pg.locator(".erro-form").inner_text())
    pg.get_by_role("button", name="Ler o texto").click()
    caso("'Ler o texto' abre a janela do termo", pg.locator("dialog.janela[open]").count() == 1)
    pg.keyboard.press("Escape")
    pg.locator("[name=cons-cadastro]").check()
    pg.locator("form button[type=submit]").click()
    pg.wait_for_selector(".link-proprio .qr svg")
    caso("passo 3: 'Agora é a sua vez, Maria'", pg.locator("h1").inner_text() == "Agora é a sua vez, Maria")
    caso("passo 3: link próprio pelo nome", pg.locator("#meu-link").inner_text() == "teste.local/maria-da-silva")
    wa = pg.get_by_role("link", name="Multiplique aí").get_attribute("href")
    caso("passo 3: 'Multiplique aí' abre o WhatsApp com o texto e o link", wa.startswith("https://wa.me/?text=") and "maria-da-silva" in wa)
    caso("passo 3 sem rolagem em 390 x 844", sem_rolagem(pg))
    caso("convite sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_frente_e_nomeado(b):
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "joao-mendes")
    pg.wait_for_selector("h1.chamou")
    t1 = pg.locator("body").inner_text()
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.wait_for_selector("form.form-convite")
    t2 = pg.locator("body").inner_text()
    caso("Frente: mostra o nome do responsável", "Com o apoio de Marta Quintela" in t1)
    caso("Frente: nenhuma sigla de partido nos passos 1 e 2", not re.search(r"\b(PEX|PNX|Partido)\b", t1 + t2))
    pg.goto(apoio.BASE + "festa-do-peao")
    pg.wait_for_selector("h1.chamou")
    caso("link nomeado: só a candidatura, sem 'te chamou'", pg.locator("h1").inner_text() == "Entre na rede de Renata Lobo")
    ctx.close()


def teste_slug_inexistente(b):
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "nao-existe-este")
    pg.wait_for_selector("[data-estado=vazio]")
    caso("slug inexistente: mensagem clara", "Este convite não existe" in pg.locator("main").inner_text())
    caso("slug inexistente: sem erro de console e sem rolagem", not pg.erros and sem_rolagem(pg), "; ".join(pg.erros))
    pg.goto(apoio.BASE + "convite.html?c=paula-souza")
    pg.wait_for_selector("h1.chamou")
    caso("teste local por convite.html?c=<slug>", pg.locator("h1").inner_text() == "Paula te chamou")
    ctx.close()


def preencher_basico(pg, celular):
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.wait_for_selector("form.form-convite")
    pg.get_by_label("Nome completo").fill("Rita Moraes")
    pg.get_by_label("Celular com WhatsApp").press_sequentially(celular)


def teste_celular_repetido(b):
    cad = json.loads((RAIZ / "exemplo" / "cadastrados.json").read_text(encoding="utf-8"))
    celular, slug = list(cad["c-renata"].items())[5]  # uma apoiadora, não a candidata
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "paula-souza")
    preencher_basico(pg, celular[3:])
    pg.get_by_label("CEP da sua casa").press_sequentially("13010111")
    pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('Campinas - SP')")
    pg.locator("[name=cons-cadastro]").check()
    pg.locator("form button[type=submit]").click()
    pg.wait_for_selector(".link-proprio")
    caso("celular repetido: diz que já está na rede", "Este celular já está na rede" in pg.locator("main").inner_text())
    caso("celular repetido: mostra o link que a pessoa já tem", pg.locator("#meu-link").inner_text() == f"teste.local/{slug}", slug)
    ctx.close()


def teste_viacep_fora(b):
    ctx, pg = nova_pagina(b, viacep="fora")
    pedidos = []
    pg.on("request", lambda r: "viacep" in r.url and pedidos.append(r.url))
    pg.goto(apoio.BASE + "paula-souza")
    preencher_basico(pg, "19991234567")
    pg.get_by_label("CEP da sua casa").press_sequentially("13010111")
    pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('não respondeu')", timeout=15000)
    caso("ViaCEP fora: a tela diz e abre a lista", pg.locator("select#" + pg.get_by_label("Estado").get_attribute("id")).is_visible())
    caso("ViaCEP fora: 1 tentativa e 1 nova tentativa", len(pedidos) == 2, f"{len(pedidos)} pedidos")
    pg.get_by_label("Estado").select_option("SP")
    pg.get_by_label("Cidade", exact=True).press_sequentially("sao jose dos")
    pg.wait_for_selector("[role=option]")
    caso("busca de cidade sem acento", "São José dos Campos" in pg.locator("[role=listbox]:visible").inner_text())
    pg.locator("[role=option]", has_text="São José dos Campos").click()
    pg.get_by_label("CEP da sua casa").fill("")
    pg.locator("[name=cons-cadastro]").check()
    pg.locator("form button[type=submit]").click()
    pg.wait_for_selector(".link-proprio")
    caso("ViaCEP fora: o cadastro segue pela lista", pg.locator("h1").inner_text().startswith("Agora é a sua vez"))
    ctx.close()


def total_da_janela(pg):
    d = pg.locator("dialog.janela[open]")
    d.locator("[data-total]").wait_for()
    total = int(d.locator("[data-total]").get_attribute("data-total"))
    soma = d.locator("[data-soma]")
    return total, (int(soma.get_attribute("data-soma")) if soma.count() else None)


def fechar_janela(pg):
    pg.locator("dialog.janela[open]").last.get_by_role("button", name="Fechar").click()
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")


def conferir_numeros(pg, perfil):
    botoes = pg.locator(".conteudo button.numero")
    n = botoes.count()
    certos = 0
    for i in range(n):
        bt = botoes.nth(i)
        valor = int(bt.get_attribute("data-valor"))
        medida = bt.get_attribute("data-medida")
        bt.click()
        total, soma = total_da_janela(pg)
        alvo = total if (medida == "cidades" or soma is None) else soma
        certos += alvo == valor
        if alvo != valor:
            print(f"   {perfil}: número {i} vale {valor}, lista {alvo}")
        fechar_janela(pg)
    caso(f"{perfil}: cada número abre a lista com o total igual ({certos} de {n})", n > 0 and certos == n)
    return n


def teste_perfis(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    # senha errada e login sem acesso
    pg.goto(apoio.BASE + "entrar.html")
    pg.get_by_label("E-mail").fill("total@exemplo.com.br")
    pg.get_by_label("Senha").fill("errada")
    pg.locator("#entrar-ok").click()
    pg.wait_for_function("document.querySelector('.form-entrar [role=alert]').textContent.length > 0")
    caso("senha errada: mensagem própria", "não conferem" in pg.locator(".form-entrar [role=alert]").inner_text())
    pg.get_by_label("E-mail").fill("semacesso@exemplo.com.br")
    pg.get_by_label("Senha").fill("exemplo-2026")
    pg.locator("#entrar-ok").click()
    pg.wait_for_function("document.querySelector('.form-entrar [role=alert]').textContent.includes('acesso')")
    caso("login sem acesso: mensagem própria", "não tem acesso" in pg.locator(".form-entrar [role=alert]").inner_text())

    # Acesso total: 2 candidaturas, escolhe em cartões
    pg.goto(apoio.BASE + "entrar.html")
    pg.locator(".perfil-teste", has_text="Acesso total").click()
    caso("perfil para testar só preenche o formulário", pg.get_by_label("E-mail").input_value() == "total@exemplo.com.br" and "entrar.html" in pg.url)
    pg.locator("#entrar-ok").click()
    pg.wait_for_selector(".cartao-acesso")
    caso("mais de um acesso: escolha em cartões", pg.locator(".cartao-acesso").count() == 2)
    pg.locator(".cartao-acesso").first.click()
    pg.wait_for_selector(".conteudo h2:text('O que fazer agora')")
    destinos = pg.locator(".menu .menu-itens").first.inner_text().split("\n")
    caso("Acesso total: destinos Início, Pessoas, Mapa, Convites", [d for d in destinos if len(d) > 2] == ["Início", "Pessoas", "Mapa", "Convites"], str(destinos))
    caso("Acesso total: próxima ação primeiro", pg.locator(".conteudo h2").first.inner_text() == "O que fazer agora")
    conferir_numeros(pg, "Acesso total")
    # próximas ações, dias e fontes também abrem a lista com o total igual
    certos, total_itens = 0, 0
    for li in pg.locator(".fazer li").all():
        esperado = int(re.search(r"\d+", li.locator(".apoio").inner_text()).group())
        li.get_by_role("button").click()
        certos += total_da_janela(pg)[0] == esperado
        total_itens += 1
        fechar_janela(pg)
    for bt in pg.locator(".crescimento button").all()[-4:] + pg.locator(".linhas-simples .bt").all()[:2]:
        esperado = int(re.search(r"\d+", bt.inner_text()).group())
        bt.click()
        certos += total_da_janela(pg)[0] == esperado
        total_itens += 1
        fechar_janela(pg)
    caso(f"Acesso total: ações, dias e fontes abrem a lista com o total igual ({certos} de {total_itens})", certos == total_itens)

    # Janela
    numero = pg.locator(".conteudo button.numero").first
    numero.click()
    d = pg.locator("dialog.janela[open]")
    d.locator("[data-total]").wait_for()
    caixa = d.bounding_box()
    pg.mouse.move(caixa["x"] + 40, caixa["y"] + 30)
    pg.mouse.down()
    pg.mouse.move(5, 5, steps=5)
    pg.mouse.up()
    caso("Janela: arrastar de dentro para fora não fecha", d.count() == 1)
    pg.keyboard.press("Escape")
    caso("Janela: Esc fecha", pg.locator("dialog.janela[open]").count() == 0)
    caso("Janela: o foco volta para o número", pg.evaluate("document.activeElement.classList.contains('numero')"))
    numero.click()
    pg.locator("dialog.janela[open] [data-total]").wait_for()
    pg.mouse.click(5, 5)
    caso("Janela: clique fora fecha", pg.locator("dialog.janela[open]").count() == 0)
    numero.click()
    pg.locator("dialog.janela[open] [data-total]").wait_for()
    fechar_janela(pg)
    caso("Janela: 'Fechar' fecha", pg.locator("dialog.janela[open]").count() == 0)
    caso("nenhum painel lateral: só janela no centro", pg.evaluate("!document.querySelector('.gaveta, [class*=lateral], [class*=drawer]')"))

    # Lista: filtro "x de y", chip removível, seleção, barra de ação e Desfazer
    pg.locator(".conteudo button.numero", has_text="Celular confirmado").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("[data-total]").wait_for()
    sem_filtro = d.locator(".lista-resumo").inner_text()
    caso("lista sem filtro não mostra 'x de y'", not re.search(r"de \d", sem_filtro), sem_filtro)
    d.get_by_label("Papel").select_option("lideranca")
    pg.wait_for_function(r"/de \d/.test(document.querySelector('dialog[open] .lista-resumo').innerText)")
    caso("filtro ativo mostra 'x de y' e o chip", d.locator(".chip").count() == 1, d.locator(".lista-resumo").inner_text())
    d.locator(".chip button").click()
    pg.wait_for_function("!document.querySelector('dialog[open] .chip')")
    caso("chip tira o filtro", not re.search(r"de \d", d.locator(".lista-resumo").inner_text()))
    d.locator("tbody input[type=checkbox]").nth(0).check()
    d.locator("tbody input[type=checkbox]").nth(1).check()
    caso("seleção de várias linhas: barra única", d.locator(".barra-acao .quantas").inner_text() == "2 selecionadas")
    d.get_by_role("button", name="Registrar contato").click()
    pg.wait_for_selector(".aviso")
    caso("aviso com Desfazer", "Contato registrado para 2 pessoas" in pg.locator(".aviso").first.inner_text())
    pg.locator(".aviso").first.get_by_role("button", name="Desfazer").click()
    caso("Desfazer cancela", "Ação desfeita" in pg.locator(".aviso").first.inner_text())
    fechar_janela(pg)
    caso("Acesso total sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    # Liderança
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Liderança")
    caso("Liderança: o link de convite vem primeiro", pg.locator(".conteudo h2").first.inner_text() == "Seu link de convite")
    nomes = pg.locator(".barra .item .nome").all_inner_texts()
    caso("Liderança: destinos Início, Minha rede, Convites, Mais", nomes == ["Início", "Minha rede", "Convites", "Mais"], str(nomes))
    conferir_numeros(pg, "Liderança")
    falta = pg.get_by_role("button", name=re.compile(r"^Ver as \d+ pessoas$"))
    esperado = int(re.search(r"\d+", falta.inner_text()).group())
    falta.click()
    caso("Liderança: 'Falta chamar' abre a lista com o total igual", total_da_janela(pg)[0] == esperado)
    fechar_janela(pg)
    pg.goto(apoio.BASE + "app.html#/gastos")
    pg.wait_for_selector("[data-estado=sem-permissao]")
    caso("Liderança em Gastos: estado sem permissão", True)
    pg.goto(apoio.BASE + "app.html#/rede")
    pg.wait_for_selector("[data-estado=vazio]")
    caso("Minha rede: estado vazio com o nome certo", pg.locator(".conteudo h1").inner_text() == "Minha rede")
    pg.locator(".barra [data-mais]").click()
    caso("Mais abre em janela no centro", pg.locator("dialog.janela[open] h2").inner_text() == "Mais")
    fechar_janela(pg)
    caso("barra do rodapé não cobre conteúdo (folga embaixo maior que a barra)",
         pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.conteudo')).paddingBottom) >= document.querySelector('.barra').offsetHeight"))
    caso("Liderança sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    # Partido e Frente
    for perfil, siglas_ok in (("Partido", True), ("Frente", False)):
        ctx, pg = nova_pagina(b, 1366, 900)
        entrar(pg, perfil)
        texto = pg.locator(".conteudo").inner_text()
        caso(f"{perfil}: abre em Candidaturas", pg.locator(".conteudo h1").inner_text() == "Candidaturas")
        destinos = [d for d in pg.locator(".menu .menu-itens").first.inner_text().split("\n") if len(d) > 2]
        caso(f"{perfil}: destinos Candidaturas, Convites", destinos == ["Candidaturas", "Convites"], str(destinos))
        if siglas_ok:
            caso("Partido: mostra a sigla do partido", "PEX" in texto)
        else:
            caso("Frente: nenhuma sigla de partido", not re.search(r"\b(PEX|PNX)\b", texto) and pg.locator(".candidatura-linha").count() == 2)
        conferir_numeros(pg, perfil)
        pg.locator(".conteudo button.numero").first.click()
        d = pg.locator("dialog.janela[open]")
        d.locator("[data-total]").wait_for()
        caso(f"{perfil}: número abre cidades, nunca nomes", d.locator("th", has_text="Cidade").count() == 1 and d.locator("th", has_text="Nome").count() == 0)
        fechar_janela(pg)
        caso(f"{perfil} sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()


def teste_estados(b):
    ctx, pg = nova_pagina(b, 1366, 900, falhar=("exemplo/inicio/",))
    pg.goto(apoio.BASE + "entrar.html")
    pg.locator(".perfil-teste", has_text="Acesso total").click()
    pg.locator("#entrar-ok").click()
    pg.locator(".cartao-acesso").first.click()
    pg.wait_for_selector("[data-estado=erro]")
    caso("estado de erro com 'Tentar de novo'", pg.get_by_role("button", name="Tentar de novo").count() == 1)
    ctx.close()


ALVOS = r"""() => [...document.querySelectorAll('button, a[href], input, select, summary, [role=option]')].filter((e) => {
    const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert], details:not([open]) > :not(summary)');
  }).map((e) => { const alvo = e.type === 'checkbox' || e.type === 'radio' ? e.closest('label') || e : e; const r = alvo.getBoundingClientRect();
    return { nome: (e.textContent || e.getAttribute('aria-label') || e.name || e.type || '').trim().slice(0, 30), a: Math.round(r.height), l: Math.round(r.width) }; })
  .filter((x) => x.a < 44 || x.l < 44)"""

DURACOES = r"""() => Math.max(0, ...[...document.querySelectorAll('*')].flatMap((e) => { const s = getComputedStyle(e);
    return [...s.transitionDuration.split(','), ...s.animationDuration.split(',')].map((v) => parseFloat(v) * (v.trim().endsWith('ms') ? 1 : 1000)); }))"""


def teste_acessibilidade(b):
    # alvo de toque de 44 px em 390 px nas telas principais
    ctx, pg = nova_pagina(b)
    pequenos = {}
    pg.goto(apoio.BASE + "paula-souza"); pg.wait_for_selector("h1.chamou")
    pequenos["convite-1"] = pg.evaluate(ALVOS)
    pg.get_by_role("button", name="Entrar na rede").click(); pg.wait_for_selector("form.form-convite")
    pg.locator("details.completar summary").click()
    pequenos["convite-2"] = pg.evaluate(ALVOS)
    pg.goto(apoio.BASE + "entrar.html"); pg.wait_for_selector(".perfil-teste")
    pequenos["entrar"] = pg.evaluate(ALVOS)
    entrar(pg, "Acesso total")
    pequenos["inicio-total"] = pg.evaluate(ALVOS)
    entrar(pg, "Liderança")
    pequenos["inicio-lideranca"] = pg.evaluate(ALVOS)
    for tela, lista in pequenos.items():
        caso(f"alvo de toque de 44 px: {tela}", not lista, json.dumps(lista, ensure_ascii=False)[:300])
    ctx.close()

    # teclado: convite do passo 1 ao 2 e janela do Início, com foco visível
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "paula-souza"); pg.wait_for_selector("h1.chamou")
    for _ in range(12):
        pg.keyboard.press("Tab")
        if pg.evaluate("document.activeElement.textContent.trim() === 'Entrar na rede'"):
            break
    halo = pg.evaluate("getComputedStyle(document.activeElement).boxShadow")
    caso("teclado: Tab chega a 'Entrar na rede' com foco visível", halo not in ("none", ""), halo[:60])
    pg.keyboard.press("Enter")
    caso("teclado: Enter leva ao passo 2", pg.locator("form.form-convite").count() == 1)
    pg.keyboard.press("Tab")
    caso("teclado: primeiro Tab do passo 2 vai para um controle do passo", pg.evaluate("!!document.activeElement.closest('#convite')"))
    entrar(pg, "Acesso total")
    n = pg.locator(".conteudo button.numero").first
    n.focus(); pg.keyboard.press("Enter")
    pg.locator("dialog[open]").wait_for()
    caso("teclado: Enter no número abre a janela", pg.locator("dialog[open]").count() == 1)
    pg.keyboard.press("Escape")
    caso("teclado: Esc fecha e o foco volta ao número", pg.locator("dialog[open]").count() == 0 and pg.evaluate("document.activeElement.classList.contains('numero')"))
    ctx.close()

    # movimento: com 'reduzir movimento' nada anima e o número já nasce no valor final
    for movimento, espera in (("reduce", "nada anima"), ("no-preference", "há movimento")):
        ctx = apoio.novo_contexto(b, 390, 844, movimento=movimento); apoio.preparar(ctx); pg = ctx.new_page()
        pg.goto(apoio.BASE + "entrar.html")
        pg.locator(".perfil-teste", has_text="Acesso total").click(); pg.locator("#entrar-ok").click()
        pg.locator(".cartao-acesso").first.click(); pg.wait_for_selector(".conteudo .numero")
        maior = pg.evaluate(DURACOES)
        if movimento == "reduce":
            valor = pg.evaluate("[...document.querySelectorAll('.numero[data-valor]')].map((e) => [e.dataset.valor, e.textContent.replace(/\D/g, '')])")
            caso("reduzir movimento: nenhuma transição nem animação acima de 10 ms", maior <= 10, f"{maior} ms")
            caso("reduzir movimento: número já nasce no valor final", all(str(v) in t for v, t in valor), str(valor[:3]))
        else:
            caso("sem a preferência: há transição ou animação (o bloco de reduzir é o que desliga)", maior > 10, f"{maior} ms")
        ctx.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        navegador = p.chromium.launch(channel="chrome")
        for t in (teste_convite, teste_frente_e_nomeado, teste_slug_inexistente, teste_celular_repetido, teste_viacep_fora, teste_perfis, teste_estados, teste_acessibilidade):
            try:
                t(navegador)
            except Exception as e:  # registra e segue para o próximo grupo
                caso(f"{t.__name__} terminou com exceção", False, " | ".join(str(e).splitlines()[:12]))
        navegador.close()
    falhas = [r for r in resultados if not r[1]]
    print(f"\nCasos: {len(resultados)}, passaram: {len(resultados) - len(falhas)}, falharam: {len(falhas)}")
    sys.exit(1 if falhas else 0)
