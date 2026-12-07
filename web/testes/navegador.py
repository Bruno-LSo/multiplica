# web/testes/navegador.py
# Teste de ponta a ponta no modo exemplo, com Playwright e o Chrome da máquina.
# Uso: py -3.12 web/testes/navegador.py
# Casos: convite completo, Frente sem partido nem número, link nomeado, slug inexistente, celular repetido (com e sem
# o link), ViaCEP fora do ar, Meus dados; entrada (senha errada, sem acesso, espaço, esqueci, manter, troca da senha
# inicial, sessão terminada); cada número abre a lista com o total igual; Pessoas (Lista, filtros, páginas, ação em
# volume com Desfazer, ficha, Quem trouxe quem, Lideranças, Pedidos); Mapa (indicador, toque, lista da cidade,
# Regiões); Convites (endereço livre, em uso, inválido, reservado, criar, desativar); Partido e Frente; estados;
# alvo de toque, teclado e movimento.
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
import apoio  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
BASE_EX = json.loads((RAIZ / "exemplo" / "base.json").read_text(encoding="utf-8"))
resultados = []
PARTIDO_OU_NUMERO = re.compile(r"\b(PEX|PNX|99123|99456|Partido|partido)\b")


def caso(nome, ok, detalhe=""):
    resultados.append((nome, bool(ok), detalhe))
    print(("ok    " if ok else "FALHA ") + nome + (f"  ({detalhe})" if detalhe else ""))


def sem_rolagem(pg):
    return pg.evaluate("document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth")


def sem_lateral(pg):
    return pg.evaluate("document.documentElement.scrollWidth <= innerWidth")


def nova_pagina(b, largura=390, altura=844, viacep="ok", **kw):
    ctx = apoio.novo_contexto(b, largura, altura)
    apoio.preparar(ctx, viacep=viacep, **kw)
    pg = ctx.new_page()
    pg.erros = []
    pg.on("console", lambda m: m.type == "error" and pg.erros.append(m.text))
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    return ctx, pg


def esperar_tela(pg):
    pg.wait_for_selector(".conteudo h1")
    pg.wait_for_function("!document.querySelector('.conteudo [data-estado=carregando]')")


def entrar(pg, perfil, escolher=0):
    pg.goto(apoio.BASE + "entrar.html")
    pg.locator(".perfil-teste").filter(has=pg.locator("b", has_text=re.compile(f"^{perfil}$"))).click()
    pg.locator("#entrar-ok").click()
    pg.wait_for_selector(".cartao-acesso, .conteudo h1, .form-entrar h1:text('Crie a sua senha')")
    if escolher is not None and pg.locator(".cartao-acesso").count():
        pg.locator(".cartao-acesso").nth(escolher).click()
    esperar_tela(pg)


def ir(pg, rota):
    pg.goto(apoio.BASE + "app.html#/" + rota)
    esperar_tela(pg)


def total_da_janela(pg):
    d = pg.locator("dialog.janela[open]").last
    d.locator("[data-total]").wait_for()
    total = int(d.locator("[data-total]").get_attribute("data-total"))
    soma = d.locator("[data-soma]")
    return total, (int(soma.get_attribute("data-soma")) if soma.count() else None)


def filtro_da_lista(lista, rotulo):
    # o filtro pode estar atrás de "Mais filtros": abre antes de usar
    sel = lista.get_by_label(rotulo, exact=True)
    if not sel.is_visible():
        lista.locator(".mais-filtros-bt").click()
    return sel


def fechar_janela(pg):
    pg.locator("dialog.janela[open]").last.get_by_role("button", name="Fechar").click()
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")


def numero_do_texto(t):
    return int(re.search(r"\d[\d.]*", t).group().replace(".", ""))


# ---------- convite ----------
def teste_convite(b):
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")
    caso("convite passo 1: 'Paula te chamou'", pg.locator("h1").inner_text() == "Paula te chamou")
    caso("convite passo 1 sem rolagem lateral em 390 x 844", sem_lateral(pg))
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.wait_for_selector("form.form-convite")
    caso("convite passo 2 sem rolagem lateral em 390 x 844", sem_lateral(pg))
    caso("consentimentos nunca já marcados", pg.locator(".consentimentos input:checked").count() == 0)
    caso("sem caixa de autorização para a organização", pg.locator("[name=cons-organizacao]").count() == 0)
    quem = pg.locator(".quem-ve")
    caso("quem vê o cadastro fica escrito antes do botão", quem.count() == 1 and "Partido Exemplo" in quem.inner_text()
         and pg.evaluate("document.querySelector('.quem-ve').compareDocumentPosition(document.querySelector('form button[type=submit]')) & 4"))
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
    caso("rede recusa link de outra rede", "TikTok" in pg.locator(".rede-linha .retorno").first.inner_text(), pg.locator(".rede-linha .retorno").first.inner_text())
    usuario.fill("https://www.instagram.com/Maria.Silva/?igsh=x")
    caso("rede mostra como fica gravado", "@maria.silva" in pg.locator(".rede-linha .retorno").first.inner_text())
    pg.get_by_role("button", name="Incluir outra rede").click()
    sel2 = pg.locator(".rede-linha select").nth(1)
    caso("1 conta por rede: Instagram fica bloqueado na 2ª linha", sel2.locator("option[value=instagram]").is_disabled())
    pg.locator(".rede-linha").nth(1).get_by_role("button", name="Tirar").click()
    pg.locator("form button[type=submit]").click()
    caso("autorização do cadastro é obrigatória", "marque a autorização" in pg.locator(".erro-form").inner_text())
    pg.get_by_role("button", name="Ler o texto").first.click()
    caso("'Ler o texto' abre a janela do termo", pg.locator("dialog.janela[open]").count() == 1)
    pg.keyboard.press("Escape")
    pg.locator("[name=cons-cadastro]").check()
    pg.locator("form button[type=submit]").click()
    pg.wait_for_selector(".link-proprio .qr svg")
    caso("passo 3: 'Agora é a sua vez, Maria'", pg.locator("h1").inner_text() == "Agora é a sua vez, Maria")
    caso("passo 3: link próprio pelo nome", pg.locator("#meu-link").inner_text() == "teste.local/maria-da-silva")
    wa = pg.get_by_role("link", name="Mandar no WhatsApp")
    caso("passo 3: WhatsApp em nova aba com o texto e o link", wa.get_attribute("href").startswith("https://wa.me/?text=") and "maria-da-silva" in wa.get_attribute("href")
         and wa.get_attribute("target") == "_blank" and "noopener" in wa.get_attribute("rel"))
    caso("passo 3 sem rolagem lateral em 390 x 844", sem_lateral(pg))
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
    pg.get_by_label("Nome completo").fill("Teresa Lima")
    pg.get_by_label("Celular com WhatsApp").press_sequentially("19991230000")
    pg.get_by_label("CEP da sua casa").press_sequentially("13010111")
    pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('Campinas - SP')")
    pg.locator("[name=cons-cadastro]").check()
    pg.locator("form button[type=submit]").click()
    pg.wait_for_selector(".link-proprio")
    t3 = pg.locator("body").inner_text() + pg.get_by_role("link", name="Mandar no WhatsApp").get_attribute("href")
    caso("Frente: mostra o nome do responsável", "Com o apoio de Marta Quintela" in t1)
    achado = PARTIDO_OU_NUMERO.findall(t1 + t2 + t3)
    caso("Frente: nenhum partido nem número de urna nos passos 1, 2 e 3", not achado, str(achado))
    pg.goto(apoio.BASE + "feira-de-campinas")
    pg.wait_for_selector("h1.chamou")
    caso("link nomeado sem dono: só a candidatura, sem 'te chamou'", pg.locator("h1").inner_text() == "Entre na rede de Renata Lobo")
    caso("link nomeado: mostra o nome do link", "Feira de Campinas" in pg.locator("main").inner_text())
    ctx.close()


def teste_slug_inexistente(b):
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "nao-existe-este")
    pg.wait_for_selector("[data-estado=vazio]")
    t = pg.locator("main").inner_text()
    caso("slug inexistente: título e texto sem repetir", "Este convite não existe" in t and t.count("Este convite não existe") == 1, t)
    caso("slug inexistente: sem etiqueta de estado que não diz nada a quem abriu o link", pg.locator(".estado .selo").count() == 0)
    caso("slug inexistente: sem erro de console e sem rolagem", not pg.erros and sem_rolagem(pg), "; ".join(pg.erros))
    pg.goto(apoio.BASE + "convite.html?c=paula-souza")
    pg.wait_for_selector("h1.chamou")
    caso("teste local por convite.html?c=<slug>", pg.locator("h1").inner_text() == "Paula te chamou")
    ctx.close()


def preencher_basico(pg, nome, celular):
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.wait_for_selector("form.form-convite")
    pg.get_by_label("Nome completo").fill(nome)
    pg.get_by_label("Celular com WhatsApp").press_sequentially(celular)


def teste_celular_repetido(b):
    pessoas = [p for p in BASE_EX["pessoas"] if p["campanha_id"] == "c-renata" and p["nivel"] >= 2]
    links = {l["dono_pessoa"]: l["slug"] for l in BASE_EX["links"] if l["tipo"] == "pessoal"}
    mesmo, outro = pessoas[3], pessoas[4]
    for nome, alvo, com_link in ((mesmo["nome"].split()[0] + " Teste Lima", mesmo, True), ("Rita Moraes", outro, False)):
        ctx, pg = nova_pagina(b)
        pg.goto(apoio.BASE + "paula-souza")
        preencher_basico(pg, nome, alvo["celular"][3:])
        pg.get_by_label("CEP da sua casa").press_sequentially("13010111")
        pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('Campinas - SP')")
        pg.locator("[name=cons-cadastro]").check()
        pg.locator("form button[type=submit]").click()
        if com_link:
            pg.wait_for_selector(".link-proprio")
            caso("celular repetido e mesmo primeiro nome: diz que já está na rede", "Este celular já está na rede" in pg.locator("main").inner_text())
            caso("celular repetido e mesmo primeiro nome: mostra o link que a pessoa já tem", pg.locator("#meu-link").inner_text() == f"teste.local/{links[alvo['id']]}")
        else:
            pg.wait_for_function("document.querySelector('.erro-form').textContent.length > 0")
            caso("celular repetido e outro nome: só a mensagem do banco, sem link", "já está na rede" in pg.locator(".erro-form").inner_text()
                 and pg.locator(".link-proprio").count() == 0, pg.locator(".erro-form").inner_text())
        ctx.close()


def teste_viacep_fora(b):
    ctx, pg = nova_pagina(b, viacep="fora")
    pedidos = []
    pg.on("request", lambda r: "viacep" in r.url and pedidos.append(r.url))
    pg.goto(apoio.BASE + "paula-souza")
    preencher_basico(pg, "Rita Moraes", "19991234560")
    pg.get_by_label("CEP da sua casa").press_sequentially("13010111")
    pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('não respondeu')", timeout=15000)
    caso("ViaCEP fora: a tela diz e abre a lista", pg.locator("select#" + pg.get_by_label("Estado").get_attribute("id")).is_visible())
    caso("ViaCEP fora: 1 tentativa e 1 nova tentativa", len(pedidos) == 2, f"{len(pedidos)} pedidos")
    pg.get_by_label("Estado").select_option("SP")
    pg.get_by_label("Cidade", exact=True).press_sequentially("sao jose dos")
    pg.wait_for_selector("[role=option]")
    caso("busca de cidade sem acento (municipios_buscar novo)", "São José dos Campos" in pg.locator("[role=listbox]:visible").inner_text())
    pg.locator("[role=option]", has_text="São José dos Campos").click()
    pg.get_by_label("CEP da sua casa").fill("")
    pg.locator("[name=cons-cadastro]").check()
    pg.locator("form button[type=submit]").click()
    pg.wait_for_selector(".link-proprio")
    caso("ViaCEP fora: o cadastro segue pela lista", pg.locator("h1").inner_text().startswith("Agora é a sua vez"))
    ctx.close()


def teste_meus_dados(b):
    paula = next(p for p in BASE_EX["pessoas"] if p["nome"] == "Paula Souza")
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")
    pg.get_by_role("button", name="Meus dados").click()
    pg.wait_for_selector("h1:text('Meus dados')")
    caso("Meus dados: abre do link pessoal", pg.locator("h1").inner_text() == "Meus dados")
    pg.get_by_role("button", name="Enviar o pedido").click()
    caso("Meus dados: pede o celular", "Confira o celular" in pg.locator(".erro-form").inner_text())
    pg.get_by_label("Celular do seu cadastro").press_sequentially(paula["celular"][3:])
    pg.get_by_role("button", name="Enviar o pedido").click()
    caso("Meus dados: pede a escolha do pedido", "Escolha o pedido" in pg.locator(".erro-form").inner_text())
    pg.get_by_text("Parar de receber mensagens").click()
    pg.get_by_role("button", name="Enviar o pedido").click()
    pg.wait_for_selector("h1:text('Pedido enviado')")
    caso("Meus dados: mostra a resposta do banco", "as mensagens param a partir de agora" in pg.locator("main").inner_text())
    pg.goto(apoio.BASE + "feira-de-campinas")
    pg.wait_for_selector("h1.chamou")
    caso("Meus dados só no link pessoal", pg.get_by_role("button", name="Meus dados").count() == 0)
    caso("Meus dados sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- entrada ----------
def teste_entrada(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    pg.goto(apoio.BASE + "entrar.html")
    pg.wait_for_selector(".form-entrar")
    # sem espaço vazio entre Senha e Entrar: a linha de erro só ocupa lugar quando tem texto
    folga = pg.evaluate("""() => { const s = document.querySelector('#senha').closest('.campo').getBoundingClientRect();
      const b = document.querySelector('#entrar-ok').getBoundingClientRect(); const m = document.querySelector('.form-entrar .caixa').getBoundingClientRect();
      return Math.round(b.top - m.bottom); }""")
    caso("entrada: sem espaço vazio antes de Entrar (só o espaço da grade)", folga <= 12, f"{folga} px")
    caso("entrada: linha de erro vazia não ocupa lugar", pg.evaluate("document.querySelector('.form-entrar [role=alert]').offsetHeight") == 0)
    pg.get_by_role("button", name="Esqueci a senha").click()
    caso("Esqueci a senha: manda falar com quem administra", "Peça uma senha nova a quem administra a sua equipe." in pg.locator(".form-entrar").inner_text())
    pg.get_by_label("E-mail").fill("total@exemplo.com.br")
    pg.locator("#senha").fill("errada")
    pg.locator("#entrar-ok").click()
    pg.wait_for_function("document.querySelector('.form-entrar [role=alert]').textContent.length > 0")
    caso("senha errada: mensagem própria acima do botão", "não conferem" in pg.locator(".form-entrar [role=alert]").inner_text()
         and pg.evaluate("document.querySelector('.form-entrar [role=alert]').getBoundingClientRect().bottom <= document.querySelector('#entrar-ok').getBoundingClientRect().top"))
    pg.get_by_label("E-mail").fill("semacesso@exemplo.com.br")
    pg.locator("#senha").fill("exemplo-2026")
    pg.locator("#entrar-ok").click()
    pg.wait_for_function("document.querySelector('.form-entrar [role=alert]').textContent.includes('acesso')")
    caso("login sem acesso: mensagem própria", "não tem acesso" in pg.locator(".form-entrar [role=alert]").inner_text())
    # perfis para testar só preenchem o formulário
    pg.goto(apoio.BASE + "entrar.html")
    pg.locator(".perfil-teste", has_text="Acesso total").click()
    caso("perfil para testar só preenche o formulário", pg.get_by_label("E-mail").input_value() == "total@exemplo.com.br" and "entrar.html" in pg.url)
    pg.get_by_label("Manter neste aparelho").check()
    pg.locator("#entrar-ok").click()
    pg.wait_for_selector(".cartao-acesso")
    caso("Manter neste aparelho: a sessão fica no aparelho", pg.evaluate("!!localStorage.getItem('multiplica.sessao') && !sessionStorage.getItem('multiplica.sessao')"))
    caso("mais de um acesso: escolha em cartões", pg.locator(".cartao-acesso").count() == 2)
    pg.locator(".cartao-acesso").first.click()
    esperar_tela(pg)
    # sessão terminada no meio do uso volta à entrada com o aviso
    apoio.falhar(pg, pessoas_listar="sessao_invalida")
    pg.goto(apoio.BASE + "app.html#/pessoas")
    pg.wait_for_url(re.compile(r"entrar\.html\?sessao=terminou"))
    pg.wait_for_selector(".form-entrar")
    caso("sessão terminada: volta à entrada com 'A sua sessão terminou. Entre de novo.'", "A sua sessão terminou. Entre de novo." in pg.locator(".form-entrar").inner_text())
    caso("sessão terminada: o aparelho esquece a sessão", pg.evaluate("!localStorage.getItem('multiplica.sessao') && !sessionStorage.getItem('multiplica.sessao')"))
    apoio.falhar(pg)
    # senha inicial pendente em qualquer função leva à troca, sem apagar a sessão
    entrar(pg, "Liderança")
    apoio.falhar(pg, inicio="trocar_senha")
    pg.reload()
    pg.wait_for_url(re.compile(r"entrar\.html\?trocar=1"))
    caso("trocar_senha numa função: abre a troca e guarda a sessão", pg.evaluate("!!(localStorage.getItem('multiplica.sessao') || sessionStorage.getItem('multiplica.sessao'))"))
    apoio.falhar(pg)
    # sair encerra a sessão
    entrar(pg, "Liderança")
    pg.locator(".menu").get_by_role("button", name="Sair").click()
    pg.wait_for_url(re.compile(r"entrar\.html$"))
    caso("Sair volta à entrada e esquece a sessão", pg.evaluate("!localStorage.getItem('multiplica.sessao') && !sessionStorage.getItem('multiplica.sessao')"))
    caso("entrada sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    # primeiro acesso: troca obrigatória da senha inicial
    ctx, pg = nova_pagina(b, 390, 844)
    pg.goto(apoio.BASE + "entrar.html")
    pg.locator(".perfil-teste", has_text="Primeiro acesso").click()
    pg.locator("#entrar-ok").click()
    pg.wait_for_selector(".form-entrar h1:text('Crie a sua senha')")
    caso("primeiro acesso: pede a senha nova", True)
    caso("primeiro acesso: a regra fica à vista", "De 10 a 72 caracteres, com letra e número." in pg.locator(".form-entrar").inner_text())
    pg.locator("#senha-nova").fill("curta1")
    caso("primeiro acesso: a regra responde enquanto digita", "10 caracteres" in pg.locator("#senha-nova-r").inner_text())
    pg.locator("#senha-nova").fill("senhasemnumero")
    pg.locator("#senha-repetir").fill("senhasemnumero")
    pg.get_by_role("button", name="Trocar a senha").click()
    caso("primeiro acesso: senha sem número não passa", "1 número" in pg.locator(".form-entrar [role=alert]").inner_text())
    pg.locator("#senha-nova").fill("campanha2026")
    pg.locator("#senha-repetir").fill("campanha2027")
    pg.get_by_role("button", name="Trocar a senha").click()
    caso("primeiro acesso: as 2 senhas precisam ser iguais", "não são iguais" in pg.locator(".form-entrar [role=alert]").inner_text())
    pg.locator("#senha-repetir").fill("campanha2026")
    pg.get_by_role("button", name="Trocar a senha").click()
    esperar_tela(pg)
    caso("primeiro acesso: depois da troca, entra no app", pg.locator(".conteudo h1").inner_text() == "Início")
    # a senha nova vale na entrada seguinte
    pg.evaluate("localStorage.removeItem('multiplica.sessao'); sessionStorage.removeItem('multiplica.sessao')")
    pg.goto(apoio.BASE + "entrar.html")
    pg.get_by_label("E-mail").fill("novo@exemplo.com.br")
    pg.locator("#senha").fill("campanha2026")
    pg.locator("#entrar-ok").click()
    esperar_tela(pg)
    caso("primeiro acesso: a senha nova entra sem pedir troca", pg.locator(".conteudo h1").inner_text() == "Início")
    caso("primeiro acesso sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    # modo supabase (padrão): sem perfis para testar
    ctx = apoio.novo_contexto(b, 390, 844, modo="supabase")
    apoio.preparar(ctx)
    pg = ctx.new_page()
    pg.goto(apoio.BASE + "entrar.html")
    pg.wait_for_selector(".form-entrar")
    caso("modo padrão (banco): sem 'Perfis para testar'", pg.locator(".perfis-teste").count() == 0)
    ctx.close()


# ---------- Início ----------
def conferir_numeros(pg, perfil):
    botoes = pg.locator(".conteudo button.numero")
    n = botoes.count()
    certos, contados = 0, 0
    for i in range(n):
        bt = botoes.nth(i)
        valor = int(bt.get_attribute("data-valor"))
        medida = bt.get_attribute("data-medida")
        if medida == "pedidos":
            continue  # abre a visão Pedidos, conferida em teste_pessoas
        bt.click()
        total, soma = total_da_janela(pg)
        alvo = total if (medida == "municípios" or soma is None) else soma
        certos += alvo == valor
        contados += 1
        if alvo != valor:
            print(f"   {perfil}: número {i} ({bt.inner_text().splitlines()[0]}) vale {valor}, lista {alvo}")
        fechar_janela(pg)
    caso(f"{perfil}: cada número abre a lista com o total igual ({certos} de {contados})", contados > 0 and certos == contados)


def teste_inicio_total(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    destinos = pg.locator(".menu .menu-itens").first.inner_text().split("\n")
    caso("Acesso total: destinos Início, Pessoas, Mapa, Convites", [d for d in destinos if d.strip()] == ["Início", "Pessoas", "Mapa", "Convites"], str(destinos))
    caso("menu com ícone de traço em cada destino, sem sigla", pg.locator(".menu .item svg.icone[aria-hidden=true]").count() >= 8 and pg.locator(".sigla").count() == 0)
    caso("Acesso total: o que fazer agora primeiro", pg.locator(".conteudo h2").first.inner_text() == "O que fazer agora")
    acoes = pg.locator(".fazer li")
    caso("o que fazer agora: até 3 itens, com o pedido de exclusão e o prazo primeiro", 0 < acoes.count() <= 3 and "Prazo até" in acoes.first.inner_text(), acoes.first.inner_text())
    caso("cartão esconde a medida igual ao rótulo", pg.evaluate("[...document.querySelectorAll('.numero')].every((n) => !n.querySelector('.medida') || n.querySelector('.medida').textContent.trim().toLowerCase() !== n.querySelector('.nome').textContent.trim().toLowerCase())"))
    conferir_numeros(pg, "Acesso total")
    certos, itens = 0, 0
    for li in acoes.all()[1:]:
        esperado = numero_do_texto(li.get_by_role("button").inner_text())
        li.get_by_role("button").click()
        certos += total_da_janela(pg)[0] == esperado
        itens += 1
        fechar_janela(pg)
    for bt in pg.locator(".secao", has=pg.locator("h2", has_text="Fontes que mais cresceram")).locator(".linhas-simples .bt").all()[:3]:
        esperado = numero_do_texto(bt.inner_text())
        bt.click()
        obtido = total_da_janela(pg)[0]
        certos += obtido == esperado
        itens += 1
        if obtido != esperado:
            print(f"   fonte {bt.inner_text()}: lista {obtido}")
        fechar_janela(pg)
    caso(f"Acesso total: ações e fontes abrem a lista com o total igual ({certos} de {itens})", itens > 0 and certos == itens)
    # cada dia do crescimento abre quem entrou no dia, com o total igual
    cresc = pg.locator("figure.crescimento")
    cresc.locator("summary", has_text="Ver os dias").click()
    certos, itens = 0, 0
    for bt in cresc.locator("[data-dia]").all()[:4]:
        esperado = numero_do_texto(bt.inner_text())
        bt.click()
        obtido = total_da_janela(pg)[0]
        certos += obtido == esperado
        itens += 1
        fechar_janela(pg)
    caso(f"Crescimento: cada dia abre a lista com o total igual ({certos} de {itens})", itens > 0 and certos == itens)
    barra = cresc.locator(".barra-dia:not(.zero)").last
    esperado = int(re.search(r": (\d+) entrada", barra.get_attribute("title")).group(1))
    barra.click()
    caso("Crescimento: a barra do dia abre a lista com o total igual", total_da_janela(pg)[0] == esperado)
    # ficha aberta da lista na janela: troca o conteúdo da mesma janela, com "Voltar à lista"
    d = pg.locator("dialog.janela[open]")
    nome = d.locator("tbody .linha-abrir").first.inner_text()
    d.locator("tbody .linha-abrir").first.click()
    d.locator(".ficha-dados").wait_for()
    caso("Ficha da lista na janela: 1 janela só, com 'Voltar à lista'", pg.locator("dialog.janela").count() == 1
         and d.get_by_role("button", name="Voltar à lista").is_visible() and d.locator("h2:visible").inner_text() == nome)
    d.get_by_role("button", name="Voltar à lista").click()
    caso("Voltar à lista: a lista volta na mesma janela", d.locator("[data-total]").is_visible() and pg.locator("dialog.janela").count() == 1)
    fechar_janela(pg)
    pg.locator(".fazer li").first.get_by_role("button").click()
    pg.wait_for_url(re.compile(r"visao=pedidos"))
    esperar_tela(pg)
    caso("o pedido no Início abre a visão Pedidos", pg.locator(".visao[aria-pressed=true]").inner_text() == "Pedidos")
    ir(pg, "inicio")
    # janela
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
    caso("nenhum painel lateral: só janela no centro", pg.evaluate("!document.querySelector('.gaveta, [class*=lateral], [class*=drawer]')"))
    # lista da janela: filtro "x de y", chip, seleção e Desfazer
    pg.locator(".conteudo button.numero", has_text="Celular confirmado").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("[data-total]").wait_for()
    sem_filtro = d.locator(".lista-resumo").inner_text()
    caso("lista sem filtro não mostra 'x de y'", not re.search(r"de \d", sem_filtro), sem_filtro)
    d.get_by_label("Papel").select_option("lideranca")
    pg.wait_for_function(r"/de \d/.test(document.querySelector('dialog[open] .lista-resumo').innerText)")
    caso("filtro ativo mostra 'x de y' e o chip", d.locator(".chip").count() == 1, d.locator(".lista-resumo").inner_text())
    d.locator(".chip button").click()
    pg.wait_for_function("!document.querySelector('dialog[open] .chip')")
    caso("chip tira o filtro", not re.search(r"de \d", d.locator(".lista-resumo").inner_text()))
    d.locator("tbody input[type=checkbox]").nth(0).check()
    d.locator("tbody input[type=checkbox]").nth(1).check()
    caso("seleção de várias linhas: barra única", d.locator(".barra-acao .quantas").inner_text() == "2 selecionadas")
    d.get_by_role("button", name="Marcar celular confirmado").click()
    pg.wait_for_selector(".aviso")
    caso("aviso com Desfazer", "Celular confirmado para 2 pessoas" in pg.locator(".aviso").first.inner_text())
    pg.locator(".aviso").first.get_by_role("button", name="Desfazer").click()
    caso("Desfazer cancela", "Ação desfeita" in pg.locator(".aviso").first.inner_text())
    fechar_janela(pg)
    caso("Início sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- Pessoas ----------
def teste_pessoas(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "pessoas")
    pg.evaluate("window.marca = 1")
    visoes = pg.locator(".visoes .visao").all_inner_texts()
    caso("Pessoas: seletor de visão no alto", visoes == ["Lista", "Quem trouxe quem", "Lideranças", "Pedidos"], str(visoes))
    lista = pg.locator(".conteudo .lista")
    lista.locator("[data-total]").wait_for()
    total = int(lista.locator("[data-total]").get_attribute("data-total"))
    caso("Lista: filtros visíveis (busca, região, cidade, celular, papel, rede social, número)",
         all(lista.get_by_label(n, exact=True).count() == 1 for n in ("Buscar por nome ou celular", "Região", "Cidade", "Celular", "Papel", "Rede social", "Grupo")))
    caso("Lista: páginas de 50", "Página 1 de" in lista.locator(".paginas").inner_text() and lista.locator("tbody tr").count() == 50)
    lista.get_by_role("button", name="Próxima").click()
    pg.wait_for_function("document.querySelector('.conteudo .paginas span').textContent.startsWith('Página 2')")
    caso("Lista: Próxima leva à página 2", True)
    caso("Lista: filtros que não cabem ficam atrás de 'Mais filtros'", lista.locator(".mais-filtros-bt").is_visible() and lista.locator(".filtros-mais .campo").count() > 0)
    filtro_da_lista(lista, "Cidade").select_option(label="Campinas - SP")
    pg.wait_for_function(r"/de \d/.test(document.querySelector('.conteudo .lista-resumo').innerText)")
    caso("Lista: filtro de cidade vai para o endereço", "cidade=3509502" in pg.url, pg.url)
    caso("Lista: chip da cidade", "Cidade: Campinas - SP" in lista.locator(".chips").inner_text())
    filtro_da_lista(lista, "Celular").select_option("pendente")
    lista.locator("[data-total]").wait_for()
    pg.wait_for_timeout(300)
    pendentes = int(lista.locator("[data-total]").get_attribute("data-total"))
    mais = [f for f in ("Cidade", "Celular") if lista.locator(".filtros-mais").get_by_label(f, exact=True).count()]
    caso("Lista: 'Mais filtros' mostra quantos filtros dele estão ativos",
         not mais or lista.locator(".mais-filtros-bt").inner_text() == f"Mais filtros: {len(mais)} {'ativo' if len(mais) == 1 else 'ativos'}", lista.locator(".mais-filtros-bt").inner_text())
    caso("Lista: 2 filtros mostram 'x de y'", f"de {total}" in lista.locator(".lista-resumo").inner_text().replace(".", ""), lista.locator(".lista-resumo").inner_text())
    caso("Visão troca sem recarregar a página", pg.evaluate("window.marca === 1"))
    lista.locator("tbody input[type=checkbox]").nth(0).check()
    lista.locator("tbody input[type=checkbox]").nth(1).check()
    lista.get_by_role("button", name="Marcar celular confirmado").click()
    pg.wait_for_selector(".aviso")
    pg.locator(".aviso").first.get_by_role("button", name="Desfazer").click()
    pg.wait_for_timeout(300)
    caso("Ação em volume: Desfazer não grava", int(lista.locator("[data-total]").get_attribute("data-total")) == pendentes)
    lista.locator("tbody input[type=checkbox]").nth(0).check()
    lista.locator("tbody input[type=checkbox]").nth(1).check()
    lista.get_by_role("button", name="Marcar celular confirmado").click()
    pg.wait_for_function(f"+document.querySelector('.conteudo [data-total]')?.dataset.total === {pendentes - 2}", timeout=12000)
    caso("Ação em volume: grava quando o aviso some e a lista recarrega", True)
    # ficha
    nome = lista.locator("tbody .linha-abrir").first.inner_text()
    lista.locator("tbody .linha-abrir").first.click()
    f = pg.locator("dialog.janela[open]")
    f.locator(".ficha-dados").wait_for()
    caso("Ficha: abre numa janela no centro com o nome", f.locator("h2").inner_text() == nome)
    wa = f.get_by_role("link", name="Abrir no WhatsApp")
    caso("Ficha: 'Abrir no WhatsApp' em nova aba", wa.get_attribute("target") == "_blank" and wa.get_attribute("href").startswith("https://wa.me/"))
    caso("Ficha: trilha de quem trouxe", f.locator(".trilha li").count() >= 2)
    cel = f.locator(".ficha-dados").inner_text()
    caso("Ficha: celular do Brasil no formato (19) 90932-1030", re.search(r"(?<!\+55 )\(\d{2}\) 9\d{4}-\d{4}", cel) is not None and "+55" not in cel, cel[:80])
    caso("Ficha: autorizações e contatos", "Autorizações" in f.inner_text() and "Contatos feitos" in f.inner_text())
    f.get_by_role("button", name="Registrar contato feito").click()
    e = pg.locator("dialog.janela[open]").last
    e.get_by_label("Como foi o contato").select_option("ligacao")
    e.get_by_label("Resultado").select_option("respondeu")
    e.get_by_role("button", name="Registrar contato").click()
    caso("Ficha: registrar contato com tipo e resultado da lista", "Contato registrado" in pg.locator(".aviso").last.inner_text())
    caso("Ficha: 'Trocar quem indicou' para o Acesso total", f.get_by_role("button", name="Trocar quem indicou").count() == 1)
    fechar_janela(pg)
    # ficha com redes sociais abre em nova aba
    com_rede = next(p for p in BASE_EX["pessoas"] if p["campanha_id"] == "c-renata" and p["redes"])
    pg.goto(apoio.BASE + "app.html#/pessoas?visao=lista&busca=" + com_rede["nome"].replace(" ", "+"))
    esperar_tela(pg)
    pg.locator(".conteudo tbody .linha-abrir").first.wait_for()
    pg.locator(".conteudo tbody .linha-abrir").first.click()
    pg.locator("dialog.janela[open] .ficha-dados").wait_for()
    redes = pg.locator("dialog.janela[open] .ficha-bloco a")
    caso("Ficha: redes sociais em nova aba", redes.count() >= 1 and all(r.get_attribute("target") == "_blank" for r in redes.all()))
    fechar_janela(pg)
    # Quem trouxe quem
    pg.locator(".visao", has_text="Quem trouxe quem").click()
    pg.locator(".arvore").first.wait_for()
    caso("Quem trouxe quem: abre nas fontes iniciais", pg.locator(".caminho [aria-current]").inner_text() == "Fontes iniciais")
    no = pg.locator(".arvore > li").first
    caso("Quem trouxe quem: cada nó mostra diretas e rede", re.search(r"\d+ diretas? · \d+ na rede", no.locator(".no-numeros").inner_text()) is not None, no.locator(".no-numeros").inner_text())
    no.locator(".abrir-ramo").click()
    no.locator(".arvore").wait_for()
    caso("Quem trouxe quem: o ramo cresce ao abrir", no.locator(".arvore > li").count() > 0)
    filho = no.locator(".arvore > li").first.locator(".descer")
    nome_filho = filho.inner_text()
    filho.click()
    pg.wait_for_selector(".no-aberto")
    caso("Quem trouxe quem: o nome desce até a pessoa", pg.locator(".caminho [aria-current]").inner_text() == nome_filho and "pessoa=" in pg.url)
    pg.locator(".caminho").get_by_role("button", name="Fontes iniciais").click()
    pg.wait_for_function("document.querySelector('.caminho [aria-current]')?.textContent === 'Fontes iniciais'")
    caso("Quem trouxe quem: o caminho sobe de volta", True)
    # Lideranças
    pg.locator(".visao", has_text="Lideranças").click()
    pg.locator(".conteudo table.tabela tbody tr").first.wait_for()
    num_col = lambda rot: [int(x.replace(".", "")) for x in pg.locator(f".conteudo tbody td[data-rotulo='{rot}'] button").all_inner_texts()]
    novos_lider, redes_lider = num_col("Entraram em 14 dias"), num_col("Na rede")
    pares = list(zip(novos_lider, redes_lider))
    caso("Lideranças: as mais ativas primeiro (entradas em 14 dias, depois a rede)", pares == sorted(pares, reverse=True) and len(pares) > 0, str(pares[:6]))
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.wait_for_function("getComputedStyle(document.querySelector('.conteudo tbody td.num'), '::before').content.includes('Entraram em 14 dias')")
    fontes_rotulo = pg.evaluate("[...document.querySelectorAll('.conteudo tbody td.num')].map((td) => getComputedStyle(td, '::before').fontFamily.split(',')[0])")
    pg.set_viewport_size({"width": 1366, "height": 900})
    caso("Lideranças no celular: rótulo do número na fonte do texto, não na mono", fontes_rotulo and all("Mono" not in f for f in fontes_rotulo), str(fontes_rotulo[:2]))
    primeiro = pg.locator(".conteudo tbody tr").first
    nome_l = primeiro.locator(".linha-abrir").inner_text()
    certos = 0
    for rot, esperado in (("Na rede", redes_lider[0]), ("Entraram em 14 dias", novos_lider[0])):
        primeiro.locator(f"td[data-rotulo='{rot}'] button").click()
        certos += total_da_janela(pg)[0] == esperado
        fechar_janela(pg)
    caso("Lideranças: cada número abre a lista com o total igual (rede e entradas em 14 dias)", certos == 2)
    primeiro.get_by_role("button", name="Ver a rede").click()
    pg.wait_for_selector(".no-aberto")
    caso("Lideranças: 'Ver a rede' abre a sub-rede na árvore", pg.locator(".caminho [aria-current]").inner_text() == nome_l
         and pg.locator(".no-aberto dd").nth(1).inner_text().replace(".", "") == str(redes_lider[0]))
    # Pedidos
    pg.locator(".visao", has_text="Pedidos").click()
    pg.locator(".fazer li").first.wait_for()
    caso("Pedidos: mostra o prazo", "Prazo até" in pg.locator(".fazer li").first.inner_text())
    pg.locator(".fazer li").first.get_by_role("button", name="Atender").click()
    j = pg.locator("dialog.janela[open]")
    caso("Pedidos: a confirmação diz o que é apagado", all(t in j.inner_text() for t in ("celular", "e-mail", "CPF", "endereço", "redes sociais", "Não dá para desfazer")))
    j.get_by_role("button", name="Apagar o cadastro").click()
    pg.wait_for_selector("[data-estado=vazio]")
    caso("Pedidos: depois de atender, a lista fica vazia", "Nenhum pedido aberto" in pg.locator(".conteudo").inner_text())
    ir(pg, "inicio")
    caso("Início sem o pedido depois de atendido", "pedido de exclusão" not in pg.locator(".fazer").inner_text() if pg.locator(".fazer").count() else True)
    caso("Pessoas sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- Mapa e Regiões ----------
def teste_mapa(b):
    for largura, altura in ((1366, 900), (390, 844)):
        ctx, pg = nova_pagina(b, largura, altura)
        pedidos_geo = []
        pg.on("request", lambda r: "/dados/geo/" in r.url and pedidos_geo.append(r.url))
        entrar(pg, "Acesso total")
        caso(f"{largura}: a malha do mapa não vem na primeira carga", not pedidos_geo, str(pedidos_geo))
        ir(pg, "mapa")
        pg.locator(".mapa-svg path").first.wait_for()
        caso(f"{largura}: Mapa carrega só a malha da UF usada", [u.rsplit('/', 1)[1] for u in pedidos_geo] == ["SP.json"], str(pedidos_geo))
        if largura == 1366:
            inds = pg.locator(".indicadores .visao").all_inner_texts()
            caso("Mapa: 4 indicadores", inds == ["Pessoas", "Pessoas por 1.000 habitantes", "Entradas em 7 dias", "Lideranças"], str(inds))
            cor1 = pg.evaluate("getComputedStyle(document.querySelector('.legenda .amostra.f4, .legenda .amostra')).backgroundColor")
            pg.locator(".indicadores .visao", has_text="Lideranças").click()
            pg.wait_for_function("document.querySelector('.legenda').innerText.includes('Lideranças')")
            cor2 = pg.evaluate("getComputedStyle(document.querySelector('.legenda .amostra')).backgroundColor")
            caso("Mapa: cada indicador tem a própria cor na legenda", cor1 != cor2, f"{cor1} x {cor2}")
            caso("Mapa: o indicador vai para o endereço", "indicador=liderancas" in pg.url)
            pg.locator(".indicadores .visao", has_text="Pessoas por 1.000").click()
            pg.wait_for_function("document.querySelector('.legenda').innerText.includes('por 1.000')")
            pg.locator(".mapa-svg path[data-cod='3509502']").click()
            caso("Mapa: por 1.000 habitantes mostra a taxa com 1 casa", re.search(r"\d+,\d por 1\.000 habitantes", pg.locator(".mapa-info").inner_text()) is not None, pg.locator(".mapa-info").inner_text())
            pg.locator(".indicadores .visao", has_text=re.compile("^Pessoas$")).click()
            pg.wait_for_timeout(300)
        pg.locator(".mapa-svg path[data-cod='3509502']").click()
        info = pg.locator(".mapa-info").inner_text()
        caso(f"{largura}: toque no município mostra nome e valor", "Campinas - SP" in info and re.search(r"\d+ pessoas", info) is not None, info)
        esperado = numero_do_texto(re.search(r"\d+ pessoas", info).group())
        pg.locator(".mapa-info").get_by_role("button").click()
        caso(f"{largura}: o botão abre a lista da cidade com o total igual", total_da_janela(pg)[0] == esperado)
        fechar_janela(pg)
        if largura == 390:
            caso("390: lista de cidades com valor abaixo do mapa", pg.evaluate("document.querySelector('.mapa-cidades').getBoundingClientRect().top >= document.querySelector('.mapa-quadro').getBoundingClientRect().bottom"))
            caso("390: mapa sem rolagem lateral", sem_lateral(pg))
        caso(f"{largura}: Mapa sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()

    # Regiões
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "mapa?visao=regioes")
    pg.locator(".regiao").first.wait_for()
    antes = pg.locator(".regiao").count()
    rotulos = pg.locator(".regiao .acoes button").all_inner_texts()
    caso("Regiões: todo botão do cartão começa com verbo", all(re.match(r"^(Ver|Mudar|Renomear)\b", t) for t in rotulos), str(rotulos[:3]))
    pg.get_by_role("button", name="Criar região").click()
    pg.get_by_label("Nome da região").fill("Vale do Paraíba")
    pg.locator("dialog[open]").get_by_role("button", name="Criar região").click()
    pg.wait_for_function(f"document.querySelectorAll('.regiao').length === {antes + 1}")
    caso("Regiões: criar", "Vale do Paraíba" in pg.locator(".regioes").inner_text())
    card = pg.locator(".regiao", has_text="Vale do Paraíba")
    card.get_by_role("button", name="Renomear").click()
    pg.get_by_label("Nome da região").fill("Vale")
    pg.locator("dialog[open]").get_by_role("button", name="Salvar o nome").click()
    pg.wait_for_function("[...document.querySelectorAll('.regiao b')].some((b) => b.textContent === 'Vale')")
    caso("Regiões: renomear", True)
    pg.locator(".regiao", has_text=re.compile(r"^Vale")).get_by_role("button", name="Mudar municípios").click()
    j = pg.locator("dialog.janela[open]")
    j.get_by_label("Incluir município").press_sequentially("sao jose dos c")
    j.locator(".rg-achados li", has_text="São José dos Campos - SP").get_by_role("button", name="Incluir").click()
    pg.wait_for_function("document.querySelector('dialog[open] .rg-titulo').textContent.includes('1 município')")
    caso("Regiões: incluir município pela busca", "São José dos Campos - SP" in j.locator(".rg-atuais").inner_text())
    j.locator(".rg-atuais li", has_text="São José dos Campos").get_by_role("button", name="Tirar").click()
    caso("Regiões: tirar some da lista na hora", "São José dos Campos" not in j.locator(".rg-atuais").inner_text())
    j.locator(".aviso").get_by_role("button", name="Desfazer").click()
    caso("Regiões: Desfazer devolve o município", "São José dos Campos - SP" in j.locator(".rg-atuais").inner_text())
    fechar_janela(pg)
    pg.wait_for_function("[...document.querySelectorAll('.regiao')].some((r) => r.textContent.includes('1 município'))")
    caso("Regiões: o cartão mostra o município incluído", True)
    caso("Regiões sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- Convites ----------
def teste_convites(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "convites")
    secoes = pg.locator(".conteudo h2").all_inner_texts()
    caso("Convites: link da campanha, nomeados e equipe", secoes == ["Link da campanha", "Links nomeados", "Links de equipe"], str(secoes))
    c = pg.locator(".link-cartao", has_text="feira-de-campinas")
    esperado = numero_do_texto(c.locator(".mini-numeros .num-bt").inner_text())
    c.locator(".mini-numeros .num-bt").click()
    caso("Convites: cadastros abre as pessoas do link com o total igual", total_da_janela(pg)[0] == esperado)
    fechar_janela(pg)
    c.locator("summary", has_text="Ver por dia").click()
    caso("Convites: visitas e cadastros por dia", c.locator("table tbody tr").count() > 0)
    certos, itens = 0, 0
    for bt in c.locator("[data-dia]").all()[:3]:
        esperado = numero_do_texto(bt.inner_text())
        bt.click()
        certos += total_da_janela(pg)[0] == esperado
        itens += 1
        fechar_janela(pg)
    caso(f"Convites: o cadastro de cada dia abre a lista com o total igual ({certos} de {itens})", itens > 0 and certos == itens)
    pg.get_by_role("button", name="Criar link").click()
    j = pg.locator("dialog.janela[open]")
    j.get_by_label("Nome do link").press_sequentially("Festa do Bairro")
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('Livre')")
    caso("slug livre: o endereço sai do nome e mostra o endereço final", j.get_by_label("Endereço").input_value() == "festa-do-bairro" and "teste.local/festa-do-bairro" in j.locator("#lk-slug-r").inner_text())
    j.get_by_label("Endereço").fill("")
    j.get_by_label("Endereço").press_sequentially("renata-lobo")
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('em uso')")
    caso("slug ocupado: diz e sugere outro", j.locator("#lk-slug-r").get_by_role("button", name=re.compile("^Usar ")).count() == 1)
    j.get_by_label("Endereço").fill("a")
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('3 a 40')")
    caso("slug inválido: diz a regra", True)
    j.get_by_label("Endereço").fill("admin")
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('reservado')")
    caso("slug reservado: diz que é reservado", True)
    j.get_by_label("Endereço").fill("festa-do-bairro")
    j.get_by_label("Dono do link").press_sequentially("Paula Souza")
    j.locator(".lk-donos li", has_text="Paula Souza").get_by_role("button", name="Escolher").click()
    caso("dono escolhido pela lista com busca", "Paula Souza" in j.locator("#lk-dono-r").inner_text())
    j.get_by_label("Vale até").fill("2026-12-31")
    j.get_by_role("button", name="Criar link").click()
    pg.wait_for_selector(".link-cartao:has-text('festa-do-bairro')")
    caso("criar link nomeado: aparece com dono e prazo", "Dono: Paula Souza. Vale até 31/12/2026" in pg.locator(".link-cartao", has_text="festa-do-bairro").inner_text())
    card = pg.locator(".link-cartao", has_text="festa-do-bairro")
    card.get_by_role("button", name="Desativar").click()
    pg.locator(".aviso").last.get_by_role("button", name="Desfazer").click()
    caso("desativar com Desfazer: o link continua ativo", card.get_by_role("button", name="Desativar").is_enabled())
    card.get_by_role("button", name="Desativar").click()
    pg.wait_for_selector("details.desativados .link-cartao:has-text('festa-do-bairro')", state="attached", timeout=12000)
    parado = pg.locator("details.desativados .link-cartao", has_text="festa-do-bairro")
    pg.locator("details.desativados summary").click()
    caso("link desativado vai para Links desativados, com 'Reativar'", parado.get_by_role("button", name="Reativar").is_visible())
    parado.get_by_role("button", name="Reativar").click()
    pg.wait_for_function("!document.querySelector('details.desativados')?.innerText.includes('festa-do-bairro')")
    caso("Reativar: o link volta aos ativos", pg.locator(".link-cartao:not(.parado)", has_text="festa-do-bairro").get_by_role("button", name="Desativar").count() == 1)
    pg.get_by_role("button", name="Criar link").click()
    j = pg.locator("dialog.janela[open]")
    j.get_by_text("Equipe: dá acesso").click()
    pg.wait_for_function("document.querySelector('#lk-perfil option')")
    caso("link de equipe pede o perfil", j.get_by_label("Perfil de quem entra").is_visible())
    fechar_janela(pg)
    caso("Convites sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- Liderança ----------
def teste_lideranca(b):
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Liderança")
    caso("Liderança: o link de convite vem primeiro", pg.locator(".conteudo h2").first.inner_text() == "Seu link de convite")
    nomes = pg.locator(".barra .item .nome").all_inner_texts()
    caso("Liderança: destinos Início, Minha rede, Convites, Mais", nomes == ["Início", "Minha rede", "Convites", "Mais"], str(nomes))
    caso("barra com ícone de traço, sem sigla", pg.locator(".barra .item svg.icone").count() == 4 and pg.locator(".sigla").count() == 0)
    conferir_numeros(pg, "Liderança")
    ir(pg, "minha_rede")
    caso("Minha rede: visões sem Pedidos", pg.locator(".visoes .visao").all_inner_texts() == ["Lista", "Quem trouxe quem", "Lideranças"])
    pg.locator(".visao", has_text="Quem trouxe quem").click()
    pg.wait_for_selector(".no-aberto")
    caso("Minha rede: a árvore abre na própria liderança", pg.locator(".no-aberto .cab b").inner_text() == "Paula Souza")
    caso("Minha rede: sem caminho que só repete o nome do cartão", pg.locator(".caminho").count() == 0)
    ir(pg, "convites")
    caso("Liderança em Convites: só o seu link e os seus links", pg.locator(".conteudo h2").all_inner_texts() == ["Seu link", "Links nomeados"])
    pg.goto(apoio.BASE + "app.html#/gastos")
    pg.wait_for_selector("[data-estado=sem-permissao]")
    caso("Liderança em Gastos: estado sem permissão", True)
    pg.goto(apoio.BASE + "app.html#/planilhas")
    pg.wait_for_selector("[data-estado=vazio]")
    caso("Planilhas: estado vazio com o nome certo", pg.locator(".conteudo h1").inner_text() == "Planilhas")
    pg.locator(".barra [data-mais]").click()
    caso("Mais abre em janela no centro", pg.locator("dialog.janela[open] h2").inner_text() == "Mais")
    fechar_janela(pg)
    caso("barra do rodapé não cobre conteúdo (folga embaixo maior que a barra)",
         pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.conteudo')).paddingBottom) >= document.querySelector('.barra').offsetHeight"))
    caso("Liderança sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- Partido e Frente ----------
def teste_organizacoes(b):
    for perfil in ("Partido", "Frente"):
        ctx, pg = nova_pagina(b, 1366, 900)
        entrar(pg, perfil)
        texto = pg.locator(".conteudo").inner_text()
        caso(f"{perfil}: abre em Candidaturas", pg.locator(".conteudo h1").inner_text() == "Candidaturas")
        destinos = [d for d in pg.locator(".menu .menu-itens").first.inner_text().split("\n") if d.strip()]
        caso(f"{perfil}: destinos Candidaturas, Convites", destinos == ["Candidaturas", "Convites"], str(destinos))
        if perfil == "Partido":
            caso("Partido: mostra a sigla e o número", "PEX" in texto and "99123" in texto)
        else:
            achado = PARTIDO_OU_NUMERO.findall(texto + pg.locator(".menu").inner_text() + pg.locator("#topo").inner_text())
            caso("Frente: nenhum partido nem número de urna na tela", not achado and pg.locator(".candidatura-linha").count() == 2, str(achado))
        conferir_numeros(pg, perfil)
        pg.locator(".conteudo button.numero").first.click()
        d = pg.locator("dialog.janela[open]")
        d.locator("[data-total]").wait_for()
        caso(f"{perfil}: número abre municípios, nunca nomes", d.locator("th", has_text="Município").count() == 1 and d.locator("th", has_text="Nome").count() == 0)
        if perfil == "Frente":
            achado = PARTIDO_OU_NUMERO.findall(d.inner_text())
            caso("Frente: nenhum partido nem número na janela", not achado, str(achado))
        fechar_janela(pg)
        caso(f"{perfil} sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()


# ---------- estados ----------
def teste_estados(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    apoio.falhar(pg, inicio="servidor")
    pg.reload()
    pg.wait_for_selector("[data-estado=erro]")
    caso("estado de erro com 'Tentar de novo'", pg.get_by_role("button", name="Tentar de novo").count() == 1)
    apoio.falhar(pg)
    pg.get_by_role("button", name="Tentar de novo").click()
    esperar_tela(pg)
    caso("'Tentar de novo' carrega a tela", pg.locator(".conteudo h2").first.inner_text() == "O que fazer agora")
    apoio.falhar(pg, inicio="segurar")
    pg.reload()
    pg.wait_for_selector("[data-estado=carregando]")
    caso("estado carregando no formato da tela", pg.locator("[data-estado=carregando] .bloco").count() >= 4)
    apoio.falhar(pg)
    for destino, nome in (("equipe", "Equipe"), ("gastos", "Gastos"), ("simular", "Simular votos"), ("historico", "Histórico"), ("ajustes", "Ajustes")):
        ir(pg, destino)
        caso(f"{nome}: estado vazio com o nome certo", pg.locator(".conteudo h1").inner_text() == nome and pg.locator("[data-estado=vazio]").count() == 1)
    ctx.close()


ALVOS = r"""() => [...document.querySelectorAll('button, a[href], input, select, summary, [role=option]')].filter((e) => {
    const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert], details:not([open]) > :not(summary)');
  }).map((e) => { const alvo = e.type === 'checkbox' || e.type === 'radio' ? e.closest('label') || e : e; const r = alvo.getBoundingClientRect();
    return { nome: (e.textContent || e.getAttribute('aria-label') || e.name || e.type || '').trim().slice(0, 30), a: Math.round(r.height), l: Math.round(r.width) }; })
  .filter((x) => x.a < 44 || x.l < 44)"""

DURACOES = r"""() => Math.max(0, ...[...document.querySelectorAll('*')].flatMap((e) => { const s = getComputedStyle(e);
    return [...s.transitionDuration.split(','), ...s.animationDuration.split(',')].map((v) => parseFloat(v) * (v.trim().endsWith('ms') ? 1 : 1000)); }))"""


def teste_acessibilidade(b):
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
    for rota in ("pessoas", "pessoas?visao=rede", "pessoas?visao=liderancas", "pessoas?visao=pedidos", "mapa", "mapa?visao=regioes", "convites"):
        ir(pg, rota)
        pg.wait_for_timeout(400)
        pequenos[rota] = pg.evaluate(ALVOS)
    entrar(pg, "Liderança")
    pequenos["inicio-lideranca"] = pg.evaluate(ALVOS)
    for tela, lista in pequenos.items():
        caso(f"alvo de toque de 44 px: {tela}", not lista, json.dumps(lista, ensure_ascii=False)[:300])
    ctx.close()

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

    for movimento in ("reduce", "no-preference"):
        ctx = apoio.novo_contexto(b, 390, 844, movimento=movimento); apoio.preparar(ctx); pg = ctx.new_page()
        entrar(pg, "Acesso total")
        pg.wait_for_selector(".conteudo .numero")
        maior = pg.evaluate(DURACOES)
        if movimento == "reduce":
            valor = pg.evaluate("[...document.querySelectorAll('.numero[data-valor]')].map((e) => [e.dataset.valor, e.querySelector('.valor').textContent.replace(/\\D/g, '')])")
            caso("reduzir movimento: nenhuma transição nem animação acima de 10 ms", maior <= 10, f"{maior} ms")
            caso("reduzir movimento: número já nasce no valor final", all(v == t for v, t in valor), str(valor[:3]))
        else:
            caso("sem a preferência: há transição ou animação (o bloco de reduzir é o que desliga)", maior > 10, f"{maior} ms")
            caso("barra da meta anda em 600 ms", pg.evaluate("getComputedStyle(document.querySelector('.meta-barra span')).transitionDuration") == "0.6s")
            pg.wait_for_timeout(700)
            caso("número chega ao valor final em até 600 ms", pg.evaluate("[...document.querySelectorAll('.numero[data-valor]')].every((e) => e.querySelector('.valor').textContent.replace(/\\D/g, '') === e.dataset.valor)"))
        ctx.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        navegador = p.chromium.launch(channel="chrome")
        grupos = (teste_convite, teste_frente_e_nomeado, teste_slug_inexistente, teste_celular_repetido, teste_viacep_fora, teste_meus_dados,
                  teste_entrada, teste_inicio_total, teste_pessoas, teste_mapa, teste_convites, teste_lideranca, teste_organizacoes,
                  teste_estados, teste_acessibilidade)
        so = sys.argv[1:]
        for t in grupos:
            if so and t.__name__ not in so:
                continue
            try:
                t(navegador)
            except Exception as e:  # registra e segue para o próximo grupo
                caso(f"{t.__name__} terminou com exceção", False, " | ".join(str(e).splitlines()[:12]))
        navegador.close()
    falhas = [r for r in resultados if not r[1]]
    print(f"\nCasos: {len(resultados)}, passaram: {len(resultados) - len(falhas)}, falharam: {len(falhas)}")
    sys.exit(1 if falhas else 0)
