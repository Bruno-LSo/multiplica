# web/testes/navegador.py
# Teste de ponta a ponta no modo exemplo, com Playwright e o Chrome da máquina.
# Uso: py -3.12 web/testes/navegador.py [grupo ...]. A bateria inteira, mais rápida: py -3.12 web/testes/paralelo.py navegador
# Casos: convite completo, Frente sem partido nem número, link nomeado, slug inexistente, celular repetido (com e sem
# o link), ViaCEP fora do ar, Meus dados; entrada (senha errada, sem acesso, espaço, esqueci, manter, troca da senha
# inicial, sessão terminada); cada número abre a lista com o total igual; Pessoas (Lista, filtros, páginas, ação em
# volume com Desfazer, ficha, Quem trouxe quem, Lideranças, Pedidos); Mapa (indicador, toque, lista da cidade,
# Regiões); Convites (endereço livre, em uso, inválido, reservado, criar, desativar); Partido e Frente; estados;
# onda D: Equipe (senha 1 vez e fora da lista, do histórico, da planilha), Gastos, Simular, Planilhas, Histórico,
# Ajustes, a organização que abre a candidatura e volta, Frente sem partido nem número, Plataforma;
# alvo de toque e teclado; onda G1: casca de cada perfil, endereços antigos, busca, meta e previsão, efeitos e fundo;
# onda G2A: a Rede com 1 cabeçalho e 3 visões. Cada filtro em cada visão contra a base refeita em Python, cada controle
# acionado, Voltar do navegador, Lideranças em lotes, falha por célula, perfis e planilha com os filtros.
import json
import re
import sys
import tempfile
from io import BytesIO
from pathlib import Path

from PIL import Image
from playwright.sync_api import Error, sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
import apoio  # noqa: E402
import entrada_estados as E  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
BASE_EX = json.loads((RAIZ / "exemplo" / "base.json").read_text(encoding="utf-8"))
G_EX = json.loads((RAIZ / "exemplo" / "gestao.json").read_text(encoding="utf-8"))
POP_BEN = f'{json.loads((RAIZ / "exemplo" / "populacao.json").read_text(encoding="utf-8"))["municipios"]["5101837"]:,}'.replace(",", ".")  # Boa Esperança do Norte
CAMPINAS = set(next(r for r in BASE_EX["regioes"] if r["id"] == "r-campinas")["municipios"])  # a região do perfil Coordenação regional
resultados = []
PARTIDO_OU_NUMERO = re.compile(r"\b(PEX|PNX|99123|99456|Partido|partido)\b")


def caso(nome, ok, detalhe=""):
    resultados.append((nome, bool(ok), detalhe))
    print(("ok    " if ok else "FALHA ") + nome + (f"  ({detalhe})" if detalhe else ""))


def sem_rolagem(pg):
    return pg.evaluate("[document.documentElement, ...document.querySelectorAll('body > main, .conteudo, .rede-miolo')].every((e) => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth)")


def sem_lateral(pg):
    return pg.evaluate("[document.documentElement, ...document.querySelectorAll('body, .app, body > main, .conteudo, .rede-miolo')].every((e) => e.scrollWidth <= e.clientWidth)")


def nova_pagina(b, largura=390, altura=844, viacep="ok", tema="claro", **kw):
    ctx = apoio.novo_contexto(b, largura, altura, tema)
    apoio.preparar(ctx, viacep=viacep, **kw)
    pg = ctx.new_page()
    pg.erros = []
    pg.on("console", lambda m: m.type == "error" and pg.erros.append(m.text))
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    return ctx, pg


def esperar_tela(pg):
    pg.wait_for_selector(".conteudo h1")
    pg.wait_for_function("!document.querySelector('.conteudo [data-estado=carregando]')")


def pintar(pg):
    """espera a janela no tamanho pedido e 3 quadros. Com a máquina ocupada, 1 quadro passa de 400 ms, e a leitura pegaria a tela no
    meio da conta (desenhoDaHoje e encher.js), estado que a pessoa não vê"""
    v = pg.viewport_size
    pg.evaluate("async ([w, h]) => { while (innerWidth !== w || innerHeight !== h) await new Promise(requestAnimationFrame); for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); }", [v["width"], v["height"]])


# contas de exemplo que a tela Entrar não lista: a lista é pública e não diz que existe perfil com Gastos
FORA_DA_LISTA = {"Financeiro": "otavio@exemplo.com.br"}


def entrar(pg, perfil, escolher=0):
    pg.goto(apoio.BASE + "app/entrar.html")
    if perfil in FORA_DA_LISTA:
        pg.get_by_label("E-mail", exact=True).fill(FORA_DA_LISTA[perfil]); pg.locator("#senha").fill("exemplo-2026")
    else:
        apoio.perfis(pg).filter(has=pg.locator("b", has_text=re.compile(f"^{perfil}$"))).click()
    pg.locator("#entrar-ok").click()
    pg.wait_for_selector(".cartao-acesso, .conteudo h1, .form-entrar h1:text('Crie a sua senha')")
    if escolher is not None and pg.locator(".cartao-acesso").count():
        pg.locator(".cartao-acesso").nth(escolher).click()
    esperar_tela(pg)


def ir(pg, rota):
    pg.goto(apoio.BASE + "app/app.html#/" + rota)
    esperar_tela(pg)


def como_inexistente(pg, rota):
    """o endereço dá a mesma página, o mesmo endereço final e o mesmo título de um endereço que não existe"""
    vistos = []
    for r in ("rota-que-nao-existe", rota):
        pg.goto(apoio.BASE + "app/entrar.html#x"); pg.goto(apoio.BASE + "app/app.html#/" + r)
        esperar_tela(pg)
        pg.wait_for_timeout(300)
        vistos.append((pg.locator("main, .conteudo").first.inner_text().replace(r, "?"), pg.url.replace(r, "?"), pg.title()))
    return vistos[0] == vistos[1]


def titulo(pg):
    # o cabeçalho fixo põe a contagem dentro do h1: "Equipe: 6 acessos"
    return pg.locator(".conteudo h1").first.text_content().split(":")[0].strip()


def continuar(pg):
    pg.locator("dialog.janela[open] [data-continuar]:visible, .conteudo [data-continuar]:visible").last.click()


def total_da_janela(pg):
    d = pg.locator("dialog.janela[open]").last
    d.locator("[data-total]:visible").wait_for()
    total = int(d.locator("[data-total]:visible").get_attribute("data-total"))
    soma = d.locator("[data-soma]")
    return total, (int(soma.get_attribute("data-soma")) if soma.count() else None)


def filtro_da_lista(lista, rotulo):
    # o filtro pode estar atrás do botão "Filtros": abre antes de usar. A lista se arruma no quadro seguinte ao que abre
    pintar(lista.page)
    sel = lista.get_by_label(rotulo, exact=True)
    if not sel.is_visible():
        lista.locator(".mais-filtros-bt").click()
    return sel


def fechar_janela(pg):
    pg.locator("dialog.janela[open]").last.get_by_role("button", name="Fechar").click()
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")


def abrir_conta(pg):
    # a conta fica no canto, nos 2 tamanhos de tela
    pg.locator("#topo [data-conta]").click()
    d = pg.locator("dialog.janela[open]")
    d.locator(".conta-acoes").wait_for()
    return d


def nav_de(pg):
    v = pg.viewport_size
    return ".topo-nav" if v["width"] >= 900 or (v["width"] >= 680 and v["height"] <= 520) else ".barra"


def destinos_a_vista(pg):
    # os nomes da barra que a tela mostra: a do topo no computador e no celular deitado, a do rodapé no celular
    nav = nav_de(pg)
    return [t.strip() for t in pg.locator(f"{nav} .item").all_inner_texts()]


def baixado(d):
    # save_as serve aos 2 modos: navegador próprio e navegador compartilhado (paralelo.py)
    with tempfile.TemporaryDirectory() as pasta:
        alvo = Path(pasta) / "baixado"
        d.save_as(alvo)
        return alvo.read_bytes().decode("utf-8")


def numero_do_texto(t):
    return int(re.search(r"\d[\d.]*", t).group().replace(".", ""))


# ---------- convite ----------
def esperar_opcoes(pg, condicao):
    """a busca sai 200 ms depois da última tecla: em máquina ocupada, a pausa entre 2 teclas mostra antes a lista do texto pela metade"""
    try:
        pg.wait_for_function(f"(() => {{ const o = [...document.querySelectorAll('[role=option]')]; return o.length > 0 && {condicao}; }})()", timeout=10000)
    except (Error, TimeoutError):  # o segundo é o da bateria com a CSP
        pass  # o caso logo abaixo falha e mostra a lista que ficou


def teste_convite(b):
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")
    caso("convite: 'Paula te chamou'", pg.locator("h1").inner_text() == "Paula te chamou")
    caso("convite: 1 tela, com o cadastro e 1 botão, sem passos", pg.locator("form.form-convite").count() == 1 and pg.get_by_role("button", name="Entrar na rede").count() == 1 and "Passo" not in pg.locator("main").inner_text())
    caso("convite: nome, celular e cidade à vista, o resto recolhido", all(pg.get_by_label(r, exact=True).is_visible() for r in ("Nome completo", "Celular com WhatsApp", "Cidade")) and not pg.get_by_label("CEP da sua casa").is_visible())
    caso("convite sem rolagem lateral em 390 x 844", sem_lateral(pg))
    caso("consentimentos nunca já marcados", pg.locator(".consentimentos input:checked").count() == 0)
    caso("sem caixa de autorização para a organização", pg.locator("[name=cons-organizacao]").count() == 0)
    quem = pg.locator(".quem-ve")
    caso("quem vê o cadastro fica escrito antes do botão", quem.count() == 1 and "Partido Exemplo" in quem.inner_text()
         and pg.evaluate("document.querySelector('.quem-ve').compareDocumentPosition(document.querySelector('form button[type=submit]')) & 4"))
    pg.locator("form button[type=submit]").click()
    caso("envio vazio fica no cadastro e foca o nome", pg.evaluate("document.activeElement.closest('.campo')?.querySelector('label')?.textContent") == "Nome completo")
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
    cidade = pg.get_by_label("Cidade", exact=True)
    pg.locator("form button[type=submit]").click()
    caso("cidade vazia: diz o que fazer e foca a cidade", "escolha na lista" in pg.locator(".campo", has=cidade).locator(".retorno").inner_text() and pg.evaluate("document.activeElement.getAttribute('role')") == "combobox")
    cidade.press_sequentially("bom jesus, pi")
    esperar_opcoes(pg, "o.every((x) => x.querySelector('.uf').textContent === 'PI')")
    caso("cidade com nome repetido: o estado depois da vírgula filtra", set(pg.locator("[role=option] .uf").all_inner_texts()) == {"PI"}, str(pg.locator("[role=option]").all_inner_texts()))
    cidade.fill("")
    cidade.press_sequentially("americ")
    pg.locator("[role=option]", has_text=re.compile("^Americana")).click()
    caso("cidade: 1 toque na lista escolhe", cidade.input_value() == "Americana - SP", cidade.input_value())
    pg.locator("summary").click()
    pg.get_by_label("CEP da sua casa").press_sequentially("13010111")
    pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('Vale a do CEP')")
    caso("CEP de outra cidade: vale a do CEP, e a tela avisa", cidade.input_value() == "Campinas - SP", cidade.input_value())
    caso("o CEP traz só a cidade: a tela não pede nem mostra a rua", pg.get_by_label("Rua", exact=True).count() == 0 and "Barão de Jaguara" not in pg.locator(".form-convite").inner_text())
    pg.get_by_label("E-mail").fill("Maria@Exemplo.COM")
    caso("Mais sobre você: rede com @ como prefixo", pg.locator(".com-prefixo .prefixo").first.inner_text() == "@")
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
    caso("a declaração de 16 anos é obrigatória", "16 anos ou mais" in pg.locator(".erro-form").inner_text())
    pg.locator("[name=cons-idade]").check()
    pg.locator("form button[type=submit]").click()
    caso("autorização do cadastro é obrigatória", "marque a autorização" in pg.locator(".erro-form").inner_text())
    # item 5 da onda D: "Ler o texto" na mesma linha da autorização, logo depois do texto
    linha = pg.evaluate("""() => [...document.querySelectorAll('.autorizacao')].map((l) => {
      const t = l.querySelector('[id$=-t]').getBoundingClientRect(), b = l.querySelector('.ler').getBoundingClientRect();
      return b.top < t.bottom && b.bottom > t.top && b.left >= t.right - 1 && b.left - t.right < 24; })""")
    caso("'Ler o texto' na mesma linha da autorização, logo depois", linha and all(linha), str(linha))
    pg.get_by_role("button", name="Ler o texto").first.click()
    caso("'Ler o texto' abre a janela do termo", pg.locator("dialog.janela[open]").count() == 1)
    pg.keyboard.press("Escape")
    aceitar(pg)
    pg.locator("form button[type=submit]").click()
    pg.wait_for_selector(".link-proprio .qr svg")
    caso("depois do envio: 'Agora é a sua vez, Maria'", pg.locator("h1").inner_text() == "Agora é a sua vez, Maria")
    caso("depois do envio: link próprio pelo nome", pg.locator("#meu-link").inner_text() == "multipliqueai.com.br/maria-da-silva")
    wa = pg.get_by_role("link", name="Mandar no WhatsApp")
    caso("depois do envio: WhatsApp em nova aba com o texto e o link", wa.get_attribute("href").startswith("https://wa.me/?text=") and "maria-da-silva" in wa.get_attribute("href")
         and wa.get_attribute("target") == "_blank" and "noopener" in wa.get_attribute("rel"))
    caso("depois do envio sem rolagem lateral em 390 x 844", sem_lateral(pg))
    caso("convite sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_frente_e_nomeado(b):
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "joao-mendes")
    pg.wait_for_selector("h1.chamou")
    t1 = pg.locator("body").inner_text()
    pg.get_by_label("Nome completo").fill("Teresa Lima")
    pg.get_by_label("Celular com WhatsApp").press_sequentially("19991230000")
    escolher_cidade(pg)
    aceitar(pg)
    pg.locator("form button[type=submit]").click()
    pg.wait_for_selector(".link-proprio")
    t3 = pg.locator("body").inner_text() + pg.get_by_role("link", name="Mandar no WhatsApp").get_attribute("href")
    caso("Frente: mostra o nome do responsável", "Com o apoio de Marta Quintela" in t1)
    achado = PARTIDO_OU_NUMERO.findall(t1 + t3)
    caso("Frente: nenhum partido nem número de urna no convite e depois do envio", not achado, str(achado))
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
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")
    caso("teste local por convite.html?c=<slug>", pg.locator("h1").inner_text() == "Paula te chamou")
    # candidatura suspensa pela plataforma ou pela própria equipe: não é falha de conexão
    apoio.falhar(pg, convite_abrir="campanha_inativa")
    pg.reload()
    pg.wait_for_selector(".estado")
    t = pg.locator("main").inner_text()
    caso("candidatura suspensa: a tela diz e não manda conferir a conexão", "não recebe cadastros agora" in t and "conexão" not in t and "Tentar de novo" not in t, t)
    ctx.close()


def escolher_cidade(pg, texto="campinas", nome="Campinas"):
    pg.get_by_label("Cidade", exact=True).press_sequentially(texto)
    pg.locator("[role=option]", has_text=re.compile(f"^{nome}")).first.click()


def aceitar(pg):
    """as caixas obrigatórias do convite: a idade, quando a candidatura pede, e a do cadastro"""
    for caixa in ("cons-idade", "cons-cadastro"):
        if pg.locator(f"[name={caixa}]").count():
            pg.locator(f"[name={caixa}]").check()


def preencher_basico(pg, nome, celular):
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
        escolher_cidade(pg)
        aceitar(pg)
        pg.locator("form button[type=submit]").click()
        if com_link:
            pg.wait_for_selector(".link-proprio")
            caso("celular repetido e mesmo primeiro nome: diz que já está na rede", "Este celular já está na rede" in pg.locator("main").inner_text())
            caso("celular repetido e mesmo primeiro nome: mostra o link que a pessoa já tem", pg.locator("#meu-link").inner_text() == f"multipliqueai.com.br/{links[alvo['id']]}")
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
    pg.locator("summary").click()
    pg.get_by_label("CEP da sua casa").press_sequentially("13010111")
    aceitar(pg)
    pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('não respondeu')", timeout=15000)
    caso("ViaCEP fora: a tela diz e aponta a lista de cidades", "Escolha a cidade na lista" in pg.locator(".form-convite").inner_text() and pg.get_by_label("Cidade", exact=True).is_visible())
    caso("ViaCEP fora: 1 tentativa e 1 nova tentativa", len(pedidos) == 2, f"{len(pedidos)} pedidos")
    pg.get_by_label("Cidade", exact=True).press_sequentially("sao jose dos")
    esperar_opcoes(pg, "o.some((x) => x.textContent.includes('São José dos Campos'))")
    caso("busca de cidade sem acento (municipios_buscar novo)", "São José dos Campos" in pg.locator("[role=listbox]:visible").inner_text())
    pg.locator("[role=option]", has_text="São José dos Campos").click()
    aceitar(pg)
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


def teste_convite_cabe(b):
    # o botão principal fica à vista sem rolar em 390 x 844, com "Mais sobre você" fechado, também com o maior texto que o banco aceita (140)
    maior = ("Venha construir esta campanha com a gente na sua cidade e no seu bairro, com quem conhece de perto cada rua e cada problema de verdade. Vamos!!" * 2)[:140]
    for slug in ("paula-souza", "joao-mendes", "feira-de-campinas"):
        for tema in ("claro", "escuro"):
            ctx = apoio.novo_contexto(b, 390, 844, tema)
            apoio.preparar(ctx)
            pg = ctx.new_page()
            pg.goto(apoio.BASE + slug)
            pg.wait_for_selector("form.form-convite")
            pg.evaluate("(t) => { const q = document.querySelector('.quem'); let e = q.querySelector('.texto-convite'); if (!e) { e = document.createElement('p'); e.className = 'apoio texto-convite'; q.append(e); } e.textContent = t; }", maior)
            fim = pg.evaluate("document.querySelector('.form-convite [type=submit]').getBoundingClientRect().bottom")
            caso(f"convite {slug}, tema {tema}: botão à vista sem rolar em 390 x 844, com texto de 140 caracteres", fim <= 844, f"termina em {round(fim)} px")
            pg.locator("summary").click()  # aberto antes: em 280 x 800 o cadastro vazio passa para passos
            pg.set_viewport_size({"width": 280, "height": 800})
            caso(f"convite {slug}, tema {tema}: sem rolagem lateral em 280 px, com Mais sobre você aberto", sem_lateral(pg))
            ctx.close()


# ---------- entrada ----------
def esqueci_a_senha(pg):
    """no mesmo cartão: e-mail, código e senha nova; termina de volta em Entrar"""
    form, erro = pg.locator("[data-senha-codigo]"), pg.locator("[data-senha-codigo] [role=alert]")
    foco = lambda: pg.evaluate("document.activeElement.closest('.campo')?.querySelector('label')?.textContent || document.activeElement.textContent")
    pg.get_by_label("E-mail").fill("lideranca@exemplo.com.br")
    pg.get_by_role("button", name="Esqueci a senha").click()
    form.wait_for()
    caso("esqueci a senha: abre no mesmo cartão, com o e-mail já digitado e o foco nele", form.get_by_label("E-mail").input_value() == "lideranca@exemplo.com.br" and "E-mail" in foco() and pg.locator("#entrar-ok").count() == 0, foco())
    form.get_by_label("E-mail").fill("sem-arroba")
    form.get_by_role("button", name="Enviar código").click()
    caso("esqueci a senha: e-mail fora do formato não avança", form.get_by_label("Código de 6 números").count() == 0 and "E-mail" in foco())
    form.get_by_label("E-mail").fill("lideranca@exemplo.com.br")
    # servidor sem o envio de e-mail: a tela manda falar com a equipe
    apoio.falhar(pg, senha_codigo_pedir="email_nao_configurado")
    form.get_by_role("button", name="Enviar código").click()
    pg.wait_for_function("document.querySelector('[data-senha-codigo] [role=alert]').textContent.length > 0")
    caso("esqueci a senha: sem o envio de e-mail, manda pedir a quem administra", erro.inner_text() == "Peça uma senha nova a quem administra a sua equipe.", erro.inner_text())
    apoio.falhar(pg)
    form.get_by_role("button", name="Enviar código").click()
    codigo = form.get_by_label("Código de 6 números")
    codigo.wait_for()
    t = form.inner_text()
    caso("esqueci a senha: o passo do código não diz se há conta e traz a nota do exemplo", "Se este e-mail tiver conta, o código chega em alguns minutos." in t and "No exemplo, o código é 000000." in t)
    caso("esqueci a senha: a regra da senha fica à vista", "De 10 a 72 caracteres, com letra e número." in t)
    caso("esqueci a senha: o foco vai ao código, com teclado de número e código do aparelho", "Código" in foco() and codigo.get_attribute("inputmode") == "numeric" and codigo.get_attribute("autocomplete") == "one-time-code", foco())
    ordem = [foco()]
    for _ in range(12):
        pg.keyboard.press("Tab")
        ordem.append(foco())
        if "Voltar" in ordem[-1]:
            break
    chave = [next((i for i, x in enumerate(ordem) if y in x), -1) for y in ("Código", "Senha nova", "Gravar a senha nova", "Enviar outro código", "Voltar para Entrar")]
    caso("esqueci a senha: a ordem do Tab é a da tela", -1 not in chave and chave == sorted(chave), str(ordem))
    nova = form.locator("input[autocomplete=new-password]")
    codigo.fill("12a34")
    nova.fill("campanha2026")
    form.get_by_role("button", name="Gravar a senha nova").click()
    caso("esqueci a senha: código com menos de 6 números não vai ao servidor", "6 números" in form.inner_text() and "Código" in foco() and codigo.input_value() == "1234", codigo.input_value())
    codigo.fill("123456")
    form.get_by_role("button", name="Gravar a senha nova").click()
    pg.wait_for_function("document.querySelector('[data-senha-codigo] [role=alert]').textContent.length > 0")
    caso("esqueci a senha: código errado tem mensagem própria e o foco volta ao código", "código" in erro.inner_text().lower() and "Código" in foco(), erro.inner_text())
    form.get_by_role("button", name="Enviar outro código").click()
    pg.wait_for_function("(e) => e.value === ''", arg=codigo.element_handle())
    caso("esqueci a senha: outro código limpa o campo e o erro", erro.inner_text() == "" and "Código" in foco())
    form.get_by_role("button", name="Voltar para Entrar").click()
    pg.locator("#entrar-ok").wait_for()
    caso("esqueci a senha: Voltar traz o formulário de entrar", form.count() == 0 and pg.get_by_label("E-mail").input_value() == "lideranca@exemplo.com.br")


def senha_nova_por_codigo(b):
    ctx, pg = nova_pagina(b, 390, 844)
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.get_by_label("E-mail").fill("lideranca@exemplo.com.br")
    pg.get_by_role("button", name="Esqueci a senha").click()
    form = pg.locator("[data-senha-codigo]")
    form.get_by_role("button", name="Enviar código").click()
    form.get_by_label("Código de 6 números").fill("000000")
    form.locator("input[autocomplete=new-password]").fill("campanha2026")
    form.get_by_role("button", name="Gravar a senha nova").click()
    esperar_tela(pg)
    caso("esqueci a senha: com o código certo, a senha é gravada e a pessoa entra", titulo(pg) == "Hoje", titulo(pg))
    caso("esqueci a senha sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_entrada(b):
    senha_nova_por_codigo(b)
    ctx, pg = nova_pagina(b, 1366, 900)
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.wait_for_selector(".form-entrar")
    # sem espaço vazio entre Senha e Entrar: a linha de erro só ocupa lugar quando tem texto
    folga = pg.evaluate("""() => { const s = document.querySelector('#senha').closest('.campo').getBoundingClientRect();
      const b = document.querySelector('#entrar-ok').getBoundingClientRect(); const m = document.querySelector('.form-entrar .caixa').getBoundingClientRect();
      return Math.round(b.top - m.bottom); }""")
    caso("entrada: sem espaço vazio antes de Entrar (só o espaço da grade)", folga <= 12, f"{folga} px")
    caso("entrada: linha de erro vazia não ocupa lugar", pg.evaluate("document.querySelector('.form-entrar [role=alert]').offsetHeight") == 0)
    esqueci_a_senha(pg)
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
    pg.goto(apoio.BASE + "app/entrar.html")
    apoio.perfis(pg, has_text="Acesso total").click()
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
    pg.goto(apoio.BASE + "app/app.html#/rede")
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
    abrir_conta(pg).get_by_role("button", name="Sair").click()
    pg.wait_for_url(re.compile(r"entrar\.html$"))
    caso("Sair volta à entrada e esquece a sessão", pg.evaluate("!localStorage.getItem('multiplica.sessao') && !sessionStorage.getItem('multiplica.sessao')"))
    caso("entrada sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    # primeiro acesso: troca obrigatória da senha inicial
    ctx, pg = nova_pagina(b, 390, 844)
    pg.goto(apoio.BASE + "app/entrar.html")
    apoio.perfis(pg, has_text="Primeiro acesso").click()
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
    caso("primeiro acesso: depois da troca, entra no app", titulo(pg) == "Hoje")
    # a senha nova vale na entrada seguinte
    pg.evaluate("localStorage.removeItem('multiplica.sessao'); sessionStorage.removeItem('multiplica.sessao')")
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.get_by_label("E-mail").fill("novo@exemplo.com.br")
    pg.locator("#senha").fill("campanha2026")
    pg.locator("#entrar-ok").click()
    esperar_tela(pg)
    caso("primeiro acesso: a senha nova entra sem pedir troca", titulo(pg) == "Hoje")
    caso("primeiro acesso sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    # modo supabase (padrão): sem perfis para testar
    ctx = apoio.novo_contexto(b, 390, 844, modo="supabase")
    apoio.preparar(ctx)
    pg = ctx.new_page()
    pg.goto(apoio.BASE + "app/entrar.html")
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
    caso("Acesso total: destinos Hoje, Rede, Convites, Gestão", destinos_a_vista(pg) == ["Hoje", "Rede", "Convites", "Gestão"], str(destinos_a_vista(pg)))
    caso("Hoje: a rede e a meta primeiro, depois Fazer agora", [t.lower() for t in pg.locator(".hoje-topo h2").all_inner_texts()] == ["rede de renata lobo · deputada estadual · sp", "fazer agora"], str(pg.locator(".hoje-topo h2").all_inner_texts()))
    acoes = pg.locator(".fazer li")
    caso("o que fazer agora: até 3 itens, com o pedido de exclusão e o prazo primeiro", 0 < acoes.count() <= 3 and "Prazo até" in acoes.first.inner_text(), acoes.first.inner_text())
    caso("cartão esconde a medida igual ao rótulo", pg.evaluate("[...document.querySelectorAll('.numero')].every((n) => !n.querySelector('.medida') || n.querySelector('.medida').textContent.trim().toLowerCase() !== n.querySelector('.nome').textContent.trim().toLowerCase())"))
    conferir_numeros(pg, "Acesso total")
    certos, itens = 0, 0
    for li in [x for x in acoes.all()[1:] if "acesso à equipe" not in x.inner_text()]:  # essa abre a Equipe: teste_pedidos_em_hoje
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
    pg.wait_for_url(re.compile(r"pedidos=1"))
    esperar_tela(pg)
    caso("o pedido em Hoje abre a Rede com o filtro Pedidos de exclusão", pg.locator("[data-toque=pedidos]").get_attribute("aria-pressed") == "true" and pg.locator(".fazer li").count() == 1)
    ir(pg, "hoje")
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
    caso("Hoje sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- Pessoas ----------
def teste_pessoas(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "pessoas")
    pg.evaluate("window.marca = 1")
    lista, volume = pg.locator(".conteudo .lista"), pg.locator(".app > .barra-acao")  # a barra da seleção tem linha própria, fora do que rola
    total, _ = contagem(pg)
    caso("Lista: páginas de 50", "Página 1 de" in lista.locator(".paginas").inner_text() and lista.locator("tbody tr").count() == 50)
    lista.get_by_role("button", name="Próxima").click()
    pg.wait_for_function("document.querySelector('.conteudo .paginas span').textContent.startsWith('Página 2')")
    caso("Lista: Próxima leva à página 2", True)
    lista.get_by_role("button", name="Anterior").click()
    pg.wait_for_function("document.querySelector('.conteudo .paginas span').textContent.startsWith('Página 1')")
    caso("Lista: Anterior volta à página 1", contagem(pg)[0] == total)
    escolher_na_lista(pg, "municipio", "campinas")
    toque(pg, "confirmar")
    pendentes, base = contagem(pg)
    caso("Lista: 2 filtros mostram 'x de y'", base == total and 2 < pendentes < total, f"{pendentes} de {base}")
    lista.locator("[data-todas]").check()
    caso("Lista: marcar todas da página", volume.locator(".quantas").inner_text() == f"{pendentes} selecionadas")
    volume.get_by_role("button", name="Limpar seleção").click()
    caso("Lista: Limpar seleção", not volume.is_visible())
    lista.locator("tbody input[type=checkbox]").nth(0).check()
    lista.locator("tbody input[type=checkbox]").nth(1).check()
    volume.get_by_role("button", name="Marcar celular confirmado").click()
    pg.wait_for_selector(".aviso")
    pg.locator(".aviso").first.get_by_role("button", name="Desfazer").click()
    pg.wait_for_timeout(300)
    caso("Ação em volume: Desfazer não grava", contagem(pg)[0] == pendentes)
    lista.locator("tbody input[type=checkbox]").nth(0).check()
    lista.locator("tbody input[type=checkbox]").nth(1).check()
    volume.get_by_role("button", name="Marcar celular confirmado").click()
    pg.wait_for_function(f"+document.querySelector('.rede-topo [data-total]')?.dataset.total === {pendentes - 2}", timeout=12000)
    caso("Ação em volume: grava quando o aviso some, e a contagem e a lista acompanham", lista.locator("tbody tr").count() == pendentes - 2 and contagem(pg) == (pendentes - 2, total))
    # Mudar papel e Registrar contato em volume: o filtro mostra o resultado
    lista.locator("tbody input[type=checkbox]").nth(0).check()
    k = lista.locator("tbody tr").first.get_attribute("data-k")
    volume.get_by_role("button", name="Mudar papel").click()
    j = pg.locator("dialog.janela[open]")
    j.get_by_label("Papel novo").select_option("coordenacao")
    j.get_by_role("button", name="Mudar papel").click()
    pg.wait_for_function("(k) => document.querySelector(`tr[data-k='${k}'] td[data-rotulo=Papel]`)?.textContent === 'Coordenação'", arg=k, timeout=12000)
    caso("Mudar papel em volume: a lista mostra o papel novo", True)
    lista.locator("tbody input[type=checkbox]").nth(0).check()
    volume.get_by_role("button", name="Registrar contato feito").click()
    j.get_by_label("Como foi o contato").select_option("visita"); j.get_by_label("Resultado").select_option("respondeu")
    j.get_by_role("button", name="Registrar contato").click()
    caso("Registrar contato em volume: aviso com Desfazer", "Contato registrado para 1 pessoa" in pg.locator(".aviso").last.inner_text())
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
    pg.goto(apoio.BASE + "app/app.html#/pessoas?visao=lista&busca=" + com_rede["nome"].replace(" ", "+"))
    esperar_tela(pg)
    pg.locator(".conteudo tbody .linha-abrir").first.wait_for()
    pg.locator(".conteudo tbody .linha-abrir").first.click()
    pg.locator("dialog.janela[open] .ficha-dados").wait_for()
    redes = pg.locator("dialog.janela[open] .ficha-bloco a")
    caso("Ficha: redes sociais em nova aba", redes.count() >= 1 and all(r.get_attribute("target") == "_blank" for r in redes.all()))
    fechar_janela(pg)
    # Quem trouxe quem
    limpar_filtros(pg)
    trocar_visao(pg, "Quem trouxe quem")
    pg.locator(".arvore .arvore").wait_for()
    raiz = pg.locator(".arvore > li").first
    caso("Quem trouxe quem: começa na fonte inicial, com o 1º ramo aberto", raiz.locator(".descer").first.inner_text() == "Renata Lobo" and raiz.locator(":scope > .arvore > li").count() == 5)
    numeros = raiz.locator(".no-numeros").first
    caso("Quem trouxe quem: cada nó mostra diretas e rede", re.search(r"\d+ diretas? · \d+ na rede", re.sub(r"\s+", " ", numeros.inner_text())) is not None, numeros.inner_text())
    fx = pg.locator(".no .meta-barra span").evaluate_all("(l) => l.map((e) => new DOMMatrix(getComputedStyle(e).transform).e / e.offsetWidth + 1)")
    na_rede = [int(x) for x in pg.locator(".no [data-na-rede] b").all_inner_texts()]
    caso("Quem trouxe quem: a faixa compara com a maior rede", all(abs(f - n / max(na_rede)) < 0.01 for f, n in zip(fx, na_rede)), str(list(zip(fx, na_rede))[:4]))
    certos = 0
    for sel in ("[data-diretas]", "[data-na-rede]"):
        bt = raiz.locator(sel).first
        esperado = numero_do_texto(bt.inner_text())
        bt.click()
        certos += total_da_janela(pg)[0] == esperado
        fechar_janela(pg)
    caso("Quem trouxe quem: diretas e na rede abrem a lista com o total igual", certos == 2)
    raiz.locator(".abrir-ramo").first.click()
    caso("Quem trouxe quem: o ramo fecha", raiz.locator(".arvore").count() == 0)
    raiz.locator(".abrir-ramo").first.click()
    raiz.locator(".arvore").first.wait_for()
    filho = raiz.locator(".arvore > li", has=pg.locator(".abrir-ramo")).first.locator(".descer").first
    nome_filho = filho.inner_text()
    filho.click()
    pg.wait_for_selector(".no-aberto"); esperar_rede(pg)
    caso("Quem trouxe quem: o nome abre a rede da pessoa, e o filtro 'Rede de' aparece", pg.locator(".caminho [aria-current]").inner_text() == nome_filho and "rede_de=" in pg.url and pg.locator(".rede-filtros .chip").inner_text().startswith(f"Rede de: {nome_filho}"), pg.locator(".rede-filtros .chip").inner_text())
    dd = pg.locator(".no-aberto dd")
    certos = 0
    for i in range(3):
        esperado = int(dd.nth(i).inner_text().replace(".", ""))
        if not esperado:
            certos += 1
            continue
        dd.nth(i).get_by_role("button").click()
        certos += total_da_janela(pg)[0] == esperado
        fechar_janela(pg)
    caso("Pessoa aberta: diretas, na rede e 7 dias abrem a lista com o total igual", certos == 3 and contagem(pg)[0] == int(dd.nth(1).inner_text()))
    pg.get_by_role("button", name="Abrir a ficha").click()
    f.locator(".ficha-dados").wait_for()
    caso("Pessoa aberta: Abrir a ficha", f.locator("h2").inner_text() == nome_filho)
    fechar_janela(pg)
    pg.locator(".caminho").get_by_role("button", name="Renata Lobo").click()
    pg.wait_for_function("document.querySelector('.caminho [aria-current]')?.textContent === 'Renata Lobo'")
    pg.locator(".caminho").get_by_role("button", name="Toda a rede").click()
    pg.wait_for_function("!document.querySelector('.caminho') && document.querySelector('.arvore')")
    caso("Quem trouxe quem: o caminho sobe de volta até toda a rede", "rede_de=" not in pg.url)
    # Pedidos
    trocar_visao(pg, "Lista")
    toque(pg, "pedidos")
    caso("Pedidos: mostra o prazo", "Prazo até" in pg.locator(".fazer li").first.inner_text())
    pg.locator(".fazer li").first.get_by_role("button", name="Atender").click()
    j = pg.locator("dialog.janela[open]")
    caso("Pedidos: a confirmação diz o que é apagado", all(t in j.inner_text() for t in ("celular", "e-mail", "CPF", "endereço", "redes sociais", "Não dá para desfazer")))
    j.get_by_role("button", name="Voltar").click()
    caso("Pedidos: Voltar não apaga", pg.locator(".fazer li").count() == 1)
    pg.locator(".fazer li").first.get_by_role("button", name="Atender").click()
    j.get_by_role("button", name="Apagar o cadastro").click()
    pg.wait_for_selector(".visao-area [data-estado=vazio]")
    caso("Pedidos: depois de atender, a fila fica vazia e a contagem vai a 0", "Nenhum pedido aberto" in pg.locator(".conteudo").inner_text() and contagem(pg)[0] == 0)
    toque(pg, "pedidos")
    caso("Pedidos: a pessoa apagada sai da contagem da rede", contagem(pg)[0] == total - 1)
    ir(pg, "inicio")
    caso("Hoje sem o pedido depois de atendido", "pedido de exclusão" not in pg.locator(".fazer").inner_text() if pg.locator(".fazer").count() else True)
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
            caso("Mapa: 4 medidas", inds == ["Pessoas na rede", "Pessoas por 1.000 habitantes", "Entraram em 7 dias", "Lideranças"], str(inds))
            cor1 = pg.evaluate("getComputedStyle(document.querySelector('.legenda .amostra.f4, .legenda .amostra')).backgroundColor")
            pg.locator(".indicadores .visao", has_text="Lideranças").click()
            pg.wait_for_function("document.querySelector('.legenda').innerText.includes('Lideranças')")
            cor2 = pg.evaluate("getComputedStyle(document.querySelector('.legenda .amostra')).backgroundColor")
            caso("Mapa: cada indicador tem a própria cor na legenda", cor1 != cor2, f"{cor1} x {cor2}")
            caso("Mapa: a medida Lideranças liga o filtro Lideranças nas 3 visões", "grupo=liderancas" in pg.url and pg.locator("[data-toque=liderancas]").get_attribute("aria-pressed") == "true" and contagem(pg)[0] == int(pg.locator(".mapa-cidades [data-soma]").get_attribute("data-soma")))
            pg.locator(".indicadores .visao", has_text="Pessoas por 1.000").click()
            pg.wait_for_function("document.querySelector('.legenda').innerText.includes('por 1.000')")
            caso("Mapa: a legenda da taxa diz de que ano é a população", "População: IBGE, Estimativas de População, 2026" in pg.locator(".legenda").inner_text(), pg.locator(".legenda").inner_text())
            pg.locator(".mapa-svg path[data-cod='3509502']").click(); pg.locator(".foco-nome").wait_for()
            caso("Mapa: por 1.000 habitantes mostra a taxa, sem virar 0,0", re.search(r"0,0*[1-9]\d* (pessoas|lideranças) por 1\.000 habitantes", pg.locator(".mapa-info").inner_text()) is not None, pg.locator(".mapa-info").inner_text())
            limpar_filtros(pg); esperar_rede(pg)
            pg.locator(".indicadores .visao", has_text="Entraram em 7 dias").click(); esperar_rede(pg)
            caso("Mapa: a medida 7 dias liga o filtro do mesmo nome", pg.locator("[data-toque=novos]").get_attribute("aria-pressed") == "true")
            pg.locator(".indicadores .visao", has_text=re.compile("^Pessoas na rede$")).click(); esperar_rede(pg)
            caso("Mapa: a medida Pessoas na rede volta a todas", contagem(pg)[1] is not None and "grupo=" not in pg.url)
        pg.locator(".mapa-svg path[data-cod='3509502']").click()
        pg.locator(".foco-nome").wait_for(); esperar_rede(pg)
        info = pg.locator(".mapa-info").inner_text()
        caso(f"{largura}: toque no município liga o filtro Cidade", "cidade=3509502" in pg.url and pg.locator("[data-abre-escolha=municipio]").inner_text() == "Cidade: Campinas - SP")
        caso(f"{largura}: a parte da rede diz a base", re.search(r"\d+,\d% das 160 pessoas da rede", info) is not None, info)
        caso(f"{largura}: toque no município mostra nome e valor", "Campinas - SP" in info and re.search(r"\d+ pessoas", info) is not None, info)
        esperado = numero_do_texto(re.search(r"\d+ pessoas", info).group())
        caso(f"{largura}: a contagem do alto e a soma são as do município", contagem(pg)[0] == esperado == int(pg.locator(".mapa-cidades [data-soma]").get_attribute("data-soma")))
        pg.locator(".mapa-info [data-ver]").click(); esperar_rede(pg)
        caso(f"{largura}: 'Ver as pessoas' abre a Lista da cidade com o total igual", pg.locator(".visao[aria-pressed=true]").first.inner_text() == "Lista" and pg.locator(".conteudo tbody tr").count() == esperado)
        trocar_visao(pg, "Mapa")
        pg.locator(".mapa-info [data-todos]").click(); esperar_rede(pg)
        caso(f"{largura}: 'Ver todos os municípios' tira o filtro", "cidade=" not in pg.url and pg.locator(".mapa-cidades li").count() > 10)
        pg.locator(".mapa-cidades .linha-abrir", has_text="Santos").click(); pg.locator(".foco-nome").wait_for(); esperar_rede(pg)
        caso(f"{largura}: o nome na lista dos municípios também liga o filtro", "Santos" in pg.locator(".foco-nome").inner_text() and "cidade=3548500" in pg.url)
        pg.locator(".mapa-svg path[data-cod='3500105']").dispatch_event("click"); pg.wait_for_function("document.querySelector('.foco-nome').textContent.includes('Adamantina')"); esperar_rede(pg)
        caso(f"{largura}: município sem ninguém da rede mostra 0 e o nome dele", contagem(pg)[0] == 0 and pg.locator("[data-abre-escolha=municipio]").inner_text() == "Cidade: Adamantina - SP")
        if largura == 390:
            caso("390: lista de cidades com valor abaixo do mapa", pg.evaluate("document.querySelector('.mapa-cidades').getBoundingClientRect().top >= document.querySelector('.mapa-quadro').getBoundingClientRect().bottom"))
            caso("390: mapa sem rolagem lateral", sem_lateral(pg))
        caso(f"{largura}: Mapa sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()

    # Regiões
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "mapa?visao=regioes")
    pg.locator("dialog[open] .regiao").first.wait_for()
    caso("Regiões: o endereço antigo abre a janela no centro, sobre o Mapa", pg.locator("dialog[open] h2").first.inner_text() == "Regiões" and pg.locator(".mapa-svg").count() == 1)
    fechar_janela(pg)
    pg.locator("[data-acao=regioes]").click()
    pg.locator("dialog[open] .regiao").first.wait_for()
    caso("Regiões: abre pelo botão do Mapa", True)
    ver = pg.locator(".regiao", has_text="Litoral").locator("[data-pessoas]")
    esperado = numero_do_texto(ver.inner_text())
    ver.click()
    caso("Regiões: 'Ver as N pessoas' abre a lista com o total igual", total_da_janela(pg)[0] == esperado == len(pessoas_do_exemplo(regiao="r-litoral")))
    pg.locator("dialog[open]").get_by_role("button", name="Voltar").click()
    antes = pg.locator(".regiao").count()
    rotulos = pg.locator(".regiao .acoes button").all_inner_texts()
    caso("Regiões: todo botão do cartão começa com verbo", all(re.match(r"^(Ver|Mudar|Renomear)\b", t) for t in rotulos), str(rotulos[:3]))
    pg.locator("[data-acao=criar-regiao]").click()
    pg.get_by_label("Nome da região").fill("Vale do Paraíba")
    pg.locator("dialog[open] .janela-pagina:not([hidden]) button[type=submit]").click()
    pg.wait_for_function(f"document.querySelectorAll('.regiao').length === {antes + 1}")
    caso("Regiões: criar", "Vale do Paraíba" in pg.locator(".regioes").inner_text())
    card = pg.locator(".regiao", has_text="Vale do Paraíba")
    card.get_by_role("button", name="Renomear").click()
    pg.get_by_label("Nome da região").fill("Vale")
    pg.locator("dialog[open]").get_by_role("button", name="Salvar o nome").click()
    pg.wait_for_function("[...document.querySelectorAll('.regiao b')].some((b) => b.textContent === 'Vale')")
    caso("Regiões: renomear", True)
    pg.locator(".regiao", has_text=re.compile(r"^Vale")).get_by_role("button", name="Mudar municípios").click()
    j = pg.locator("dialog.janela[open] .janela-pagina:not([hidden])")
    j.get_by_label("Incluir município").press_sequentially("sao jose dos c")
    j.locator(".rg-achados li", has_text="São José dos Campos - SP").get_by_role("button", name="Incluir").click()
    pg.wait_for_function("document.querySelector('dialog[open] .rg-titulo').textContent.includes('1 município')")
    caso("Regiões: incluir município pela busca", "São José dos Campos - SP" in j.locator(".rg-atuais").inner_text())
    j.locator(".rg-atuais li", has_text="São José dos Campos").get_by_role("button", name="Tirar").click()
    caso("Regiões: tirar some da lista na hora", "São José dos Campos" not in j.locator(".rg-atuais").inner_text())
    pg.locator("dialog[open] .aviso").get_by_role("button", name="Desfazer").click()
    caso("Regiões: Desfazer devolve o município", "São José dos Campos - SP" in j.locator(".rg-atuais").inner_text())
    j.get_by_role("button", name="Voltar").click()
    pg.wait_for_function("[...document.querySelectorAll('.regiao')].some((r) => r.textContent.includes('1 município'))")
    caso("Regiões: o cartão mostra o município incluído", True)
    fechar_janela(pg)
    trocar_visao(pg, "Lista")
    escolher_na_lista(pg, "regiao", "vale")
    caso("Regiões: a região nova já vale no filtro", pg.locator("[data-abre-escolha=regiao]").inner_text() == "Região: Vale" and contagem(pg)[0] == len(pessoas_do_exemplo(cidade="3549904")), str(contagem(pg)))
    caso("Regiões sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- Convites ----------
def teste_convites(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    # a área de transferência só existe em https: o teste guarda o que a tela copia
    ctx.add_init_script("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copiado = t; } } })")
    # o WhatsApp é simulado: nenhuma página de fora abre
    fora = []
    ctx.route(re.compile(r"^https://wa\.me/"), lambda r: (fora.append(r.request.url), r.fulfill(status=200, content_type="text/html", body="<title>simulado</title>")))
    entrar(pg, "Acesso total")
    ir(pg, "convites")
    n, base = contagem(pg)
    caso("Convites: 1 tela, com contagem, busca, filtros e Criar convite no cabeçalho", titulo(pg) == "Convites" and n == base == pg.locator(".link-cartao").count() and pg.locator(".rede-topo [data-acao=criar-link]").count() == 1 and pg.locator(".rede-topo input").count() == 1)
    caso("Convites: filtros de 1 toque", pg.locator(".rede-topo .toque:visible").all_inner_texts() == ["Ativos", "Pausados", "Nomeados", "De equipe"], str(pg.locator(".rede-topo .toque:visible").all_inner_texts()))
    pg.set_viewport_size({"width": 1366, "height": 600})
    rolou = apoio.rolar_miolo(pg, 400)
    caso("Convites: o cabeçalho fica parado e só o miolo rola", rolou > 50 and pg.evaluate("scrollY") == 0 and 0 <= pg.locator(".rede-topo").bounding_box()["y"] < 130)
    pg.set_viewport_size({"width": 1366, "height": 900})
    # filtros: contagem "x de y", x para tirar e endereço
    toque(pg, "equipe")
    caso("Convites: De equipe filtra, com 'x de y', o x e o endereço", contagem(pg) == (1, base) and pg.locator(".link-cartao").count() == 1 and "tipo=equipe" in pg.url and pg.locator("[data-toque=equipe] .x").count() == 1)
    caso("Convites: o de equipe diz o perfil pedido", "De equipe. Perfil escolhido: Liderança" in pg.locator(".link-cartao").inner_text(), pg.locator(".link-cartao").inner_text()[:160])
    toque(pg, "equipe")
    pg.locator(".rede-topo input").fill("paula")
    pg.wait_for_function("document.querySelectorAll('.link-cartao').length === 1")
    caso("Convites: a busca acha pelo dono", "Dono: Paula Souza" in pg.locator(".link-cartao").inner_text() and "busca=paula" in pg.url)
    limpar_filtros(pg)
    caso("Convites: Limpar filtros volta à lista inteira", contagem(pg)[0] == base and pg.locator(".link-cartao").count() == base)
    # ações do cartão
    c = pg.locator("[data-link=feira-de-campinas]")
    c.locator("[data-copiar]").click()
    caso("Convites: Copiar link põe o endereço na área de transferência", c.locator("[data-copiar]").inner_text() == "Link copiado" and pg.evaluate("window.copiado") == "https://multipliqueai.com.br/feira-de-campinas")
    c.locator("[data-qr]").click()
    pg.locator("dialog[open] .qr svg").wait_for()
    caso("Convites: Mostrar QR abre 1 janela no centro", pg.locator("dialog.janela[open]").count() == 1)
    fechar_janela(pg)
    zap = c.locator("a", has_text="Mandar no WhatsApp")
    caso("Convites: o WhatsApp abre em nova aba, sem abrir a janela de origem", zap.get_attribute("target") == "_blank" and zap.get_attribute("rel") == "noopener noreferrer")
    with ctx.expect_page() as nova:
        zap.click()
    nova.value.wait_for_load_state(); nova.value.close()
    caso("Convites: Mandar no WhatsApp leva o link, com destino simulado", len(fora) == 1 and "feira-de-campinas" in fora[0])
    # quem entrou: a Rede com o filtro daquele convite
    esperado = numero_do_texto(c.locator("[data-entraram]").inner_text())
    c.locator("[data-entraram]").click()
    pg.wait_for_function("location.hash.startsWith('#/rede')")
    esperar_tela(pg)
    caso("Convites: o número de quem entrou abre a Rede filtrada pelo convite", contagem(pg)[0] == esperado and "link=feira-de-campinas" in pg.url, f"{contagem(pg)} x {esperado}")
    trocar_visao(pg, "Quem trouxe quem")
    pg.locator(".arvore, .estado").first.wait_for()
    caso("Convites: o filtro do convite vale também em Quem trouxe quem", contagem(pg)[0] == esperado and "link=feira-de-campinas" in pg.url)
    ir(pg, "convites")
    c = pg.locator("[data-link=feira-de-campinas]")
    # por dia: 30 dias já abertos, e o período que a pessoa escolher
    c.get_by_role("button", name="Ver por dia").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("[data-dias] table").wait_for()
    dias = d.locator("[data-dia]:not([data-dia=''])")
    soma = sum(numero_do_texto(x) for x in dias.all_inner_texts())
    tudo = d.locator("[data-dia='']")
    caso("Convites, por dia: a soma dos dias é o total do período", soma == numero_do_texto(tudo.inner_text()) == len([p for p in BASE_EX["pessoas"] if p.get("link_slug") == "feira-de-campinas" and p["entrada_em"] >= "2026-11-07T03:00"]), str(soma))
    certos, itens = 0, 0
    for bt in [tudo] + dias.all()[:3]:
        esperado = numero_do_texto(bt.inner_text())
        bt.click()
        certos += total_da_janela(pg)[0] == esperado
        itens += 1
        d.get_by_role("button", name="Voltar").click()
    caso(f"Convites, por dia: cada número abre a lista com o total igual ({certos} de {itens})", itens > 1 and certos == itens)
    d.get_by_label("De", exact=True).fill("2026-12-01"); d.get_by_label("Até", exact=True).fill("2026-12-06")
    d.get_by_role("button", name="Ver o período").click()
    pg.wait_for_function("document.querySelector('[data-dias]').innerText.includes('01/12/2026 a 06/12/2026')")
    caso("Convites, por dia: o período escolhido vale", d.locator("[data-dias] tbody tr").count() <= 6)
    d.get_by_label("De", exact=True).fill("2024-01-01"); d.get_by_role("button", name="Ver o período").click()
    pg.wait_for_function("document.querySelector('.dias-convite [role=alert]').textContent.trim()")
    caso("Convites, por dia: período longo diz o limite", "366 dias" in d.locator("[role=alert]").inner_text(), d.locator("[role=alert]").inner_text())
    fechar_janela(pg)
    # mudar: nome, dono e prazo
    c.get_by_role("button", name="Mudar convite").click()
    d.get_by_role("button", name="Gravar o convite").click()
    caso("Mudar convite: sem mudança, a tela diz e não grava", "Nada mudou" in d.locator("[role=alert]").inner_text())
    d.get_by_label("Nome do convite").fill("Feira de sábado"); d.get_by_label("Vale até").fill("2027-02-28")
    d.get_by_label("Dono do convite").press_sequentially("Rui Bastos")
    d.locator(".lk-donos li", has_text="Rui Bastos").get_by_role("button", name="Escolher").click()
    d.get_by_role("button", name="Gravar o convite").click()
    pg.wait_for_function("document.querySelector('[data-link=feira-de-campinas]')?.innerText.includes('Feira de sábado')")
    caso("Mudar convite: o cartão mostra nome, dono e prazo novos", "Dono: Rui Bastos. Vale até 28/02/2027" in pg.locator("[data-link=feira-de-campinas]").inner_text(), pg.locator("[data-link=feira-de-campinas]").inner_text()[:200])
    # criar
    pg.locator("[data-acao=criar-link]").click()
    j = pg.locator("dialog.janela[open]")
    j.get_by_label("Nome do convite").press_sequentially("Festa do Bairro")
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('Livre')")
    caso("slug livre: o endereço sai do nome e mostra o endereço final", j.get_by_label("Final do link").input_value() == "festa-do-bairro" and "multipliqueai.com.br/festa-do-bairro" in j.locator("#lk-slug-r").inner_text())
    j.get_by_label("Final do link").fill("")
    j.get_by_label("Final do link").press_sequentially("renata-lobo")
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('em uso')")
    caso("slug ocupado: diz e sugere outro", j.locator("#lk-slug-r").get_by_role("button", name=re.compile("^Usar ")).count() == 1)
    j.get_by_label("Final do link").fill("a")
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('3 a 40')")
    caso("slug inválido: diz a regra", True)
    j.get_by_label("Final do link").fill("admin")
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('reservado')")
    caso("slug reservado: diz que é reservado", True)
    j.get_by_label("Final do link").fill("festa-do-bairro")
    j.get_by_label("Dono do convite").press_sequentially("Paula Souza")
    j.locator(".lk-donos li", has_text="Paula Souza").get_by_role("button", name="Escolher").click()
    caso("dono escolhido pela lista com busca", "Paula Souza" in j.locator("[data-escolhido]").inner_text())
    j.get_by_label("Vale até").fill("2026-12-31")
    j.get_by_role("button", name="Criar convite").click()
    card = pg.locator("[data-link=festa-do-bairro]")
    card.wait_for()
    caso("criar convite nomeado: aparece com dono e prazo", "Dono: Paula Souza. Vale até 31/12/2026" in card.inner_text() and contagem(pg)[0] == base + 1)
    # pausar com Desfazer, pausar de verdade e reativar
    card.get_by_role("button", name="Pausar").click()
    pg.locator(".aviso").last.get_by_role("button", name="Desfazer").click()
    caso("Pausar com Desfazer: o convite continua ativo", card.get_by_role("button", name="Pausar").is_enabled() and "Ativo" in card.locator(".situacao").inner_text())
    card.get_by_role("button", name="Pausar").click()
    pg.locator("[data-link=festa-do-bairro].parado").wait_for(timeout=12000)
    toque(pg, "pausado")
    caso("Pausados: o convite pausado aparece no filtro, com Reativar e sem compartilhar", pg.locator("[data-link=festa-do-bairro]").get_by_role("button", name="Reativar").count() == 1 and pg.locator("[data-link=festa-do-bairro] [data-copiar]").count() == 0 and contagem(pg)[1] == base + 1)
    pg.locator("[data-link=festa-do-bairro]").get_by_role("button", name="Reativar").click()
    pg.wait_for_function("!document.querySelector('[data-link=festa-do-bairro]')")
    toque(pg, "ativo")
    caso("Reativar: o convite volta aos ativos", pg.locator("[data-link=festa-do-bairro]").get_by_role("button", name="Pausar").count() == 1)
    toque(pg, "ativo")
    caso("o link da campanha não tem Pausar", pg.locator(".link-cartao", has_text="Link da campanha").get_by_role("button", name="Pausar").count() == 0)
    # de equipe: a tela diz o que o link faz de fato, e o que fazer para dar acesso
    pg.locator("[data-acao=criar-link]").click()
    j = pg.locator("dialog.janela[open]")
    j.get_by_text("De equipe: cadastra quem vai trabalhar").click()
    pg.wait_for_function("document.querySelector('#lk-perfil option')")
    caso("Criar convite de equipe: pede o perfil e diz que a equipe aprova o acesso", j.get_by_label("Perfil pedido").is_visible() and "O acesso só nasce quando a equipe aprova, em Gestão, Equipe" in j.inner_text())
    j.get_by_label("Nome do convite").press_sequentially("Equipe do centro")
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('Livre')")
    j.get_by_role("button", name="Criar convite").click()
    pg.locator("[data-link=equipe-do-centro]").wait_for()
    caso("convite de equipe criado: o cartão diz o tipo e o perfil", "De equipe. Perfil escolhido:" in pg.locator("[data-link=equipe-do-centro]").inner_text())
    caso("Convites sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    # organização: o link de candidatura só mostra um aviso, e a tela diz isso
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Partido")
    ir(pg, "convites")
    texto = pg.locator(".link-cartao").inner_text()
    caso("Convite de candidatura: diz que o link não liga sozinho e onde colar", "não liga a candidatura sozinho" in texto and "Gestão, Frente" in texto, texto[:120])
    pg.goto(apoio.BASE + "partido-exemplo")
    pg.wait_for_selector("main .estado h1, main .estado h2, form.form-convite")
    caso("Convite de candidatura aberto no navegador: só o aviso, sem cadastro, com o que fazer", pg.locator("form.form-convite").count() == 0 and "Gestão, Frente" in pg.locator("main").inner_text())
    caso("Convite de candidatura no navegador: o botão leva à entrada", pg.get_by_role("button", name="Entrar na MultipliqueAi").count() == 1)
    ctx.close()


# ---------- Liderança ----------
def teste_lideranca(b):
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Liderança")
    caso("Liderança: o link de convite vem primeiro", pg.locator(".conteudo h2").first.inner_text() == "Seu link de convite")
    caso("Liderança: destinos Hoje, Rede, Convites", destinos_a_vista(pg) == ["Hoje", "Rede", "Convites"], str(destinos_a_vista(pg)))
    caso("barra com ícone de traço, sem sigla", pg.locator(".barra .item svg.icone").count() == 3 and pg.locator(".sigla").count() == 0)
    conferir_numeros(pg, "Liderança")
    ir(pg, "minha_rede")
    caso("Liderança em Rede: 2 visões, sem Mapa", pg.locator(".rede-topo .visao").all_inner_texts() == ["Lista", "Quem trouxe quem"], str(pg.locator(".visao").all_inner_texts()))
    caso("Liderança em Rede: Planilhas alcançável", pg.locator(".conteudo a[href='#/planilhas']").count() == 1)
    pg.locator(".visao", has_text="Quem trouxe quem").click()
    pg.wait_for_selector(".no-aberto")
    caso("Rede da Liderança: a árvore abre na própria liderança", pg.locator(".no-aberto .cab b").inner_text() == "Paula Souza")
    caso("Rede da Liderança: sem caminho que só repete o nome do cartão", pg.locator(".caminho").count() == 0)
    ir(pg, "convites")
    caso("Liderança em Convites: só o seu link e os seus links", pg.locator(".link-cartao .cab b").first.inner_text() == "Seu link" and pg.locator(".link-cartao .situacao").count() == contagem(pg)[0] and pg.locator(".link-cartao", has_text="Dono: a campanha").count() == 0)
    caso("Liderança: o endereço de Gastos responde como o que não existe", como_inexistente(pg, "gastos"))
    ir(pg, "planilhas")
    qual = pg.locator("[data-planilha]").evaluate_all("(l) => l.map((e) => e.dataset.planilha)")
    caso("Liderança em Planilhas: números e links; a de pessoas sai da Rede", qual == ["numeros", "links"] and pg.locator(".conteudo a[href='#/rede']").count() == 1, str(qual))
    caso("Planilhas da Liderança: volta para Rede, com Rede marcada", pg.locator("#volta a").inner_text() == "Voltar para Rede" and pg.locator(".barra .item[aria-current=page]").inner_text().strip() == "Rede")
    # a barra tem linha própria: o que rola termina antes dela
    caso("barra do rodapé não cobre conteúdo (o que rola termina acima dela)",
         pg.evaluate("document.querySelector('#conteudo').getBoundingClientRect().bottom <= document.querySelector('.barra').getBoundingClientRect().top"))
    caso("Liderança sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- Partido e Frente ----------
def teste_organizacoes(b):
    for perfil in ("Partido", "Frente"):
        ctx, pg = nova_pagina(b, 1366, 900)
        entrar(pg, perfil)
        texto = pg.locator(".conteudo").inner_text()
        caso(f"{perfil}: abre em Candidaturas", titulo(pg) == "Candidaturas")
        caso(f"{perfil}: destinos Candidaturas, Convites, Gestão", destinos_a_vista(pg) == ["Candidaturas", "Convites", "Gestão"], str(destinos_a_vista(pg)))
        if perfil == "Partido":
            caso("Partido: mostra a sigla e o número", "PEX" in texto and "99123" in texto)
        else:
            achado = PARTIDO_OU_NUMERO.findall(texto + pg.locator("#topo").inner_text())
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
    caso("'Tentar de novo' carrega a tela", pg.locator(".cartao-rede").count() == 1)
    apoio.falhar(pg, inicio="segurar")
    pg.reload()
    pg.wait_for_selector("[data-estado=carregando]")
    caso("estado carregando no formato da tela", pg.locator("[data-estado=carregando] .bloco").count() >= 4)
    apoio.falhar(pg)
    # as telas de Gestão: erro com Tentar de novo, carregando no formato da tela
    for destino, nome, funcao in (("equipe", "Equipe", "equipe_listar"), ("gastos", "Gastos", "gasto_listar"), ("simular", "Cenários", "cenario_listar"), ("aliados", "Aliados", "aliado_listar"), ("metas", "Metas", "meta_listar"), ("perfis", "Perfis", "perfil_listar"),
                                  ("planilhas", "Planilhas", "planilha"), ("historico", "Histórico", "historico_listar"), ("ajustes", "Ajustes", "campanha_abrir")):
        if funcao != "planilha":
            apoio.falhar(pg, **{funcao: "servidor"})
            pg.goto(apoio.BASE + "app/app.html#/" + destino); pg.reload()
            pg.wait_for_selector("[data-estado=erro]")
            caso(f"{nome}: estado de erro com o nome certo", titulo(pg) == nome and pg.get_by_role("button", name="Tentar de novo").count() == 1)
            apoio.falhar(pg, **{funcao: "segurar"})
            pg.reload()
            pg.wait_for_selector("[data-estado=carregando]")
            caso(f"{nome}: estado carregando", pg.locator("[data-estado=carregando]").count() == 1)
            apoio.falhar(pg)
            pg.reload()  # abrir o mesmo endereço não recarrega, e a chamada presa nunca responde
        ir(pg, destino)
        caso(f"{nome}: a tela abre com o título", titulo(pg) == nome and pg.locator("[data-estado]").count() == 0)
    ctx.close()
    # vazio: a candidatura nova não tem gasto, cenário nem histórico
    ctx, pg = nova_pagina(b, 1366, 900)
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.get_by_label("E-mail").fill("solo@exemplo.com.br"); pg.locator("#senha").fill("exemplo-2026"); pg.locator("#entrar-ok").click()
    esperar_tela(pg)
    for destino, nome in (("gastos", "Gastos"), ("simular", "Cenários"), ("aliados", "Aliados"), ("historico", "Histórico")):
        ir(pg, destino)
        pg.wait_for_timeout(300)
        caso(f"{nome}: estado vazio com o que fazer", pg.locator("[data-estado=vazio]").count() == 1, pg.locator(".conteudo").inner_text()[:80])
    ctx.close()
    # sem permissão: o Financeiro não abre Equipe; a Liderança não abre Equipe nem Cenários
    for perfil, destino in (("Financeiro", "equipe"), ("Liderança", "equipe"), ("Liderança", "simular")):
        ctx, pg = nova_pagina(b, 1366, 900)
        entrar(pg, perfil)
        ir(pg, destino)
        caso(f"{perfil}: {destino} mostra sem permissão", pg.locator("[data-estado=sem-permissao]").count() == 1)
        if "Gestão" in destinos_a_vista(pg):
            ir(pg, "gestao")
        caso(f"{perfil}: {destino} fora da barra e de Gestão", pg.locator(f"[data-destino={destino}], [data-cartao={destino}]").count() == 0)
        ctx.close()


# ---------- onda D: Gestão ----------
def senha_da_janela(pg):
    d = pg.locator("dialog.janela[open]").last
    d.locator(".senha-caixa code").wait_for()
    return d.locator(".senha-caixa code").inner_text().strip()


def concluir_senha(pg):
    # Concluir fecha a senha; a janela de onde ela saiu (a ficha do acesso) pode continuar aberta
    pg.locator("dialog.janela[open]").last.get_by_role("button", name="Concluir").click()
    pg.wait_for_function("!document.querySelector('.senha-caixa')")
    if pg.locator("dialog.janela[open]").count():
        fechar_janela(pg)


def baixar_planilha(pg, qual):
    with pg.expect_download() as d:
        pg.locator(f"[data-planilha={qual}] button", has_text="Baixar").click()
    return baixado(d.value)


def teste_equipe(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "equipe")
    pg.get_by_role("button", name="Incluir pessoa").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Nome completo").fill("Teste Senha Unica")
    d.get_by_label("E-mail", exact=True).fill("senha.unica@exemplo.com.br")
    d.get_by_role("button", name="Incluir", exact=True).click()
    senha = senha_da_janela(pg)
    caso("Equipe: senha inicial aparece com Copiar a senha", bool(re.fullmatch(r"[a-z]+-[a-z]+-\d{4}", senha)) and d.get_by_role("button", name="Copiar a senha").count() == 1, senha[:3] + "...")
    caso("Equipe: aviso de repassar por canal seguro", "Ela aparece só agora" in d.inner_text())
    caso("Equipe: a janela diz que o sistema também mandou um e-mail à pessoa", "O sistema também mandou um e-mail à pessoa" in d.inner_text().replace("\u00a0", " "))
    concluir_senha(pg)
    pg.wait_for_function("document.querySelector('.conteudo').innerText.includes('Teste Senha Unica')")
    caso("senha 1 vez: some da tela depois de Concluir", senha not in pg.content())
    ir(pg, "equipe")
    caso("senha 1 vez: não volta na lista da Equipe", senha not in pg.content() and "Teste Senha Unica" in pg.locator(".conteudo").inner_text())
    ir(pg, "historico")
    caso("senha 1 vez: fora do Histórico (a inclusão aparece, a senha não)", senha not in pg.content() and "incluiu um acesso na equipe" in pg.locator(".conteudo").inner_text())
    ir(pg, "planilhas")
    csv = baixar_planilha(pg, "equipe")
    caso("senha 1 vez: fora da planilha Equipe", senha not in csv and "senha.unica@exemplo.com.br" in csv)
    caso("senha 1 vez: fora do armazenamento do navegador", pg.evaluate("(s) => !JSON.stringify({ ...sessionStorage }).includes(s) && !JSON.stringify({ ...localStorage }).includes(s)", senha))
    # Gerar senha nova: a senha anterior deixa de valer e a nova aparece 1 vez
    ir(pg, "equipe")
    pg.locator(".linha-abrir", has_text="Teste Senha Unica").click()
    pg.locator("dialog.janela[open]").get_by_role("button", name="Gerar senha nova").click()
    pg.locator("dialog.janela[open] .janela-pagina:last-child, dialog.janela[open]").last.get_by_role("button", name="Gerar senha nova").last.click()
    nova = senha_da_janela(pg)
    caso("Gerar senha nova: senha diferente da anterior", nova != senha and bool(re.fullmatch(r"[a-z]+-[a-z]+-\d{4}", nova)))
    concluir_senha(pg)
    # Desativar com Desfazer
    pg.locator(".linha-abrir", has_text="Teste Senha Unica").click()
    pg.locator("dialog.janela[open]").get_by_role("button", name="Desativar").click()
    pg.get_by_role("button", name="Desfazer").click()
    pg.wait_for_timeout(300)
    ir(pg, "equipe")
    linha = pg.locator("tr", has=pg.locator(".linha-abrir", has_text="Teste Senha Unica"))
    caso("Desativar: Desfazer mantém o acesso ativo", "Ativo" in linha.inner_text())
    # Perfis: criar com as permissões e o ? de cada uma
    n, base = contagem(pg)
    toque(pg, "desativado")
    caso("Equipe: filtro Desativados com 'x de y'", contagem(pg) == (1, base) and "situacao=desativado" in pg.url)
    toque(pg, "desativado")
    escolher_filtro(pg, "perfil", "Liderança")
    caso("Equipe: filtro Perfil com etiqueta", contagem(pg)[0] == pg.locator(".conteudo tbody tr").count() < base and pg.locator("[data-escolha=perfil]").inner_text() == "Perfil: Liderança")
    _, csv = baixar_do_topo(pg)
    caso("Equipe: Baixar planilha leva o filtro", len(linhas_csv(csv)) - 1 == contagem(pg)[0] and senha not in csv and nova not in csv)
    pg.locator("[data-tirar=perfil]").click()
    caso("Equipe: o x tira o filtro", contagem(pg)[0] == base)
    ir(pg, "perfis")
    caso("Perfis: 1 cartão por perfil", contagem(pg)[0] == pg.locator(".perfil-cartao").count() == 4)
    com_frente = [c.split("\n")[0] for c in pg.locator(".perfil-cartao").all_inner_texts() if "Frente" in c]
    caso("Perfis: só o Acesso total diz que abre Frente", com_frente == ["Acesso total"], str(com_frente))
    toque(pg, "criado")
    caso("Perfis: filtro dos criados pela equipe", contagem(pg)[0] == pg.locator(".perfil-cartao").count() == 2)
    toque(pg, "criado")
    pg.get_by_role("button", name="Criar perfil").click()
    d = pg.locator("dialog.janela[open]")
    caso("Criar perfil: toda tela marcada abre para o perfil criado", d.locator("label", has_text="(Acesso total)").count() == 0)
    caso("Criar perfil: telas com nome claro", "Cenários e Aliados" in d.inner_text() and "Planilhas" in d.inner_text())
    continuar(pg)
    caso("Criar perfil: o passo sem nome não avança", "O nome do perfil tem de 3 a 40" in d.locator("#pf-nome-e").inner_text() and "Passo 1 de 2" in d.inner_text())
    d.get_by_label("Nome do perfil").fill("Comunicação")
    d.get_by_label("Convites", exact=True).check()
    continuar(pg)
    caso("Criar perfil: cada permissão tem o ?", d.locator(".permissao").count() >= 4 and d.locator(".permissao .bt-ajuda").count() == d.locator(".permissao").count())
    d.locator("[data-voltar-passo]").click()
    caso("Criar perfil: Voltar guarda o que foi digitado", d.get_by_label("Nome do perfil").input_value() == "Comunicação" and d.get_by_label("Convites", exact=True).is_checked())
    continuar(pg)
    d.locator(".permissao input").first.check()
    d.get_by_role("button", name="Criar perfil").click()
    novo = pg.locator(".perfil-cartao", has_text="Comunicação")
    novo.wait_for()
    caso("Criar perfil: entra na lista com as telas", "Abre: Convites." in novo.inner_text() and contagem(pg)[0] == 5)
    novo.get_by_role("button", name="Mudar perfil").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Nome do perfil").fill("Comunicação e rua")
    d.get_by_role("button", name="Gravar o perfil").click()
    pg.locator(".perfil-cartao", has_text="Comunicação e rua").wait_for()
    caso("Mudar perfil: grava do primeiro passo", contagem(pg)[0] == 5)
    caso("Equipe sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- cabeçalho fixo de Gestão ----------
def linhas_csv(csv):
    return [l for l in csv.lstrip("\ufeff").split("\r\n") if l]


def baixar_do_topo(pg):
    """(nome do arquivo, texto) do botão Baixar planilha do cabeçalho"""
    with pg.expect_download() as d:
        pg.locator(".rede-topo [data-baixar]").click()
    return d.value.suggested_filename, baixado(d.value)


def escolher_filtro(pg, campo, texto):
    b = pg.locator(f"[data-escolha={campo}]")
    if not b.is_visible():
        d = abrir_filtros(pg)
        d.locator(f"#mf-{campo}").select_option(label=texto)
        aplicar_filtros(pg, d)
        return
    b.click()
    d = pg.locator("dialog.janela[open]")
    d.locator("input").first.fill(texto)
    d.get_by_role("option", name=texto, exact=True).first.click()
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
    esperar_rede(pg)


def teste_gastos(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "gastos")
    nums = pg.locator(".conteudo .numeros button.numero")
    caso("Gastos: 3 totais (combinado, pago, a pagar)", nums.count() == 3, str(nums.count()))
    for i in range(nums.count()):
        n = nums.nth(i)
        valor = float(n.get_attribute("data-valor"))
        rotulo = n.locator(".nome").inner_text()
        n.click()
        dj = pg.locator("dialog.janela[open]")
        dj.locator("[data-soma]").wait_for()
        soma = float(dj.locator("[data-soma]").get_attribute("data-soma"))
        caso(f"Gastos: {rotulo} igual à soma da lista", abs(valor - soma) < 0.005, f"{valor} x {soma}")
        caso(f"Gastos: {rotulo} em reais no padrão brasileiro", bool(re.search(r"R\$\xa0\d{1,3}(\.\d{3})*,\d{2}", n.inner_text())), n.inner_text().replace("\n", " "))
        fechar_janela(pg)
    pg.get_by_role("button", name="Incluir gasto").click()
    d = pg.locator("dialog.janela[open]")
    campo = d.get_by_label("Valor combinado")
    campo.press_sequentially("150050")
    caso("Gastos: valor com máscara de reais", campo.input_value() == "1.500,50", campo.input_value())
    caso("Gastos: tipo vem de uma lista", d.locator("#gs-tipo option").count() >= 5)
    n, base = contagem(pg)
    d.locator("#gs-tipo").select_option(index=1)
    d.get_by_role("button", name="Incluir gasto").click()
    pg.wait_for_function("(n) => +document.querySelector('.rede-topo [data-total]').dataset.total === n", arg=base + 1)
    caso("Gastos: incluir entra na lista e na contagem", True)
    toque(pg, "a_aprovar")
    n = contagem(pg)[0]
    caso("Gastos: filtro A aprovar com 'x de y'", contagem(pg) == (pg.locator(".conteudo tbody tr").count(), base + 1) and n < base + 1)
    _, csv = baixar_do_topo(pg)
    caso("Gastos: Baixar planilha leva o filtro", len(linhas_csv(csv)) - 1 == n)
    pg.locator(".conteudo .linha-abrir").first.click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_role("button", name="Corrigir").click()
    d.get_by_role("button", name="Gravar a correção").wait_for()
    d.locator(".janela-pagina:not([hidden]) input").last.fill("")
    d.locator(".janela-pagina:not([hidden]) input").last.press_sequentially("90000")
    d.get_by_role("button", name="Gravar a correção").click()
    pg.wait_for_function("document.querySelector('.avisos').innerText.includes('corrigido')")
    caso("Gastos: corrigir antes da aprovação", "R$ 900,00" in pg.locator(".conteudo tbody").inner_text().replace("\xa0", " "))
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
    linha = pg.locator(".conteudo tbody tr", has_text="900,00")
    linha.locator(".linha-abrir").click()
    pg.locator("dialog.janela[open]").get_by_role("button", name="Registrar pagamento").click()
    pg.locator("dialog.janela[open] .janela-pagina:not([hidden])").get_by_role("button", name="Registrar pagamento").click()
    pg.wait_for_function("document.querySelector('.avisos').innerText.includes('Pagamento de')")
    caso("Gastos: registrar pagamento zera o que falta pagar", "R$ 0,00" in pg.locator(".conteudo tbody tr", has_text="900,00").inner_text().replace("\xa0", " "))
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
    limpar_filtros(pg)
    pg.locator("[data-ver=pessoa]").click()
    esperar_rede(pg)
    caso("Gastos por pessoa: conta só pessoas e mostra à parte o gasto sem pessoa", contagem(pg)[0] == pg.locator(".conteudo tbody tr").count() == 2 and "sem pessoa" in pg.locator("[data-sem-pessoa]").inner_text() and "por=pessoa" in pg.url)
    pg.locator("[data-sem-pessoa] button").click()
    caso("Gastos sem pessoa: o botão abre a lista deles", total_da_janela(pg)[0] == numero_do_texto(pg.locator("[data-sem-pessoa]").inner_text()))
    fechar_janela(pg)
    pg.locator(".rede-topo input").fill("paula")
    pg.wait_for_function("document.querySelectorAll('.conteudo tbody tr').length === 1")
    caso("Gastos por pessoa: a busca guarda a visão no endereço", "por=pessoa" in pg.url and "busca=paula" in pg.url)
    pg.locator(".conteudo .linha-abrir").first.click()
    caso("Gastos por pessoa: o nome abre os gastos dela", total_da_janela(pg)[0] == 2)
    fechar_janela(pg)
    caso("Gastos sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Financeiro")
    ir(pg, "gestao")
    caso("Financeiro: Gastos em Gestão, Equipe fora", pg.locator("[data-cartao=gastos]").count() == 1 and pg.locator("[data-cartao=equipe]").count() == 0)
    ctx.close()


def marcar_so(pg, nome):
    """deixa só este cenário na comparação"""
    while pg.locator("[data-comparar]:checked").count():
        pg.locator("[data-comparar]:checked").first.uncheck()
    pg.locator(".cenario-item", has_text=nome).locator("[data-comparar]").check()
    pg.wait_for_function("(n) => { const l = document.querySelectorAll('.lado-a-lado .resultado h3'); return l.length === 1 && l[0].textContent === n; }", arg=nome)
    return pg.locator(".lado-a-lado .resultado").first


def teste_simular_celular(b):
    """no celular, a tabela aberta de cada tipo de cenário cabe no cartão, e cada número leva o rótulo"""
    for largura in (320, 390):
        ctx, pg = nova_pagina(b, largura, 844)
        entrar(pg, "Acesso total")
        ir(pg, "simular")
        for nome in ("Quociente: cenário base", "Alianças com as taxas de partida", "Dobradinha com a candidatura federal", "Meta de 60 mil votos"):
            card = marcar_so(pg, nome)
            card.locator("details:not([open]) > summary").evaluate_all("(l) => l.forEach((s) => s.click())")
            r = card.evaluate("""(c) => { const d = c.getBoundingClientRect().right, t = [...c.querySelectorAll('td, dl > div')];
              return { total: t.length, fora: t.filter((e) => e.getBoundingClientRect().right > d).map((e) => e.textContent.trim()),
                semRotulo: t.filter((e) => e.matches('td:not(:first-child)') && !getComputedStyle(e, '::before').content.includes(e.dataset.rotulo)).length }; }""")
            caso(f"Cenários em {largura} px: {nome} cabe no cartão", r["total"] > 4 and not r["fora"] and not r["semRotulo"], str(r))
        ctx.close()


def teste_sobras(b):
    """Cenários: a fase de cada cadeira, os votos dos candidatos no formulário e a ajuda com a fonte"""
    for largura in (1366, 390, 280):
        ctx, pg = nova_pagina(b, largura, 844)
        entrar(pg, "Acesso total")
        ir(pg, "simular")
        card = marcar_so(pg, "Quociente: lista mais forte")
        titulos = card.locator("details > summary")
        sinais = lambda: titulos.evaluate_all("(l) => l.map((s) => [s.textContent, s.getAttribute('aria-expanded'), s.parentElement.open, new DOMMatrix(getComputedStyle(s.querySelector('svg')).transform).b > 0.99, s.querySelector('svg').getBoundingClientRect().width > 10 && s.offsetHeight >= 44])")
        nomes = ["Cadeiras por lista", "Fase de cada cadeira"]
        caso(f"Sobras em {largura} px: os 2 títulos fechados, com a seta e 44 px", sinais() == [[n, "false", False, False, True] for n in nomes], str(sinais()))
        for n in nomes:
            titulos.filter(has_text=n).focus()
            pg.keyboard.press("Enter")
        pg.wait_for_timeout(400)
        abertos = [[n, "true", True, True, True] for n in nomes]
        caso(f"Sobras em {largura} px: pelo teclado, os 2 abrem, a seta vira e o leitor de tela ouve", sinais() == abertos, str(sinais()))
        tema = pg.evaluate("document.documentElement.dataset.tema")
        pg.evaluate("import('/js/componentes/tema.js').then((m) => m.aplicarTema(document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro'))")
        pg.wait_for_function("(t) => document.documentElement.dataset.tema !== t", arg=tema)
        pg.set_viewport_size({"width": 844, "height": 390})
        pg.wait_for_timeout(300)
        caso(f"Sobras em {largura} px: trocar o tema e o tamanho não fecha os títulos", sinais() == abertos, str(sinais()))
        pg.set_viewport_size({"width": largura, "height": 844})
        linhas = card.locator("table").nth(1).locator("tbody tr").evaluate_all("(l) => l.map((r) => [...r.children].map((x) => x.textContent))")
        caso(f"Sobras em {largura} px: as 3 fases, até a cadeira 94", {l[2] for l in linhas} == {"Quociente partidário", "Sobras, com exigências", "Sobras, fase final"} and linhas[-1][0] == "94", str(linhas[-3:]))
        r = card.evaluate("(c) => { const d = c.getBoundingClientRect().right; return [...c.querySelectorAll('td, dl > div, p')].filter((e) => e.getBoundingClientRect().right > d).length; }")
        caso(f"Sobras em {largura} px: nada sai do cartão nem da tela", r == 0 and sem_lateral(pg), str(r))
        ctx.close()
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Acesso total")
    ir(pg, "simular")
    pg.get_by_role("button", name="Novo cenário").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Nome do cenário").fill("Com candidatos")
    continuar(pg)
    d.get_by_label("Vagas em disputa").fill("3")
    for i, (nome, votos, cands) in enumerate((("A", "900", "300\n100"), ("B", "850", "250; 100"), ("C", "700", "90 x"))):
        if i == 2:
            d.get_by_role("button", name="Incluir lista").click()
        linha = d.locator(".linha-partido").nth(i)
        linha.locator("[data-nome]").fill(nome)
        linha.locator("[data-votos]").fill(votos)
        linha.locator("summary").click()
        linha.locator("[data-candidatos]").fill(cands)
    d.get_by_label("A sua lista").select_option(label="C")
    d.get_by_role("button", name="Criar cenário").click()
    caso("Sobras: voto de candidato que não é número é recusado com o nome da lista", 'da lista C: "x" não é' in d.locator("[role=alert]").inner_text(), d.locator("[role=alert]").inner_text())
    d.locator("[data-candidatos]").nth(2).fill("90; 800")
    d.get_by_role("button", name="Criar cenário").click()
    d.locator("[role=alert]", has_text="somam mais votos que a lista C").wait_for()
    d.locator("[data-candidatos]").nth(2).fill("90; 80")
    d.get_by_role("button", name="Criar cenário").click()
    pg.locator(".cenario-item", has_text="Com candidatos").wait_for()
    card = marcar_so(pg, "Com candidatos")
    card.locator("summary", has_text="Fase de cada cadeira").click()
    linhas = card.locator("table").nth(1).locator("tbody tr").evaluate_all("(l) => l.map((r) => [...r.children].map((x) => x.textContent))")
    # quociente 817 (2.450 / 3): A 900 e B 850 chegam; C fica com a última vaga na fase final, com um candidato de 90 votos
    caso("Sobras: o cenário digitado sai com a fase certa", [l[1:3] for l in linhas] == [["A", "Quociente partidário"], ["B", "Quociente partidário"], ["C", "Sobras, fase final"]] and linhas[2][4] == "90", str(linhas))
    pg.locator(".cenario-item", has_text="Com candidatos").get_by_role("button", name="Mudar cenário").click()
    d = pg.locator("dialog.janela[open]")
    caso("Sobras: ao mudar, os votos dos candidatos voltam", [x.input_value() for x in d.locator("[data-candidatos]").all()] == ["300; 100", "250; 100", "90; 80"])
    pg.keyboard.press("Escape")
    card.get_by_role("button", name="Ajuda: Corte das sobras").click()
    d = pg.locator("dialog.janela[open]")
    links = d.locator("a").evaluate_all("(l) => l.map((a) => [a.textContent, a.target, a.rel])")
    caso("Sobras: a ajuda cita a resolução e o Código Eleitoral, em outra aba", "Resolução TSE 23.677/2021, art. 11 e art. 12-A" in links[0][0] and "art. 109" in links[1][0] and all(x[1:] == ["_blank", "noopener noreferrer"] for x in links), str(links))
    caso("Sobras: a ajuda não promete resultado oficial", "O resultado oficial é o da Justiça Eleitoral" in d.inner_text())
    ctx.close()


def teste_simular(b):
    for largura in (1366, 390):
        ctx, pg = nova_pagina(b, largura, 900)
        entrar(pg, "Acesso total")
        ir(pg, "simular")
        pg.locator(".lado-a-lado .resultado").nth(1).wait_for()
        r = pg.evaluate("[...document.querySelectorAll('.lado-a-lado .resultado')].map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.left)]; })")
        if largura == 1366:
            caso("Cenários: 2 lado a lado na tela larga", len(r) == 2 and r[0][0] == r[1][0] and r[1][2] > r[0][2], str(r))
        else:
            caso("Cenários: 2 um embaixo do outro no celular", len(r) == 2 and r[1][0] >= r[0][1], str(r))
        texto = pg.locator(".lado-a-lado").inner_text()
        caso(f"Cenários {largura}: cada número diz a medida e a base", pg.locator(".resultado .base").count() >= 4 and "votos" in texto)
        caso(f"Cenários {largura}: sem rolagem lateral", sem_lateral(pg))
        ctx.close()
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "simular")
    pg.locator(".lado-a-lado .resultado").nth(1).wait_for()
    base = contagem(pg)[0]
    caso("Cenários: a contagem é a dos cartões", base == pg.locator(".cenario-item").count())
    pg.locator("[data-comparar]:not(:checked)").first.check()
    pg.wait_for_timeout(300)
    caso("Cenários: marcar o terceiro tira o mais antigo da comparação", pg.locator("[data-comparar]:checked").count() == 2 and pg.locator(".lado-a-lado .resultado").count() == 2)
    pg.get_by_role("button", name="Novo cenário").click()
    d = pg.locator("dialog.janela[open]")
    continuar(pg)
    caso("Novo cenário: sem nome não avança", "nome de 3 a 60" in d.locator("[role=alert]").inner_text())
    d.get_by_label("Nome do cenário").fill("Sem meta")
    continuar(pg)
    d.get_by_label("Vagas em disputa").press_sequentially("94")
    d.locator("[data-nome]").first.fill("Partido A")
    d.locator("[data-votos]").first.press_sequentially("2400000")
    caso("Novo cenário: votos com ponto de milhar", d.locator("[data-votos]").first.input_value() == "2.400.000")
    d.get_by_role("button", name="Criar cenário").click()
    caso("Novo cenário: pede a sua lista antes de gravar", "Escolha a sua lista" in d.locator("[role=alert]").inner_text())
    d.get_by_label("A sua lista").select_option(label="Partido A")
    d.get_by_role("button", name="Criar cenário").click()
    pg.locator(".cenario-item", has_text="Sem meta").wait_for()
    card = marcar_so(pg, "Sem meta")
    # 1 lista com todas as vagas: não há próxima cadeira, o número aparece como traço
    caso("Cenários: número não informado aparece com traço simples", " -" in card.inner_text() or "\n-" in card.inner_text(), card.inner_text()[:160].replace("\n", " | "))
    # os 4 tipos do banco: cada cartão diz o tipo e mostra os números com medida e base
    tipos = {}
    for nome in pg.locator(".cenario-item b").all_inner_texts():
        card = marcar_so(pg, nome)
        tipos[card.get_attribute("data-tipo")] = card.locator(".base").count()
    caso("Cenários: quociente, alianças, dobradinha e meta, cada um com medida e base", set(tipos) == {"quociente", "aliancas", "dobradinha", "meta"} and min(tipos.values()) >= 3, str(tipos))
    card = marcar_so(pg, "Meta de 60 mil votos")
    card.locator("summary").first.click()
    linha = [int(x.replace(".", "")) for x in card.locator("tbody tr").first.locator("td.num").all_inner_texts()]
    caso("Cenários: meta por região, falta = contatos para a meta menos contatos hoje", len(linha) == 4 and linha[3] == linha[1] - linha[2], str(linha))
    escolher_filtro(pg, "tipo", "Quociente eleitoral")
    caso("Cenários: filtro de tipo com 'x de y'", contagem(pg) == (pg.locator(".cenario-item").count(), base + 1) and contagem(pg)[0] < base + 1)
    _, csv = baixar_do_topo(pg)
    nomes = {l[0] for l in list(leitor_csv(csv))[1:]}  # a planilha traz 1 linha por número informado
    caso("Cenários: Baixar planilha leva o filtro", len(nomes) == contagem(pg)[0] and nomes == set(pg.locator(".cenario-item label b").all_inner_texts()), str(nomes))
    limpar_filtros(pg)
    alvo = pg.locator(".cenario-item", has_text="Sem meta")
    alvo.get_by_role("button", name="Mudar cenário").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Nome do cenário").fill("Nome trocado")
    d.get_by_role("button", name=re.compile("^Gravar")).click()
    alvo = pg.locator(".cenario-item", has_text="Nome trocado")
    alvo.wait_for()
    caso("Mudar cenário: o nome novo aparece", True)
    alvo.get_by_role("button", name="Tirar cenário").click()
    pg.locator(".aviso").last.get_by_role("button", name="Desfazer").click()
    caso("Tirar cenário com Desfazer: ele fica", contagem(pg)[0] == base + 1)
    alvo.get_by_role("button", name="Tirar cenário").click()
    pg.wait_for_function("(n) => +document.querySelector('.rede-topo [data-total]').dataset.total === n", arg=base, timeout=12000)
    caso("Tirar cenário: sai da lista", pg.locator(".cenario-item", has_text="Nome trocado").count() == 0)
    # aliados, em tela própria
    ir(pg, "aliados")
    base = contagem(pg)[0]
    pg.get_by_role("button", name="Incluir aliado").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Nome do aliado").fill("Aliada de Teste")
    d.get_by_label("Votos na última eleição").press_sequentially("3000")
    d.get_by_label("Relação com a candidatura").select_option("federacao")
    d.get_by_role("button", name="Incluir aliado").click()
    linha = pg.locator(".conteudo tbody tr", has_text="Aliada de Teste")
    linha.wait_for()
    caso("Aliados: incluir entra na lista com a relação", "Federação" in linha.inner_text() and "3.000" in linha.inner_text() and contagem(pg)[0] == base + 1)
    toque(pg, "forte")
    caso("Aliados: filtro de força com 'x de y'", contagem(pg) == (pg.locator(".conteudo tbody tr").count(), base + 1))
    _, csv = baixar_do_topo(pg)
    caso("Aliados: Baixar planilha leva o filtro", len(linhas_csv(csv)) - 1 == contagem(pg)[0])
    toque(pg, "forte")
    linha.locator(".linha-abrir").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Nome do aliado").fill("Aliada Trocada")
    d.get_by_role("button", name=re.compile("^Gravar")).click()
    linha = pg.locator(".conteudo tbody tr", has_text="Aliada Trocada")
    linha.wait_for()
    linha.locator(".linha-abrir").click()
    pg.locator("dialog.janela[open]").get_by_role("button", name="Tirar aliado").click()
    pg.wait_for_function("(n) => +document.querySelector('.rede-topo [data-total]').dataset.total === n", arg=base, timeout=12000)
    caso("Aliados: mudar e tirar pela janela", linha.count() == 0)
    caso("Cenários e Aliados sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    # região que já passou da meta: faltam 0 contatos, nunca um número negativo
    g = json.loads((RAIZ / "exemplo" / "gestao.json").read_text(encoding="utf-8"))
    next(c for c in g["cenarios"] if c["id"] == "cn-4")["parametros"]["votos"] = 60
    ctx, pg = nova_pagina(b, 1366, 900)
    ctx.route(apoio.BASE + "exemplo/gestao.json", lambda r: r.fulfill(status=200, body=json.dumps(g), content_type="application/json"))
    entrar(pg, "Acesso total")
    ir(pg, "simular")
    card = marcar_so(pg, "Meta de 60 mil votos")
    card.locator("summary").first.click()
    falta = card.locator("tbody tr").first.locator("td.num").all_inner_texts()
    caso("Cenários: região acima da meta mostra que faltam 0 contatos", falta[3] == "0" and int(falta[2]) > int(falta[1]), str(falta))
    ctx.close()


def teste_planilhas(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "planilhas")
    itens = pg.locator("[data-planilha]")
    caso("Planilhas: só as que não têm lista própria, com o caminho da Rede para as outras", itens.evaluate_all("(l) => l.map((e) => e.dataset.planilha)") == ["numeros", "links", "gastos", "metas", "cenarios", "aliados", "equipe", "perfis", "historico"] and pg.locator(".conteudo a[href='#/rede']").count() == 1)
    for qual in itens.evaluate_all("(l) => l.map((e) => e.dataset.planilha)"):
        if qual == "historico":  # cada download entra no histórico: relê a contagem antes de baixar
            pg.reload(); esperar_tela(pg)
        linhas = pg.locator(f"[data-planilha={qual}] [data-linhas]").get_attribute("data-linhas")
        if not linhas or linhas == "0":
            continue
        csv = baixar_planilha(pg, qual)
        corpo = [l for l in csv.lstrip("\ufeff").split("\r\n") if l]
        # cenários: 1 linha por número informado, e a tela conta cenários
        tem = len({l[0] for l in list(leitor_csv(csv))[1:]}) if qual == "cenarios" else len(corpo) - 1
        caso(f"Planilha {qual}: BOM, ';' e linhas iguais ao número da tela", csv.startswith("\ufeff") and ";" in corpo[0] and tem == int(linhas), f"{tem} x {linhas}")
        if qual == "historico":
            caso("Planilha historico: a frase e as colunas da tela Histórico", corpo[0].split(";") == ["Quando", "Quem", "O que aconteceu", "Tipo"] and not re.search(r"\b[a-z]+_[a-z]+\b", csv), corpo[0])
        caso(f"Planilha {qual}: sem senha nem token", not re.search(r"senha|token|hash", csv.split("\r\n")[0], re.I))
    caso("Planilhas sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_historico(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "historico")
    total = contagem(pg)[0]
    linhas = pg.locator(".conteudo tbody tr")
    caso("Histórico: linhas com frase humana", total > 0 and all(linhas.nth(i).inner_text().strip() for i in range(min(3, linhas.count()))))
    escolher_filtro(pg, "acao", "Incluiu um gasto")
    caso("Histórico: filtro de ação reduz a lista, com 'x de y'", 0 < contagem(pg)[0] < total == contagem(pg)[1] and "acao=gasto_incluir" in pg.url, str(contagem(pg)))
    arquivo, csv = baixar_do_topo(pg)
    caso("Histórico: Baixar planilha leva o filtro, com a frase", len(linhas_csv(csv)) - 1 == contagem(pg)[0] and "incluiu um gasto" in csv and "cortado" not in arquivo, arquivo)
    pg.locator("[data-tirar=acao]").click()
    esperar_rede(pg)
    escolher_filtro(pg, "alvo_tipo", "Gasto")
    escolher_filtro(pg, "periodo", "Últimos 90 dias")
    caso("Histórico: filtros de tipo e período juntos", pg.locator(".toque-duplo.ligado").count() == 2 and contagem(pg)[0] <= total)
    caso("Histórico pequeno: sem aviso de corte", pg.locator("[data-corte]").count() == 0)
    caso("Histórico sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_historico_cortado(b):
    # 23.456 registros fictícios: o banco para a planilha em 20.000. A tela e o nome do arquivo dizem.
    g = json.loads((RAIZ / "exemplo" / "gestao.json").read_text(encoding="utf-8"))
    modelo = next(a for a in g["auditoria"] if a["campanha_id"] == "c-renata")
    g["auditoria"] = [{**modelo, "acao": "gasto_mudar" if i % 4 else "gasto_aprovar", "detalhe": None, "quando": f"2026-11-{1 + i % 28:02d}T{i % 24:02d}:{i % 60:02d}:00-03:00"} for i in range(23456)]
    ctx, pg = nova_pagina(b, 1366, 900)
    ctx.route(apoio.BASE + "exemplo/gestao.json", lambda r: r.fulfill(status=200, body=json.dumps(g), content_type="application/json"))
    entrar(pg, "Acesso total")
    ir(pg, "historico")
    caso("Histórico com 23.456 registros: a tela avisa do corte antes de baixar", contagem(pg)[0] == 23456 and "20.000" in pg.locator("[data-corte]").inner_text() and "23.456" in pg.locator("[data-corte]").inner_text())
    # o aviso fica 6 segundos: é lido antes do arquivo, que tem 20.000 linhas
    with pg.expect_download() as d:
        pg.locator(".rede-topo [data-baixar]").click()
        aviso = pg.locator(".avisos .aviso").last.inner_text()
    arquivo, csv = d.value.suggested_filename, baixado(d.value)
    caso("Histórico cortado: o aviso diz que veio cortada", "veio cortada: 20.000 linhas de 23.45" in aviso, aviso)
    caso("Histórico cortado: o nome do arquivo diz 20.000 de 23.456", arquivo.endswith("-cortado-20000-de-23456.csv") and len(linhas_csv(csv)) - 1 == 20000, arquivo)
    escolher_filtro(pg, "acao", "Aprovou um gasto")
    n = contagem(pg)[0]
    caso("Histórico filtrado abaixo do limite: o aviso some", n == 5864 and pg.locator("[data-corte]").count() == 0, str(n))
    arquivo, csv = baixar_do_topo(pg)
    caso("Histórico filtrado: planilha inteira, sem 'cortado' no nome", "cortado" not in arquivo and len(linhas_csv(csv)) - 1 == n, arquivo)
    ir(pg, "planilhas")
    item = pg.locator("[data-planilha=historico]")
    caso("Planilhas: o Histórico avisa do corte", "20.000" in item.locator("[data-corte]").inner_text())
    with pg.expect_download() as d:
        item.get_by_role("button").click()
    caso("Planilhas: o arquivo do Histórico cortado diz no nome", "-cortado-20000-de-" in d.value.suggested_filename, d.value.suggested_filename)
    caso("Histórico cortado sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- perfil recém-criado ----------
def teste_perfil_recusado(b):
    # o perfil criado abre todo destino marcado. Só Frente continua do Acesso total: a tela diz o motivo e o que fazer
    g = json.loads((RAIZ / "exemplo" / "gestao.json").read_text(encoding="utf-8"))
    pf = next(x for x in g["perfis"] if x["id"] == "pf-renata-fin")
    pf["destinos"] = ["inicio", "gastos", "simular", "planilhas", "equipe", "historico", "ajustes"]
    for largura in (1366, 390):
        ctx, pg = nova_pagina(b, largura, 900 if largura > 500 else 844)
        ctx.route(apoio.BASE + "exemplo/gestao.json", lambda r: r.fulfill(status=200, body=json.dumps(g), content_type="application/json"))
        entrar(pg, "Financeiro")
        ir(pg, "gestao")
        nomes = pg.locator("[data-cartao] b").all_inner_texts()
        caso(f"Perfil criado em {largura}: só os cartões que o banco abre", nomes == ["Equipe", "Perfis", "Metas", "Cenários", "Aliados", "Gastos", "Planilhas", "Histórico", "Ajustes"], str(nomes))
        nota = pg.locator("[data-negadas]").inner_text()
        caso(f"Perfil criado em {largura}: a nota diz os assuntos, o motivo e o que fazer", all(x in nota for x in ("Frente", "Acesso total", "peça a quem coordena")) and "Equipe" not in nota, nota[:140])
        for rota in ("frente",):
            ir(pg, rota)
            texto = pg.locator("[data-estado=sem-permissao]").inner_text()
            caso(f"Perfil criado em {largura}: {rota} pelo endereço diz o motivo e o que fazer", "só o perfil Acesso total abre este assunto" in texto and "Peça a quem coordena" in texto, texto[:120])
        for rota, t in (("equipe", "Equipe"), ("perfis", "Perfis"), ("historico", "Histórico"), ("ajustes", "Ajustes"), ("metas", "Metas")):
            ir(pg, rota)
            caso(f"Perfil criado em {largura}: {rota} abre", titulo(pg) == t and pg.locator("[data-estado=sem-permissao], [data-estado=erro]").count() == 0)
        caso(f"Perfil criado em {largura}: com edição, Metas tem Incluir", contagem(pg)[0] == 4 and pg.locator("[data-acao=incluir-meta]").count() == 1)
        caso(f"Perfil criado em {largura}: sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()


# ---------- cartões de Gestão ----------
def teste_gestao_cartoes(b):
    # o número de cada cartão é o mesmo da tela que ele abre
    for perfil, escolher, chaves in (("Acesso total", 0, ["perfis", "metas", "simular", "aliados", "planilhas", "historico"]), ("Partido", 0, ["perfis", "historico"]), ("Plataforma", 1, ["plataforma_admins", "plataforma_acessos", "plataforma_historico"])):
        ctx, pg = nova_pagina(b, 1366, 900)
        entrar(pg, perfil, escolher)
        ir(pg, "gestao")
        pg.wait_for_function("!document.querySelector('.resumo[aria-busy]')")
        resumos = pg.locator(".gestao .resumo").all_inner_texts()
        caso(f"{perfil}: cada cartão de Gestão tem 1 número ou 1 situação, com a medida", all(len(r.split()) >= 2 and "não carregou" not in r for r in resumos), str(resumos))
        valores = {k: numero_do_texto(pg.locator(f"[data-cartao={k}] .valor").inner_text()) for k in chaves}
        for k in chaves:
            ir(pg, k)
            caso(f"{perfil}: o número do cartão {k} é o da tela", contagem(pg)[0] == valores[k], f"{contagem(pg)[0]} x {valores[k]}")
        if perfil == "Acesso total":
            ir(pg, "gestao")
            pg.locator("[data-cartao=gastos] .valor").wait_for()
            v = pg.locator("[data-cartao=gastos] .valor").inner_text()
            ir(pg, "gastos")
            caso("Acesso total: o cartão Gastos mostra o mesmo valor a pagar da tela", pg.locator(".numero", has_text=re.compile("a pagar", re.I)).locator(".valor").inner_text() == v, v)
            # falha na chamada: os cartões continuam abrindo
            apoio.falhar(pg, gestao_resumo="servidor")
            pg.goto(apoio.BASE + "app/app.html?f=9#/gestao")
            pg.locator("[data-estado=erro]").wait_for()
            caso("Gestão: com o resumo fora, 1 quadro diz e os cartões continuam abrindo", pg.locator("[data-cartao]").count() == 10 and pg.locator("[data-estado=erro]").count() == 1 and pg.locator(".resumo[aria-busy]").count() == 0)
            apoio.falhar(pg)
            pg.get_by_role("button", name="Tentar de novo").click()
            pg.locator("[data-cartao=gastos] .valor").wait_for()
            caso("Gestão: Tentar de novo traz os números e tira o quadro", pg.locator("[data-estado]").count() == 0 and pg.locator(".gestao .valor").count() >= 8)
        caso(f"{perfil}: Gestão sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()


# ---------- rede grande ----------
def base_grande():
    """5.000 pessoas fictícias na candidatura Renata: 1 fonte com 400 diretas; o resto se espalha pelas diretas"""
    base = json.loads(json.dumps(BASE_EX))
    outras = [p for p in base["pessoas"] if p["campanha_id"] != "c-renata"]
    antigas = {p["id"]: p for p in base["pessoas"] if p["campanha_id"] == "c-renata"}
    molde = antigas["c-renata-5"]
    cidades = ["3509502", "3548500", "3549904", "3547809"]
    ps = list(antigas.values())
    novas = []
    for i in range(5000 - len(ps)):
        pai = "c-renata-0" if i < 400 else f"g-{(i * 7) % (i - 200 if i < 1000 else 800)}"
        novas.append({**molde, "id": f"g-{i}", "nome": f"Pessoa Exemplo {i}", "papel": "apoiador", "indicado_por": pai, "municipio_cod": cidades[i % 4], "situacao": "confirmado" if i % 3 else "pendente",
                      "celular": f"+55119{i:08d}", "entrada_em": f"2026-11-{1 + i % 28:02d}T{i % 24:02d}:00:00-03:00", "contatos": [], "link_slug": None})
    base["pessoas"] = ps + novas + outras
    return base


def teste_rede_grande(b):
    base = base_grande()
    ctx, pg = nova_pagina(b, 1366, 900)
    espiar(ctx)
    entrar(pg, "Acesso total")
    # a base grande entra depois do login: a carga da página seguinte abre direto na árvore
    ctx.route(apoio.BASE + "exemplo/base.json", lambda r: r.fulfill(status=200, body=json.dumps(base), content_type="application/json"))
    pg.set_default_timeout(90000)
    pg.goto(apoio.BASE + "app/app.html?grande=1#/rede?visao=rede")
    esperar_tela(pg)
    esperar_rede(pg)
    pg.locator(".arvore .arvore").wait_for()
    total = contagem(pg)[0]
    c = chamadas(pg)
    caso("Rede de 5.000: a base tem a candidatura e 4.999 pessoas", total == 4999, str(total))
    caso("Rede de 5.000: abrir a árvore custa até 3 chamadas de rede_abrir", c.count("rede_abrir") <= 3, f"{len(c)}: {sorted(set(c))}")
    ramo = pg.locator(".arvore .arvore").first
    caso("Rede de 5.000: o ramo aberto traz 30 pessoas e Carregar mais", ramo.locator(":scope > li > .no").count() == 30 and ramo.locator(".arvore-mais [data-mais]").count() == 1, ramo.locator(".arvore-mais").inner_text())
    ramo.locator("[data-mais]").click()
    pg.wait_for_function("document.querySelectorAll('.arvore .arvore > li > .no').length === 60")
    caso("Rede de 5.000 sem filtro: Carregar mais não pede nada ao banco", chamadas(pg) == [])
    # 1 filtro
    chamadas(pg)
    toque(pg, "confirmar")
    esperar_rede(pg)
    pg.locator(".arvore .arvore .no").first.wait_for()
    pg.wait_for_function("!document.querySelector('.conteudo .esqueleto, .conteudo [data-estado=carregando]')")
    c = chamadas(pg)
    caso("Rede de 5.000: ligar 1 filtro custa até 5 chamadas", len(c) <= 5, f"{len(c)} chamadas")
    antes = pg.locator(".arvore .arvore").first.locator(":scope > li > .no").count()
    mais = pg.locator(".arvore .arvore").first.locator(":scope > .arvore-mais [data-mais]")
    caso("Rede de 5.000 com filtro: Carregar mais aparece", mais.count() == 1 and antes <= 30, str(antes))
    mais.click()
    pg.wait_for_function("(n) => document.querySelector('.arvore .arvore').querySelectorAll(':scope > li > .no').length > n", arg=antes)
    pg.wait_for_function("!document.querySelector('[data-mais]:disabled')")
    c = chamadas(pg)
    caso("Rede de 5.000 com filtro: Carregar mais não pede nada ao banco", not c, f"{len(c)} chamadas")
    caso("Rede de 5.000 sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_ajustes(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "ajustes")
    caso("Ajustes: 3 passos, cada um a 1 toque", pg.locator(".passos-topo .visao").all_inner_texts() == ["Candidatura", "Texto", "Campos"])
    pg.locator(".passos-topo .visao", has_text="Texto").click()
    pg.locator("#aj-texto").fill("Venha construir com a gente")
    pg.wait_for_function("document.querySelector('.previa-convite').innerText.includes('Venha construir com a gente')")
    caso("Ajustes: a prévia muda enquanto digita", True)
    caixa = pg.evaluate("(() => { const f = document.querySelector('.com-previa > :first-child').getBoundingClientRect(), p = document.querySelector('.previa-convite').getBoundingClientRect(); return [Math.round(f.left), Math.round(p.left), Math.round(f.top), Math.round(p.top)]; })()")
    caso("Ajustes: prévia ao lado na tela larga", caixa[1] > caixa[0] and abs(caixa[2] - caixa[3]) < 40, str(caixa))
    pg.locator(".passos-topo .visao", has_text="Campos").click()
    marcados = pg.locator("[name=campo]:checked").count()
    pg.locator("[name=campo]:checked").first.uncheck()
    pg.get_by_role("button", name="Gravar os ajustes").click()
    pg.wait_for_function("document.querySelector('.avisos').innerText.trim()")
    ir(pg, "ajustes")
    pg.locator(".passos-topo .visao", has_text="Texto").click()
    caso("Ajustes: gravar guarda os 3 passos de uma vez", pg.locator("#aj-texto").input_value() == "Venha construir com a gente" and pg.locator("[name=campo]:checked").count() == marcados - 1)
    pg.locator(".passos-topo .visao", has_text="Candidatura").click()
    pg.locator("#aj-nome").fill("R")
    pg.locator(".passos-topo .visao", has_text="Campos").click()
    pg.get_by_role("button", name="Gravar os ajustes").click()
    caso("Ajustes: o erro volta ao passo do campo, com o foco nele", "Digite o nome de exibição" in pg.locator(".form-ajustes [role=alert]").inner_text() and pg.evaluate("document.activeElement.id") == "aj-nome")
    # metas, em tela própria
    ir(pg, "metas")
    metas = pg.locator(".meta-item .num-bt")
    caso("Metas: cada uma com barra, e a contagem do alto", metas.count() == contagem(pg)[0] >= 1 and pg.locator(".meta-item .meta-barra").count() == metas.count())
    for i in range(metas.count()):
        atual = int(metas.nth(i).get_attribute("data-atual"))
        metas.nth(i).click()
        total, _ = total_da_janela(pg)
        caso(f"Metas: a meta {i + 1} é igual ao total da lista", atual == total, f"{atual} x {total}")
        fechar_janela(pg)
    base = contagem(pg)[0]
    toque(pg, "batida")
    caso("Metas: filtro Batidas com 'x de y'", contagem(pg) == (pg.locator(".meta-item").count(), base) and contagem(pg)[0] < base)
    _, csv = baixar_do_topo(pg)
    caso("Metas: Baixar planilha leva o filtro", len(linhas_csv(csv)) - 1 == contagem(pg)[0])
    toque(pg, "batida")
    escolher_filtro(pg, "alvo_tipo", "Cidade")
    caso("Metas: filtro Tipo", contagem(pg)[0] == pg.locator(".meta-item").count() == 1)
    limpar_filtros(pg)
    caso("Metas: a da candidatura muda e não sai", pg.locator(".meta-item", has_text="Candidatura inteira").get_by_role("button").all_inner_texts()[1:] == ["Mudar"])
    alvo = pg.locator(".meta-item", has_text="Santos")
    alvo.get_by_role("button", name="Mudar").click()
    d = pg.locator("dialog.janela[open]")
    d.locator(".form-meta").wait_for()
    campo = d.locator("input[inputmode=numeric]").first
    campo.fill(""); campo.press_sequentially("30")
    d.locator("[type=submit]").click()
    pg.wait_for_function("[...document.querySelectorAll('.meta-item')].some((e) => e.innerText.includes('Santos') && e.innerText.includes('Meta: 30 pessoas'))")
    caso("Metas: mudar grava o número novo", True)
    alvo.get_by_role("button", name="Tirar").click()
    pg.locator(".aviso").last.get_by_role("button", name="Desfazer").click()
    caso("Metas: Tirar com Desfazer mantém a meta", contagem(pg)[0] == base)
    alvo.get_by_role("button", name="Tirar").click()
    pg.wait_for_function("(n) => +document.querySelector('.rede-topo [data-total]').dataset.total === n", arg=base - 1, timeout=12000)
    caso("Metas: Tirar tira da lista", pg.locator(".meta-item", has_text="Santos").count() == 0)
    # Frente
    ir(pg, "frente")
    form = pg.locator(".form-vinculo")
    form.locator("input").fill("nao-existe-mesmo")
    form.get_by_role("button", name="Entrar na organização").click()
    pg.wait_for_function("document.querySelector('.form-vinculo [role=alert]').textContent.trim()")
    caso("Frente: endereço errado mostra o motivo", True, form.locator("[role=alert]").inner_text())
    caso("Ajustes, Metas e Frente sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    # ligar de verdade: a candidatura sem organização cola o convite da Frente
    ctx, pg = nova_pagina(b, 1366, 900)
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.get_by_label("E-mail").fill("solo@exemplo.com.br"); pg.locator("#senha").fill("exemplo-2026"); pg.locator("#entrar-ok").click()
    esperar_tela(pg)
    ir(pg, "frente")
    pg.locator(".form-vinculo input").fill("frente-cidade-viva")
    pg.get_by_role("button", name="Entrar na organização").click()
    pg.wait_for_function("document.querySelector('.avisos')?.innerText.trim() || document.querySelector('.form-vinculo [role=alert]').textContent.trim()")
    caso("Frente: colar o convite liga a candidatura", pg.locator(".form-vinculo [role=alert]").inner_text() == "" and pg.locator(".avisos").inner_text().strip() != "", pg.locator(".avisos").inner_text() if pg.locator(".avisos").count() else "")
    ctx.close()


# ---------- onda D: organização ----------
def teste_organizacao_d(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Partido")
    pg.get_by_role("button", name=re.compile("^Abrir candidatura")).first.click()
    pg.wait_for_selector(".faixa-via")
    esperar_tela(pg)
    faixa = pg.locator(".faixa-via").inner_text()
    caso("Partido: Abrir candidatura entra como Acesso total", titulo(pg) == "Hoje" and "Rede" in destinos_a_vista(pg))
    caso("Partido: faixa 'Você está em ..., pela ...'", faixa.startswith("Você está em") and ", pela " in faixa, faixa[:90])
    ir(pg, "pessoas")
    caso("Partido: a faixa fica em toda tela da candidatura", pg.locator(".faixa-via").count() == 1)
    pg.get_by_role("button", name="Voltar à organização").click()
    pg.wait_for_function("document.querySelector('.conteudo h1')?.textContent === 'Candidaturas'")
    caso("Voltar à organização: volta a Candidaturas sem a faixa", pg.locator(".faixa-via").count() == 0)
    caso("Partido: Nova candidatura no topo", pg.get_by_role("button", name="Nova candidatura").count() == 1)
    pg.get_by_role("button", name="Nova candidatura").click()
    d = pg.locator("dialog.janela[open]")
    caso("Partido: Nova candidatura pede o número de urna", d.locator("#nc-numero").count() == 1)
    d.locator("#nc-nome").fill("Teresa Exemplo Nova"); d.locator("#nc-urna").fill("Teresa Nova")
    continuar(pg)
    d.locator("#nc-cargo").select_option("depest"); d.locator("#nc-uf").select_option("SP"); d.locator("#nc-numero").fill("99777")
    continuar(pg)
    caso("Nova candidatura: 3 passos, e o endereço sai do nome", "Passo 3 de 3" in d.inner_text() and d.locator("#nc-slug").input_value() == "teresa-nova")
    d.locator("#nc-adm-nome").fill("Pessoa Teste Teresa"); d.locator("#nc-adm-email").fill("teresa.nova@exemplo.com.br")
    d.get_by_role("button", name="Criar candidatura").click()
    senha_da_janela(pg)
    concluir_senha(pg)
    pg.wait_for_function("document.querySelector('.conteudo').innerText.includes('Teresa Nova')")
    caso("Nova candidatura: entra na lista, com a senha 1 vez", True)
    caso("Partido sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Frente")
    textos = {}
    pg.get_by_role("button", name="Nova candidatura").click()
    # o cargo "Eleição interna (partido, sindicato, associação)" é do catálogo do banco: as opções de cargo ficam fora da conferência
    textos["nova candidatura"] = pg.evaluate("(() => { const d = document.querySelector('dialog.janela[open]').cloneNode(true); d.querySelectorAll('#nc-cargo option').forEach((o) => o.remove()); return d.textContent; })()")
    fechar_janela(pg)
    for rota in ("convites", "acessos", "marca", "historico"):
        ir(pg, rota)
        pg.wait_for_timeout(300)
        textos[rota] = pg.locator(".conteudo").inner_text()
    for nome, t in textos.items():
        achado = PARTIDO_OU_NUMERO.findall(t)
        caso(f"Frente: nenhum partido nem número em {nome}", not achado, str(achado))
    ir(pg, "marca")
    pg.get_by_label(re.compile("^O nome do responsável")).check()
    pg.locator("#mc-resp").fill("Coordenação Exemplo")
    pg.wait_for_function("document.querySelector('.previa-convite').innerText.includes('Coordenação Exemplo')")
    caso("Marca: a prévia mostra o responsável enquanto digita", True)
    caso("Frente sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Partido")
    # versão 5 (D21): o Partido também escolhe aparecer com a marca ou não aparecer
    ir(pg, "gestao")
    caso("Partido: Marca em Gestão", pg.locator("[data-cartao=marca]").count() == 1)
    ctx.close()


# ---------- D2: nome que aparece (D22) ----------
def teste_nome_exibicao(b):
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "paula-souza")
    preencher_basico(pg, "Nina Rocha Alves", "11987650101")
    escolher_cidade(pg)
    completar = pg.locator("details.completar")
    caso("convite: 'Como quer aparecer' fica em 'Mais sobre você'", completar.locator("label", has_text="Como quer aparecer").count() == 1)
    pg.locator("summary").click()
    caso("convite: a ajuda do nome que aparece está escrita", "Apelido ou nome social. Se ficar vazio, aparece o nome completo." in completar.inner_text()
         and "de 2 a 40 caracteres" in completar.inner_text())
    ap = pg.get_by_label("Como quer aparecer")
    retorno = completar.locator(".campo", has=ap).locator(".retorno")
    ap.fill("N"); ap.blur()
    caso("convite: nome que aparece curto mostra o erro", "2 caracteres ou mais" in retorno.inner_text(), retorno.inner_text())
    ap.fill("Nina 2026"); ap.blur()
    caso("convite: nome que aparece com número mostra o erro", "só letras" in retorno.inner_text(), retorno.inner_text())
    ap.fill("N" * 45)
    caso("convite: nome que aparece longo para em 40 caracteres", len(ap.input_value()) == 40)
    ap.fill("Nina"); ap.blur()
    caso("convite: nome que aparece válido sem erro", retorno.inner_text() == "")
    aceitar(pg)
    pg.locator("form button[type=submit]").click()
    pg.wait_for_selector(".link-proprio")
    caso("convite: a tela do link chama pelo nome que aparece", pg.locator("h1").inner_text() == "Agora é a sua vez, Nina", pg.locator("h1").inner_text())
    ctx.close()
    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "paula-souza")
    preencher_basico(pg, "Rui Costa Lima", "11987650102")
    escolher_cidade(pg)
    aceitar(pg)
    pg.locator("form button[type=submit]").click()
    pg.wait_for_selector(".link-proprio")
    caso("convite: nome que aparece vazio volta ao primeiro nome", pg.locator("h1").inner_text() == "Agora é a sua vez, Rui", pg.locator("h1").inner_text())
    ctx.close()

    # Minha conta no celular: pelo nome no topo
    ctx, pg = nova_pagina(b)
    entrar(pg, "Financeiro")
    topo = pg.locator("#topo [data-conta]")
    caso("Conta no celular: o botão tem as iniciais e o nome para leitor de tela", topo.locator(".avatar").get_attribute("data-iniciais") == "T" and topo.get_attribute("aria-label").startswith("Conta: Tavinho, "), topo.get_attribute("aria-label"))
    d = abrir_conta(pg)
    caso("Conta: Minha conta, tema e Sair; sem Trocar de acesso com 1 acesso só", d.locator(".conta-acoes .bt").all_inner_texts() == ["Minha conta", "Usar tema escuro", "Sair"], str(d.locator(".conta-acoes .bt").all_inner_texts()))
    d.get_by_role("button", name="Minha conta").click()
    d.locator("h2", has_text="Minha conta").wait_for()
    caso("Minha conta: abre no centro, na mesma janela da conta", d.locator("h2", has_text="Minha conta").count() == 1)
    caso("Minha conta: nome completo só para ler", "Otávio Reis" in d.locator(".ficha-dados").inner_text() and d.locator(".ficha-dados input").count() == 0)
    campo = d.get_by_label("Como quer aparecer")
    caso("Minha conta: o campo traz o nome que aparece", campo.input_value() == "Tavinho")
    caso("Minha conta sem rolagem lateral em 390", sem_lateral(pg))
    campo.fill("T")
    d.get_by_role("button", name="Gravar").click()
    caso("Minha conta: curto não grava", "2 caracteres ou mais" in d.inner_text() and topo.get_attribute("aria-label").startswith("Conta: Tavinho, "))
    campo.fill("Otávio do Caixa")
    d.get_by_role("button", name="Gravar").click()
    pg.wait_for_function("document.querySelector('#topo [data-nome-conta]').textContent === 'Otávio do Caixa'")
    caso("Minha conta: o nome novo aparece no topo sem recarregar", "Gravado" in d.inner_text())
    campo.fill("")
    d.get_by_role("button", name="Gravar").click()
    pg.wait_for_function("document.querySelector('#topo [data-nome-conta]').textContent === 'Otávio Reis'")
    caso("Minha conta: vazio volta ao nome completo", campo.input_value() == "")
    d.get_by_role("button", name="Trocar a senha").click()
    caso("Minha conta: a troca de senha abre na mesma janela, com Voltar", pg.locator("dialog.janela[open]").count() == 1
         and d.locator(".janela-pagina:not([hidden]) h2").inner_text() == "Trocar a senha" and d.get_by_label("Senha atual").count() == 1
         and d.locator(".janela-pagina:not([hidden])").get_by_role("button", name="Voltar").count() == 1)
    # 3 páginas na janela: cada Esc volta 1, e a janela seguinte abre visível
    for _ in range(3):
        pg.keyboard.press("Escape")
    fechou = pg.locator("dialog").count() == 0
    pg.locator("[data-buscar]").click()
    pg.locator("#busca-tudo").wait_for()
    caso("Janela: 3 Esc seguidos fecham as 3 páginas, e a próxima janela abre", fechou and pg.locator(".janela-pagina").count() == 1)
    pg.keyboard.press("Escape")
    abrir_conta(pg).get_by_role("button", name="Minha conta").click()
    d.get_by_role("button", name="Trocar a senha").click()
    d.locator(".janela-pagina:not([hidden])").get_by_role("button", name="Voltar").click()
    caso("Minha conta: Voltar devolve a página da conta", d.locator(".janela-pagina:not([hidden]) h2").inner_text() == "Minha conta")
    caso("Minha conta sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    # no computador, o botão mostra o nome e o perfil
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Financeiro")
    caso("Conta no computador: o botão mostra o nome que aparece e o perfil", pg.locator("#topo [data-conta] .txt").inner_text().split("\n") == ["Tavinho", "Financeiro"], pg.locator("#topo [data-conta] .txt").inner_text())
    abrir_conta(pg).get_by_role("button", name="Usar tema escuro").click()
    caso("Conta: o tema troca na hora e fica guardado", pg.evaluate("document.documentElement.dataset.tema === 'escuro' && localStorage.getItem('multiplica.tema') === 'escuro'"))
    pg.get_by_role("button", name="Usar tema claro").click()
    ctx.close()

    # nome completo só onde vale (ficha, Equipe), e só quando é diferente
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "pessoas?busca=Lisa")
    pg.wait_for_selector(".linha-abrir:has(span:text-is('Lisa'))")
    caso("busca: acha a pessoa pelo nome que aparece", True)
    pg.locator(".linha-abrir:has(span:text-is('Lisa'))").click()
    d = pg.locator("dialog.janela[open]")
    d.locator(".ficha-dados").wait_for()
    caso("ficha: linha Nome completo quando difere", "Nome completo" in d.inner_text() and "Elisa do Prado Campos" in d.inner_text())
    fechar_janela(pg)
    ir(pg, "pessoas?busca=Elisa do Prado")
    pg.wait_for_selector(".linha-abrir:has(span:text-is('Lisa'))")
    caso("busca: acha a pessoa pelo nome completo", True)
    ir(pg, "pessoas?busca=Paula")
    pg.locator(".linha-abrir", has_text="Paula").first.click()
    d.locator(".ficha-dados").wait_for()
    caso("ficha: sem linha Nome completo quando é igual", "Nome completo" not in d.locator(".ficha-dados").inner_text())
    fechar_janela(pg)
    ir(pg, "equipe")
    pg.locator(".linha-abrir:text-is('Tavinho')").click()
    caso("Equipe: acesso aberto com Nome completo", "Otávio Reis" in pg.locator("dialog.janela[open] .ficha-dados").inner_text())
    caso("nome completo sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- D2: aparecer ou não (D21, D23) ----------
ORGS = ("Partido Exemplo", "Frente Cidade Viva", "Marta Quintela")


def gravar_marca(pg, opcao):
    ir(pg, "marca")
    pg.get_by_label(opcao).check()
    pg.get_by_role("button", name="Gravar a marca").click()
    pg.wait_for_function("document.querySelector('.avisos').innerText.includes('Marca gravada')")


def teste_nada(b):
    # criar: a Frente nasce com Nada, o Partido com a marca; os 2 com o rótulo e o "?"
    ctx, pg = nova_pagina(b, 1366, 900)
    pg.goto(apoio.BASE + "app/entrar.html")
    apoio.perfis(pg, has_text="Plataforma").click()
    pg.locator("#entrar-ok").click()
    pg.locator("dialog.janela[open] .cartao-acesso", has_text="Plataforma MultipliqueAi").click()
    esperar_tela(pg)
    pg.get_by_role("button", name="Criar Frente").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#og-nome").fill("Frente Rascunho")
    continuar(pg)
    grupo = d.locator(".grupo-exibicao")
    caso("Criar Frente: rótulo do grupo", grupo.locator("legend").inner_text().startswith("O que aparece para os candidatos e no convite"))
    caso("Criar Frente: Nada vem marcado", d.locator("[name=exibicao]:checked").get_attribute("value") == "nada")
    caso("Criar Frente: 3 opções", d.locator("[name=exibicao]").count() == 3)
    grupo.locator(".bt-ajuda").click()
    caso("Criar Frente: o ? diz que muda depois em Marca", "pode mudar depois em Marca" in d.locator(".janela-pagina:not([hidden])").inner_text()
         and pg.locator("dialog.janela[open]").count() == 1)
    d.locator(".janela-pagina:not([hidden])").get_by_role("button", name="Voltar").click()
    fechar_janela(pg)
    pg.get_by_role("button", name="Criar Partido").click()
    d = pg.locator("dialog.janela[open]")
    opcoes = [d.locator("[name=exibicao]").nth(i).locator("xpath=..").inner_text() for i in range(d.locator("[name=exibicao]").count())]
    caso("Criar Partido: a marca do Partido e Nada", opcoes == ["A marca do Partido", "Nada: a organização não aparece para os candidatos nem no convite"], str(opcoes))
    caso("Criar Partido: a marca vem marcada", d.locator("[name=exibicao]:checked").get_attribute("value") == "marca")
    d.locator("#og-nome").fill("Partido Teste Nada")
    d.locator("#og-partido").press_sequentially("PSD")
    d.get_by_role("option").first.click()
    continuar(pg)
    d.get_by_label(re.compile("^Nada")).check()
    continuar(pg)
    d.locator("#og-adm-nome").fill("Pessoa Teste Partido")
    d.locator("#og-adm-email").fill("partido.nada@exemplo.com.br")
    d.get_by_role("button", name="Criar Partido").click()
    senha_da_janela(pg)
    concluir_senha(pg)
    pg.wait_for_function("document.querySelector('.conteudo').innerText.includes('Partido Teste Nada')")
    caso("Criar Partido com Nada: entra na lista", True)
    caso("criar organização sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    # Marca do Partido: 2 opções, a prévia muda na hora; Frente: 3 opções. Os 2 gravam Nada.
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Partido")
    ir(pg, "marca")
    caso("Marca do Partido: 2 opções", pg.locator("[name=exibicao]").count() == 2)
    caso("Marca do Partido: começa na marca", pg.locator("[name=exibicao]:checked").get_attribute("value") == "marca")
    previa = pg.locator(".previa-convite")
    caso("Marca do Partido: a prévia mostra a marca", "Partido Exemplo" in previa.inner_text())
    pg.get_by_label(re.compile("^Nada")).check()
    caso("Marca do Partido: com Nada a prévia tira a marca na hora", "Partido Exemplo" not in previa.inner_text())
    pg.get_by_role("button", name="Gravar a marca").click()
    pg.wait_for_function("document.querySelector('.avisos').innerText.includes('Marca gravada')")
    ir(pg, "marca")
    caso("Marca do Partido: Nada fica gravado", pg.locator("[name=exibicao]:checked").get_attribute("value") == "nada")
    # quem entra pela organização continua vendo a faixa com o nome
    ir(pg, "candidaturas")
    pg.get_by_role("button", name=re.compile("^Abrir candidatura")).first.click()
    pg.wait_for_selector(".faixa-via")
    esperar_tela(pg)
    caso("Nada: a faixa continua para quem entrou pela organização", "Partido Exemplo" in pg.locator(".faixa-via").inner_text())
    entrar(pg, "Frente")
    ir(pg, "marca")
    caso("Marca da Frente: 3 opções", pg.locator("[name=exibicao]").count() == 3)
    gravar_marca(pg, re.compile("^Nada"))
    caso("Marca sem erro de console", not pg.erros, "; ".join(pg.erros))

    # com o Partido e a Frente em Nada: nenhuma tela da candidatura mostra a organização
    entrar(pg, "Acesso total")
    textos = {}
    for rota in ("inicio", "pessoas", "mapa", "convites", "gestao", "equipe", "perfis", "metas", "gastos", "simular", "aliados", "planilhas", "historico", "ajustes", "frente"):
        ir(pg, rota)
        pg.wait_for_timeout(150)
        textos[rota] = pg.locator("#app").inner_text()
    caso("Nada: Ajustes diz que a administração muda os dados", "Quem muda estes dados é a administração." in textos["ajustes"])
    entrar(pg, "Liderança")
    for rota in ("inicio", "minha_rede", "convites"):
        ir(pg, rota)
        pg.wait_for_timeout(150)
        textos["liderança " + rota] = pg.locator("#app").inner_text()
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")
    textos["convite"] = pg.locator("body").inner_text()
    caso("Nada: quem vê diz a coordenação da candidatura", "a coordenação da candidatura" in pg.locator(".quem-ve").inner_text(), pg.locator(".quem-ve").inner_text())
    for nome, t in textos.items():
        achado = [o for o in ORGS if o in t]
        caso(f"Nada: nenhum nome da organização em {nome}", not achado, str(achado))
    caso("Nada sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- D2: Mudar dados da candidatura ----------
def abrir_mudar(pg, nome):
    pg.get_by_role("button", name=f"Mudar dados de {nome}").first.click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#md-cargo").wait_for()
    return d


def gravar_dados(pg, d):
    d.get_by_role("button", name="Gravar os dados").click()
    pg.wait_for_function("document.querySelector('.avisos').innerText.includes('gravados')")


def teste_mudar_dados(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Partido")
    d = abrir_mudar(pg, "Renata Lobo")
    caso("Mudar dados do Partido: janela no centro com cargo, estado e número", d.locator("#md-cargo").count() == 1 and d.locator("#md-uf").count() == 1 and d.locator("#md-numero").count() == 1)
    caso("Mudar dados do Partido: partido só para ler", d.locator("#md-partido").count() == 0 and "PEX" in d.locator(".ficha-dados").inner_text())
    caso("Mudar dados do Partido: começa com os dados de hoje", d.locator("#md-cargo").input_value() == "depest" and d.locator("#md-uf").input_value() == "SP" and d.locator("#md-numero").input_value() == "99123")
    d.get_by_role("button", name="Gravar os dados").click()
    caso("Mudar dados: sem mudança não grava", "Nenhum dado mudou" in d.inner_text())
    d.locator("#md-numero").fill("99a12")
    caso("Mudar dados: número só com algarismos", d.locator("#md-numero").input_value() == "9912")
    d.locator("#md-numero").fill("99124")
    gravar_dados(pg, d)
    pg.wait_for_function("document.querySelector('[data-campanha=c-renata]').innerText.includes('99124')")
    caso("Mudar dados do Partido: o número novo aparece na candidatura", pg.locator("dialog.janela[open]").count() == 0)
    # Ajustes da candidatura aberta pela organização: os dados ficam só para ler
    pg.get_by_role("button", name=re.compile("^Abrir candidatura")).first.click()
    pg.wait_for_selector(".faixa-via")
    ir(pg, "ajustes")
    form = pg.locator(".form-ajustes")
    caso("Ajustes: partido, cargo, estado e número só para ler", form.locator(".ficha-dados input, .ficha-dados select").count() == 0 and "99124" in form.locator(".ficha-dados").inner_text())
    caso("Ajustes: quem muda é a organização", "Quem muda estes dados é a organização." in form.inner_text())
    caso("Mudar dados do Partido sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Frente")
    d = abrir_mudar(pg, "Caio Prado")
    # a lista de cargos tem "Eleição interna (partido, ...)": sai da conta, como na Nova candidatura
    texto = pg.evaluate("(() => { const d = document.querySelector('dialog.janela[open]').cloneNode(true); d.querySelectorAll('#md-cargo option').forEach((o) => o.remove()); return d.innerText; })()")
    caso("Mudar dados da Frente: sem partido nem número", d.locator("#md-partido, #md-numero").count() == 0 and not PARTIDO_OU_NUMERO.findall(texto), str(PARTIDO_OU_NUMERO.findall(texto)))
    caso("Mudar dados da Frente: cidade porque o cargo pede", d.locator("[data-cidade]").is_visible())
    d.locator("#md-cargo").select_option("prefeito")
    gravar_dados(pg, d)
    pg.wait_for_function("document.querySelector('[data-campanha=c-caio]').innerText.includes('Prefeito')")
    caso("Mudar dados da Frente: o cargo novo aparece, a cidade continua", "Campinas" in pg.locator("[data-campanha=c-caio]").inner_text())
    d = abrir_mudar(pg, "Caio Prado")
    d.locator("#md-cargo").select_option("depest")
    caso("Mudar dados: cargo de estado esconde a cidade", not d.locator("[data-cidade]").is_visible())
    gravar_dados(pg, d)
    pg.wait_for_function("document.querySelector('[data-campanha=c-caio]').innerText.includes('Deputado Estadual')")
    caso("Mudar dados: cargo de estado sem cidade", "Campinas" not in pg.locator("[data-campanha=c-caio]").inner_text())
    d = abrir_mudar(pg, "Caio Prado")
    d.locator("#md-cargo").select_option("vereador")
    d.get_by_role("button", name="Gravar os dados").click()
    caso("Mudar dados: cargo de município pede a cidade", "Escolha a cidade na lista" in d.inner_text())
    d.locator("#md-cidade").press_sequentially("Campinas")
    d.locator("[role=option]", has_text=re.compile("^Campinas")).first.click()
    gravar_dados(pg, d)
    pg.wait_for_function("document.querySelector('[data-campanha=c-caio]').innerText.includes('Campinas')")
    caso("Mudar dados: cidade escolhida na lista", True)
    textos = pg.locator(".conteudo").inner_text()
    caso("Frente: Candidaturas sem partido nem número depois de mudar", not PARTIDO_OU_NUMERO.findall(textos), str(PARTIDO_OU_NUMERO.findall(textos)))
    caso("Mudar dados da Frente sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    ctx, pg = nova_pagina(b, 1366, 900)
    pg.goto(apoio.BASE + "app/entrar.html")
    apoio.perfis(pg, has_text="Plataforma").click()
    pg.locator("#entrar-ok").click()
    pg.locator("dialog.janela[open] .cartao-acesso", has_text="Plataforma MultipliqueAi").click()
    esperar_tela(pg)
    pg.locator("[data-organizacao=o-frente] summary").click()
    d = abrir_mudar(pg, "Caio Prado")
    caso("Mudar dados da plataforma: partido e número também na Frente", d.locator("#md-partido").count() == 1 and d.locator("#md-numero").count() == 1)
    caso("Mudar dados da plataforma: em branco fica como está", "Campo em branco fica como está." in d.inner_text())
    d.locator("#md-numero").fill("99457")
    d.locator("#md-partido").press_sequentially("PSD")
    d.locator("[role=option]").first.click()
    gravar_dados(pg, d)
    caso("Mudar dados da plataforma: grava partido e número", "Dados de Caio Prado gravados" in pg.locator(".avisos").inner_text())
    caso("Mudar dados da plataforma sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- D2: achados da onda D ----------
LINHAS_7 = """() => [...document.querySelectorAll('.conteudo .numeros')].filter((g) => g.children.length === 7).map((g) => {
  const n = {}; [...g.children].forEach((c) => { const t = Math.round(c.getBoundingClientRect().top); n[t] = (n[t] || 0) + 1; }); return Object.values(n); })"""


def teste_achados_d2(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "gastos")
    secao = pg.locator(".conteudo .lista")
    sem = secao.locator("td.principal", has_text="Sem pessoa")
    caso("Gastos: Sem pessoa é texto simples, sem botão", sem.count() >= 1 and sem.locator("button").count() == 0)
    linha = secao.locator("tr", has=pg.locator("td.principal", has_text="Sem pessoa")).first
    linha.locator("button.linha-abrir").click()
    caso("Gastos: o gasto sem pessoa abre pelo tipo", pg.locator("dialog.janela[open]").count() == 1)
    fechar_janela(pg)
    ir(pg, "gastos?por=pessoa")
    caso("Gastos por pessoa: Sem pessoa não entra como pessoa", pg.locator("td.principal", has_text="Sem pessoa").count() == 0 and pg.locator("[data-sem-pessoa]").count() == 1)
    caso("Gastos sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    for largura in (768, 1366, 1920):
        ctx, pg = nova_pagina(b, largura, 900)
        pg.goto(apoio.BASE + "paula-souza?meus-dados=1")
        pg.wait_for_selector("h1")
        v = pg.evaluate("[Math.round(document.querySelector('.convite-topo .voltar').getBoundingClientRect().left), Math.round(document.querySelector('.convite h1').getBoundingClientRect().left)]")
        caso(f"Meus dados em {largura}: Voltar na borda esquerda do conteúdo", v[0] == v[1], str(v))
        ctx.close()
    for perfil, rota in (("Partido", "candidaturas"), ("Frente", "candidaturas")):
        ctx, pg = nova_pagina(b, 1366, 900)
        entrar(pg, perfil)
        grades = pg.evaluate(LINHAS_7)
        caso(f"{perfil} em 1366: 7 cartões sem 1 sozinho na 2ª linha", grades and all(1 not in g for g in grades), str(grades))
        ctx.close()
    ctx, pg = nova_pagina(b, 1366, 900)
    pg.goto(apoio.BASE + "app/entrar.html")
    apoio.perfis(pg, has_text="Plataforma").click()
    pg.locator("#entrar-ok").click()
    pg.locator("dialog.janela[open] .cartao-acesso", has_text="Plataforma MultipliqueAi").click()
    esperar_tela(pg)
    grades = pg.evaluate(LINHAS_7)
    caso("Organizações em 1366: 7 cartões sem 1 sozinho na 2ª linha", grades and all(1 not in g for g in grades), str(grades))
    fonte = "getComputedStyle(document.querySelector('.numeros .numero .valor')).fontSize"
    em1366 = pg.evaluate(fonte)
    pg.set_viewport_size({"width": 1920, "height": 900})
    caso("Organizações: a fonte do número em 1366 é a mesma de 1920", em1366 == pg.evaluate(fonte), em1366)
    pg.set_viewport_size({"width": 390, "height": 844})
    conta = abrir_conta(pg).locator(".conta-cab").inner_text()
    caso("Plataforma em 390: a conta não repete o perfil", conta.count("Administração da plataforma") == 1, conta)
    ctx.close()


# ---------- onda D: plataforma ----------
def teste_plataforma(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    pg.goto(apoio.BASE + "app/entrar.html")
    apoio.perfis(pg, has_text="Plataforma").click()
    pg.locator("#entrar-ok").click()
    d = pg.locator("dialog.janela[open]")
    d.locator(".cartao-acesso").first.wait_for()
    caso("entrada: escolha do acesso numa janela no centro", d.locator(".cartao-acesso").count() == 2 and "Plataforma MultipliqueAi" in d.inner_text())
    d.locator(".cartao-acesso", has_text="Plataforma MultipliqueAi").click()
    esperar_tela(pg)
    caso("Plataforma: abre em Organizações", titulo(pg) == "Organizações")
    nums = pg.locator(".conteudo .numeros").first.locator("button.numero")
    for i in range(nums.count()):
        n = nums.nth(i)
        valor, rotulo = int(n.get_attribute("data-valor")), n.locator(".nome").inner_text()
        n.click()
        total, soma = total_da_janela(pg)
        if "MUNICÍPIOS" in rotulo.upper():
            caso("Plataforma: municípios contam 1 vez, e a janela diz por que a lista soma mais", soma > valor and "conta 1 vez" in pg.locator("dialog[open]").inner_text(), f"{valor} x {soma}")
        else:
            caso(f"Plataforma: {rotulo} igual à soma da lista por candidatura", soma == valor, f"{valor} x {soma}")
        fechar_janela(pg)
    # criar Frente: sem partido; o primeiro acesso recebe a senha 1 vez
    pg.get_by_role("button", name="Criar Frente").click()
    d = pg.locator("dialog.janela[open]")
    caso("Criar Frente: sem campo de partido nem número", d.locator("#og-partido").count() == 0 and not PARTIDO_OU_NUMERO.findall(d.inner_text()))
    d.locator("#og-nome").fill("Frente Teste Nova")
    continuar(pg); continuar(pg)
    d.locator("#og-adm-nome").fill("Pessoa Teste Frente")
    d.locator("#og-adm-email").fill("frente.nova@exemplo.com.br")
    d.get_by_role("button", name="Criar Frente").click()
    senha = senha_da_janela(pg)
    concluir_senha(pg)
    pg.wait_for_function("document.querySelector('.conteudo').innerText.includes('Frente Teste Nova')")
    caso("Criar Frente: a organização entra na lista e a senha some", senha not in pg.content())
    # desativar com Desfazer
    cartao = pg.locator("[data-organizacao]", has_text="Frente Teste Nova")
    cartao.get_by_role("button", name=re.compile("^Desativar")).click()
    pg.get_by_role("button", name="Desfazer").click()
    pg.wait_for_timeout(300)
    caso("Desativar organização: Desfazer mantém ativa", "Ativa" in cartao.inner_text())
    # Partido pede a sigla na lista
    pg.get_by_role("button", name="Criar Partido").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#og-partido").press_sequentially("PS")
    d.get_by_role("option").first.wait_for()
    caso("Criar Partido: partido escolhido numa lista com busca", d.get_by_role("option").count() >= 1)
    fechar_janela(pg)
    # soma da plataforma: a candidatura em 2 organizações conta 1 vez
    vistos = pg.evaluate("[...document.querySelectorAll('.linhas-simples [data-campanha]')].map((e) => e.dataset.campanha)")
    caso("Plataforma: candidatura em 2 organizações aparece nas 2 e conta 1 vez no total", len(vistos) > len(set(vistos)) == int(pg.locator("[data-candidaturas]").get_attribute("data-candidaturas")), str(vistos))
    pessoas = {c: sum(1 for p in BASE_EX["pessoas"] if p["campanha_id"] == c and p["papel"] != "candidato" and not p.get("removido_em")) for c in ("c-renata", "c-caio")}
    n = pg.locator(".conteudo .numero", has_text=re.compile("Pessoas na rede", re.I)).first
    caso("Plataforma: Pessoas na rede é a soma sem repetição, pela base", int(n.get_attribute("data-valor")) == sum(pessoas.values()), f"{n.get_attribute('data-valor')} x {pessoas}")
    n.click()
    caso("Plataforma: a lista do número não repete candidatura", total_da_janela(pg)[0] == len(set(vistos)))
    fechar_janela(pg)
    caso("Plataforma: a soma de municípios de 1 organização diz que é por candidatura", pg.locator(".conteudo .numero", has_text=re.compile("somados por candidatura", re.I)).count() >= 1)
    toque(pg, "partido")
    caso("Organizações: filtro Partidos com 'x de y'", contagem(pg)[0] == pg.locator("[data-organizacao]").count() < contagem(pg)[1])
    _, csv = baixar_do_topo(pg)
    caso("Organizações: Baixar planilha leva o filtro", len(linhas_csv(csv)) - 1 == contagem(pg)[0])
    # administradores: o último não sai
    ir(pg, "plataforma_admins")
    pg.locator(".administradores").get_by_role("button", name="Tirar").first.click()
    caso("Administradores: o último não sai", "1 administrador ou mais" in pg.locator(".avisos").inner_text())
    pg.get_by_role("button", name="Incluir administrador").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Nome completo").fill("Segunda Pessoa Exemplo"); d.get_by_label("E-mail", exact=True).fill("segunda.adm@exemplo.com.br")
    d.get_by_role("button", name="Incluir", exact=True).click()
    senha_da_janela(pg)
    concluir_senha(pg)
    pg.wait_for_function("+document.querySelector('.rede-topo [data-total]').dataset.total === 2")
    _, csv = baixar_do_topo(pg)
    caso("Administradores: Baixar planilha traz os 2, sem coluna vazia", len(linhas_csv(csv)) == 3 and "segunda.adm@exemplo.com.br" in csv and all(c.strip('" ') for x in linhas_csv(csv) for c in x.split(";")), csv[:300])
    adm = pg.locator("[data-admin='segunda.adm@exemplo.com.br']")
    adm.get_by_role("button", name="Gerar senha nova").click()
    pg.locator("dialog.janela[open]").get_by_role("button", name="Gerar senha nova").last.click()
    senha_da_janela(pg)
    concluir_senha(pg)
    adm.get_by_role("button", name="Tirar").click()
    pg.wait_for_function("+document.querySelector('.rede-topo [data-total]').dataset.total === 1", timeout=12000)
    caso("Administradores: incluir, gerar senha nova e tirar", True)
    ir(pg, "plataforma_acessos")
    lugares = contagem(pg)[0]
    toque(pg, "candidatura")
    caso("Acessos: as organizações e as candidaturas, sem repetir", contagem(pg) == (pg.locator(".conteudo tbody tr").count(), lugares) and contagem(pg)[0] == len(set(vistos)))
    toque(pg, "candidatura")
    pg.locator(".conteudo .linha-abrir", has_text="Partido Exemplo").click()
    pg.wait_for_function("location.hash.includes('alvo=') && document.querySelector('.lugar-atual')")
    caso("Acessos: lista do lugar escolhido", contagem(pg)[0] == pg.locator(".conteudo tbody tr").count() >= 1 and "Partido Exemplo" in pg.locator(".lugar-atual").inner_text())
    pg.get_by_role("button", name="Incluir acesso").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Nome completo").fill("Acesso Exemplo Novo"); d.get_by_label("E-mail", exact=True).fill("acesso.novo@exemplo.com.br")
    d.get_by_role("button", name="Incluir", exact=True).click()
    senha_da_janela(pg)
    concluir_senha(pg)
    linha = pg.locator(".conteudo tbody tr", has_text="acesso.novo@exemplo.com.br")
    linha.wait_for()
    linha.locator(".linha-abrir").click()
    pg.locator("dialog.janela[open]").get_by_role("button", name="Tirar o acesso").click()
    pg.wait_for_function("[...document.querySelectorAll('.conteudo tbody tr')].some((e) => e.innerText.includes('acesso.novo@') && e.innerText.includes('Tirado'))", timeout=12000)
    caso("Acessos: incluir e tirar no lugar escolhido", True)
    toque(pg, "Tirado")
    caso("Acessos: o filtro guarda o lugar no endereço", "alvo=" in pg.url and "situacao=Tirado" in pg.url and contagem(pg)[0] == 1)
    _, csv = baixar_do_topo(pg)
    caso("Acessos: Baixar planilha leva o filtro", len(linhas_csv(csv)) == 2 and "acesso.novo@exemplo.com.br" in csv, csv[:300])
    pg.locator(".lugar-atual a").click()
    pg.wait_for_function("!document.querySelector('.lugar-atual')")
    caso("Acessos: Escolher outro lugar volta à lista", contagem(pg)[0] == lugares)
    ir(pg, "plataforma_historico")
    pg.locator(".conteudo [data-total]").wait_for()
    n = contagem(pg)[0]
    caso("Histórico da plataforma: linhas com a ação", n >= 1)
    _, csv = baixar_do_topo(pg)
    caso("Histórico da plataforma: Baixar planilha traz as linhas da lista", len(linhas_csv(csv)) - 1 == n)
    escolher_filtro(pg, "campanha", "Renata Lobo")
    caso("Histórico da plataforma: filtro Candidatura", 0 < contagem(pg)[0] < n)
    # trocar de acesso pela conta, na mesma janela
    d = abrir_conta(pg)
    d.get_by_role("button", name="Trocar de acesso").click()
    d.locator(".cartao-acesso").first.wait_for()
    caso("Trocar de acesso: janela com o acesso atual marcado", d.locator(".cartao-acesso[aria-current=true]").count() == 1)
    d.locator(".cartao-acesso", has_text="Frente").first.click()
    esperar_tela(pg)
    caso("Trocar de acesso: entra na Frente", titulo(pg) == "Candidaturas")
    caso("Plataforma sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_busca_abre_emails(b):
    """Ctrl K: "E-mails enviados" abre a janela, de qualquer tela, só para o dono da plataforma"""
    for largura, altura in ((1366, 768), (390, 844)):
        for perfil in ("Plataforma", "Acesso total", "Liderança", "Organização (só números)"):
            ctx, pg = nova_pagina(b, largura, altura)
            if perfil.startswith("Organização"):
                entrar_por(pg, "numeros@exemplo.com.br"); pg.wait_for_selector(".cartao-acesso, .conteudo h1"); esperar_tela(pg)
            else:
                entrar(pg, perfil, *((1,) if perfil == "Plataforma" else ()))
            pg.keyboard.press("Control+k")
            d = pg.locator("dialog.janela[open]")
            d.locator("input").first.fill("e-mails enviados")
            pg.wait_for_timeout(400)
            achados = d.locator(".busca-item", has_text="E-mails enviados")
            if perfil != "Plataforma":
                caso(f"Busca em {largura}, {perfil}: não oferece E-mails enviados", achados.count() == 0, str(achados.count()))
                ctx.close()
                continue
            caso(f"Busca em {largura}, {perfil}: oferece E-mails enviados 1 vez", achados.count() == 1, str(achados.count()))
            achados.first.click()
            pg.locator("dialog.janela[open] tbody tr").first.wait_for()
            caso(f"Busca em {largura}, {perfil}: abre a janela, sobre a Gestão", d.locator("h2").first.inner_text() == "E-mails enviados" and "#/gestao" in pg.url, pg.url)
            caso(f"Busca em {largura}, {perfil}: sem erro de console", not pg.erros, "; ".join(pg.erros))
            ctx.close()


def filtrar_emails(pg, d, campo, valor, nome):
    """o filtro troca o conteúdo da mesma janela, com Voltar: a de todos, no celular, ou a lista do campo, no computador"""
    celular = d.locator(".bt-filtros").is_visible()
    (d.locator(".bt-filtros") if celular else d.locator(f"[data-escolha={campo}]")).click()
    topo = d.locator("h2:visible")
    caso(f"E-mails, {campo} em {pg.viewport_size['width']}: 1 janela só, com Voltar", d.count() == 1 and topo.count() == 1 and topo.inner_text() != "E-mails enviados" and d.locator("[data-fechar]:visible").inner_text() == "Voltar")
    if celular:
        d.locator(f"#mf-{campo}").select_option(valor)
        d.get_by_role("button", name="Aplicar os filtros").click()
    else:
        d.get_by_role("option", name=nome, exact=True).click()
    d.locator("h2:visible", has_text="E-mails enviados").wait_for()


def teste_emails_enviados(b):
    """Plataforma: E-mails enviados abre em janela, com filtros, 50 por página, "?" e os 4 estados. Só leitura"""
    for largura, altura in ((1366, 768), (390, 844), (280, 480)):
        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, "Plataforma", 1)
        ir(pg, "gestao")
        pg.wait_for_function("!document.querySelector('.resumo[aria-busy]')")
        cartao = pg.locator("[data-cartao=emails]")
        no_dia, endereco = cartao.locator(".valor").inner_text(), pg.url
        cartao.focus()
        pg.keyboard.press("Enter")
        d = pg.locator("dialog.janela[open]")
        d.locator("tbody tr").first.wait_for()
        linhas = d.locator("tbody tr")
        caso(f"E-mails em {largura}: janela por cima da Gestão, sem tela nova, com 50 de 64", pg.url == endereco and d.locator("h2").first.inner_text() == "E-mails enviados" and linhas.count() == 50 and d.locator("[data-total]").get_attribute("data-total") == "64")
        caso(f"E-mails em {largura}: o cartão e a janela dizem o mesmo número de 24 horas", d.locator("[data-dia]").inner_text().startswith(f"Em 24 horas: {no_dia} de 80 e-mails"), d.locator("[data-dia]").inner_text())
        texto = d.inner_text()
        caso(f"E-mails em {largura}: endereço mascarado, sem código de 6 números e sem ação de mudar", "t***@exemplo.com.br" in texto and not re.search(r"[a-z]{2,}@|\b\d{6}\b", texto) and d.locator("tbody button, tbody a").count() == 0)
        fora = d.evaluate("(d) => { const r = d.getBoundingClientRect(); return [...d.querySelectorAll('td, p, select, button')].filter((e) => e.offsetWidth && (e.getBoundingClientRect().right > r.right + 0.5 || e.getBoundingClientRect().left < r.left - 0.5)).length; }")
        caso(f"E-mails em {largura}: nada sai da janela", fora == 0 and sem_lateral(pg), str(fora))
        d.get_by_role("button", name=re.compile("Próxima|Mais")).last.click()
        pg.wait_for_function("document.querySelectorAll('dialog[open] tbody tr').length !== 50")
        caso(f"E-mails em {largura}: a página 2 traz os 14 que faltam", linhas.count() in (14, 64), str(linhas.count()))
        for campo, valor, nome in (("tipo", "senha_nova", "Senha nova"), ("situacao", "falhou", "Falhou")):
            filtrar_emails(pg, d, campo, valor, nome)
            pg.wait_for_function("(n) => { const l = [...document.querySelectorAll('dialog[open] tbody tr')].filter((x) => x.offsetWidth); return l.length && l.every((x) => x.textContent.includes(n)); }", arg=nome)
            caso(f"E-mails em {largura}: filtro {nome}", 0 < linhas.count() < 50, str(linhas.count()))
            conta = " ".join(d.locator(".contagem").inner_text().split())
            caso(f"E-mails em {largura}: filtro {nome} mostra N de 64, a etiqueta com x e Limpar filtros", conta == f"{linhas.count()} de 64 e-mails" and d.locator(".ligados, .faixa").get_by_role("button", name=re.compile(f"^Tirar o filtro .*: {nome}$")).is_visible() and d.locator("[data-limpar]").count() == 1, conta)
            if largura < 600:
                caso(f"E-mails em {largura}: o botão diz Filtros (1), como nas outras telas", d.locator(".bt-filtros").inner_text() == "Filtros (1)" and "Mais filtros" not in d.inner_text(), d.locator(".bt-filtros").inner_text())
            fora = d.evaluate("(d) => { const r = d.getBoundingClientRect(); return [...d.querySelectorAll('td, p, button')].filter((e) => e.offsetWidth && (e.getBoundingClientRect().right > r.right + 0.5 || e.getBoundingClientRect().left < r.left - 0.5)).length; }")
            caso(f"E-mails em {largura}: com o filtro {nome}, nada sai da janela", fora == 0 and sem_lateral(pg), str(fora))
            d.locator(f"[data-tirar={campo}]").click()
            pg.wait_for_function("document.querySelectorAll('dialog[open] tbody tr').length === 50")
            caso(f"E-mails em {largura}: o x tira o filtro {nome}, e o endereço da tela não muda", pg.url == endereco and d.locator("[data-tirar]").count() == 0 and d.evaluate("(d) => d.contains(document.activeElement)"))
        filtrar_emails(pg, d, "situacao", "nao_configurado", "Envio desligado")
        d.locator(".em-janela [data-estado=vazio]").wait_for()
        caso(f"E-mails em {largura}: filtro sem resultado diz e oferece limpar", "Nenhum resultado com estes filtros" in d.inner_text())
        d.locator("[data-estado]").get_by_role("button", name="Limpar filtros").click()
        linhas.first.wait_for()
        d.get_by_role("button", name="Ajuda: E-mails enviados").click()
        a = pg.locator("dialog[open], [popover]").last
        caso(f"E-mails em {largura}: o ? diz o que é, e que o texto e o código não aparecem", "nunca aparecem" in a.inner_text())
        pg.keyboard.press("Escape")
        for _ in range(2):
            if d.count():
                pg.keyboard.press("Escape")
                pg.wait_for_timeout(400)
        caso(f"E-mails em {largura}: Esc fecha, e o foco volta ao cartão", d.count() == 0 and pg.evaluate("document.activeElement.dataset.cartao") == "emails")
        caso(f"E-mails em {largura} sem erro de console", not pg.erros, "; ".join(pg.erros))
        for codigo, estado in (("servidor", "erro"), ("sem_permissao", "sem-permissao"), ("segurar", "carregando")):
            apoio.falhar(pg, plataforma_emails=codigo)
            cartao.click()
            q = d.locator(f"[data-estado={estado}]")
            q.first.wait_for()
            caso(f"E-mails em {largura}: estado {estado} dentro da janela", linhas.count() == 0 and sem_lateral(pg))
            if estado == "erro":
                apoio.falhar(pg)
                q.get_by_role("button", name="Tentar de novo").click()
                linhas.first.wait_for()
                caso(f"E-mails em {largura}: Tentar de novo traz a lista", linhas.count() == 50)
            fechar_janela(pg)
        apoio.falhar(pg)
        ctx.close()
    ctx, pg = nova_pagina(b, 1366, 768)
    entrar(pg, "Acesso total")
    ir(pg, "gestao")
    caso("E-mails: fora da plataforma, o cartão não existe", pg.locator("[data-cartao=emails]").count() == 0)
    ctx.close()


def teste_trocar_celular(b):
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Acesso total")
    abrir_conta(pg).get_by_role("button", name="Trocar de acesso").click()
    d = pg.locator("dialog.janela[open]")
    d.locator(".cartao-acesso").first.wait_for()
    caso("celular: Trocar de acesso na conta abre a escolha", d.locator(".cartao-acesso").count() == 2 and d.locator(".cartao-acesso[aria-current=true]").count() == 1)
    d.locator(".cartao-acesso:not([aria-current])").click()
    esperar_tela(pg)
    caso("celular: a escolha troca a candidatura", "Caio" in pg.locator("#topo").inner_text(), pg.locator("#topo").inner_text())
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
    pg.locator("details.completar summary").click()
    pequenos["convite"] = pg.evaluate(ALVOS)
    pg.goto(apoio.BASE + "app/entrar.html"); pg.wait_for_selector("[data-perfis]")
    pequenos["entrar"] = pg.evaluate(ALVOS)
    entrar(pg, "Acesso total")
    pequenos["inicio-total"] = pg.evaluate(ALVOS)
    for rota in ("rede", "rede?visao=rede", "rede?visao=liderancas", "rede?visao=pedidos", "rede?visao=mapa", "rede?visao=mapa&cidade=3509502", "rede?visao=rede&rede_de=c-renata-1", "rede?visao=lista&papel=apoiador", "convites", "gestao",
                 "equipe", "perfis", "metas", "gastos", "gastos?por=pessoa", "simular", "aliados", "planilhas", "historico", "ajustes", "frente"):
        ir(pg, rota)
        pg.wait_for_timeout(400)
        pequenos[rota] = pg.evaluate(ALVOS)
    entrar(pg, "Liderança")
    pequenos["inicio-lideranca"] = pg.evaluate(ALVOS)
    entrar(pg, "Frente")
    for rota in ("candidaturas", "convites", "acessos", "perfis", "marca", "historico"):
        ir(pg, rota)
        pg.wait_for_timeout(300)
        pequenos["frente-" + rota] = pg.evaluate(ALVOS)
    entrar(pg, "Plataforma", escolher=1)
    for rota in ("organizacoes", "plataforma_admins", "plataforma_acessos", "plataforma_acessos?alvo=o-partido", "plataforma_historico"):
        ir(pg, rota)
        pg.wait_for_timeout(300)
        pequenos[rota] = pg.evaluate(ALVOS)
    for tela, lista in pequenos.items():
        caso(f"alvo de toque de 44 px: {tela}", not lista, json.dumps(lista, ensure_ascii=False)[:300])
    ctx.close()

    ctx, pg = nova_pagina(b)
    pg.goto(apoio.BASE + "paula-souza"); pg.wait_for_selector("h1.chamou")
    pg.get_by_label("Nome completo").fill("Tecla Lima")
    caminho = []
    for _ in range(16):
        pg.keyboard.press("Tab")
        caminho.append(pg.evaluate("(document.activeElement.labels?.[0] || document.activeElement).textContent.trim().slice(0, 22)"))
        if caminho[-1] == "Entrar na rede":
            break
    halo = pg.evaluate("getComputedStyle(document.activeElement).boxShadow")
    caso("teclado: Tab passa por celular, cidade e autorização e chega a 'Entrar na rede' com foco visível", caminho[-1] == "Entrar na rede" and "Cidade" in caminho and halo not in ("none", ""), str(caminho))
    pg.keyboard.press("Enter")
    caso("teclado: Enter envia, e o campo que falta recebe o foco", "Confira o celular" in pg.locator(".erro-form").inner_text() and pg.evaluate("!!document.activeElement.closest('.campo')"))
    entrar(pg, "Acesso total")
    n = pg.locator(".conteudo button.numero").first
    n.focus(); pg.keyboard.press("Enter")
    pg.locator("dialog[open]").wait_for()
    caso("teclado: Enter no número abre a janela", pg.locator("dialog[open]").count() == 1)
    pg.keyboard.press("Escape")
    caso("teclado: Esc fecha e o foco volta ao número", pg.locator("dialog[open]").count() == 0 and pg.evaluate("document.activeElement.classList.contains('numero')"))
    ctx.close()

# ---------- G1: casca ----------
CASCAS = {
    # perfil: (índice do acesso, destinos, cartões de Gestão)
    "Acesso total": (0, ["Hoje", "Rede", "Convites", "Gestão"], ["Equipe", "Perfis", "Metas", "Cenários", "Aliados", "Gastos", "Planilhas", "Histórico", "Ajustes", "Frente"]),
    "Liderança": (0, ["Hoje", "Rede", "Convites"], []),
    "Partido": (0, ["Candidaturas", "Convites", "Gestão"], ["Acessos", "Perfis", "Marca", "Histórico"]),
    "Frente": (0, ["Candidaturas", "Convites", "Gestão"], ["Acessos", "Perfis", "Marca", "Histórico"]),
    "Financeiro": (0, ["Hoje", "Gestão"], ["Gastos", "Planilhas"]),
    "Plataforma": (1, ["Organizações", "Gestão"], ["Administradores", "Acessos", "Histórico", "E-mails enviados"]),
}


def percorrer(pg, perfil, destinos, cartoes, largura):
    caso(f"{perfil} em {largura}: só os destinos dele", destinos_a_vista(pg) == destinos, str(destinos_a_vista(pg)))
    nav = nav_de(pg)
    abertos = []
    for d in destinos:
        pg.locator(f"{nav} .item", has_text=d).click()
        pg.wait_for_function("(d) => (document.querySelector('.tela h1')?.textContent || '').split(':')[0] === d && !document.querySelector('.conteudo [data-estado=carregando]')", arg=d)
        abertos.append(pg.locator(f"{nav} .item[aria-current=page]").inner_text().strip() == d and pg.locator("[data-estado=erro], [data-estado=sem-permissao]").count() == 0)
    caso(f"{perfil} em {largura}: cada destino abre e fica marcado", all(abertos), str(abertos))
    if cartoes:
        nomes = pg.locator("[data-cartao] b").all_inner_texts()
        caso(f"{perfil} em {largura}: só os cartões de Gestão dele", nomes == cartoes, str(nomes))
        certos = []
        for c in cartoes:
            pg.locator("[data-cartao]", has=pg.locator("b", has_text=re.compile(f"^{c}$"))).click()
            if c == "E-mails enviados":  # assunto em janela, sem tela própria: a Gestão continua por baixo
                d = pg.locator("dialog.janela[open]")
                d.locator("tbody tr").first.wait_for()
                certos.append(d.locator("h2").first.inner_text() == c and titulo(pg) == "Gestão")
                fechar_janela(pg)
                continue
            pg.wait_for_function("(d) => (document.querySelector('.tela h1')?.textContent || '').split(':')[0] === d && !document.querySelector('.conteudo [data-estado=carregando]')", arg=c)
            certos.append(pg.locator(f"{nav} .item[aria-current=page]").inner_text().strip() == "Gestão" and pg.locator("[data-estado=erro], [data-estado=sem-permissao]").count() == 0)
            pg.locator("#volta a", has_text="Voltar para Gestão").click()
            pg.wait_for_function("(document.querySelector('.tela h1')?.textContent || '').split(':')[0] === 'Gestão'")
        caso(f"{perfil} em {largura}: cada cartão abre a tela e volta para Gestão", all(certos), str(certos))
    pg.locator("[data-buscar]").click()
    d = pg.locator("dialog.janela[open]")
    d.locator(".busca-item").first.wait_for()
    caso(f"{perfil} em {largura}: a busca abre com os destinos dele", set(destinos) <= set(d.locator(".busca-item b").all_inner_texts()))
    caso(f"{perfil} em {largura}: a busca só oferece pessoa a quem pode ver", ("Pessoa" in d.locator("label").inner_text()) == ("Rede" in destinos), d.locator("label").inner_text())
    fechar_janela(pg)


def casca_de(b, perfis):
    for perfil in perfis:
        escolher, destinos, cartoes = CASCAS[perfil]
        for largura, altura in ((1366, 900), (390, 844)):
            ctx, pg = nova_pagina(b, largura, altura)
            entrar(pg, perfil, escolher)
            percorrer(pg, perfil, destinos, cartoes, largura)
            if perfil == "Acesso total":
                caso(f"{largura}: 1 barra de destinos à vista", pg.locator("nav[aria-label=Principal]:visible").count() == 1)
                caso(f"{largura}: sem menu que recolhe nem Mais", pg.locator(".menu, .bt-recolher, [data-mais]").count() == 0)
            caso(f"{perfil} em {largura}: casca sem erro de console", not pg.erros, "; ".join(pg.erros))
            ctx.close()


def teste_casca_candidatura(b):
    casca_de(b, ("Acesso total",))


def teste_casca_equipe(b):
    casca_de(b, ("Liderança", "Financeiro"))


def teste_casca_organizacao(b):
    casca_de(b, ("Partido", "Frente", "Plataforma"))


def teste_casca_primeiro_acesso(b):
    # Primeiro acesso: troca a senha e cai na casca do perfil
    ctx, pg = nova_pagina(b, 390, 844)
    pg.goto(apoio.BASE + "app/entrar.html")
    apoio.perfis(pg, has_text="Primeiro acesso").click()
    pg.locator("#entrar-ok").click()
    pg.wait_for_selector(".form-entrar h1:text('Crie a sua senha')")
    pg.locator("#senha-nova").fill("campanha2026"); pg.locator("#senha-repetir").fill("campanha2026")
    pg.get_by_role("button", name="Trocar a senha").click()
    esperar_tela(pg)
    percorrer(pg, "Primeiro acesso", ["Hoje", "Rede", "Convites", "Gestão"], CASCAS["Acesso total"][2], 390)
    ctx.close()
    # tema padrão claro, mesmo com o aparelho no escuro; a escolha da pessoa vale
    ctx = b.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", reduced_motion="reduce")
    ctx.add_init_script("sessionStorage.setItem('multiplica.modo', 'exemplo')")
    apoio.preparar(ctx)
    pg = ctx.new_page()
    pg.goto(apoio.BASE + "app/entrar.html"); pg.wait_for_selector(".form-entrar")
    caso("tema: claro é o padrão com o aparelho no escuro", pg.evaluate("document.documentElement.dataset.tema") == "claro")
    pg.get_by_role("button", name="Usar tema escuro").click()
    pg.reload(); pg.wait_for_selector(".form-entrar")
    caso("tema: a escolha da pessoa continua depois de recarregar", pg.evaluate("document.documentElement.dataset.tema") == "escuro")
    ctx.close()


def teste_enderecos_antigos(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    # endereço antigo: (endereço novo, título, visão marcada)
    lugares = {
        "inicio": ("#/hoje", "Hoje", None),
        "pessoas": ("#/rede", "Rede", "Lista"),
        "pessoas?visao=lista&cidade=3509502": ("#/rede?visao=lista&cidade=3509502", "Rede", "Lista"),
        "pessoas?visao=rede": ("#/rede?visao=rede", "Rede", "Quem trouxe quem"),
        "pessoas?visao=liderancas": ("#/rede?visao=lista&grupo=liderancas", "Rede", "Lista"),
        "pessoas?visao=pedidos": ("#/rede?visao=lista&pedidos=1", "Rede", "Lista"),
        "minha_rede?visao=rede": ("#/rede?visao=rede", "Rede", "Quem trouxe quem"),
        "mapa": ("#/rede?visao=mapa", "Rede", "Mapa"),
        "mapa?indicador=liderancas": ("#/rede?visao=mapa&grupo=liderancas", "Rede", "Mapa"),
        "mapa?visao=regioes": ("#/rede?visao=mapa", "Rede", "Mapa"),
        "convites": ("#/convites", "Convites", None), "equipe": ("#/equipe", "Equipe", None), "gastos": ("#/gastos", "Gastos", None),
        "simular": ("#/simular", "Cenários", None), "planilhas": ("#/planilhas", "Planilhas", None),
        "historico": ("#/historico", "Histórico", None), "ajustes": ("#/ajustes", "Ajustes", None),
    }
    for i, (antigo, (novo, titulo, visao)) in enumerate(lugares.items()):
        pg.goto(apoio.BASE + f"app/app.html?x={i}#/" + antigo)  # carga inteira: o endereço salvo pela pessoa
        esperar_tela(pg)
        marcada = pg.locator(".visao[data-visao][aria-pressed=true]")
        caso(f"endereço #/{antigo} abre o lugar certo", pg.evaluate("location.hash") == novo and pg.locator(".tela h1").first.text_content().split(":")[0] == titulo
             and (visao is None or marcada.inner_text() == visao), f"{pg.evaluate('location.hash')} {pg.locator('.tela h1').inner_text()}")
    # os parâmetros valem de verdade
    ir(pg, "mapa?indicador=liderancas")
    pg.wait_for_selector(".indicadores")
    caso("endereço antigo do mapa: o indicador vem marcado", pg.locator(".indicadores .visao[aria-pressed=true]").inner_text() == "Lideranças")
    ir(pg, "pessoas?visao=lista&cidade=3509502")
    total = contagem(pg)
    caso("endereço antigo de pessoas: o filtro da cidade vale", pg.locator("[data-abre-escolha=municipio]").inner_text() == "Cidade: Campinas - SP" and total[0] == len(pessoas_do_exemplo(cidade="3509502")))
    trocar_visao(pg, "Quem trouxe quem")
    trocar_visao(pg, "Lista")
    caso("Rede: os filtros continuam depois de passar por outra visão", contagem(pg) == total and "cidade=3509502" in pg.url, pg.url)
    # trocar de visão depressa: vale a última
    pg.locator(".visao", has_text=re.compile("^Mapa$")).click()
    pg.locator(".visao", has_text="Quem trouxe quem").click()
    pg.locator(".arvore").first.wait_for(); pg.wait_for_timeout(500)
    caso("Rede: 2 toques seguidos mostram só a última visão", pg.locator(".mapa-svg").count() == 0 and pg.locator(".arvore").count() > 0)
    pg.goto(apoio.BASE + "app/app.html#/nao-existe")
    pg.wait_for_function("location.hash === '#/hoje'")
    caso("endereço que não existe volta à tela inicial", True)
    caso("endereços antigos sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- G1: busca ----------
def abrir_busca(pg, texto=""):
    pg.keyboard.press("Control+k")
    pg.locator("#busca-tudo").wait_for()
    if texto:
        pg.locator("#busca-tudo").press_sequentially(texto)
    return pg.locator("dialog.janela[open]")


def teste_filtros_da_lista_em_janela(b):
    """a lista de pessoas e a de gastos, em janela: o botão diz Filtros, ou Filtros (N) com N ligados, como no resto da aplicação"""
    for perfil, rota, largura, altura, campos in (("Acesso total", "hoje", 390, 844, ("Celular", "Papel")), ("Acesso total", "hoje", 280, 653, ("Celular", "Papel")),
                                                  ("Financeiro", "gastos", 390, 844, ("Tipo", "Situação")), ("Financeiro", "gastos", 280, 653, ("Tipo", "Situação"))):
        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, perfil)
        ir(pg, rota)
        pg.locator(".conteudo button.numero:visible").first.click()
        lista = pg.locator("dialog.janela[open] .lista")
        lista.locator("tbody tr").first.wait_for()
        pintar(pg)
        bt = lista.locator(".mais-filtros-bt")
        t = f"Lista de {rota} em {largura}"
        caso(f"{t}: o botão diz Filtros", bt.is_visible() and bt.inner_text() == "Filtros", bt.text_content())
        for i, campo in enumerate(campos, 1):
            sel = filtro_da_lista(lista, campo)
            sel.select_option(index=1)
            pg.wait_for_function("(n) => document.querySelectorAll('dialog[open] .lista .chip').length === n", arg=i)
            caso(f"{t}: com {i} ligado, o botão diz Filtros ({i}), igual ao número de etiquetas", bt.inner_text() == f"Filtros ({i})", bt.inner_text())
        fora = pg.locator("dialog.janela[open]").evaluate("(d) => { const r = d.getBoundingClientRect(); return [...d.querySelectorAll('button, select, .chip')].filter((e) => e.offsetWidth && (e.getBoundingClientRect().right > r.right + 0.5 || e.getBoundingClientRect().left < r.left - 0.5)).length; }")
        caso(f"{t}: nada sai da janela", fora == 0 and sem_lateral(pg), str(fora))
        for i in range(len(campos) - 1, -1, -1):
            lista.locator(".chip button").first.click()
            pg.wait_for_function("(n) => document.querySelectorAll('dialog[open] .lista .chip').length === n", arg=i)
        caso(f"{t}: sem filtro, volta a dizer Filtros", bt.inner_text() == "Filtros" and "Mais filtros" not in lista.inner_text(), bt.inner_text())
        ctx.close()


def teste_titulos_que_abrem(b):
    """os outros 3 títulos que abrem têm a seta de Cenários, 44 px e aria-expanded, pelo teclado e pelo toque"""
    sinal = "(s) => [s.getAttribute('aria-expanded'), s.parentElement.open, new DOMMatrix(getComputedStyle(s.querySelector('svg')).transform).b > 0.99, s.querySelector('svg').getBoundingClientRect().width > 10 && s.offsetHeight >= 44]"
    for largura, altura in ((1366, 768), (390, 844), (280, 653)):
        for perfil, rota, texto in (("Acesso total", "hoje", "Ver os dias"), ("Plataforma", "organizacoes", "Ver as candidaturas"), ("Acesso total", "simular", "Votos dos candidatos (opcional)")):
            ctx, pg = nova_pagina(b, largura, altura)
            entrar(pg, perfil, int(perfil == "Plataforma"))
            ir(pg, rota)
            if rota == "simular":
                pg.get_by_role("button", name="Novo cenário").click()
                pg.get_by_label("Nome do cenário").fill("Seta")
                continuar(pg)
            s = pg.locator("summary", has_text=texto).first
            s.wait_for()
            caso(f"{texto} em {largura}: fechado, com a seta e 44 px", s.evaluate(sinal) == ["false", False, False, True] and s.inner_text() == texto, str(s.evaluate(sinal)))
            s.focus()
            pg.keyboard.press("Enter")
            pg.wait_for_timeout(300)
            caso(f"{texto} em {largura}: Enter abre, a seta vira e o leitor de tela ouve", s.evaluate(sinal) == ["true", True, True, True], str(s.evaluate(sinal)))
            caso(f"{texto} em {largura}: aberto, nada sai da tela", sem_lateral(pg))
            s.click()
            pg.wait_for_timeout(300)
            caso(f"{texto} em {largura}: o toque fecha, e a seta volta", s.evaluate(sinal) == ["false", False, False, True], str(s.evaluate(sinal)))
            ctx.close()


VIZINHOS = """() => { const q = (s) => document.querySelector(s), b = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }, c = q('.conteudo'), [, cima, , baixo] = b(c), quadro = b(q('.de-quem')), lista = q('.crescimento details ul'), l = b(lista), soma = b(q('.crescimento figcaption')), abre = b(q('.crescimento summary'));
  const linhas = [...document.querySelectorAll('.recentes li')].map((li) => { const t = [...li.querySelectorAll('.avatar, b, .quem-l > span, .t-legenda')].map(b); return [Math.min(...t.map((r) => r[1])), Math.max(...t.map((r) => r[3]))]; });
  const antes = [b(q('.de-quem .secao-topo'))[3], ...linhas.map((x) => x[1])];
  return { cartoes: ['.cartao-rede', '.larga', '.de-quem', '.das-fontes'].map((s) => b(q(s))), pessoas: linhas.filter(([t, f]) => t >= Math.max(cima, quadro[1]) && f <= Math.min(baixo, quadro[3])).length, vazios: [...linhas.map(([t], i) => t - antes[i]), quadro[3] - antes.at(-1)],
    rola: Math.max(document.documentElement.scrollHeight - innerHeight, c.scrollHeight - c.clientHeight), cobre: l[3] > Math.min(soma[1], abre[1]) || b(q('.crescimento .dias'))[2] > l[0] || b(q('.dia-foco'))[2] > l[0], barra: q('.barra-dia').offsetWidth, dias: [...lista.children].map(b).filter((r) => r[1] >= l[1] - 1 && r[3] <= l[3] + 1).length, cortados: [...lista.children].map(b).filter((r) => (r[1] < l[1] - 1 && r[3] > l[1] + 1) || (r[1] < l[3] - 1 && r[3] > l[3] + 1)).length, fim: b(lista.lastElementChild)[3] <= l[3] + 1 }; }"""


def teste_ver_os_dias_vizinhos(b):
    """Onda B26: "Ver os dias" aberto não muda a altura dos cartões. As 5 pessoas seguem à vista, sem vazio novo, e só a lista de dias rola"""
    ctx, pg = nova_pagina(b, 1366, 768)
    entrar(pg, "Acesso total")
    for largura, altura in ((1366, 768), (1920, 1080), (2560, 1440), (1920, 950), (1366, 490), (1280, 800)):
        pg.set_viewport_size({"width": largura, "height": altura})
        ir(pg, "rede"); ir(pg, "hoje")
        pg.wait_for_timeout(400)
        pintar(pg)
        t, abre = f"Ver os dias em {largura} x {altura}", pg.locator(".crescimento summary")
        fechado = pg.evaluate(VIZINHOS)
        abre.evaluate("(e) => e.click()")
        pg.wait_for_timeout(300)
        pintar(pg)
        m = pg.evaluate(VIZINHOS)
        caso(f"{t}: aberto, os cartões ficam no mesmo lugar e com a mesma altura", m["cartoes"] == fechado["cartoes"] and m["rola"] == fechado["rola"], f"{m['cartoes']} | {fechado['cartoes']}")
        if altura >= 768 and largura >= 1366:
            caso(f"{t}: aberto, as 5 pessoas à vista, sem vazio novo, e o documento não rola", m["pessoas"] == 5 and all(a <= f + 1 for a, f in zip(m["vazios"], fechado["vazios"])) and m["rola"] <= 1, str(m))
        caso(f"{t}: a lista mostra dias inteiros e não cobre o gráfico, a soma nem o título", m["dias"] >= 3 and not m["cortados"] and not m["cobre"] and m["barra"] >= 3 and pg.locator(".crescimento .dias").is_visible(), str(m))
        pg.locator("[data-dia]").last.focus()
        pg.wait_for_timeout(300)
        m = pg.evaluate(VIZINHOS)
        caso(f"{t}: o teclado chega ao último dia dentro da lista, sem dia cortado", m["fim"] and not m["cortados"] and m["cartoes"][1][3] - m["cartoes"][1][1] == fechado["cartoes"][1][3] - fechado["cartoes"][1][1], str(m))
        abre.evaluate("(e) => e.click()")
        pg.wait_for_timeout(200)
        caso(f"{t}: fechar volta o gráfico", pg.locator(".crescimento .dias").is_visible() and not pg.locator("[data-dia]").first.is_visible())
    caso("Ver os dias, cartões vizinhos: sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_busca_uma_janela(b):
    """Ctrl K de novo, com a busca aberta ou a caminho, não abre outra. A ordem das teclas é forçada: tudo no mesmo instante, antes de qualquer espera"""
    teclas = """(depois) => { const k = (alvo, key, ctrlKey) => alvo.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true, cancelable: true }));
      k(document.activeElement, 'k', true); k(document.activeElement, 'k', true); if (depois) k(document.getElementById('busca-tudo'), depois, false); }"""
    abertas = lambda pg: pg.locator("dialog[open] .janela-pagina").count()
    for largura, altura in ((1366, 768), (390, 844)):
        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, "Acesso total")
        # a 1ª vez: os 2 pedidos saem antes de o arquivo da busca chegar
        soltar = []
        pg.route("**/componentes/busca.js", lambda r: soltar.append(r))
        pg.evaluate(teclas, None)
        while not soltar:
            pg.wait_for_timeout(20)
        caso(f"Busca em {largura}: 2 Ctrl K com o arquivo a caminho, nada aberto ainda", abertas(pg) == 0)
        for r in soltar:
            r.fallback()
        pg.locator("#busca-tudo").wait_for(timeout=8000)
        pg.wait_for_timeout(400)
        caso(f"Busca em {largura}: 2 Ctrl K com o arquivo a caminho abrem 1 janela só, com o foco no campo", abertas(pg) == 1 and pg.evaluate("document.activeElement.id") == "busca-tudo", str(abertas(pg)))
        pg.locator("#busca-tudo").press_sequentially("simul")
        pg.evaluate(teclas, "Enter")
        pg.wait_for_function("(document.querySelector('.tela h1')?.textContent || '').split(':')[0] === 'Cenários'")
        pg.wait_for_timeout(400)
        caso(f"Busca em {largura}: Ctrl K e Enter logo em seguida abrem a tela, sem busca por cima", abertas(pg) == 0, str(abertas(pg)))
        abrir_busca(pg)
        pg.evaluate(teclas, "Escape")
        pg.wait_for_timeout(400)
        caso(f"Busca em {largura}: Ctrl K e Esc logo em seguida fecham a busca", abertas(pg) == 0, str(abertas(pg)))
        abrir_busca(pg)
        caso(f"Busca em {largura}: depois de fechada, Ctrl K abre de novo", abertas(pg) == 1)
        ctx.close()
    # o arquivo que não chega não trava a busca: o próximo Ctrl K pede de novo
    ctx, pg = nova_pagina(b, 1366, 768)
    entrar(pg, "Acesso total")
    pg.route("**/componentes/busca.js", lambda r: r.abort())
    pg.keyboard.press("Control+k")
    pg.wait_for_timeout(400)
    caso("Busca com o arquivo fora: nada abre", abertas(pg) == 0)
    pg.unroute("**/componentes/busca.js")
    abrir_busca(pg)
    caso("Busca: com o arquivo de volta, Ctrl K abre", abertas(pg) == 1)
    ctx.close()


def teste_busca(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    d = abrir_busca(pg)
    caso("Busca: Ctrl K abre em janela no centro, com o foco no campo", d.locator("h2").inner_text() == "Buscar" and pg.evaluate("document.activeElement.id") == "busca-tudo")
    pg.keyboard.press("Control+k")
    caso("Busca: Ctrl K de novo não empilha", pg.locator(".janela-pagina").count() == 1)
    pg.keyboard.press("ArrowDown")
    caso("Busca: seta desce 1 item", d.locator(".busca-item[aria-selected=true]").get_attribute("data-i") == "1" and pg.locator("#busca-tudo").get_attribute("aria-activedescendant") == "busca-1")
    pg.keyboard.press("ArrowUp"); pg.keyboard.press("ArrowUp")
    caso("Busca: seta para cima no primeiro vai ao último", int(d.locator(".busca-item[aria-selected=true]").get_attribute("data-i")) == d.locator(".busca-item").count() - 1)
    pg.locator("#busca-tudo").press_sequentially("simul")
    pg.keyboard.press("Enter")
    pg.wait_for_function("(document.querySelector('.tela h1')?.textContent || '').split(':')[0] === 'Cenários'")
    caso("Busca: Enter abre a tela e fecha a janela", pg.locator("dialog[open]").count() == 0)
    esperar_tela(pg)
    # visão
    abrir_busca(pg, "regioes"); pg.keyboard.press("Enter")
    pg.wait_for_selector("dialog[open] .regiao")
    caso("Busca: Regiões abre a janela sobre o Mapa, sem acento na busca", "visao=mapa" in pg.url and "regioes=" not in pg.url)
    fechar_janela(pg)
    # cidade: a lista de municípios do filtro, sem baixar a malha
    ir(pg, "hoje")
    geo = []
    pg.on("request", lambda r: "/dados/geo/" in r.url and geo.append(r.url))
    d = abrir_busca(pg, "campinas")
    d.locator(".busca-grupo[aria-label=Cidades]").wait_for()
    caso("Busca: acha cidade com pessoas na rede", d.locator(".busca-grupo[aria-label=Cidades] b").all_inner_texts() == ["Campinas - SP"])
    d.locator(".busca-grupo[aria-label=Cidades] .busca-item").first.click()
    pg.wait_for_function("document.querySelector('.rede-topo')")
    caso("Busca: a cidade abre a Rede com o filtro Cidade", contagem(pg)[0] == len(pessoas_do_exemplo(cidade="3509502")) and "cidade=3509502" in pg.url and pg.locator("[data-abre-escolha=municipio]").inner_text() == "Cidade: Campinas - SP")
    caso("Busca por cidade não baixa a malha do mapa", not geo, str(geo))
    d = abrir_busca(pg, "santo andre")
    d.locator(".busca-grupo[aria-label=Cidades] .busca-item").first.click()
    pg.wait_for_function("location.hash.includes('cidade=3547809')")
    # o endereço muda antes de a Rede receber o aviso da troca: espera a contagem da cidade nova, e o número que não chega é falha
    pg.wait_for_function("(n) => document.querySelector('.rede-topo [data-total]')?.dataset.total === String(n)", arg=len(pessoas_do_exemplo(cidade="3547809")))
    caso("Busca com a Rede aberta: troca a cidade no lugar", contagem(pg)[0] == len(pessoas_do_exemplo(cidade="3547809")))
    # cada ação abre a janela ou a tela dela
    acoes = {"Criar convite": "Criar convite", "Incluir gasto": "Incluir gasto", "Incluir pessoa na equipe": "Incluir pessoa", "Criar perfil": "Criar perfil", "Incluir meta": "Incluir meta",
             "Criar região": "Criar região", "Novo cenário": "Novo cenário", "Incluir aliado": "Incluir aliado", "Minha conta": "Minha conta", "Trocar a senha": "Trocar a senha", "Trocar de acesso": "Onde você quer entrar"}
    for acao, titulo in acoes.items():
        d = abrir_busca(pg, acao)
        d.locator(".busca-item", has=pg.locator("b", has_text=re.compile(f"^{acao}$"))).click()
        pg.wait_for_function("(t) => document.querySelector('dialog[open] .janela-pagina:not([hidden]) h2')?.textContent === t", arg=titulo, timeout=8000)
        caso(f"Busca: a ação {acao} abre '{titulo}'", pg.locator("dialog.janela").count() == 1)
        pg.keyboard.press("Escape")
        if acao == "Criar região":  # abre dentro de Regiões
            pg.keyboard.press("Escape")
        pg.wait_for_function("!document.querySelector('dialog[open]')")
    for acao, h1 in (("Convidar pessoas", "Convites"), ("Baixar planilha", "Planilhas")):
        abrir_busca(pg, acao); pg.keyboard.press("Enter")
        pg.wait_for_function("(t) => (document.querySelector('.tela h1')?.textContent || '').split(':')[0] === t", arg=h1)
        caso(f"Busca: a ação {acao} abre {h1}", True)
    abrir_busca(pg, "tema escuro"); pg.keyboard.press("Enter")
    caso("Busca: a ação do tema troca o tema", pg.evaluate("document.documentElement.dataset.tema") == "escuro")
    # pessoas: espera a digitação e usa a mesma função da Lista
    pg.evaluate("window.pedidos = 0")
    d = abrir_busca(pg, "paula")
    d.locator(".busca-grupo[aria-label=Pessoas]").wait_for()
    nome = d.locator(".busca-grupo[aria-label=Pessoas] b").first.inner_text()
    caso("Busca: acha pessoa pelo nome", "paula" in nome.lower(), nome)
    pg.keyboard.press("Enter")
    d.locator(".ficha-dados").wait_for()
    caso("Busca: a pessoa abre a ficha na mesma janela, com 'Voltar à busca'", d.locator(".janela-pagina:not([hidden]) h2").inner_text() == nome and d.get_by_role("button", name="Voltar à busca").count() == 1)
    pg.keyboard.press("Escape")
    caso("Busca: Voltar devolve os resultados e o foco", pg.locator("#busca-tudo").input_value() == "paula" and pg.evaluate("document.activeElement.id") == "busca-tudo")
    ver = d.locator(".busca-item", has_text="na lista")
    esperado = numero_do_texto(ver.inner_text())
    ver.click()
    pg.wait_for_function("location.hash.includes('busca=paula')")
    caso("Busca: 'Ver as N pessoas na lista' abre a Lista com o mesmo total", contagem(pg)[0] == esperado and pg.locator(".rede-busca input").input_value() == "paula")
    d = abrir_busca(pg, "xyzxyz")
    pg.wait_for_function("document.querySelector('.busca .retorno').textContent.startsWith('Nada encontrado')")
    caso("Busca sem resultado: diz o que fazer", "primeiro nome" in d.locator(".retorno").inner_text(), d.locator(".retorno").inner_text())
    pg.keyboard.press("Escape")
    apoio.falhar(pg, pessoas_listar="servidor")
    d = abrir_busca(pg, "paula")
    pg.wait_for_function("document.querySelector('.busca .retorno').textContent.startsWith('Não foi possível')")
    caso("Busca: falha na lista de pessoas aparece escrita", True)
    apoio.falhar(pg)
    caso("Busca sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    # organização e plataforma: ações próprias, sem pessoas
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Partido")
    for acao, titulo in (("Nova candidatura", "Nova candidatura"), ("Incluir pessoa na organização", "Incluir pessoa"), ("Criar perfil", "Criar perfil")):
        abrir_busca(pg, acao); pg.keyboard.press("Enter")
        pg.wait_for_function("(t) => document.querySelector('dialog[open] h2')?.textContent === t", arg=titulo, timeout=8000)
        caso(f"Busca do Partido: {acao}", True)
        pg.keyboard.press("Escape")
    abrir_busca(pg, "paula"); pg.wait_for_timeout(500)
    caso("Busca do Partido: nunca mostra pessoa", pg.locator(".busca-item").count() == 0)
    pg.keyboard.press("Escape")
    entrar(pg, "Plataforma", escolher=1)
    for acao in ("Criar Frente", "Criar Partido", "Incluir administrador"):
        abrir_busca(pg, acao); pg.keyboard.press("Enter")
        pg.wait_for_function("(t) => document.querySelector('dialog[open] h2')?.textContent === t", arg=acao, timeout=8000)
        caso(f"Busca da Plataforma: {acao}", True)
        pg.keyboard.press("Escape")
    ctx.close()


def teste_gravacao_atrasada(b):
    # a ação com "Desfazer" grava 6 s depois; até lá a pessoa já trocou de filtro
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "rede?visao=lista")
    total, _ = contagem(pg)
    pg.locator(".conteudo .lista tbody input[type=checkbox]").first.check()
    pg.get_by_role("button", name="Registrar contato feito").click()
    j = pg.locator("dialog.janela[open]")
    j.get_by_label("Como foi o contato").select_option("visita")
    j.get_by_label("Resultado").select_option("respondeu")
    j.get_by_role("button", name="Registrar contato").click()
    pg.locator(".aviso").wait_for()
    toque(pg, "pedidos")
    pg.locator(".fazer li").first.wait_for()
    toque(pg, "pedidos")
    contagem(pg)
    caso("Gravação atrasada: o filtro trocou antes de gravar", pg.locator(".aviso").count() == 1)
    pg.locator(".aviso").wait_for(state="detached")
    pg.wait_for_timeout(300)
    caso("Gravação atrasada: a contagem termina, com o total certo, e a lista fica", contagem(pg)[0] == total and pg.locator(".conteudo .lista tbody tr").count() == 50)
    caso("Gravação atrasada: 0 erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- Rede (onda G2A) ----------
def esperar_rede(pg):
    pg.wait_for_function("""() => { const c = document.querySelector('.rede-topo .contagem'); return c && !c.hasAttribute('aria-busy') && (c.querySelector('[data-total]') || c.querySelector('button')) && !document.querySelector('.conteudo [data-estado=carregando]'); }""")


def contagem(pg):
    """(contagem do alto, base)"""
    esperar_rede(pg)
    base = pg.locator(".rede-topo [data-base]")
    return int(pg.locator(".rede-topo [data-total]").get_attribute("data-total")), int(base.get_attribute("data-base")) if base.count() else None


def abrir_rede(pg, params=""):
    pg.goto(apoio.BASE + "app/app.html#/rede" + ("?" + params if params else ""))
    esperar_tela(pg)
    esperar_rede(pg)


def espiar(ctx):
    """Guarda em window.chamadas cada função que a página pede ao servidor de exemplo, e em window.pedidos o nome com os argumentos."""
    js = (RAIZ / "js" / "exemplo" / "servidor.js").read_text(encoding="utf-8")
    alvo = "export async function chamar(nome, args, token, chave) {"
    assert alvo in js
    ctx.route(apoio.BASE + "js/exemplo/servidor.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body=js.replace(alvo, alvo + "\n  (globalThis.chamadas ||= []).push(nome); (globalThis.pedidos ||= []).push([nome, structuredClone(args ?? {})]);")))


def chamadas(pg):
    return pg.evaluate("(() => { const c = window.chamadas || []; window.chamadas = []; return c; })()")


def trocar_visao(pg, nome):
    pg.locator(".rede-topo .visao", has_text=re.compile(f"^{nome}$")).click()
    esperar_rede(pg)


# abaixo de 600 px, o filtro desligado fica na janela "Filtros": campo e valor dele lá. Fora da Rede, o valor é o do toque
NA_JANELA = {"confirmar": ("situacao", "pendente"), "novos": ("grupo", "novos_7d"), "chamar": ("grupo", "sem_contato"), "liderancas": ("grupo", "liderancas")}


def abrir_filtros(pg):
    pg.locator("[data-filtros]:visible, [data-mais-ligados]:visible").first.click()
    d = pg.locator("dialog.janela[open]")
    d.locator("form").wait_for()
    return d


def aplicar_filtros(pg, d):
    d.get_by_role("button", name="Aplicar os filtros").click()
    pg.wait_for_function("!document.querySelector('dialog[open]')")
    esperar_rede(pg)


def limpar_filtros(pg):
    """Limpar filtros à vista ou, quando não cabe na linha do celular, na janela Filtros"""
    b = pg.locator("[data-limpar]")
    if b.is_visible():
        b.click()
        return
    pg.locator("[data-filtros]:visible, [data-mais-ligados]:visible").first.click()
    d = pg.locator("dialog.janela[open]")
    d.locator("[data-limpar-tudo]").click()
    pg.wait_for_function("!document.querySelector('dialog[open]')")


def toque(pg, id_):
    b = pg.locator(f"[data-toque={id_}]")
    if b.is_visible():
        b.click()
        esperar_rede(pg)
        return
    d = abrir_filtros(pg)
    if id_ == "pedidos":
        d.locator("[data-ver-pedidos]").click()
        pg.wait_for_function("!document.querySelector('dialog[open]')")
        esperar_rede(pg)
        return
    campo, valor = NA_JANELA.get(id_, (None, id_))
    if id_ == "minha" or campo == "grupo":
        d.locator("[name=minha]" if id_ == "minha" else f"[name=grupo][value={valor}]").check()
    else:
        d.locator("select", has=pg.locator(f"option[value='{valor}']")).select_option(valor)
    aplicar_filtros(pg, d)


def escolher_na_lista(pg, campo, texto):
    b = pg.locator(f"[data-abre-escolha={campo}]")
    celular = not b.is_visible()
    if celular:
        abrir_filtros(pg).locator(f"[data-lugar={campo}]").click()
    else:
        b.click()
    d = pg.locator("dialog.janela[open]").last
    d.locator("[role=option]").first.wait_for()
    d.locator("#escolha-campo").fill(texto)
    d.locator("[role=option]").first.click()
    if celular:
        pg.wait_for_function("document.querySelectorAll('dialog[open]').length === 1")
        aplicar_filtros(pg, pg.locator("dialog.janela[open]"))
    esperar_rede(pg)


def mais_filtros(pg, **valores):
    pg.locator("[data-mais]:visible, [data-filtros]:visible").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("form").wait_for()
    for rotulo, valor in valores.items():
        d.locator(f"#mf-{rotulo}").select_option(valor)
    d.get_by_role("button", name="Aplicar os filtros").click()
    pg.wait_for_function("!document.querySelector('dialog[open]')")
    esperar_rede(pg)


def pessoas_do_exemplo(campanha="c-renata", **f):
    """A conta feita de novo em Python, direto na base fictícia: não passa pelo servidor de exemplo."""
    from datetime import datetime, timedelta
    agora = datetime.fromisoformat(BASE_EX["agora"])
    ativas = [p for p in BASE_EX["pessoas"] if p["campanha_id"] == campanha and not p.get("removido_em")]
    no_dia = lambda p, n: quando(p).astimezone(agora.tzinfo).date() >= (agora - timedelta(days=n - 1)).date()  # dias do calendário, hoje incluso
    por_id = {p["id"]: p for p in BASE_EX["pessoas"]}
    quando = lambda p: datetime.fromisoformat(p["entrada_em"].replace("Z", "+00:00"))
    diretas = {}
    for p in ativas:
        diretas[p.get("indicado_por")] = diretas.get(p.get("indicado_por"), 0) + 1

    def acima(p):
        s = []
        while p.get("indicado_por"):
            s.append(p["indicado_por"])
            p = por_id[p["indicado_por"]]
        return s
    lider = lambda p: p["papel"] != "candidato" and (p["papel"] == "lideranca" or diretas.get(p["id"], 0) >= 3)
    ativos_14 = {a for p in ativas if no_dia(p, 14) for a in acima(p)}
    grupos = {"liderancas": lider, "novos_7d": lambda p: no_dia(p, 7), "novos_14d": lambda p: no_dia(p, 14),
              "sem_contato": lambda p: not p["contatos"], "liderancas_ativas": lambda p: lider(p) and p["id"] in ativos_14}
    regiao = lambda r: set(next(x for x in BASE_EX["regioes"] if x["id"] == r)["municipios"])
    testes = {"cidade": lambda p, v: p["municipio_cod"] == v, "regiao": lambda p, v: p["municipio_cod"] in regiao(v), "papel": lambda p, v: p["papel"] == v, "celular": lambda p, v: p["situacao"] == v,
              "rede": lambda p, v: any(r["rede"] == v for r in p["redes"]), "grupo": lambda p, v: all(grupos[g](p) for g in v.split(",")), "rede_de": lambda p, v: v in acima(p), "indicada": lambda p, v: p.get("indicado_por") == v,
              "mensagens": lambda p, v: autorizou(p) == (v == "mensagens"), "link": lambda p, v: p["link_slug"] == v, "raiz": lambda p, v: v in acima(p)}
    return [p for p in ativas if p["papel"] != "candidato" and all(testes[k](p, v) for k, v in f.items())]


def autorizou(p):
    """a regra feita de novo em Python: autorização de mensagens dada e não retirada"""
    return any(k["tipo"] == "mensagens" and not k.get("revogado_em") for k in p["consentimentos"])


def conferir_filtro(pg, nome, params, **f):
    """A contagem do alto, a base refeita em Python, as linhas da Lista, a soma do Mapa e as pessoas da árvore dão o mesmo número."""
    esperado = len(pessoas_do_exemplo(**f))
    achado = {}
    abrir_rede(pg, "visao=lista" + params)
    achado["alto"], base = contagem(pg)
    linhas = 0
    while True:
        linhas += pg.locator(".conteudo tbody tr").count()
        prox = pg.locator(".paginas [data-p='1']")
        if not prox.count() or not prox.is_visible() or prox.is_disabled():
            break
        antes = pg.locator(".paginas span").inner_text()
        prox.click()
        pg.wait_for_function("(a) => { const p = document.querySelector('.paginas'); return !p.hidden && p.querySelector('span').textContent !== a; }", arg=antes)
    achado["lista"] = linhas
    for v, botao in (("rede", "Quem trouxe quem"), ("mapa", "Mapa")):
        if not pg.locator(f".rede-topo [data-visao={v}]").count():
            continue
        trocar_visao(pg, botao)
        achado["alto em " + v] = contagem(pg)[0]
        if esperado == 0 and v == "rede":
            continue
        achado[v] = int(pg.locator(".visao-area [data-soma]").first.get_attribute("data-soma"))
        if v == "rede":
            # abre todos os ramos e conta quem está no filtro; a pessoa do cartão (Rede de) não entra
            for _ in range(400):
                fechado = pg.locator(".abrir-ramo[aria-expanded=false]").first
                if not fechado.count():
                    break
                fechado.click()
                pg.wait_for_function("!document.querySelector('.arvore .esqueleto')")
            achado["nomes na árvore"] = pg.locator(".no:not(.fora)", has_not=pg.locator("text=/^Candidatura$/")).count()  # a candidatura é a raiz e não conta
    caso(f"{nome}: {esperado} de {base} em tudo", base is not None and set(achado.values()) == {esperado}, str(achado))


def teste_rede_contas_toques(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    conferir_filtro(pg, "Sem filtro", "")
    conferir_filtro(pg, "Lideranças", "&grupo=liderancas", grupo="liderancas")
    conferir_filtro(pg, "Entraram em 7 dias", "&grupo=novos_7d", grupo="novos_7d")
    conferir_filtro(pg, "Celular a confirmar", "&celular=pendente", celular="pendente")
    caso("Rede sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_rede_contas_lugar(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    conferir_filtro(pg, "Sem contato", "&grupo=sem_contato", grupo="sem_contato")
    conferir_filtro(pg, "Cidade", "&cidade=3509502", cidade="3509502")
    conferir_filtro(pg, "Região", "&regiao=r-campinas", regiao="r-campinas")
    conferir_filtro(pg, "2 grupos ao mesmo tempo", "&grupo=liderancas,sem_contato", grupo="liderancas,sem_contato")
    conferir_filtro(pg, "Cidade e 7 dias", "&cidade=3509502&grupo=novos_7d", cidade="3509502", grupo="novos_7d")
    conferir_filtro(pg, "Cidade e celular a confirmar", "&cidade=3548500&celular=pendente", cidade="3548500", celular="pendente")
    caso("Rede sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_rede_contas_mais(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    conferir_filtro(pg, "Celular confirmado", "&celular=confirmado", celular="confirmado")
    conferir_filtro(pg, "Papel", "&papel=lideranca", papel="lideranca")
    conferir_filtro(pg, "Rede social", "&rede=instagram", rede="instagram")
    conferir_filtro(pg, "Grupo: 14 dias", "&grupo=novos_14d", grupo="novos_14d")
    conferir_filtro(pg, "Grupo: lideranças ativas", "&grupo=liderancas_ativas", grupo="liderancas_ativas")
    conferir_filtro(pg, "Lideranças com celular a confirmar", "&grupo=liderancas&celular=pendente", grupo="liderancas", celular="pendente")
    caso("Rede sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_rede_contas_perfis(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    conferir_filtro(pg, "Rede de", "&rede_de=c-renata-1", rede_de="c-renata-1")
    conferir_filtro(pg, "Rede de e cidade", "&rede_de=c-renata-1&cidade=3509502", rede_de="c-renata-1", cidade="3509502")
    conferir_filtro(pg, "Indicada por", "&indicada=c-renata-1", indicada="c-renata-1")
    ctx.close()
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Liderança")
    conferir_filtro(pg, "Liderança, sem filtro", "", raiz="c-renata-1")
    conferir_filtro(pg, "Liderança, 7 dias", "&grupo=novos_7d", raiz="c-renata-1", grupo="novos_7d")
    conferir_filtro(pg, "Liderança, Sem contato e cidade", "&grupo=sem_contato&cidade=3509502", raiz="c-renata-1", grupo="sem_contato", cidade="3509502")
    caso("Rede da Liderança sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_rede_filtros(b):
    """Cada controle do cabeçalho, acionado: o clique, a contagem, o endereço e o Voltar do navegador."""
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    pg.locator(".topo-nav .item", has_text="Rede").click()
    esperar_tela(pg)
    total, _ = contagem(pg)
    pg.evaluate("window.marca = 1")
    caso("Rede: 3 visões no alto", pg.locator(".rede-topo .visao").all_inner_texts() == ["Lista", "Quem trouxe quem", "Mapa"])
    toques = [t.strip() for t in pg.locator(".rede-filtros .faixa > button:visible, .rede-filtros .faixa > .toque-duplo > button:visible").all_inner_texts()]
    caso("Rede: filtros de 1 toque, Cidade, Região e Mais filtros", toques == ["Lideranças", "Entraram em 7 dias", "Celular a confirmar", "Sem contato", "Pedidos de exclusão", "Cidade", "Região", "Mais filtros"], str(toques))
    caso("Rede sem filtro: não há 'Limpar filtros' nem 'x de y'", not pg.locator("[data-limpar]").is_visible() and pg.locator(".rede-topo h1").inner_text().replace("\n", " ").endswith(f"{total} pessoas"), pg.locator(".rede-topo h1").inner_text())
    passos = [pg.url]
    for id_, params in (("liderancas", {"grupo": "liderancas"}), ("novos", {"grupo": "liderancas,novos_7d"}), ("confirmar", {"grupo": "liderancas,novos_7d", "celular": "pendente"})):
        toque(pg, id_)
        n, base = contagem(pg)
        caso(f"Toque {id_}: liga, conta certo e vai para o endereço", pg.locator(f"[data-toque={id_}]").get_attribute("aria-pressed") == "true" and n == len(pessoas_do_exemplo(**params)) and base == total and all(f"{k}={v}" in pg.url.replace("%2C", ",") for k, v in params.items()), f"{n} {pg.url}")
        passos.append(pg.url)
    toque(pg, "confirmar")
    caso("Toque de novo desliga", pg.locator("[data-toque=confirmar]").get_attribute("aria-pressed") == "false" and "celular=" not in pg.url)
    toque(pg, "liderancas")
    caso("2 grupos ligados: desligar 1 deixa o outro", pg.locator("[data-toque=novos]").get_attribute("aria-pressed") == "true" and contagem(pg)[0] == len(pessoas_do_exemplo(grupo="novos_7d")))
    toque(pg, "chamar")
    caso("Sem contato soma com 7 dias", pg.locator("[data-toque=novos]").get_attribute("aria-pressed") == "true" and contagem(pg)[0] == len(pessoas_do_exemplo(grupo="sem_contato,novos_7d")))
    toque(pg, "novos")
    escolher_na_lista(pg, "municipio", "campinas")
    caso("Cidade: lista com busca, etiqueta com o valor", pg.locator("[data-abre-escolha=municipio]").inner_text() == "Cidade: Campinas - SP" and contagem(pg)[0] == len(pessoas_do_exemplo(cidade="3509502", grupo="sem_contato")))
    escolher_na_lista(pg, "regiao", "litoral")
    caso("Região: soma com Cidade", pg.locator("[data-abre-escolha=regiao]").inner_text() == "Região: Litoral" and contagem(pg)[0] == 0)
    caso("Lista vazia com filtro: diz o que fazer", pg.locator(".conteudo [data-estado=vazio]").get_by_role("button", name="Limpar filtros").count() == 1)
    pg.locator("[data-tirar=municipio]").click()
    esperar_rede(pg)
    caso("O x tira só aquele filtro", contagem(pg)[0] == len(pessoas_do_exemplo(regiao="r-litoral", grupo="sem_contato")) and "cidade=" not in pg.url)
    mais_filtros(pg, papel="apoiador", rede="instagram")
    caso("Mais filtros: Papel e Rede social viram etiquetas", [x.replace("\n", "") for x in pg.locator(".rede-filtros .chip").all_inner_texts()] == ["Papel: Apoiador×", "Rede social: Instagram×"], str(pg.locator(".rede-filtros .chip").all_inner_texts()))
    caso("Mais filtros: a contagem acompanha", contagem(pg)[0] == len(pessoas_do_exemplo(regiao="r-litoral", grupo="sem_contato", papel="apoiador", rede="instagram")))
    pg.locator(".chip [data-tirar=papel]").click()
    esperar_rede(pg)
    caso("Etiqueta de Mais filtros sai no x", "papel=" not in pg.url)
    # trocar de visão mantém filtros, busca e contagem
    antes = contagem(pg)
    trocar_visao(pg, "Quem trouxe quem")
    caso("Trocar de visão mantém os filtros e a contagem", contagem(pg) == antes and "regiao=r-litoral" in pg.url and "rede=instagram" in pg.url and "visao=rede" in pg.url, pg.url)
    limpar_filtros(pg)
    esperar_rede(pg)
    caso("Limpar filtros tira tudo e fica na visão", contagem(pg)[0] == total and pg.evaluate("location.hash") == "#/rede?visao=rede" and not pg.locator("[data-limpar]").is_visible())
    pg.go_back()
    pg.wait_for_function("location.hash.includes('regiao=')")
    esperar_rede(pg)
    caso("Voltar desfaz o Limpar", contagem(pg) == antes and pg.locator("[data-abre-escolha=regiao]").inner_text() == "Região: Litoral")
    pg.go_back()
    pg.wait_for_function("location.hash.includes('visao=lista')")
    esperar_rede(pg)
    caso("Voltar desfaz a troca de visão", pg.locator(".visao[aria-pressed=true]").inner_text() == "Lista" and pg.locator(".conteudo tbody tr").count() == antes[0])
    # a digitação inteira é 1 passo
    trocar_visao(pg, "Lista")
    limpar_filtros(pg)
    esperar_rede(pg)
    campo = pg.locator(".rede-busca input")
    for letra in "paula":
        campo.press(letra)
        pg.wait_for_timeout(320)
    esperar_rede(pg)
    n = contagem(pg)[0]
    caso("Busca por nome: filtra a lista e vai para o endereço", 0 < n < total and "busca=paula" in pg.url and pg.locator(".conteudo tbody tr").count() == n, str(n))
    pg.locator(".rede-topo h1").click()
    pg.go_back()
    pg.wait_for_function("!location.hash.includes('busca=')")
    esperar_rede(pg)
    caso("Voltar desfaz a busca inteira de 1 vez, e o campo esvazia", campo.input_value() == "" and contagem(pg)[0] == total)
    trocar_visao(pg, "Quem trouxe quem")
    # em 900 px de altura a árvore fechada cabe inteira: a janela baixa obriga a rolar
    tamanho = pg.viewport_size
    pg.set_viewport_size({"width": tamanho["width"], "height": 560})
    rolou = apoio.rolar_miolo(pg, 600)
    caso("Cabeçalho fixo: só o miolo rola", rolou > 100 and pg.evaluate("scrollY") == 0 and pg.evaluate("(() => { const r = document.querySelector('.rede-topo').getBoundingClientRect(), t = document.querySelector('.topo').getBoundingClientRect(); return r.top >= t.bottom && r.top - t.bottom < 20; })()"), str(rolou))
    pg.set_viewport_size(tamanho)
    # Pedidos
    trocar_visao(pg, "Lista")
    toque(pg, "pedidos")
    caso("Pedidos: filtro de 1 toque mostra a fila e a contagem", contagem(pg)[0] == 1 and "pedido aberto" in pg.locator(".rede-topo h1").inner_text() and pg.locator(".fazer li").count() == 1 and "pedidos=1" in pg.url)
    caso("Pedidos: Baixar planilha desligado com o motivo", pg.locator("[data-baixar]").is_disabled() and pg.locator("[data-baixar]").inner_text().strip() == "Pedidos não têm planilha")
    toque(pg, "liderancas")
    caso("Ligar um filtro sai da fila de pedidos", "pedidos=" not in pg.url and contagem(pg)[0] == len(pessoas_do_exemplo(grupo="liderancas")))
    # todo controle vale nas 3 visões; só a fila de pedidos é da Lista, e abre nela
    limpar_filtros(pg)
    trocar_visao(pg, "Mapa")
    caso("Mapa: nenhum controle desligado", pg.locator(".rede-topo [aria-disabled=true], .rede-topo :disabled").count() == 0)
    escolher_na_lista(pg, "regiao", "litoral")
    caso("Mapa com Região: a soma é a da região", contagem(pg)[0] == len(pessoas_do_exemplo(regiao="r-litoral")) == int(pg.locator(".visao-area [data-soma]").first.get_attribute("data-soma")))
    campo.press_sequentially("paula", delay=30)
    pg.wait_for_function("location.hash.includes('busca=paula')"); esperar_rede(pg)
    n = contagem(pg)[0]
    trocar_visao(pg, "Lista")
    caso("Busca por nome no Mapa: a mesma contagem da Lista", contagem(pg)[0] == n == pg.locator(".conteudo tbody tr").count(), str(n))
    limpar_filtros(pg); esperar_rede(pg)
    trocar_visao(pg, "Mapa")
    mais_filtros(pg, papel="lideranca")
    caso("Mais filtros no Mapa: Papel vale", contagem(pg)[0] == len(pessoas_do_exemplo(papel="lideranca")) == int(pg.locator(".visao-area [data-soma]").first.get_attribute("data-soma")))
    toque(pg, "pedidos")
    caso("Pedidos no Mapa: abre a fila, na Lista", pg.locator(".visao[aria-pressed=true]").inner_text() == "Lista" and "pedido aberto" in pg.locator(".rede-topo h1").inner_text())
    caso("Tudo sem recarregar a página", pg.evaluate("window.marca === 1"))
    caso("Filtros da Rede sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_rede_perfis(b):
    # perfil criado, com pessoa ligada: Minha rede é um filtro que liga e desliga; a fila de pedidos não aparece
    ctx, pg = nova_pagina(b, 1366, 900)
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.get_by_label("E-mail").fill("regiao@exemplo.com.br"); pg.locator("#senha").fill("exemplo-2026"); pg.locator("#entrar-ok").click()
    esperar_tela(pg)
    abrir_rede(pg)
    pg.locator("[data-toque=minha]").wait_for()
    caso("Perfil com pessoa ligada: Minha rede aparece desligada", pg.locator("[data-toque=minha]").get_attribute("aria-pressed") == "false")
    toque(pg, "minha")
    # este perfil vê só a região dele: a conta aplica as cidades da região
    da_area = lambda **f: [p for p in pessoas_do_exemplo(**f) if p["municipio_cod"] in CAMPINAS]
    caso("Minha rede: a rede da pessoa do login", 0 < contagem(pg)[0] == len(da_area(rede_de="c-renata-2")) < len(pessoas_do_exemplo(rede_de="c-renata-2")) and pg.locator(".rede-filtros .chip").count() == 0, str(contagem(pg)))
    toque(pg, "minha")
    caso("Minha rede: desliga", contagem(pg)[0] == len(da_area()) < len(pessoas_do_exemplo()), str(contagem(pg)))
    caso("Perfil criado com o destino Pessoas: a fila de pedidos aparece", pg.locator("[data-toque=pedidos]").count() == 1)
    abrir_rede(pg, "visao=lista&pedidos=1")
    ids = {p["id"] for p in da_area()}
    abertos = [x for x in BASE_EX["pedidos"] if x["campanha_id"] == "c-renata" and not x["atendido_em"]]
    meus = [x for x in abertos if x["pessoa_id"] in ids]
    caso("Perfil criado: a fila de pedidos abre, sem o pedido de quem está fora da região", len(abertos) == 1 and len(meus) == 0 and pg.locator(".rede-topo h1 [data-total]").get_attribute("data-total") == "0" and pg.locator(".fazer li").count() == 0 and "Nenhum pedido aberto" in pg.locator(".conteudo").inner_text(), pg.locator(".conteudo").inner_text()[:200])
    abrir_rede(pg, "visao=rede")
    caso("Árvore com pessoa ligada: mostra a rede inteira, da fonte inicial", pg.locator(".arvore > li").first.locator(".descer").first.inner_text() == "Renata Lobo" and int(pg.locator(".visao-area [data-soma]").get_attribute("data-soma")) == contagem(pg)[0])
    ctx.close()
    # Acesso total sem pessoa ligada não vê Minha rede; pela organização também não
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    abrir_rede(pg)
    pg.wait_for_timeout(400)
    caso("Acesso total sem pessoa ligada: sem Minha rede", not pg.locator("[data-toque=minha]").is_visible())
    abrir_rede(pg, "visao=lista&pedidos=1")
    caso("Acesso total: a fila de pedidos abre com o pedido aberto", "pedido aberto" in pg.locator(".rede-topo h1").inner_text() and pg.locator(".fazer li").count() == 1)
    ctx.close()
    # Liderança
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Liderança")
    abrir_rede(pg)
    # no celular, a janela "Filtros" diz por que Minha rede não desliga; em 600 px ou mais, o botão continua na faixa
    d = abrir_filtros(pg)
    caso("Liderança, 390: a janela diz que Minha rede está sempre ligado, sem caixa para desligar", "Minha rede: sempre ligado" in d.inner_text() and d.locator("[name=minha]").count() == 0)
    pg.keyboard.press("Escape")
    pg.wait_for_function("!document.querySelector('dialog[open]')")
    pg.set_viewport_size({"width": 768, "height": 1024})
    minha = pg.locator("[data-toque=minha]")
    minha.wait_for()
    caso("Liderança: Minha rede ligado, com o motivo de não desligar", minha.get_attribute("aria-pressed") == "true" and "sempre ligado" in minha.inner_text())
    antes = pg.url
    minha.click(force=True)
    caso("Liderança: tocar em Minha rede não desliga", pg.url == antes and minha.get_attribute("aria-pressed") == "true")
    pg.set_viewport_size({"width": 390, "height": 844})
    caso("Liderança: sem Região, sem Pedidos, sem Mapa", pg.locator("[data-abre-escolha=regiao], [data-toque=pedidos], [data-visao=mapa]").count() == 0)
    caso("Liderança: a contagem diz de quem é", "da sua rede" in pg.locator(".rede-topo h1").inner_text())
    for alvo in ("rede?visao=mapa", "rede?visao=lista&pedidos=1"):
        pg.goto(apoio.BASE + "app/app.html#/" + alvo)
        pg.wait_for_selector("[data-estado=sem-permissao]")
        caso(f"Liderança em {alvo}: sem permissão", True)
        abrir_rede(pg)
    caso("390: sem rolagem lateral", sem_lateral(pg))
    pg.locator(".conteudo tbody input[type=checkbox]").first.check()
    caixas = [pg.locator(x).bounding_box() for x in (".app > .barra-acao", ".barra")]
    caso("390: a barra de seleção fica acima da barra do rodapé", caixas[0]["y"] + caixas[0]["height"] <= caixas[1]["y"], str(caixas))
    toque(pg, "chamar")
    caso("390: o filtro ligado aparece no começo dos filtros", pg.locator(".ligados [data-toque=chamar]").count() == 1)
    # ordem do dono (28/12/2026): tudo sempre visível. Nenhum filtro sai da tela, e nada rola de lado
    fora = pg.locator(".rede-filtros button:visible").evaluate_all("(l) => l.filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).map((e) => e.textContent)")
    caso("390: todos os filtros à vista, sem faixa que rola de lado", not fora and pg.evaluate("(() => { const f = document.querySelector('.rede-filtros .faixa'); return f.scrollWidth <= f.clientWidth; })()"), str(fora))
    # o cabeçalho que passa de 40% da altura rola com a lista, para sobrar tela. O topo e a barra ficam parados
    rolou = apoio.rolar_miolo(pg, 500)
    m = pg.evaluate("(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { topo: r('.topo').top, cab: r('.rede-topo').bottom, alto: r('.rede-topo').height, area: document.querySelector('#conteudo').offsetHeight, barra: innerHeight - r('.barra').bottom, rola: !!document.querySelector('.tudo-rola') }; })()")
    caso("390: com a lista rolada, o topo e a barra ficam parados e o cabeçalho alto dá lugar à lista", rolou > 100 and 0 <= m["topo"] <= 16 and 0 <= m["barra"] <= 16 and m["rola"] == (m["alto"] > m["area"] * 0.4), str(m))
    ctx.close()
    # Financeiro não abre a Rede; a organização vê números, nunca nomes
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Financeiro")
    ir(pg, "rede")
    caso("Financeiro: Rede sem permissão e fora da barra", pg.locator("[data-estado=sem-permissao]").count() == 1 and "Rede" not in destinos_a_vista(pg))
    d = abrir_busca(pg, "campinas"); pg.wait_for_timeout(500)
    caso("Financeiro: a busca não mostra cidade nem pessoa", d.locator(".busca-item").count() == 0)
    pg.keyboard.press("Escape")
    ir(pg, "planilhas")
    qual = pg.locator("[data-planilha]").evaluate_all("(l) => l.map((e) => e.dataset.planilha)")
    caso("Financeiro, sem a Lista: as planilhas de pessoas e lideranças continuam em Planilhas", {"pessoas", "liderancas"} <= set(qual), str(qual))
    caso("Financeiro: a planilha de pessoas sai sem nome nem celular", all(n["nome"] not in baixar_planilha(pg, "pessoas") for n in BASE_EX["pessoas"][:3]))
    ctx.close()
    for perfil in ("Partido", "Frente"):
        ctx, pg = nova_pagina(b, 1366, 900)
        entrar(pg, perfil)
        ir(pg, "rede")
        caso(f"{perfil}: não tem Rede", pg.locator("[data-estado=sem-permissao]").count() == 1)
        ctx.close()


def teste_rede_lideres(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    espiar(ctx)
    entrar(pg, "Acesso total")
    chamadas(pg)
    pg.locator(".topo-nav .item", has_text="Rede").click()
    esperar_tela(pg); esperar_rede(pg)
    pg.locator(".conteudo tbody tr").first.wait_for(); pg.wait_for_timeout(500)
    abrir = chamadas(pg)
    caso("Abrir Rede: 2 chamadas ao banco, mais os nomes dos números, 1 vez por uso", sorted(abrir) == ["metricas", "pessoas_listar", "rede_abrir"], str(abrir))
    toque(pg, "liderancas")
    lider = chamadas(pg)
    n = len(pessoas_do_exemplo(grupo="liderancas"))
    caso(f"Ligar Lideranças: 1 chamada para {n} lideranças, e 1 da base", sorted(lider) == ["liderancas_listar", "pessoas_listar"] or lider == ["liderancas_listar"], str(lider))
    num_col = lambda rot: [int(x.replace(".", "")) for x in pg.locator(f".conteudo tbody td[data-rotulo='{rot}'] button").all_inner_texts()]
    ids = pg.locator(".conteudo tbody tr").evaluate_all("(l) => l.map((e) => e.dataset.k)")
    novos_lider, redes_lider = num_col("Entraram em 14 dias"), num_col("Na rede")
    pares = list(zip(novos_lider, redes_lider))
    caso("Lideranças: as mais ativas primeiro (entradas em 14 dias)", novos_lider == sorted(novos_lider, reverse=True) and len(pares) == n and pg.locator("[data-ordem-lideres]").inner_text().startswith("Da mais ativa"), str(pares[:6]))
    certo = [(len(pessoas_do_exemplo(rede_de=i, grupo="novos_14d")), len(pessoas_do_exemplo(rede_de=i))) for i in ids]
    caso("Lideranças: os 2 números de cada linha iguais à base refeita", certo == pares, str(list(zip(certo, pares))[:4]))
    primeiro = pg.locator(".conteudo tbody tr").first
    nome_l = primeiro.locator(".linha-abrir").inner_text()
    certos = 0
    for rot, esperado in (("Na rede", redes_lider[0]), ("Entraram em 14 dias", novos_lider[0])):
        primeiro.locator(f"td[data-rotulo='{rot}'] button").click()
        certos += total_da_janela(pg)[0] == esperado
        fechar_janela(pg)
    caso("Lideranças: cada número abre a lista com o total igual (rede e entradas em 14 dias)", certos == 2)
    # marcar uma linha redesenha a tabela: os números ficam
    pg.locator(".conteudo tbody input[type=checkbox]").first.check()
    caso("Lideranças: marcar uma linha não perde os números nem pede de novo", num_col("Na rede") == redes_lider and chamadas(pg).count("rede_abrir") == 0)
    pg.get_by_role("button", name="Limpar seleção").click()
    primeiro.get_by_role("button", name="Ver a rede").click()
    pg.wait_for_selector(".no-aberto"); esperar_rede(pg)
    caso("Lideranças: 'Ver a rede' abre a sub-rede na árvore, com a mesma contagem", pg.locator(".caminho [aria-current]").inner_text() == nome_l and contagem(pg)[0] == redes_lider[0])
    pg.go_back()
    pg.wait_for_function("location.hash.includes('grupo=liderancas')"); esperar_rede(pg)
    caso("Voltar devolve o filtro Lideranças", pg.locator("[data-toque=liderancas]").get_attribute("aria-pressed") == "true")
    ctx.close()
    # os 4 estados da tela
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    for v, funcao in (("lista", "pessoas_listar"), ("rede", "rede_abrir"), ("mapa", "mapa_dados"), ("lista&grupo=liderancas", "liderancas_listar"), ("lista&pedidos=1", "titular_listar")):
        apoio.falhar(pg, **{funcao: "servidor"})
        pg.goto(apoio.BASE + "app/app.html?e=" + funcao + "#/rede?visao=" + v)
        pg.wait_for_selector(".visao-area [data-estado=erro]")
        caso(f"Rede, {v}: erro com 'Tentar de novo', e o cabeçalho continua", pg.locator(".rede-topo .visao").count() == 3)
        apoio.falhar(pg)
        pg.locator(".visao-area").get_by_role("button", name="Tentar de novo").click()
        pg.wait_for_function("!document.querySelector('.visao-area [data-estado=erro]')"); esperar_rede(pg)
        caso(f"Rede, {v}: 'Tentar de novo' carrega a visão e a contagem", pg.locator(".rede-topo [data-total]").count() == 1)
        apoio.falhar(pg, **{funcao: "segurar"})
        pg.reload()
        pg.wait_for_selector(".visao-area [data-estado=carregando]")
        caso(f"Rede, {v}: carregando", pg.locator(".rede-topo .visao").count() == 3)
        apoio.falhar(pg)
    ctx.close()


def teste_rede_janelas(b):
    """As janelas que a Rede abre: lista de um número, municípios, ficha, trocar quem indicou, região dentro de região."""
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    d = pg.locator("dialog.janela[open]")
    n_janela = lambda: int(d.locator("[data-total]").get_attribute("data-total"))
    # P06: municípios de um número
    pg.locator(".conteudo button.numero", has_text="Municípios com pessoas").click()
    d.locator("[data-total]").wait_for()
    d.get_by_label("Buscar pelo município").fill("campinas")
    pg.wait_for_function("document.querySelectorAll('dialog[open] tbody tr').length === 1")
    caso("Janela de municípios: a busca acha o município", "Campinas" in d.locator("tbody").inner_text())
    fechar_janela(pg)
    # P05: a lista de um número, com busca, filtros e as 4 ações
    abrir_rede(pg, "visao=rede&rede_de=c-renata-1")
    na_rede = pg.locator(".no-aberto dd").nth(1).get_by_role("button")
    na_rede.click()
    d.locator("tbody tr").first.wait_for()
    todas = n_janela()
    d.get_by_label("Celular", exact=True).select_option("pendente")
    pg.wait_for_function("document.querySelector('dialog[open] .chip')")
    pg.wait_for_function("(t) => +document.querySelector('dialog[open] [data-total]').dataset.total !== t", arg=todas)
    caso("Janela da lista: filtro Celular", n_janela() == len(pessoas_do_exemplo(rede_de="c-renata-1", celular="pendente")))
    d.locator(".chip button").click()
    pg.wait_for_function("(t) => +document.querySelector('dialog[open] [data-total]').dataset.total === t", arg=todas)
    d.get_by_label("Papel", exact=True).select_option("apoiador")
    pg.wait_for_function("document.querySelector('dialog[open] .chip')"); pg.wait_for_timeout(300)
    caso("Janela da lista: filtro Papel", n_janela() == len(pessoas_do_exemplo(rede_de="c-renata-1", papel="apoiador")))
    d.locator(".chip button").click()
    pg.wait_for_function("(t) => +document.querySelector('dialog[open] [data-total]').dataset.total === t", arg=todas)
    # alguém que autorizou mensagens: a ficha dela tem o botão do WhatsApp
    nome = d.locator("tbody tr", has_not=pg.locator(".sem-mensagem")).nth(1).locator(".linha-abrir").inner_text()
    d.get_by_label("Buscar por nome ou celular").fill(nome)
    pg.wait_for_function("document.querySelectorAll('dialog[open] tbody tr').length < 4 && document.querySelectorAll('dialog[open] tbody tr').length > 0")
    caso("Janela da lista: busca por nome", d.locator("tbody .linha-abrir").first.inner_text() == nome)
    k = d.locator("tbody tr").first.get_attribute("data-k")
    linha = d.locator(f"tr[data-k='{k}']")
    linha.locator("input").check()
    with pg.expect_download() as baixa:
        d.get_by_role("button", name="Baixar planilha").click()
    caso("Janela da lista: Baixar planilha das marcadas", len([x for x in baixado(baixa.value).split("\r\n") if x]) == 2)
    linha.locator("input").check()
    d.get_by_role("button", name="Registrar contato feito").click()
    d.get_by_label("Como foi o contato").select_option("visita"); d.get_by_label("Resultado").select_option("respondeu")
    d.get_by_role("button", name="Registrar contato", exact=True).click()
    caso("Janela da lista: Registrar contato", "Contato registrado para 1 pessoa" in pg.locator(".aviso").last.inner_text())
    linha.locator("input").check()
    d.get_by_role("button", name="Marcar celular confirmado").click()
    caso("Janela da lista: Marcar celular confirmado", "Celular confirmado para 1 pessoa" in pg.locator(".aviso").last.inner_text())
    linha.locator("input").check()
    d.get_by_role("button", name="Mudar papel").click()
    d.get_by_label("Papel novo").select_option("coordenacao")
    d.locator(".janela-pagina:not([hidden]) button[type=submit]").click()
    pg.wait_for_function("(k) => document.querySelector(`dialog[open] tr[data-k='${k}'] td[data-rotulo=Papel]`)?.textContent === 'Coordenação'", arg=k, timeout=15000)
    caso("Janela da lista: Mudar papel aparece na linha", True)
    # P07: ficha
    linha.locator(".linha-abrir").click()
    d.locator(".ficha-dados").wait_for()
    pg.wait_for_timeout(300)
    caso("Ficha: o contato em volume ficou registrado", "Visita: Respondeu" in d.inner_text())
    # a página do WhatsApp é simulada: nenhum teste chama a internet
    ctx.route("https://wa.me/**", lambda r: r.fulfill(status=200, body="WhatsApp simulado", content_type="text/plain"))
    with ctx.expect_page() as nova:
        d.get_by_role("link", name="Abrir no WhatsApp").click()
    nova.value.wait_for_load_state()
    caso("Ficha: o WhatsApp abre em outra aba e o app fica", pg.locator("dialog[open]").count() == 1 and nova.value.url.startswith("https://wa.me/") and "simulado" in nova.value.inner_text("body"))
    nova.value.close()
    d.locator(".trilha button").first.click()
    pg.wait_for_function("document.querySelector('dialog[open] .janela-pagina:not([hidden]) h2').textContent === 'Renata Lobo'")
    caso("Ficha: nome na trilha abre a ficha dele", True)
    d.get_by_role("button", name="Voltar à lista").click()
    fechar_janela(pg)
    # P11: trocar quem indicou
    alvo = next(p for p in pessoas_do_exemplo(rede_de="c-renata-1") if not pessoas_do_exemplo(rede_de=p["id"]) and p["id"] != k)
    abrir_rede(pg, "visao=lista&rede_de=c-renata-1")
    pg.locator(f"tr[data-k='{alvo['id']}'] .linha-abrir").click()
    d.get_by_role("button", name="Trocar quem indicou").click()
    d.get_by_label("Nome ou celular").press_sequentially("Otávio Lins")
    d.locator(".escolha-pessoa li", has_text="Otávio Lins").get_by_role("button", name="Escolher").click()
    pg.wait_for_function("[...document.querySelectorAll('dialog[open] .trilha button')].some((b) => b.textContent === 'Otávio Lins')", timeout=15000)
    caso("Trocar quem indicou: a trilha mostra quem indica agora", True)
    fechar_janela(pg)
    caso("Trocar quem indicou: a contagem e a lista da rede de antes acompanham", contagem(pg)[0] == len(pessoas_do_exemplo(rede_de="c-renata-1")) - 1 == pg.locator(".conteudo tbody tr").count(), str(contagem(pg)))
    # rede social em outra aba
    com_rede = next(p for p in BASE_EX["pessoas"] if p["campanha_id"] == "c-renata" and p["redes"])
    abrir_rede(pg, "visao=lista&busca=" + com_rede["celular"].replace("+", ""))
    pg.locator(f"tr[data-k='{com_rede['id']}'] .linha-abrir").click()
    d.locator(".ficha-bloco a").first.wait_for()
    with ctx.expect_page() as nova:
        d.locator(".ficha-bloco a").first.click()
    caso("Ficha: a rede social abre em outra aba", nova.value != pg)
    fechar_janela(pg)
    # M03: região dentro de outra
    trocar_visao(pg, "Lista"); limpar_filtros(pg); trocar_visao(pg, "Mapa")
    pg.locator("[data-acao=regioes]").click()
    d.locator("[data-acao=criar-regiao]").click()
    d.get_by_label("Nome da região").fill("Baixada"); d.get_by_label("Dentro de").select_option(label="Litoral")
    d.locator(".janela-pagina:not([hidden]) button[type=submit]").click()
    d.locator(".regiao", has_text="Baixada").wait_for()
    caso("Regiões: criar dentro de outra, e a de fora diz que conta só os municípios dela", "Dentro de Litoral" in d.locator(".regiao", has_text="Baixada").inner_text() and "sem contar as regiões de dentro" in d.locator(".regiao", has=pg.locator("b", has_text=re.compile("^Litoral$"))).inner_text())
    fechar_janela(pg)
    caso("Janelas da Rede sem erro de console", not [e for e in pg.erros if "ERR_FAILED" not in e], "; ".join(pg.erros))
    ctx.close()


def teste_rede_planilha(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    corpo = lambda csv: [l for l in csv.lstrip("\ufeff").split("\r\n") if l]

    def baixar():
        with pg.expect_download() as d:
            pg.locator("[data-baixar]").click()
        return d.value.suggested_filename, baixado(d.value)
    for nome, params, f in (("sem filtro", "", {}), ("Cidade", "&cidade=3509502", {"cidade": "3509502"}), ("Cidade e 7 dias", "&cidade=3509502&grupo=novos_7d", {"cidade": "3509502", "grupo": "novos_7d"}), ("Lideranças", "&grupo=liderancas", {"grupo": "liderancas"})):
        abrir_rede(pg, "visao=lista" + params)
        arquivo, csv = baixar()
        esperadas = pessoas_do_exemplo(**f)
        caso(f"Baixar planilha, {nome}: as mesmas pessoas da lista", csv.startswith("\ufeff") and len(corpo(csv)) - 1 == contagem(pg)[0] == len(esperadas) and all(f'="{p["celular"]}"' in csv for p in esperadas if p.get("celular")), f"{len(corpo(csv)) - 1}")
        if nome == "Lideranças":
            caso("Planilha de lideranças traz Pessoas na rede", corpo(csv)[0].endswith("Pessoas na rede") and arquivo.startswith("MultipliqueAi-liderancas-"), corpo(csv)[0])
        else:
            caso(f"Planilha, {nome}: nome do arquivo", arquivo.startswith("MultipliqueAi-pessoas-"), arquivo)
    abrir_rede(pg, "visao=mapa&cidade=3509502")
    caso("Baixar planilha no Mapa leva o filtro", len(corpo(baixar()[1])) - 1 == len(pessoas_do_exemplo(cidade="3509502")))
    # pessoas marcadas: a mesma planilha protegida
    abrir_rede(pg, "visao=lista")
    pg.locator(".conteudo tbody input[type=checkbox]").nth(0).check()
    pg.locator(".conteudo tbody input[type=checkbox]").nth(1).check()
    with pg.expect_download() as d:
        pg.locator(".barra-acao").get_by_role("button", name="Baixar planilha").click()
    csv = baixado(d.value)
    caso("Baixar as marcadas: 2 linhas, celular como texto, mesmas colunas", len(corpo(csv)) == 3 and ';="+55' in csv and "Situação do celular" in corpo(csv)[0], corpo(csv)[0])
    ctx.close()
    # nome que começa com = não vira fórmula, nos 2 caminhos
    base = json.loads(json.dumps(BASE_EX))
    alvo = max((p for p in base["pessoas"] if p["campanha_id"] == "c-renata"), key=lambda p: p["entrada_em"])
    alvo["nome"] = '=SOMA(1;1)'
    ctx, pg = nova_pagina(b, 1366, 900)
    ctx.route(apoio.BASE + "exemplo/base.json", lambda r: r.fulfill(status=200, body=json.dumps(base), content_type="application/json"))
    entrar(pg, "Acesso total")
    abrir_rede(pg)
    linha = pg.locator(f"tr[data-k='{alvo['id']}']")
    linha.wait_for()
    with pg.expect_download() as d:
        pg.locator("[data-baixar]").click()
    tudo = baixado(d.value)
    linha.locator("input").check()
    with pg.expect_download() as d:
        pg.locator(".barra-acao").get_by_role("button", name="Baixar planilha").click()
    marcada = baixado(d.value)
    caso("Fórmula no nome sai como texto na planilha da lista e na das marcadas", all("\"'=SOMA(1;1)\"" in x for x in (tudo, marcada)), marcada[:200])
    caso("Planilhas da Rede sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- G1: Hoje, a meta e a previsão ----------
def com_meta(ctx, meta):
    base = json.loads(json.dumps(BASE_EX))
    next(c for c in base["campanhas"] if c["id"] == "c-renata")["meta_pessoas"] = meta
    ctx.route(apoio.BASE + "exemplo/base.json", lambda r: r.fulfill(status=200, body=json.dumps(base), content_type="application/json"))


def teste_hoje_meta(b):
    # a rede do exemplo tem 160 pessoas, sem a candidatura
    esperados = {
        200: ("80,0%", ["Faltam 40 pessoas.", "Neste ritmo, a rede chega à meta em 3 dias, antes do prazo."]),
        161: ("99,3%", ["Falta 1 pessoa.", "em 1 dia, antes do prazo."]),
        160: ("100,0%", ["A rede chegou à meta."]),
        100: ("100,0%", ["A rede passou da meta em 60 pessoas."]),
        160000: ("0,1%", ["Faltam 159.840 pessoas."]),
    }
    for meta, (parte, frases) in esperados.items():
        ctx, pg = nova_pagina(b, 1366, 900)
        com_meta(ctx, meta)
        entrar(pg, "Acesso total")
        texto = pg.locator(".rede-texto").inner_text()
        caso(f"Hoje com meta {meta}: {parte} da meta", pg.locator(".anel-meio b").inner_text() == parte and all(f in texto for f in frases), f"{pg.locator('.anel-meio b').inner_text()} | {texto}")
        if meta <= 160:
            caso(f"Hoje com meta {meta}: sem previsão", "ritmo" not in texto and "prazo" not in texto)
        ctx.close()
    ctx, pg = nova_pagina(b, 1366, 900)
    com_meta(ctx, None)
    entrar(pg, "Acesso total")
    caso("Hoje sem meta: total e sem anel", pg.locator(".anel").count() == 0 and pg.locator(".numero.grande").get_attribute("data-valor") == "160" and pg.locator(".rede-texto").count() == 0)
    pg.get_by_role("button", name="Gravar a meta").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#mt-pessoas").wait_for()
    caso("Gravar a meta: já vem com a candidatura inteira", d.locator("#mt-alvo").input_value() == "campanha")
    d.locator("#mt-pessoas").fill("320")
    d.get_by_role("button", name="Gravar a meta").click()
    pg.wait_for_selector(".anel")
    caso("Gravar a meta: o anel aparece sem recarregar", pg.locator(".anel-meio b").inner_text() == "50,0%", pg.locator(".anel-meio b").inner_text())
    # todos os números que o banco manda, 1 vez cada
    chaves = [m["rotulo"] for m in BASE_EX["metricas"] if "acesso_total" in m["contextos"]]
    na_tela = pg.locator(".conteudo button.numero .nome").evaluate_all("(l) => l.map((e) => e.textContent)")
    caso("Hoje: todos os números de inicio(), 1 vez cada", sorted(na_tela) == sorted(chaves), str(na_tela))
    pg.get_by_role("link", name="Convidar pessoas").click()
    pg.wait_for_function("(document.querySelector('.tela h1')?.textContent || '').split(':')[0] === 'Convites'")
    ir(pg, "hoje")
    pg.get_by_role("link", name="Ver a rede").click()
    pg.wait_for_function("document.querySelector('.rede-topo')")
    caso("Hoje: Convidar pessoas leva a Convites e Ver a rede leva a Rede", True)
    caso("Hoje com meta sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Liderança")
    caso("Hoje da Liderança: a rede dela, sem meta e sem botão de gravar", pg.locator(".cartao-rede").count() == 1 and pg.locator(".anel").count() == 0 and pg.get_by_role("button", name="Gravar a meta").count() == 0)
    ctx.close()


# ---------- G1: efeitos ----------
RODANDO = "document.getAnimations().filter((a) => a.playState === 'running').length"


def teste_hoje_celular(b):
    # celular: a próxima ação e o anel cabem na primeira tela; os números secundários quebram linha, todos à vista
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Acesso total")
    pg.wait_for_timeout(300)
    m = pg.evaluate("""() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const f = document.querySelector('.faixa-numeros');
      return { anel: r('.anel').bottom, acao: r('.fazer li').bottom, barra: r('.barra').top, alto: f.offsetHeight, largo: f.scrollWidth, cabe: f.clientWidth, tela: document.documentElement.scrollWidth - innerWidth }; }""")
    caso("Hoje em 390 x 844: o anel e a próxima ação cabem acima da barra", m["anel"] < m["barra"] and m["acao"] <= m["barra"], str(m))
    # ordem do dono (28/12/2026): tudo sempre visível. O quadro não rola de lado
    caso("Hoje em 390: os números secundários cabem no quadro, sem rolar de lado", m["largo"] <= m["cabe"] and m["tela"] <= 0, str(m))
    ultimo = pg.locator(".faixa-numeros .numero").last
    ultimo.focus()
    pg.wait_for_timeout(400)
    caixa = ultimo.bounding_box()
    caso("Hoje em 390: o teclado chega ao último número do quadro e ele aparece", caixa["x"] >= 0 and caixa["x"] + caixa["width"] <= 390, str(caixa))
    cid = pg.locator(".faixa-numeros .numero", has_text=re.compile("Municípios com pessoas", re.I))
    caso("Hoje: Municípios com pessoas traz a unidade embaixo", cid.locator(".medida").inner_text() == "municípios")
    ctx.close()
    for largura, altura in ((768, 1024), (1366, 900), (1920, 1080), (2560, 1440)):
        for perfil in ("Acesso total", "Liderança", "Financeiro"):
            ctx, pg = nova_pagina(b, largura, altura)
            entrar(pg, perfil)
            m = pg.evaluate("""() => { const l = {}; document.querySelectorAll('.faixa-numeros > *').forEach((c) => { const b = c.getBoundingClientRect(); (l[Math.round(b.top)] ??= []).push(Math.round(b.right)); });
              const c = document.querySelector('.hoje-base .larga'), d = document.querySelector('.crescimento');
              return { fins: Object.values(l).map((x) => Math.max(...x)), sobra: Math.round(c.getBoundingClientRect().bottom - d.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(c).paddingBottom) + parseFloat(getComputedStyle(c).borderBottomWidth)) * c.currentCSSZoom), dias: document.querySelector('.crescimento .dias').offsetHeight }; }""")
            caso(f"Hoje em {largura}, {perfil}: a grade de números não deixa vaga", len(set(m["fins"])) == 1, str(m))
            caso(f"Hoje em {largura}, {perfil}: o gráfico ocupa a altura do cartão", abs(m["sobra"]) <= 2 and m["dias"] >= (110 if largura == 1366 else 190), str(m))
            ctx.close()


# ---------- páginas 404 e de erro ----------
def teste_paginas_de_erro(b):
    pasta = RAIZ.parent / "publicacao" / "paginas"
    cabecalhos = (RAIZ.parent / "publicacao" / "cabecalhos.mjs").read_text(encoding="utf-8")
    import subprocess
    csp = subprocess.run(["node", "--input-type=module", "-e", "import { CSP } from './publicacao/cabecalhos.mjs'; process.stdout.write(CSP)"], cwd=RAIZ.parent, capture_output=True, text=True, encoding="utf-8").stdout
    caso("CSP de verdade lida de cabecalhos.mjs", "default-src 'none'" in csp and "sha256" in cabecalhos)
    for arquivo, h1 in (("404.html", "Esta página não existe"), ("erro.html", "Não foi possível abrir esta página")):
        for guardado, esquema, tema in ((None, "dark", "claro"), ("claro", "dark", "claro"), ("escuro", "light", "escuro")):
            for largura in (280, 390, 1366) if guardado != "claro" else (390,):
                ctx = b.new_context(viewport={"width": largura, "height": 844}, color_scheme=esquema, reduced_motion="reduce")
                pedidos = []
                ctx.route("**/*", lambda r: (pedidos.append(r.request.url), r.abort())[1])
                ctx.route(apoio.BASE + "css/**", lambda r: r.fulfill(path=str(RAIZ / "css" / r.request.url.rsplit("/", 1)[1]), content_type="text/css"))
                ctx.route(apoio.BASE + "fontes/**", lambda r: r.fulfill(path=str(RAIZ / "fontes" / r.request.url.rsplit("/", 1)[1]), content_type="font/woff2"))
                ctx.route(apoio.BASE + "a/b/c", lambda r: r.fulfill(status=404, body=(pasta / arquivo).read_text(encoding="utf-8"), headers={"content-type": "text/html; charset=utf-8", "content-security-policy": csp}))
                if guardado:
                    ctx.add_init_script(f"localStorage.setItem('multiplica.tema', '{guardado}')")
                pg = ctx.new_page()
                erros = []
                pg.on("console", lambda m: m.type == "error" and "404" not in m.text and erros.append(m.text))
                pg.goto(apoio.BASE + "a/b/c")
                r = pg.evaluate("""() => { const c = document.querySelector('.estado'), s = getComputedStyle(c); return { tema: document.documentElement.dataset.tema, vidro: s.backgroundColor, raio: parseFloat(s.borderTopLeftRadius), luzes: document.querySelectorAll('.fundo-vivo i').length, lateral: document.documentElement.scrollWidth - innerWidth, alvo: document.querySelector('.bt').offsetHeight }; }""")
                de_fora = [u for u in pedidos if not u.startswith(apoio.BASE)]
                caso(f"{arquivo} em {largura}, tema guardado {guardado}: abre em {tema}, com vidro, sem erro e sem nada de fora", r["tema"] == tema and pg.locator("h1").inner_text() == h1 and "rgba" in r["vidro"] and r["raio"] >= 16 and r["luzes"] == 1 and r["lateral"] <= 0 and r["alvo"] >= 44 and not erros and not de_fora, f"{r} {erros} {de_fora}")
                ctx.close()


# parte do miolo que sobra para o conteúdo, linhas e nós inteiros à vista
ESPACO = """() => { const q = document.querySelector('#conteudo').getBoundingClientRect(), t = document.querySelector('.rede-topo').getBoundingClientRect();
  return { parte: (q.bottom - t.bottom) / q.height, inteiras: [...document.querySelectorAll('.conteudo tbody tr, .arvore .no')].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= t.bottom && r.bottom <= q.bottom + 0.5; }).length }; }"""


def teste_janela_de_filtros(b):
    """Celular: os filtros ficam na janela "Filtros", e a lista, a árvore e o mapa ocupam 55% ou mais do miolo. De 600 px em diante, na faixa"""
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Acesso total")
    for visao in ("lista", "rede", "mapa"):
        ir(pg, f"rede?visao={visao}")
        esperar_rede(pg)
        m = pg.evaluate(ESPACO)
        caso(f"390 x 844, {visao}: o conteúdo ocupa 55% ou mais do miolo", m["parte"] >= 0.55, str(m))
        caso(f"390 x 844, {visao}: 1 botão Filtros, sem filtro desligado à vista", pg.locator("[data-filtros]").inner_text() == "Filtros" and pg.locator(".faixa").is_hidden())
    ir(pg, "rede?visao=lista")
    d = abrir_filtros(pg)
    caso("Filtros: 1 janela só, com todos os filtros da Rede", pg.locator("dialog[open]").count() == 1 and d.locator("[data-lugar=municipio], [data-lugar=regiao], #mf-situacao, #mf-papel, #mf-rede, #mf-segmento, #mf-consentimento, [data-ver-pedidos]").count() == 8
         and d.locator("[name=grupo]").count() >= 4, d.inner_text()[:200])
    d.locator("[data-lugar=municipio]").click()
    caso("Filtros: escolher a cidade mostra 1 janela por vez", pg.locator("dialog[open]").evaluate_all("(l) => l.filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })).length") == 1)
    pg.keyboard.press("Escape")
    pg.wait_for_function("document.querySelectorAll('dialog[open]').length === 1")
    pg.keyboard.press("Escape")
    pg.wait_for_function("!document.querySelector('dialog[open]')")
    caso("Filtros: Esc fecha, e o foco volta ao botão", pg.evaluate("document.activeElement.matches('[data-filtros]')"))
    abrir_filtros(pg).get_by_role("button", name="Fechar").click()
    pg.wait_for_function("!document.querySelector('dialog[open]')")
    caso("Filtros: Fechar devolve o foco ao botão", pg.evaluate("document.activeElement.matches('[data-filtros]')"))
    abrir_filtros(pg)
    pg.mouse.click(3, 3)
    pg.wait_for_function("!document.querySelector('dialog[open]')")
    caso("Filtros: clicar fora fecha", True)
    d = abrir_filtros(pg)
    d.locator("#mf-situacao").select_option("pendente")
    d.locator("#mf-papel").select_option("apoiador")
    aplicar_filtros(pg, d)
    n, base = contagem(pg)
    caso("2 filtros: o botão diz quantos, 1 linha de etiquetas e a contagem ficam à vista", pg.locator("[data-filtros]").text_content() == "Filtros (2)" and n == len(pessoas_do_exemplo(celular="pendente", papel="apoiador")) and base > n
         and ligados_ok(pg.evaluate(LIGADOS), 390, 2), str((n, base, pg.evaluate(LIGADOS))))
    pg.locator(".ligados [data-tirar]:visible, .ligados [data-toque]:visible").first.click()
    esperar_rede(pg)
    caso("O x da etiqueta tira só aquele filtro", pg.locator("[data-filtros]").inner_text() == "Filtros (1)")
    limpar_filtros(pg)
    esperar_rede(pg)
    caso("Limpar filtros: sem etiqueta e sem número no botão, com o foco nele", pg.locator("[data-filtros]").inner_text() == "Filtros" and pg.evaluate("document.activeElement.matches('[data-filtros]')"))
    for rota in ("convites", "aliados"):
        ir(pg, rota)
        d = abrir_filtros(pg)
        caso(f"{rota}: a mesma janela, com 2 campos", d.locator("select").count() == 2, d.inner_text()[:120])
        d.get_by_role("button", name="Fechar").click()
        pg.wait_for_function("!document.querySelector('dialog[open]')")
        m = pg.evaluate(ESPACO)
        caso(f"390 x 844, {rota}: o conteúdo ocupa 55% ou mais do miolo", m["parte"] >= 0.55, str(m))
    pg.set_viewport_size({"width": 280, "height": 480})
    ir(pg, "rede?visao=lista")
    esperar_rede(pg)
    m = pg.evaluate(ESPACO)
    caso("280 x 480: 2 pessoas inteiras ou mais à vista", m["inteiras"] >= 2, str(m))
    caso("280 x 480: sem rolagem lateral", sem_lateral(pg))
    pg.set_viewport_size({"width": 600, "height": 900})
    ir(pg, "rede?visao=lista")
    esperar_rede(pg)
    caso("600 px: os filtros na faixa, sem o botão Filtros", pg.locator("[data-toque=confirmar]").is_visible() and pg.locator("[data-filtros]").is_hidden())
    caso("Janela de filtros: sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_tela_larga(b):
    """1366 px ou mais: o conteúdo curto cresce por igual e ocupa a altura; volta ao tamanho normal na tela menor"""
    ctx, pg = nova_pagina(b, 1920, 1080)
    entrar(pg, "Acesso total")
    ir(pg, "gestao")
    pg.wait_for_function("!document.querySelector('.resumo[aria-busy]') && +document.querySelector('.conteudo').style.getPropertyValue('--z') > 1")
    pintar(pg)  # os números chegam, e encher.js refaz a conta no quadro seguinte
    m = pg.evaluate("(() => { const c = document.querySelector('.conteudo'), g = document.querySelector('.gestao'), q = c.getBoundingClientRect(); return { z: g.currentCSSZoom, sobra: (q.bottom - g.getBoundingClientRect().bottom) / q.height, rola: c.scrollHeight > c.clientHeight + 1 }; })()")
    caso("1920: Gestão cresce até 1,6 vez, ocupa a altura e não rola", 1 < m["z"] <= 1.61 and m["sobra"] < 0.05 and not m["rola"], str(m))
    ir(pg, "rede?visao=lista")
    esperar_rede(pg)
    pg.wait_for_function("+document.querySelector('.conteudo').style.getPropertyValue('--z') === 1")
    caso("1920: a lista que já enche a tela fica no tamanho normal", pg.evaluate("document.querySelector('.conteudo table').currentCSSZoom") == 1)
    for largura, altura in ((1366, 768), (1600, 900), (1864, 1000)):
        pg.set_viewport_size({"width": largura, "height": altura})
        ir(pg, "gestao")
        pg.wait_for_function("!document.querySelector('.resumo[aria-busy]')")
        pg.wait_for_timeout(300)
        m = pg.evaluate("(() => { const c = document.querySelector('.conteudo'), g = document.querySelector('.gestao'), q = c.getBoundingClientRect(); return { sobra: (q.bottom - g.getBoundingClientRect().bottom) / q.height, rola: c.scrollHeight > c.clientHeight + 1 }; })()")
        caso(f"{largura} x {altura}: Gestão ocupa a altura e não rola", m["sobra"] < 0.08 and not m["rola"], str(m))
    pg.set_viewport_size({"width": 1365, "height": 768})
    ir(pg, "gestao")
    pg.wait_for_function("!document.querySelector('.conteudo').style.getPropertyValue('--z')")
    caso("1365: sem aumento", pg.evaluate("document.querySelector('.gestao').currentCSSZoom") == 1)
    caso("Tela larga: sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# a lista de verdade, sem os totais e os pedidos que ficam em volta dela
LISTA = """() => { const q = document.querySelector('#conteudo').getBoundingClientRect(), l = document.querySelector('.rede-miolo .lista').getBoundingClientRect();
  return { parte: (Math.min(q.bottom, l.bottom) - Math.max(q.top, l.top)) / q.height, inteiras: [...document.querySelectorAll('.rede-miolo tbody tr')].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= q.top && r.bottom <= q.bottom + 0.5; }).length }; }"""


def teste_gastos_equipe_celular(b):
    """Gastos e Equipe no celular: 1 botão Filtros, a visão dentro dele e a lista com 55% ou mais do miolo"""
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Acesso total")
    for rota in ("gastos", "equipe"):
        ir(pg, rota)
        esperar_rede(pg)
        m = pg.evaluate(LISTA)
        caso(f"390 x 844, {rota}: a lista ocupa 55% ou mais do miolo", m["parte"] >= 0.55, str(m))
        caso(f"390 x 844, {rota}: 1 botão Filtros, sem filtro nem visão no cabeçalho", pg.locator("[data-filtros]").inner_text() == "Filtros" and not pg.locator(".rede-topo .faixa, .rede-topo .visoes").evaluate_all("(l) => l.some((e) => e.checkVisibility())"))
    pg.locator("[data-ver-pedidos-acesso]").click()
    caso("Equipe, 390: Ver abre o pedido no lugar, com Aprovar e Recusar", pg.locator("[data-pedido]").get_by_role("button").count() == 2 and pg.locator("[data-pedido]").is_visible() and pg.locator("[data-ver-pedidos-acesso]").get_attribute("aria-expanded") == "true")
    ir(pg, "gastos")
    d = abrir_filtros(pg)
    d.locator("#mf-situacao").select_option("a_aprovar")
    d.locator("#mf-visao").select_option("pessoa")
    caso("Gastos, 390: Por pessoa para os filtros que não valem nela", d.locator("#mf-situacao").is_disabled() and d.locator("#mf-tipo").is_disabled())
    aplicar_filtros(pg, d)
    caso("Gastos, 390: Por pessoa vira etiqueta, conta no botão e fica no endereço", pg.locator(".ligados [data-visao]").is_visible() and pg.locator("[data-filtros]").inner_text() == "Filtros (1)" and pg.url.endswith("por=pessoa"), pg.url)
    pg.locator(".ligados [data-visao]").click()
    esperar_rede(pg)
    caso("Gastos, 390: o x da etiqueta volta para Cada gasto", "?" not in pg.url.split("#")[1] and pg.locator("[data-filtros]").inner_text() == "Filtros")
    pg.set_viewport_size({"width": 600, "height": 900})
    ir(pg, "equipe")
    ir(pg, "gastos")
    caso("600 px: filtros e visões no cabeçalho, sem o botão Filtros", pg.locator("[data-ver=pessoa]").is_visible() and pg.locator("[data-toque=a_aprovar]").is_visible() and pg.locator("[data-filtros]").is_hidden() and pg.locator("[data-visao]").count() == pg.locator("[data-visao]:not(:visible)").count())
    pg.set_viewport_size({"width": 280, "height": 480})
    for rota in ("equipe", "gastos"):
        ir(pg, rota)
        esperar_rede(pg)
        m = pg.evaluate(LISTA)
        caso(f"280 x 480, {rota}: 2 linhas inteiras ou mais, sem rolar de lado", m["inteiras"] >= 2 and sem_lateral(pg), str(m))
    caso("Gastos e Equipe no celular: sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def cabe_inteiro(pg):
    """todo campo e botão da etapa à vista, sem rolar, com letra de 11 px ou mais e toque de 44 px. Os perfis de teste só existem no exemplo"""
    return pg.evaluate("""() => { const m = document.querySelector('body > main'), v = (e) => e.checkVisibility() && getComputedStyle(e).clipPath === 'none' && !e.closest('.so-leitor, .perfis-teste'), b = (e) => e.getBoundingClientRect();
      const c = [...m.querySelectorAll('button, input, select, a[href], label.caixa')].filter(v), t = [...m.querySelectorAll('*')].filter((e) => v(e) && !e.closest('svg') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
      return { fora: c.filter((e) => b(e).top < 0 || b(e).bottom > innerHeight + 0.5).map((e) => e.textContent || e.id), rola: Math.max(0, m.scrollHeight - m.clientHeight), letra: Math.min(...t.map((e) => parseFloat(getComputedStyle(e).fontSize))), pequenos: c.filter((e) => !e.matches('[type=checkbox], [type=radio]') && (b(e).height < 43.5 || b(e).width < 43.5)).map((e) => e.textContent) }; }""")


def teste_entrada_baixa(b):
    """280 x 480 e 844 x 390: cada etapa de Entrar, das senhas e do convite cabe sem rolar"""
    for largura, altura in ((280, 480), (844, 390)):
        ctx, pg = nova_pagina(b, largura, altura)

        def cabe(etapa):
            pg.wait_for_timeout(150)
            m = cabe_inteiro(pg)
            caso(f"{largura} x {altura}, {etapa}: campos e botões à vista, sem rolar", not m["fora"] and m["rola"] <= 1 and m["letra"] >= 11 and not m["pequenos"] and sem_lateral(pg), str(m))
        pg.goto(apoio.BASE + "app/entrar.html?sessao=terminou")
        pg.locator("#entrar-ok").wait_for()
        pg.add_style_tag(content=".perfis-teste { display: none !important }")  # como no ar
        cabe("Entrar, com o aviso de sessão")
        pg.get_by_role("button", name="Esqueci a senha").click()
        pg.locator("[data-senha-codigo]").wait_for()
        cabe("Esqueci a senha, e-mail")
        pg.get_by_label("E-mail").fill("lideranca@exemplo.com.br")
        pg.get_by_role("button", name="Enviar código").click()
        pg.get_by_label("Código de 6 números").wait_for()
        cabe("Esqueci a senha, código")
        pg.get_by_label("Código de 6 números").fill("123456")
        pg.locator("#senha-nova").fill("senha-nova-77")
        pg.locator("[type=submit]").click()
        pg.wait_for_function("document.querySelector('.form-entrar [role=alert]').textContent")
        cabe("Esqueci a senha, código errado")
        pg.goto(apoio.BASE + "app/entrar.html")
        pg.get_by_label("E-mail").fill("novo@exemplo.com.br")
        pg.locator("#senha").fill("exemplo-2026")
        pg.locator("#entrar-ok").click()
        pg.wait_for_selector("h1:text('Crie a sua senha')")
        cabe("criar a senha")
        pg.goto(apoio.BASE + "app/entrar.html?trocar=1")
        pg.locator("#senha-atual").wait_for()
        cabe("trocar a senha")
        for slug in ("paula-souza", "equipe-renata"):
            pg.goto(apoio.BASE + slug)
            pg.locator("[data-continuar]").wait_for()
            passo = 1
            cabe(f"{slug}, passo 1")
            while pg.locator("[data-continuar]").is_visible():
                pg.locator("[data-continuar]").click()
                if passo == 2:
                    caso(f"{largura} x {altura}, {slug}: Continuar com o nome vazio fica no passo e foca o nome", "Passo 2 de" in pg.locator(".passos-topo").inner_text() and pg.evaluate("document.activeElement.closest('.campo')?.querySelector('label')?.textContent") == "Nome completo")
                    pg.get_by_label("Nome completo").fill("Maria da Silva")
                    pg.get_by_label("Celular com WhatsApp").press_sequentially("19991234567" if slug == "paula-souza" else "19987654321")
                    pg.locator("[data-continuar]").click()
                if passo == 3:
                    if slug == "equipe-renata":
                        pg.get_by_label("E-mail").fill("maria.passos@exemplo.com.br")
                    escolher_cidade(pg)
                    pg.locator("[data-continuar]").click()
                passo += 1
                cabe(f"{slug}, passo {passo}")
            aceitar(pg)
            pg.locator("form button[type=submit]").click()
            pg.locator(".link-proprio .qr svg, [data-espera]").first.wait_for()
            cabe(f"{slug}, depois do envio")
        pg.goto(apoio.BASE + "paula-souza?meus-dados=1")
        pg.wait_for_selector("h1:text('Meus dados')")
        cabe("Meus dados")
        caso(f"{largura} x {altura}: entrada e convite sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()
    # girar o aparelho antes de preencher refaz o arranjo; depois de preencher, o que a pessoa digitou fica
    ctx, pg = nova_pagina(b, 844, 390)
    pg.goto(apoio.BASE + "paula-souza")
    pg.locator("[data-continuar]").wait_for()
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.wait_for_function("!document.querySelector('[data-continuar]')")
    pg.get_by_label("Nome completo").fill("Maria da Silva")
    pg.set_viewport_size({"width": 844, "height": 390})
    pg.wait_for_timeout(300)
    caso("Convite: girar vazio refaz o arranjo; com o nome digitado, nada se perde", pg.get_by_label("Nome completo").input_value() == "Maria da Silva" and pg.locator("[data-continuar]").count() == 0)
    ctx.close()


# nenhuma peça cobre outra. Peça: tudo o que tem desenho próprio (cartão, botão, campo, imagem e a caixa de cada linha de
# texto). O cartão entra na conta: em 346 x 462 px, o botão do tema ficava embaixo dele, e a medida só de texto não acusava
INTERSECAO = r"""() => {
  const raiz = [...document.querySelectorAll('dialog[open]')].at(-1) || document.querySelector('body > main'), pecas = [];
  const cor = (c) => c !== 'transparent' && !/^rgba\(.*, 0\)$/.test(c);
  for (const el of raiz.querySelectorAll('*')) {
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || el.closest('.so-leitor, .reflexo') || (el.closest('svg') && el.tagName !== 'svg')) continue;
    let some = false;
    for (let e = el; e && e !== raiz; e = e.parentElement) if (getComputedStyle(e).clipPath !== 'none') some = true;
    if (some) continue;
    const s = getComputedStyle(el), textos = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    const desenho = cor(s.backgroundColor) || s.backgroundImage !== 'none' || (s.borderTopStyle !== 'none' && parseFloat(s.borderTopWidth) > 0) || /^(svg|img|input|select|textarea|button)$/i.test(el.tagName);
    // a caixa da letra passa da linha quando a linha é apertada: vale o que está dentro do bloco do texto
    const q = el.getBoundingClientRect(), bloco = s.display !== 'inline';
    const caixas = desenho ? [q] : textos.flatMap((n) => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()].map((c) => (bloco ? new DOMRect(c.x, Math.max(c.top, q.top), c.width, Math.min(c.bottom, q.bottom) - Math.max(c.top, q.top)) : c)); });
    for (const r of caixas) if (r.width > 1 && r.height > 1) pecas.push({ el, r });
  }
  const nome = (e) => `${e.tagName.toLowerCase()}.${e.getAttribute('class') || ''} "${(e.textContent || '').trim().slice(0, 18)}"`, pares = [];
  for (let i = 0; i < pecas.length; i++) for (let j = i + 1; j < pecas.length; j++) {
    const { el: a, r } = pecas[i], { el: b, r: q } = pecas[j];
    if (a.contains(b) || b.contains(a)) continue;
    const l = Math.min(r.right, q.right) - Math.max(r.left, q.left), h = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
    if (l > 1 && h > 1) pares.push(`${nome(a)} x ${nome(b)}: ${Math.round(l)} x ${Math.round(h)} px`);
  }
  return { n: pecas.length, pares };
}"""
ENTRADA_ALTURAS = (400, 462, 480, 560, 640, 844)
ENTRADA_LARGURAS = range(280, 431, 10)


def sem_cobrir(pg, etapa, tema, alturas=ENTRADA_ALTURAS):
    """a etapa aberta, em cada largura e altura, sem recarregar: 1 caso por altura, com a largura de cada par que aparecer"""
    volta = pg.viewport_size
    for altura in (*alturas, "largas"):
        tamanhos = ((844, 390), (1066, 450)) if altura == "largas" else [(w, altura) for w in ENTRADA_LARGURAS]
        achados, menos = [], 999
        for w, h in tamanhos:
            if altura == "largas" and alturas[0] > 560:  # a etapa de tela alta não existe na baixa
                continue
            pg.set_viewport_size({"width": w, "height": h})
            pg.evaluate("() => new Promise((r) => requestAnimationFrame(r))")
            m = pg.evaluate(INTERSECAO)
            menos = min(menos, m["n"])
            achados += [f"{w} x {h}: {x}" for x in m["pares"]]
        if menos < 999:
            caso(f"{etapa}, {tema}, {'844 x 390 e 1066 x 450' if altura == 'largas' else f'280 a 430 x {altura}'}: nada cobre nada", not achados and menos > 3, f"{len(achados)} pares, {menos} peças ou mais. {'; '.join(achados[:3])}")
    pg.set_viewport_size(volta)
    pg.wait_for_timeout(60)


def nada_cobre_na_entrada(b, tema):
    ctx, pg = nova_pagina(b, 346, 462, tema=tema)
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.locator("#entrar-ok").wait_for()
    sem_cobrir(pg, "Entrar, com os perfis de teste", tema)
    pg.goto(apoio.BASE + "app/entrar.html?sessao=terminou")
    pg.locator("#entrar-ok").wait_for()
    pg.add_style_tag(content=".perfis-teste { display: none !important }")  # como no ar
    sem_cobrir(pg, "Entrar, com o aviso de sessão", tema)
    pg.get_by_label("E-mail").fill("total@exemplo.com.br")
    pg.locator("#senha").fill("errada")
    pg.locator("#entrar-ok").click()
    pg.wait_for_function("document.querySelector('.form-entrar [role=alert]').textContent")
    sem_cobrir(pg, "Entrar, com erro", tema)
    pg.get_by_role("button", name="Esqueci a senha").click()
    pg.locator("[data-senha-codigo]").wait_for()
    sem_cobrir(pg, "Esqueci a senha, e-mail", tema)
    pg.get_by_role("button", name="Enviar código").click()
    pg.get_by_label("Código de 6 números").wait_for()
    sem_cobrir(pg, "Esqueci a senha, código", tema)
    pg.get_by_label("Código de 6 números").fill("123456")
    pg.locator("#senha-nova").fill("senha-nova-77")
    pg.locator("[type=submit]").click()
    pg.wait_for_function("document.querySelector('.form-entrar [role=alert]').textContent")
    sem_cobrir(pg, "Esqueci a senha, código errado", tema)
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.get_by_label("E-mail").fill("novo@exemplo.com.br")
    pg.locator("#senha").fill("exemplo-2026")
    pg.locator("#entrar-ok").click()
    pg.wait_for_selector("h1:text('Crie a sua senha')")
    sem_cobrir(pg, "criar a senha", tema)
    pg.goto(apoio.BASE + "app/entrar.html?trocar=1")
    pg.locator("#senha-atual").wait_for()
    sem_cobrir(pg, "trocar a senha", tema)
    pg.locator("#senha-atual").fill("exemplo-2026")
    pg.locator("#senha-nova").fill("curta1")
    pg.locator("[type=submit]").click()
    sem_cobrir(pg, "trocar a senha, com erro", tema)
    caso(f"Nada cobre nada na entrada, {tema}: sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def nada_cobre_no_convite(b, slug, tema):
    baixas, altas = tuple(h for h in ENTRADA_ALTURAS if h <= 560), tuple(h for h in ENTRADA_ALTURAS if h > 560)
    if slug:
        ctx, pg = nova_pagina(b, 346, 462, tema=tema)
        pg.goto(apoio.BASE + slug)
        pg.locator("[data-continuar]").wait_for()
        passo = 1
        sem_cobrir(pg, f"{slug}, passo 1", tema, baixas)
        while pg.locator("[data-continuar]").is_visible():
            pg.locator("[data-continuar]").click()
            if passo in (2, 3):
                sem_cobrir(pg, f"{slug}, passo {passo} com erro", tema, baixas)
            if passo == 2:
                pg.get_by_label("Nome completo").fill("Maria da Silva")
                pg.get_by_label("Celular com WhatsApp").press_sequentially("19991234567" if slug == "paula-souza" else "19987654321")
                pg.locator("[data-continuar]").click()
            if passo == 3:
                if slug == "equipe-renata":
                    pg.get_by_label("E-mail").fill("maria.passos@exemplo.com.br")
                escolher_cidade(pg)
                pg.locator("[data-continuar]").click()
            passo += 1
            sem_cobrir(pg, f"{slug}, passo {passo}", tema, baixas)
        pg.locator("form button[type=submit]").click()
        sem_cobrir(pg, f"{slug}, autorizações com erro", tema, baixas)
        aceitar(pg)
        pg.locator("form button[type=submit]").click()
        pg.locator(".link-proprio .qr svg, [data-espera]").first.wait_for()
        pg.wait_for_timeout(300)
        sem_cobrir(pg, f"{slug}, depois do envio", tema)
        caso(f"Nada cobre nada no convite {slug}, {tema}: sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()
        # tela em que o cadastro cabe inteiro (o de equipe pede 1.000 px de altura), com "Mais sobre você" aberto e com erro
        ctx, pg = nova_pagina(b, 390, 844 if slug == "paula-souza" else 1000, tema=tema)
        pg.goto(apoio.BASE + slug)
        pg.wait_for_selector("form.form-convite")
        pg.locator("details.completar summary").click()
        sem_cobrir(pg, f"{slug}, cadastro inteiro", tema, altas)
        pg.locator("form button[type=submit]").click()
        sem_cobrir(pg, f"{slug}, cadastro inteiro com erro", tema, altas)
        ctx.close()
        return
    ctx, pg = nova_pagina(b, 346, 462, tema=tema)
    pg.goto(apoio.BASE + "paula-souza?meus-dados=1")
    pg.wait_for_selector("h1:text('Meus dados')")
    sem_cobrir(pg, "Meus dados", tema)
    pg.goto(apoio.BASE + "nao-existe-este")
    pg.wait_for_selector("[data-estado=vazio]")
    sem_cobrir(pg, "convite que não existe", tema)
    ctx.close()


def teste_nada_cobre_entrada_claro(b):
    nada_cobre_na_entrada(b, "claro")


def teste_nada_cobre_entrada_escuro(b):
    nada_cobre_na_entrada(b, "escuro")


def teste_nada_cobre_convite_claro(b):
    nada_cobre_no_convite(b, "paula-souza", "claro")


def teste_nada_cobre_convite_escuro(b):
    nada_cobre_no_convite(b, "paula-souza", "escuro")


def teste_nada_cobre_equipe_claro(b):
    nada_cobre_no_convite(b, "equipe-renata", "claro")


def teste_nada_cobre_equipe_escuro(b):
    nada_cobre_no_convite(b, "equipe-renata", "escuro")


def teste_nada_cobre_meus_dados(b):
    for tema in ("claro", "escuro"):
        nada_cobre_no_convite(b, None, tema)


def teste_tabela_de_datas(b):
    """a data e a hora ficam em 1 linha, e a caixa de marcar todas fica na linha dos nomes das colunas"""
    ctx, pg = nova_pagina(b, 1066, 800)
    entrar(pg, "Acesso total")
    for rota in ("rede?visao=lista", "historico"):
        ir(pg, rota)
        esperar_rede(pg)
        for largura in (600, 700, 768, 820, 900, 1000, 1066, 1150, 1240, 1366, 1600, 1920, 2560, 5120):
            pg.set_viewport_size({"width": largura, "height": 900})
            pg.wait_for_timeout(120)
            m = pg.evaluate("""() => { const l = [...document.querySelectorAll('.conteudo td.data')], linhas = (e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; };
              const meio = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }, texto = (e) => { const r = document.createRange(); r.selectNodeContents(e); return meio(r); };
              const caixa = document.querySelector('.conteudo [data-todas]'), mesa = getComputedStyle(document.querySelector('.conteudo .tabela')).display === 'table';
              return { n: l.length, quebradas: l.filter((e) => linhas(e) > 1).length, desvio: caixa && mesa ? Math.max(...[...document.querySelectorAll('.conteudo th:not(.sel)')].map((t) => Math.abs(texto(t) - meio(caixa)))) : 0, lado: document.querySelector('.rede-miolo').scrollWidth - document.querySelector('.rede-miolo').clientWidth, tabela: (() => { const t = document.querySelector('.conteudo .tabela').getBoundingClientRect(), p = document.querySelector('.conteudo .lista').getBoundingClientRect(); return t.right - p.right; })() }; }""")
            caso(f"{largura} px, {rota}: data em 1 linha, caixa na linha dos nomes e tabela dentro do quadro", m["n"] > 0 and not m["quebradas"] and m["desvio"] <= 2 and m["lado"] <= 0 and m["tabela"] <= 0, str(m))
    ctx.close()


def teste_hoje_inteira(b):
    """de 1366 x 768 a 5120 x 2160: a Hoje inteira no miolo, sem rolar, sem letra menor que 12 px e sem cartão cortado"""
    for perfil in ("Acesso total", "Liderança", "Financeiro", "Partido", "Frente"):
        ctx, pg = nova_pagina(b, 1920, 1080)
        entrar(pg, perfil)
        if perfil in ("Partido", "Frente"):  # a candidatura aberta pela organização, com a faixa "Você está em"
            pg.get_by_role("button", name=re.compile("^Abrir candidatura")).first.click()
            pg.wait_for_selector(".faixa-via")
            esperar_tela(pg)
        for largura, altura in ((1366, 768), (1600, 900), (1864, 1000), (1920, 1080), (2560, 1440), (3840, 2160), (5120, 2160)):
            pg.set_viewport_size({"width": largura, "height": altura})
            pg.wait_for_timeout(500)
            pintar(pg)
            m = pg.evaluate("""() => { const c = document.querySelector('.conteudo'), t = [...c.querySelectorAll('*')].filter((e) => e.checkVisibility() && !e.closest('svg, .so-leitor') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
              return { rola: c.scrollHeight - c.clientHeight, letra: Math.min(...t.map((e) => parseFloat(getComputedStyle(e).fontSize))), cortado: [...c.querySelectorAll('.cartao:not(.grande)')].filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.className) }; }""")
            caso(f"Hoje em {largura} x {altura}, {perfil}: cabe inteira", m["rola"] <= 1 and m["letra"] >= 12 and not m["cortado"], str(m))
            if perfil in ("Partido", "Frente"):
                m = pg.evaluate("""() => { const b = (e) => e.getBoundingClientRect(), v = document.querySelector('.faixa-via'), t = document.querySelector('.topo'), pecas = [...t.children].filter((e) => e.checkVisibility()).map(b);
                  return { dentro: t.contains(v), cobre: pecas.some((r, i) => i && r.left < pecas[i - 1].right - 0.5), altura: t.offsetHeight, fora: b(v.querySelector('p')).height > b(t).height, volta: v.querySelector('button').offsetHeight }; }""")
                caso(f"Topo em {largura} x {altura}, {perfil}: a faixa não cobre nada, e de 1366 a 1919 px fica dentro dele", m["dentro"] == (largura < 1920) and not m["cobre"] and not m["fora"] and (largura >= 1920 or m["altura"] <= 72) and m["volta"] >= 44, str(m))
        ctx.close()


# as linhas de controles do cabeçalho, sem contar a do nome da tela
LINHAS_TOPO = """() => { const t = document.querySelector('.rede-topo'), b = (e) => e.getBoundingClientRect(), tops = [], c = b(document.querySelector('#conteudo'));
  for (const e of t.querySelectorAll('.rede-busca, .rede-topo button')) { if (!e.checkVisibility() || e.closest('.rede-fim')) continue; const m = b(e).top + b(e).height / 2; if (!tops.some((x) => Math.abs(x - m) < 16)) tops.push(m); }
  return { linhas: tops.length, inteiras: [...document.querySelectorAll('.rede-miolo tbody tr')].filter((e) => b(e).top >= c.top && b(e).bottom <= c.bottom + 0.5).length }; }"""


def teste_filtros_em_toda_tela(b):
    """abaixo de 600 px, toda tela com filtro usa o botão Filtros, com 2 linhas de controles ou menos abaixo do nome"""
    telas = {"Acesso total": ("convites", "equipe", "perfis", "metas", "simular", "aliados", "gastos", "gastos?por=pessoa", "historico"),
             "Partido": ("convites", "acessos", "perfis", "historico"), "Plataforma": ("organizacoes", "plataforma_acessos", "plataforma_historico")}
    for largura, altura in ((390, 844), (280, 480)):
        for perfil, rotas in telas.items():
            ctx, pg = nova_pagina(b, largura, altura)
            entrar(pg, perfil, int(perfil == "Plataforma"))
            for rota in rotas:
                ir(pg, rota)
                esperar_rede(pg)
                m = pg.evaluate(LINHAS_TOPO)
                caso(f"{largura} x {altura}, {perfil}, {rota}: botão Filtros e 2 linhas de controles ou menos", m["linhas"] <= 2 and pg.locator("[data-filtros]").is_visible() and pg.locator(".faixa").is_hidden() and sem_lateral(pg), str(m))
                if "por=" in rota:
                    caso(f"{largura} x {altura}, Gastos por pessoa: 2 pessoas inteiras à vista", m["inteiras"] >= 2, str(m))
                elif perfil != "Plataforma" or rota == "organizacoes":
                    d = abrir_filtros(pg)
                    caso(f"{largura} x {altura}, {perfil}, {rota}: a janela tem os filtros da tela, com nome", d.locator("select").count() >= 1 and "undefined" not in d.inner_text(), d.inner_text()[:200])
                    pg.keyboard.press("Escape")
            caso(f"{largura} x {altura}, {perfil}, filtros: sem erro de console", not pg.erros, "; ".join(pg.erros))
            ctx.close()


# 3 filtros ligados, ou todos os que a tela tem. Rede: região, celular e autorização
TRES = {"Acesso total": [*[(f"rede?visao={v}&regiao=r-campinas&celular=pendente&mensagens=sem_mensagens", 3) for v in ("lista", "rede", "mapa")], ("convites?situacao=ativo&tipo=nomeado", 2), ("gastos?situacao=a_aprovar&tipo=coordenacao", 2),
                          ("aliados?forca=forte&relacao=outro_partido", 2), ("equipe?situacao=ativo&perfil=Coordenação regional", 2), ("metas?situacao=aberta&alvo_tipo=municipio", 2), ("historico?acao=pessoa_registrar_contato&alvo_tipo=pessoa&periodo=30", 3)],
        "Partido": [("acessos?situacao=ativo&perfil=Organização (só números)", 2), ("historico?acao=organizacao_ajustar&alvo_tipo=organizacao&periodo=30", 3)],
        "Plataforma": [("organizacoes?tipo=frente&situacao=desativada", 2), ("plataforma_historico?acao=organizacao_ajustar&alvo_tipo=organizacao&periodo=30", 3)]}


def teste_etiquetas_em_linha(b):
    """Onda B19: com 2 filtros ou mais no celular, 1 linha de etiquetas e "+N"; o cabeçalho tem 3 linhas ou menos, e a lista, 50% ou mais do miolo"""
    for largura, altura in ((390, 844), (320, 800), (560, 900)):
        for perfil, telas in TRES.items():
            ctx, pg = nova_pagina(b, largura, altura)
            entrar(pg, perfil, int(perfil == "Plataforma"))
            for rota, n in telas:
                ir(pg, rota)
                esperar_rede(pg)
                pg.wait_for_function("!/r-campinas/.test(document.querySelector('.ligados').textContent)")
                pg.wait_for_timeout(150)
                r, m, e = pg.evaluate(LIGADOS), pg.evaluate(LINHAS_TOPO), pg.evaluate(ESPACO)
                caso(f"{largura} x {altura}, {perfil}, {rota}: 3 linhas ou menos, contando o nome, e a lista com metade do miolo", ligados_ok(r, largura, n) and m["linhas"] <= 2 and e["parte"] >= 0.5 and sem_lateral(pg), f"{r} {m} {e}")
            caso(f"{largura} x {altura}, {perfil}, etiquetas: sem erro de console", not pg.erros, "; ".join(pg.erros))
            ctx.close()
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Acesso total")
    d = pg.locator("dialog.janela[open]")
    ir(pg, "historico?acao=pessoa_registrar_contato&alvo_tipo=pessoa&periodo=30")
    esperar_rede(pg)
    mais = pg.locator("[data-mais-ligados]")
    caso("+N: o leitor de tela ouve quais filtros faltam", mais.inner_text() == "+2" and mais.get_attribute("aria-label").startswith("+2 filtros ligados: ") and "Registrou um contato" in mais.get_attribute("aria-label"), mais.get_attribute("aria-label"))
    mais.click()
    d.locator("form").wait_for()
    caso("+N: abre a janela Filtros, com os 3 valores e Limpar filtros", d.locator("select").evaluate_all("(l) => l.filter((s) => s.value).length") == 3 and d.get_by_role("button", name="Limpar filtros").is_visible())
    pg.keyboard.press("Escape")
    pg.wait_for_function("!document.querySelector('dialog[open]')")
    caso("+N: Esc devolve o foco a ele", pg.evaluate("document.activeElement.matches('[data-mais-ligados]')"))
    mais.click()
    d.locator("#mf-acao").select_option("")
    aplicar_filtros(pg, d)
    r = pg.evaluate(LIGADOS)
    caso("+N: tirar 1 filtro na janela refaz a linha, com o foco num botão que abre a janela", ligados_ok(r, 390, 2) and pg.evaluate("document.activeElement.matches('[data-filtros], [data-mais-ligados]')"), str(r))
    abrir_filtros(pg).get_by_role("button", name="Limpar filtros").click()
    pg.wait_for_function("!document.querySelector('dialog[open]')")
    esperar_rede(pg)
    caso("Limpar filtros na janela: tira todos e fecha, com o foco no botão", "?" not in pg.url.split("#")[1] and pg.evaluate("document.activeElement.matches('[data-filtros]') && !document.querySelector('.ligados').children.length"), pg.url)
    caso("Sem filtro, a janela diz Limpar estes", abrir_filtros(pg).get_by_role("button", name="Limpar estes").is_visible())
    pg.keyboard.press("Escape")
    # Rede: filtro sem campo na janela (link e período) aparece nela, com o "x"
    slug = pg.evaluate("import('/js/exemplo/servidor.js').then((m) => m.chamar('link_listar', { p_acesso: 'm-total-c1' }, sessionStorage.getItem('multiplica.sessao') || localStorage.getItem('multiplica.sessao'))).then((l) => l[0].slug).catch(() => 'paula-souza')")
    ir(pg, f"rede?visao=lista&link={slug}&desde=2026-11-20&celular=pendente")
    esperar_rede(pg)
    base = contagem(pg)[0]
    pg.locator("[data-filtros]:visible, [data-mais-ligados]:visible").first.click()
    d.locator("[data-sem-outro]").first.wait_for()
    caso("Rede: a janela mostra os ligados sem campo próprio", d.locator("[data-sem-outro]").count() == 2 and "Também ligados" in d.inner_text(), d.inner_text()[:200])
    d.locator("[data-sem-outro=entrada_de]").click()
    caso("Rede: o x tira da janela, e o foco fica nela", d.locator("[data-sem-outro]").count() == 1 and pg.evaluate("!!document.activeElement.closest('dialog')"))
    aplicar_filtros(pg, d)
    caso("Rede: aplicar tira só aquele filtro", "desde=" not in pg.url and "link=" in pg.url and "celular=" in pg.url and contagem(pg)[0] >= base, pg.url)
    # girar o aparelho: a linha se refaz, e a faixa volta
    ir(pg, "rede?visao=lista&regiao=r-campinas&celular=pendente&mensagens=sem_mensagens")
    esperar_rede(pg)
    pg.set_viewport_size({"width": 320, "height": 800})
    pg.wait_for_function("!document.querySelector('.mais-ligados') && document.querySelector('[data-filtros]').checkVisibility()")
    caso("De 390 para 320 px: nenhuma etiqueta cabe, e fica o botão Filtros (3)", ligados_ok(pg.evaluate(LIGADOS), 320, 3) and sem_lateral(pg))
    pg.set_viewport_size({"width": 768, "height": 900})
    pg.wait_for_function("!document.querySelector('.fora, .em-linha')")
    caso("De 320 para 768 px: todas as etiquetas e Limpar filtros", ligados_ok(pg.evaluate(LIGADOS), 768, 3), str(pg.evaluate(LIGADOS)))
    caso("Etiquetas em 1 linha: sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_totais_de_gastos(b):
    """Onda B20: os 3 totais de Gastos somam os gastos à vista, em cada gasto e por pessoa, e cada um abre a lista que o soma"""
    para_num = "(t) => Number(t.replace(/[^\\d,]/g, '').replace(',', '.'))"
    for largura, altura in ((390, 844), (1366, 768)):
        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, "Acesso total")
        onde = f"Totais de Gastos em {largura}"

        def ler():
            esperar_rede(pg)
            pg.wait_for_timeout(100)
            return pg.evaluate(f"""() => {{ const n = {para_num}, s = (i) => Math.round([...document.querySelectorAll('.conteudo tbody tr')].reduce((t, l) => t + n(l.querySelectorAll('td.num')[i].textContent), 0) * 100) / 100, k = [...document.querySelector('.conteudo tbody tr')?.querySelectorAll('td.num') || []].length;
              return {{ totais: [...document.querySelectorAll('.totais .numero')].map((e) => +e.dataset.valor), lista: k ? [k - 3, k - 2, k - 1].map(s) : [0, 0, 0], linhas: document.querySelectorAll('.conteudo tbody tr').length }}; }}""")
        ir(pg, "gastos")
        todos = ler()
        caso(f"{onde}: sem filtro, somam todos os gastos", todos["linhas"] > 2 and todos["totais"] == todos["lista"] and todos["totais"][0] > 0, str(todos))
        for rota in ("gastos?situacao=a_aprovar", "gastos?situacao=aprovado", "gastos?tipo=coordenacao", "gastos?busca=zzz", "gastos?situacao=a_aprovar&tipo=coordenacao"):
            ir(pg, rota)
            r = ler()
            caso(f"{onde}: {rota.split('?')[1]} soma só o que está à vista", r["linhas"] < todos["linhas"] and r["totais"] == r["lista"] and len(r["totais"]) == 3, str(r))
        ir(pg, "gastos?por=pessoa")
        r = ler()
        caso(f"{onde}: por pessoa, sem busca, seguem somando todos", r["totais"] == todos["totais"], str(r))
        nome = pg.locator(".conteudo tbody tr .linha-abrir").first.inner_text()
        ir(pg, f"gastos?por=pessoa&busca={nome}")
        r = ler()
        caso(f"{onde}: por pessoa, a busca soma só as pessoas à vista", r["linhas"] == 1 and r["totais"] == r["lista"] and r["totais"][0] < todos["totais"][0], str(r))
        # ligar e desligar na tela, sem recarregar, e abrir o total
        ir(pg, "gastos")
        ler()
        toque(pg, "a_aprovar")
        r = ler()
        caso(f"{onde}: ligar o filtro na tela refaz os 3", r["totais"] == r["lista"] and r["totais"] != todos["totais"], str(r))
        t = pg.locator(".totais .numero").first
        caso(f"{onde}: o leitor de tela ouve que são só os gastos à vista", "à vista" in t.get_attribute("aria-label"), t.get_attribute("aria-label"))
        t.click()
        soma = pg.locator("dialog.janela[open] [data-soma]")
        soma.wait_for()
        caso(f"{onde}: o total abre a lista que o soma", float(soma.get_attribute("data-soma")) == r["totais"][0], soma.get_attribute("data-soma"))
        fechar_janela(pg)
        limpar_filtros(pg)
        caso(f"{onde}: limpar os filtros volta a somar todos", ler()["totais"] == todos["totais"])
        ir(pg, "gestao")
        pg.wait_for_function("!document.querySelector('.gestao .resumo[aria-busy]')")
        falta = pg.evaluate("(v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })", todos["totais"][2])
        caso(f"{onde}: o cartão da Gestão segue com o total de todos", falta in pg.locator(".gestao").inner_text(), falta)
        caso(f"{onde}: sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()


def teste_cenarios_celular(b):
    """Ondas B20 a B22: em 390, 360, 320 e 280 px, o cabeçalho de Cenários tem 3 linhas ou menos, com 0, 1 e todos os filtros que a tela
    tem, com efeitos ligados e com "reduzir movimento", pelo endereço e pelo botão Filtros"""
    for movimento in ("no-preference", "reduce"):
        for largura, altura in ((390, 844), (360, 640), (320, 568), (280, 480)):
            ctx = apoio.novo_contexto(b, largura, altura, "claro", movimento)
            apoio.preparar(ctx)
            pg = ctx.new_page()
            entrar(pg, "Acesso total")
            onde = f"{largura} x {altura}, {'efeitos ligados' if movimento == 'no-preference' else 'reduzir movimento'}"
            for rota, n in (("simular", 0), ("simular?busca=a", 0), *[(f"simular?tipo={t}{x}", 1) for t in ("quociente", "aliancas", "dobradinha", "meta") for x in ("", "&busca=a")]):
                ir(pg, "historico")  # a tela entra de novo, com a animação
                ir(pg, rota)
                esperar_rede(pg)
                pg.wait_for_function("!document.getAnimations().some((a) => a.effect.getTiming().iterations !== Infinity)")
                m, r = pg.evaluate(LINHAS_TOPO), pg.evaluate(LIGADOS)
                caso(f"{onde}, {rota}: 3 linhas ou menos, contando o nome, com a etiqueta inteira", m["linhas"] <= 2 and not r["fora"] and r["etiquetas"] == n and sem_lateral(pg), f"{m} {r}")
            ir(pg, "historico")
            ir(pg, "simular")
            d = abrir_filtros(pg)
            d.locator("#mf-tipo").select_option("quociente")
            aplicar_filtros(pg, d)
            pg.wait_for_function("!document.getAnimations().some((a) => a.effect.getTiming().iterations !== Infinity)")
            m, r, e = pg.evaluate(LINHAS_TOPO), pg.evaluate(LIGADOS), pg.locator(".ligados .toque-duplo .toque")
            caso(f"{onde}, pelo botão Filtros: 3 linhas ou menos, e o leitor de tela ouve o texto inteiro", m["linhas"] <= 2 and not r["fora"] and r["etiquetas"] == 1 and e.get_attribute("aria-label") == "Tipo: Quociente eleitoral" and " ".join(e.inner_text().split()) == "Quociente eleitoral", f"{m} {r}")
            ctx.close()
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Acesso total")
    ir(pg, "simular?tipo=quociente")
    esperar_rede(pg)
    e = pg.locator(".ligados .toque-duplo .toque")
    caso("Etiqueta curta: a vista tem o valor, e o leitor de tela ouve o campo", pg.locator(".ligados .curta").count() == 1 and e.inner_text() == "Quociente eleitoral" and e.get_attribute("aria-label") == "Tipo: Quociente eleitoral" and pg.locator(".ligados .tirar").get_attribute("aria-label") == "Tirar o filtro Tipo: Quociente eleitoral", e.text_content())
    pg.set_viewport_size({"width": 560, "height": 900})
    pg.wait_for_function("!document.querySelector('.ligados .curta')")
    caso("Etiqueta curta: com lugar, o nome do campo volta", True)
    caso("Cenários no celular: sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


FAIXA = """() => { const b = (e) => e.getBoundingClientRect(), p = document.querySelector('.faixa-via p'), c = document.querySelector('.conteudo'), pecas = [...document.querySelectorAll('.topo > *')].filter((e) => e.checkVisibility()).map(b);
  return { linhas: Math.round(p.offsetHeight / parseFloat(getComputedStyle(p).lineHeight)), cortada: [...p.querySelectorAll('b')].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis' && getComputedStyle(e).overflow === 'hidden'), titulo: p.title, texto: p.textContent,
    rola: c.scrollHeight - c.clientHeight, topo: document.querySelector('.topo').offsetHeight, cobre: pecas.some((r, i) => i && r.left < pecas[i - 1].right - 0.5), fora: b(document.querySelector('.topo')).right > innerWidth }; }"""


def teste_faixa_com_nome_longo(b):
    """Onda B20: a faixa "Você está em" com nomes de 80 letras fica em 1 linha, com o nome inteiro no título, e a Hoje não rola"""
    longo = "Movimento Regional Exemplo de Nome Comprido para Medir a Faixa do Topo do Painel"
    caso("Nome de prova com 80 letras", len(longo) == 80, str(len(longo)))
    for perfil in ("Partido", "Frente"):
        ctx, pg = nova_pagina(b, 1366, 768)
        entrar(pg, perfil)
        pg.get_by_role("button", name=re.compile("^Abrir candidatura")).first.click()
        pg.wait_for_selector(".faixa-via")
        esperar_tela(pg)
        pg.wait_for_timeout(400)
        m = pg.evaluate(FAIXA)
        caso(f"{perfil}: nome comum aparece inteiro, sem reticências nem título", not m["cortada"] and not m["titulo"] and m["linhas"] <= 2 and m["rola"] <= 1, str(m))
        comum = pg.evaluate("[...document.querySelectorAll('.faixa-via b')].map((e) => e.textContent)")
        pg.evaluate("(t) => document.querySelectorAll('.faixa-via b').forEach((e) => { e.textContent = t; })", longo)
        for largura, altura in ((1366, 768), (1600, 900), (1864, 1000), (1920, 1080), (1366, 768)):
            pg.set_viewport_size({"width": largura, "height": altura})
            pg.wait_for_timeout(500)
            pintar(pg)
            m = pg.evaluate(FAIXA)
            caso(f"{perfil}, {largura} x {altura}, nomes de 80 letras: 1 linha, nada coberto, e a Hoje não rola", m["linhas"] == 1 and m["rola"] <= 1 and m["topo"] <= 72 and not m["cobre"] and not m["fora"] and m["texto"].count(longo) == 2 and (not m["cortada"] or m["titulo"] == m["texto"]) and (m["cortada"] or largura >= 1920), str(m))
        pg.evaluate("(l) => document.querySelectorAll('.faixa-via b').forEach((e, i) => { e.textContent = l[i]; })", comum)
        for largura in (1600, 1366):  # a conta se refaz quando a largura muda
            pg.set_viewport_size({"width": largura, "height": 768})
            pg.wait_for_timeout(400)
            pintar(pg)
        m = pg.evaluate(FAIXA)
        caso(f"{perfil}: de volta ao nome comum, sem reticências", not m["cortada"] and not m["titulo"], str(m))
        ctx.close()


BAIXA = """() => { const c = document.querySelector('.conteudo'), q = c.getBoundingClientRect(), b = (e) => e.getBoundingClientRect(), t = [...c.querySelectorAll('*')].filter((e) => e.checkVisibility() && !e.closest('svg, .so-leitor') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
  const cartoes = [...c.querySelectorAll('.hoje-topo > *, .faixa-numeros > *, .hoje-base > *, .tela > .secao')], mais = c.querySelector('.hoje-mais');
  return { rola: c.scrollHeight - c.clientHeight, letra: Math.min(...t.map((e) => parseFloat(getComputedStyle(e).fontSize))), partidos: cartoes.filter((e) => (b(e).top < q.bottom - 1 && b(e).bottom > q.bottom + 1) || (b(e).top < q.top - 1 && b(e).bottom > q.top + 1)).map((e) => e.className), aVista: cartoes.filter((e) => b(e).top >= q.top - 1 && b(e).bottom <= q.bottom + 1).length,
    cortado: cartoes.filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.className), mais: mais.checkVisibility() && b(mais).top >= q.top && b(mais).bottom <= q.bottom ? mais.innerText : '', base: c.querySelectorAll('.hoje-base > *').length, lateral: document.documentElement.scrollWidth > innerWidth,
    sobrepostos: cartoes.flatMap((x, i) => cartoes.slice(i + 1).filter((y) => b(x).left < b(y).right - 0.5 && b(y).left < b(x).right - 0.5 && b(x).top < b(y).bottom - 0.5 && b(y).top < b(x).bottom - 0.5).map((y) => `${x.className} e ${y.className}`)) }; }"""


def teste_hoje_baixa(b):
    """Ondas B20 a B22: em toda janela de computador com 490 px de altura ou mais, a Hoje cabe ou mostra cada cartão inteiro, com o botão
    que diz o que há abaixo. Com 759 px ou mais, ela cabe, também em 1920 px ou mais de largura e com a faixa da organização"""
    for perfil in ("Acesso total", "Liderança", "Financeiro", "Partido"):
        ctx, pg = nova_pagina(b, 1366, 650)
        entrar(pg, perfil)
        if perfil == "Partido":
            pg.get_by_role("button", name=re.compile("^Abrir candidatura")).first.click()
            pg.wait_for_selector(".faixa-via")
            esperar_tela(pg)
        for largura, altura in ((1366, 490), (1920, 490), (1366, 520), (1366, 521), (1366, 539), (1366, 540), (1920, 560), (1366, 599), (1366, 600), (1366, 650), (1370, 646), (1366, 700), (1366, 759), (1366, 760), (1366, 767), (1600, 650), (1920, 600), (1920, 767), (2560, 700),
                                (1366, 768), (1600, 800), (1920, 768), (1920, 830), (1920, 900), (1920, 950), (1920, 1000), (1920, 1080), (2560, 1000)):
            pg.set_viewport_size({"width": largura, "height": altura})
            pg.wait_for_timeout(400)
            pintar(pg)
            m, onde = pg.evaluate(BAIXA), f"Hoje em {largura} x {altura}, {perfil}"
            caso(f"{onde}: nenhum cartão sobre outro", not m["sobrepostos"], str(m["sobrepostos"]))
            if altura >= 759:
                caso(f"{onde}: cabe sem rolar, sem o botão", m["rola"] <= 1 and not m["mais"] and m["letra"] >= 12 and not m["cortado"] and not m["partidos"], str(m))
                continue
            caso(f"{onde}: nenhum cartão cortado, letra de 12 px ou mais, e o botão diz o que há abaixo", not m["partidos"] and not m["cortado"] and m["letra"] >= 12 and m["mais"].startswith("Mais abaixo: entradas por dia") and not m["lateral"], str(m))
            pg.locator(".hoje-mais").click()
            pg.wait_for_timeout(150)
            m = pg.evaluate(BAIXA)
            caso(f"{onde}: o botão leva aos cartões de baixo, inteiros, com o foco no 1º", m["aVista"] == m["base"] and not m["partidos"] and pg.evaluate("document.activeElement === document.querySelector('.hoje-base > *')"), str(m))
            pg.evaluate("document.querySelector('.conteudo').scrollTo(0, 0)")
        caso(f"Hoje em janela baixa, {perfil}: sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()


def teste_mudar_ano(b):
    """Onda B19: Mudar dados mostra o ano atual, sugere o do cargo novo, a pessoa decide, e o servidor recusa fora da faixa"""
    for largura, altura in ((390, 844), (1366, 768)):
        ctx, pg, _ = pagina_espiada(b, largura, altura)
        entrar(pg, "Frente")
        onde = f"Mudar dados em {largura}"
        eleicoes = pg.evaluate("import('/js/exemplo/servidor.js').then((m) => m.chamar('listas_cadastro', {})).then((l) => l.eleicoes)")
        cartao = pg.locator("[data-campanha=c-caio]")
        d = abrir_mudar(pg, "Caio Prado")
        ano, nota = d.get_by_label("Ano da eleição"), d.locator("[data-ano] .retorno")
        atual = ano.input_value()
        caso(f"{onde}: mostra o ano gravado, e a ajuda diz que é ele", ano.is_visible() and atual in cartao.inner_text() and len(atual) == 4 and "O campo abre com o ano gravado da eleição desta candidatura. Você pode trocar." in d.inner_text() and "próxima eleição" not in d.inner_text() and nota.inner_text() == "", atual)
        d.get_by_role("button", name="Gravar os dados").click()
        caso(f"{onde}: sem mudança não grava", "Nenhum dado mudou" in d.inner_text())
        novo = "depest" if str(eleicoes["depest"]) != atual else "prefeito"
        d.locator("#md-uf option[value=RJ]").wait_for(state="attached")
        d.locator("#md-cargo").select_option(novo)
        caso(f"{onde}: trocar o cargo sugere o ano dele e diz o gravado", ano.input_value() == str(eleicoes[novo]) and nota.inner_text() == f"Ano sugerido para o cargo novo. O gravado é {atual}.", f"{ano.input_value()} {nota.inner_text()}")
        d.locator("#md-cargo").select_option("vereador")
        caso(f"{onde}: voltar ao cargo de hoje devolve o ano gravado", ano.input_value() == atual and nota.inner_text() == "", ano.input_value())
        ano.fill("20")
        d.get_by_role("button", name="Gravar os dados").click()
        caso(f"{onde}: ano incompleto é recusado, com o foco no campo", "4 algarismos" in d.locator("form [role=alert]").inner_text() and pg.evaluate("document.activeElement.id") == "md-ano")
        ano.fill("2050")
        d.get_by_role("button", name="Gravar os dados").click()
        pg.wait_for_function("/vai de \\d{4} a \\d{4}/.test(document.querySelector('dialog[open] form [role=alert]').textContent)")
        faixa = re.search(r"vai de (\d{4}) a (\d{4})", d.locator("form [role=alert]").inner_text())
        caso(f"{onde}: fora da faixa, a mensagem diz de quando a quando, e a janela fica aberta", int(faixa[2]) - int(faixa[1]) == 8 and ano.input_value() == "2050", faixa[0])
        escolhido = str(int(faixa[1]) + 3)
        ano.fill(escolhido)
        d.locator("#md-cargo").select_option("prefeito")
        caso(f"{onde}: o ano que a pessoa digitou não muda com o cargo", ano.input_value() == escolhido)
        caso(f"{onde}: a janela não rola de lado", pg.evaluate("(() => { const c = document.querySelector('dialog[open] .janela-corpo'); return c.scrollWidth <= c.clientWidth; })()"))
        gravar_dados(pg, d)
        r = [v for v in pedido(pg, "organizacao_candidatura_ajustar").values() if isinstance(v, dict)][-1]
        caso(f"{onde}: vai no pedido só o que mudou", r == {"cargo": "prefeito", "eleicao_ano": int(escolhido)}, str(r))
        pg.wait_for_function("(a) => document.querySelector('[data-campanha=c-caio]').innerText.includes(a)", arg=escolhido)
        ir(pg, "historico")
        caso(f"{onde}: o Histórico diz o que mudou", "mudou os dados de uma candidatura: cargo, ano da eleição" in pg.locator(".conteudo").inner_text(), pg.locator(".conteudo tbody").inner_text()[:200])
        caso(f"{onde}: sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()
    ctx, pg = nova_pagina(b, 1366, 768)
    entrar(pg, "Plataforma", 1)
    pg.locator("[data-organizacao=o-frente] summary").click()
    d = abrir_mudar(pg, "Caio Prado")
    atual = d.get_by_label("Ano da eleição").input_value()
    d.get_by_label("Ano da eleição").fill("")
    d.get_by_role("button", name="Gravar os dados").click()
    caso("Mudar dados da plataforma: mostra o ano gravado, e em branco fica como está", len(atual) == 4 and "Nenhum dado mudou" in d.inner_text(), atual)
    d.get_by_label("Ano da eleição").fill(str(int(atual) + 1))
    gravar_dados(pg, d)
    caso("Mudar dados da plataforma: grava só o ano", "Dados de Caio Prado gravados" in pg.locator(".avisos").inner_text() and not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_equipe_aviso(b):
    """Equipe: o aviso do pedido fica no alto, em 1 linha, antes da lista, e 2 acessos cabem em 280 x 480"""
    for largura, altura in ((280, 480), (320, 568), (390, 844)):
        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, "Acesso total")
        ir(pg, "equipe")
        esperar_rede(pg)
        m = pg.evaluate("""() => { const b = (s) => document.querySelector(s).getBoundingClientRect(), h = b('.pedidos-caixa h2'), v = b('[data-ver-pedidos-acesso]'), k = document.createRange(); k.selectNodeContents(document.querySelector('.pedidos-caixa h2'));
          return { antes: b('.pedidos-caixa').bottom <= b('.rede-miolo .lista').top + 0.5, depoisDoTopo: b('.pedidos-caixa').top >= b('.rede-topo').bottom - 0.5, linhas: new Set([...k.getClientRects()].map((r) => Math.round(r.top))).size, juntos: v.top < h.bottom && h.top < v.bottom, dentro: b('.pedidos-caixa .secao-topo').right <= b('.pedidos-caixa').right, texto: document.querySelector('.pedidos-caixa h2').textContent }; }""")
        caso(f"{largura} x {altura}, Equipe: aviso do pedido no alto, em 1 linha, com Ver", m["antes"] and m["depoisDoTopo"] and m["linhas"] == 1 and m["juntos"] and m["dentro"] and m["texto"] == "1 pedido de acesso", str(m))
        if altura != 568:
            n = pg.evaluate(LISTA)
            caso(f"{largura} x {altura}, Equipe com o aviso: 2 acessos inteiros à vista", n["inteiras"] >= 2 and sem_lateral(pg), str(n))
        ctx.close()


def teste_mapa_lista(b):
    """Mapa: a lista diz quantos municípios estão à vista, some aos poucos quando há mais e acaba junto do mapa"""
    for largura, altura in ((1366, 768), (1600, 900), (1920, 1080), (390, 844)):
        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, "Acesso total")
        ir(pg, "rede?visao=mapa")
        esperar_rede(pg)
        pg.wait_for_timeout(300)
        medir = """() => { const u = document.querySelector('.mapa-cidades .linhas-simples'), q = u.getBoundingClientRect(), c = document.querySelector('#conteudo').getBoundingClientRect(), b = (s) => document.querySelector(s).getBoundingClientRect();
          return { vistos: [...u.children].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= q.top - 1 && r.bottom <= q.bottom + 1; }).length, total: u.children.length, texto: document.querySelector('[data-a-vista]').checkVisibility() ? document.querySelector('[data-a-vista]').textContent : '',
            mais: u.classList.contains('tem-mais'), rola: u.scrollHeight > u.clientHeight + 1, pes: Math.abs(b('.mapa-cidades').bottom - b('.mapa-esq').bottom), dentro: b('.mapa-cidades').bottom <= c.bottom }; }"""
        m = pg.evaluate(medir)
        caso(f"{largura}, Mapa: a lista diz quantos dos {m['total']} estão à vista", m["rola"] and m["mais"] and m["texto"] == f"{m['vistos']} de {m['total']} à vista. Role a lista para ver mais.", str(m))
        if largura > 1000:
            caso(f"{largura} x {altura}, Mapa: a lista acaba no pé do mapa e cabe no miolo, com 5 linhas ou mais", m["pes"] <= 2 and m["dentro"] and m["vistos"] >= 5, str(m))
        pg.evaluate("(() => { const u = document.querySelector('.mapa-cidades .linhas-simples'); u.scrollTop = u.scrollHeight; })()")
        pg.wait_for_function("document.querySelector('[data-a-vista]').textContent.endsWith('Fim da lista.')")
        caso(f"{largura}, Mapa: no fim da lista, o sinal some", not pg.evaluate(medir)["mais"])
        ir(pg, "rede?visao=mapa&cidade=3509502")
        esperar_rede(pg)
        m = pg.evaluate(medir)
        caso(f"{largura}, Mapa: com 1 cidade, a linha inteira e sem contagem", m["total"] == 1 == m["vistos"] and not m["texto"], str(m))
        ctx.close()


def teste_frase_do_convite(b):
    """Marca e Ajustes: a mesma frase sobre o que o convite pede. E o erro do final do link some ao digitar"""
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Partido")
    ir(pg, "marca")
    marca = pg.locator(".previa-convite .t-legenda").inner_text()
    nome = pg.locator(".previa-convite .nome-c").inner_text()
    ir(pg, "candidaturas")
    pg.get_by_role("button", name=f"Abrir candidatura de {nome}").click()
    pg.wait_for_selector(".faixa-via")
    ir(pg, "ajustes")
    ajustes = pg.locator(".previa-convite .t-legenda").inner_text()
    caso("Marca e Ajustes: a mesma frase sobre o que o convite pede", marca == ajustes and "Pede nome, celular" in marca, f"{marca} | {ajustes}")
    pg.locator("[data-mudar-final]").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("[type=submit]").click()
    erro = d.locator(".pe-janela [role=alert]")
    caso("Mudar o final do link: o mesmo final dá erro", "é o mesmo" in erro.inner_text(), erro.inner_text())
    d.locator("#ml-slug").press_sequentially("x")
    caso("Mudar o final do link: o erro some quando a pessoa digita outro final", erro.inner_text() == "", erro.inner_text())
    caso("Marca, Ajustes e link: sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_convite_computador_baixo(b):
    """1066 x 450: os botões do passo na mesma linha, o cartão no centro e os links junto do formulário"""
    ctx, pg = nova_pagina(b, 1066, 450)
    pg.goto(apoio.BASE + "paula-souza")
    pg.locator("[data-continuar]").wait_for()
    for passo in range(1, 5):
        m = pg.evaluate("""() => { const b = (e) => e.getBoundingClientRect(), c = b(document.querySelector('.form-convite')), t = [...document.querySelectorAll('.passos-fim .bt')].filter((e) => e.checkVisibility()).map(b);
          return { meio: Math.abs((c.left + c.right) / 2 - innerWidth / 2), largura: c.width / innerWidth, altos: new Set(t.map((r) => Math.round(r.top + r.height / 2))).size, n: t.length }; }""")
        caso(f"1066 x 450, convite, passo {passo}: cartão no centro, com 60% da largura ou mais, e {m['n']} botões na mesma linha", m["meio"] <= 2 and m["largura"] >= 0.6 and m["altos"] == 1 and m["n"] == (1 if passo == 1 else 2), str(m))
        if passo == 2:
            pg.get_by_label("Nome completo").fill("Maria da Silva")
            pg.get_by_label("Celular com WhatsApp").press_sequentially("19991234567")
        if passo == 3:
            escolher_cidade(pg)
        if passo < 4:
            pg.locator("[data-continuar]").click()
            pg.wait_for_timeout(150)
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.locator("#entrar-ok").wait_for()
    m = pg.evaluate("""() => { const b = (e) => e.getBoundingClientRect(), l = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Esqueci a senha'), ok = document.querySelector('#entrar-ok'); return { eixo: Math.abs(b(l).left + b(l).width / 2 - b(ok).left - b(ok).width / 2), vao: b(l).top - b(ok).bottom, no: l.closest('form') === ok.closest('form') }; }""")
    caso("1066 x 450, Entrar: Esqueci a senha logo abaixo do botão Entrar, no mesmo eixo, dentro do formulário", m["eixo"] <= 2 and 0 <= m["vao"] <= 12 and m["no"], str(m))
    ctx.close()


def entrada_no_centro(b, tema):
    """Onda B27: em cada estado da entrada e nos 9 tamanhos, 1 cartão no centro exato, nada rola, nada fora, letra de 11 px ou mais"""
    vistos = set()
    for modo in ("", "exemplo"):
        for estado, pg in E.estados(b, tema, modo):
            vistos.add(estado)
            for largura, altura in E.TAMANHOS:
                m = E.medir(pg, largura, altura)
                caso(f"Entrada no centro, {tema}, {modo or 'no ar'}, {estado}, {largura} x {altura}", not m["problemas"], str(m) if m["problemas"] else "")
            if estado == "entrar":
                larg = [E.medir(pg, w, h)["largura"] for w, h in ((1366, 768), (2560, 1440), (3840, 2160))]
                caso(f"Entrada no centro, {tema}, {modo or 'no ar'}: o cartão cresce em 2560 e em 3840 px", larg[0] < larg[1] < larg[2], str(larg))
                caso(f"Entrada no centro, {tema}, {modo or 'no ar'}: as luzes do fundo aparecem atrás do cartão", len(Image.open(BytesIO(pg.screenshot(type="png"))).convert("RGB").resize((8, 8)).getcolors()) > 20)
    caso(f"Entrada no centro, {tema}: os 21 estados foram medidos", len(vistos) == 21, str(sorted(vistos)))


def teste_entrada_no_centro_claro(b):
    entrada_no_centro(b, "claro")


def teste_entrada_no_centro_escuro(b):
    entrada_no_centro(b, "escuro")


def convite_no_centro(b, tamanhos):
    for largura, altura in tamanhos:
        ctx, pg = nova_pagina(b, largura, altura)
        for estado, _ in E.convites(pg):
            m = pg.evaluate(E.BLOCO)
            caso(f"Convite no centro, {estado}, {largura} x {altura}", not m["problemas"], str(m) if m["problemas"] else "")
        caso(f"Convite no centro, {largura} x {altura}: sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()


def teste_convite_no_centro_celular(b):
    convite_no_centro(b, E.TAMANHOS[:4])


def teste_convite_no_centro_mesa(b):
    convite_no_centro(b, E.TAMANHOS[4:])


def teste_entrada_com_teclado(b):
    """teclado do celular aberto: o campo em foco e o botão à vista, sem rolar. No Android a janela encolhe; no iPhone só a parte à vista"""
    a_vista = """(alto) => { const r = [document.activeElement, document.querySelector('[type=submit]')].map((e) => e.getBoundingClientRect()), m = document.querySelector('main');
      return { campo: document.activeElement.tagName === 'INPUT', fora: r.filter((x) => x.top < 0 || x.bottom > alto + 0.5 || !x.height).length, rola: m.scrollHeight - m.clientHeight }; }"""
    falso = """(() => { const v = new EventTarget(); Object.assign(v, { scale: 1, height: innerHeight, width: innerWidth, offsetTop: 0 }); Object.defineProperty(window, 'visualViewport', { value: v }); })()"""
    for aparelho in ("Android", "iPhone"):
        for largura, altura, aberto in ((390, 844, 508), (360, 640, 380), (844, 390, 200)):
            ctx, pg = nova_pagina(b, largura, altura)
            if aparelho == "iPhone":
                ctx.add_init_script(falso)
            for estado in ("entrar", "código e senha nova", "trocar a senha"):
                pg.set_viewport_size({"width": largura, "height": altura})
                pg.goto(apoio.BASE + "app/entrar.html"); pg.locator("#entrar-ok").wait_for()
                if estado == "código e senha nova":
                    pg.get_by_role("button", name="Esqueci a senha").click(); pg.locator("[data-senha-codigo]").wait_for(); pg.get_by_label("E-mail").fill("lideranca@exemplo.com.br")
                    pg.locator("[type=submit]").click(); pg.get_by_label("Código de 6 números").wait_for()
                elif estado == "trocar a senha":
                    E.tentar(pg, "novo@exemplo.com.br", "exemplo-2026"); pg.locator("#senha-repetir").wait_for()
                for campo in pg.locator("main input:not([type=checkbox]):not([hidden])").all():
                    campo.focus()
                    if aparelho == "Android":
                        pg.set_viewport_size({"width": largura, "height": aberto})
                    else:
                        pg.evaluate("(h) => { visualViewport.height = h; visualViewport.dispatchEvent(new Event('resize')); }", aberto)
                    pg.wait_for_timeout(80)
                    m = pg.evaluate(a_vista, aberto)
                    caso(f"Teclado aberto, {aparelho}, {largura} x {altura}, {estado}, {campo.get_attribute('id')}: campo e botão à vista", m["campo"] and not m["fora"] and m["rola"] <= 0, str(m))
                if aparelho == "iPhone":
                    pg.evaluate("visualViewport.height = innerHeight; visualViewport.dispatchEvent(new Event('resize'))")
                    caso(f"Teclado fechado, iPhone, {largura} x {altura}, {estado}: a página volta à altura da tela", pg.evaluate("document.body.offsetHeight === innerHeight"))
            caso(f"Teclado, {aparelho}, {largura} x {altura}: sem erro de console", not pg.erros, "; ".join(pg.erros))
            ctx.close()


def teste_tema_claro_de_partida(b):
    """navegador limpo abre no claro, também com o aparelho no modo escuro; a escolha guardada vale; valor inválido é claro"""
    ler = """() => { const c = document.createElement('canvas').getContext('2d'), s = getComputedStyle(document.documentElement); c.fillStyle = getComputedStyle(document.body).backgroundColor; c.fillRect(0, 0, 1, 1);
      return { tema: document.documentElement.dataset.tema, esquema: s.colorScheme, barra: document.querySelector('[name=theme-color]').content, fundo: [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).reduce((a, x) => a + x) / 3, guardado: localStorage.getItem('multiplica.tema') }; }"""
    for guardado, tema in ((None, "claro"), ("", "claro"), ("escuro", "escuro"), ("claro", "claro"), ("dark", "claro"), ("auto", "claro")):
        for sistema in ("dark", "light"):
            ctx = b.new_context(viewport={"width": 390, "height": 844}, color_scheme=sistema, reduced_motion="reduce")
            ctx.add_init_script("sessionStorage.setItem('multiplica.modo', 'exemplo')")
            apoio.preparar(ctx)
            pg = ctx.new_page()
            if guardado is not None:
                pg.goto(apoio.BASE + "app/versao.json"); pg.evaluate("(v) => localStorage.setItem('multiplica.tema', v)", guardado)
            for pagina in ("app/entrar.html", "paula-souza", "app/sem-conexao.html", "app/app.html"):
                if pagina == "app/app.html":  # o app abre com a pessoa dentro
                    pg.goto(apoio.BASE + "app/entrar.html"); E.tentar(pg, "lideranca@exemplo.com.br", "exemplo-2026"); esperar_tela(pg)
                else:
                    pg.goto(apoio.BASE + pagina); pg.locator("h1").first.wait_for()
                m = pg.evaluate(ler)
                certo = m["tema"] == tema and m["guardado"] == guardado and (m["esquema"], m["barra"]) == (("dark", "#0a1524") if tema == "escuro" else ("light", "#e9f0f3")) and (m["fundo"] > 200) == (tema == "claro")
                caso(f"Tema de partida, guardado {guardado!r}, aparelho {sistema}, {pagina}: abre no {tema}", certo, str(m))
            ctx.close()
    ctx = b.new_context(color_scheme="dark"); apoio.preparar(ctx); pg = ctx.new_page()
    pg.goto(apoio.BASE + "app/entrar.html"); pg.get_by_role("button", name="Usar tema escuro").click(); pg.reload()
    caso("Tema de partida: a escolha da pessoa fica guardada", pg.evaluate("document.documentElement.dataset.tema") == "escuro" and pg.get_by_role("button", name="Usar tema claro").is_visible())
    ctx.close()
    manifesto = json.loads((RAIZ / "manifest.webmanifest").read_text(encoding="utf-8"))
    caso("Tema de partida: a abertura do aplicativo instalado é clara", manifesto["background_color"] == manifesto["theme_color"] == "#e9f0f3")


def teste_exemplo_b16(b):
    """modo exemplo: a candidatura recém-criada abre a Hoje, e Ver por dia do link da campanha tem entradas"""
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Partido")
    ir(pg, "candidaturas")
    pg.get_by_role("button", name="Nova candidatura").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#nc-nome").fill("Pessoa Recente da Silva")
    d.locator("#nc-urna").fill("Pessoa Recente")
    continuar(pg)
    d.locator("#nc-cargo").select_option("depest")
    d.locator("#nc-uf").select_option("SP")
    d.locator("#nc-numero").fill("99778")
    continuar(pg)
    d.locator("#nc-adm-nome").fill("Acesso Primeiro")
    d.locator("#nc-adm-email").fill("primeiro.recente@exemplo.com.br")
    d.locator("[type=submit]").click()
    concluir_senha(pg)
    pg.get_by_role("button", name="Abrir candidatura de Pessoa Recente").click()
    pg.wait_for_selector(".faixa-via")
    esperar_tela(pg)
    caso("Exemplo: a candidatura recém-criada abre a Hoje dela", titulo(pg) == "Hoje" and pg.locator(".cartao-rede").count() == 1 and "Pessoa Recente" in pg.locator(".faixa-via").inner_text(), pg.locator(".conteudo").inner_text()[:160])
    pg.get_by_role("button", name="Voltar à organização").click()
    pg.locator("[data-campanha]", has_text="Pessoa Recente").wait_for()
    caso("Exemplo: na volta, a candidatura criada aparece 1 vez", pg.locator("[data-campanha]", has_text="Pessoa Recente").count() == 1)
    caso("Exemplo, candidatura criada: sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_efeitos(b):
    for movimento in ("reduce", "no-preference"):
        ctx = apoio.novo_contexto(b, 1366, 900, movimento=movimento); apoio.preparar(ctx); pg = ctx.new_page()
        entrar(pg, "Acesso total")
        pg.wait_for_selector(".conteudo .numero")
        maior = pg.evaluate(DURACOES)
        if movimento == "reduce":
            valor = pg.evaluate("[...document.querySelectorAll('.numero[data-valor]')].map((e) => [e.dataset.valor, e.querySelector('.valor').textContent.replace(/\\D/g, '')])")
            caso("reduzir movimento: nenhuma transição nem animação acima de 10 ms", maior <= 10, f"{maior} ms")
            caso("reduzir movimento: número já nasce no valor final", all(v == t for v, t in valor), str(valor[:3]))
            caso("reduzir movimento: 0 animação no documento", pg.evaluate("document.getAnimations().length") == 0)
            caso("reduzir movimento: anel no estado final", pg.evaluate("getComputedStyle(document.querySelector('.arco')).getPropertyValue('--anel')").strip() == "0.8")
            c = pg.locator(".cartao-rede").bounding_box()
            pg.mouse.move(c["x"] + 60, c["y"] + 60); pg.wait_for_timeout(100)
            caso("reduzir movimento: a luz do ponteiro não aparece", pg.locator("[data-luz]").count() == 0)
            for rota in ("rede", "rede?visao=mapa", "convites", "gestao", "gastos"):
                ir(pg, rota)
                pg.wait_for_timeout(300)
                caso(f"reduzir movimento: 0 animação em {rota}", pg.evaluate("document.getAnimations().length") == 0)
        else:
            caso("sem a preferência: há transição ou animação (o bloco de reduzir é o que desliga)", maior > 10, f"{maior} ms")
            ir(pg, "gestao")
            # abre Hoje e anota, quadro a quadro, o que roda no primeiro segundo e meio
            visto = pg.evaluate("""async () => { const props = new Set(), alvos = new Set(), anel = new Set(); let maior = 0; const fim = performance.now() + 1500; location.hash = '#/hoje';
              while (performance.now() < fim) { await new Promise(requestAnimationFrame);
                const arco = document.querySelector('.arco'); if (arco) anel.add(arco.style.getPropertyValue('--anel'));
                const vivas = document.getAnimations().filter((a) => a.playState === 'running' && !(a instanceof CSSTransition) && !a.effect.pseudoElement);
                maior = Math.max(maior, vivas.length);
                for (const a of vivas) { alvos.add((a.effect.target.className?.baseVal ?? a.effect.target.className).split(' ')[0]); a.effect.getKeyframes().forEach((k) => Object.keys(k).forEach((p) => props.add(p))); } }
              return { maior, anel: [...anel].map(Number), alvos: [...alvos], props: [...props].filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)) }; }""")
            caso("efeitos: anel, barras e entrada rodam ao abrir", visto["maior"] > 30 and "barra-dia" in visto["alvos"] and len(visto["anel"]) >= 4 and min(visto["anel"]) < 0.1 and max(visto["anel"]) == 0.8 and pg.evaluate("document.querySelector('.arco').style.getPropertyValue('--anel')") == "0.8", str(visto))
            props = visto["props"]
            caso("efeitos: só transform, opacity e propriedade registrada", set(props) <= {"transform", "opacity", "--anel"}, str(props))
            # nenhum efeito segura o clique: o número abre a lista no meio da subida
            pg.locator(".numero.grande").click()
            caso("efeitos: o clique funciona no meio do movimento", total_da_janela(pg)[0] == 160)
            fechar_janela(pg)
            pg.wait_for_timeout(2600)
            lacos = pg.evaluate(RODANDO)
            caso("efeitos: depois da entrada só fica o fundo vivo, numa camada", lacos == 1, str(lacos))
            caso("número chega ao valor final", pg.evaluate("[...document.querySelectorAll('.numero[data-valor]')].every((e) => e.querySelector('.valor').textContent.replace(/\\D/g, '') === e.dataset.valor) && document.querySelector('.anel-meio b').textContent === '80,0%'"))
            c = pg.locator(".cartao-rede").bounding_box()
            pg.mouse.move(c["x"] + 60, c["y"] + 70); pg.wait_for_timeout(100)
            luz = pg.evaluate("(() => { const e = document.querySelector('.cartao-rede'); return [e.dataset.luz, parseFloat(e.style.getPropertyValue('--mx')) * e.currentCSSZoom, parseFloat(e.style.getPropertyValue('--my')) * e.currentCSSZoom]; })()")
            caso("luz do ponteiro: acompanha o ponteiro dentro do cartão", luz[0] == "" and abs(luz[1] - 60) < 6 and abs(luz[2] - 70) < 6, str(luz))
            # na borda de baixo do cartão que sobe, o ponteiro não faz o cartão tremer
            n = pg.locator(".numeros .numero").first
            c = n.bounding_box()
            pg.mouse.move(c["x"] + 30, c["y"] + c["height"] - 1)
            altos = []
            for _ in range(12):
                pg.wait_for_timeout(60)
                altos.append(round(n.bounding_box()["y"], 1))
            caso("cartão sob o ponteiro na borda: sobe 1 vez e fica parado", len(set(altos[6:])) == 1 and altos[-1] < c["y"], str(altos))
            # aba escondida: nada roda (a passagem da luz do ponteiro acaba antes)
            pg.wait_for_timeout(400)
            pg.evaluate("Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))")
            caso("aba escondida: nenhum laço roda", pg.evaluate(RODANDO) == 0, str(pg.evaluate(RODANDO)))
            pg.evaluate("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))")
            caso("aba de volta: os laços voltam", pg.evaluate(RODANDO) == 1, str(pg.evaluate(RODANDO)))
            # a preferência muda no meio do uso
            pg.emulate_media(reduced_motion="reduce"); pg.wait_for_timeout(100)
            caso("reduzir movimento ligado no meio do uso: tudo para na hora", pg.evaluate("document.getAnimations().length") == 0)
            pg.emulate_media(reduced_motion="no-preference"); pg.wait_for_timeout(400)  # o cartão sob o ponteiro volta a inclinar em 180 ms
            caso("reduzir movimento desligado: o fundo volta", pg.evaluate(RODANDO) == 1, str(pg.evaluate(RODANDO)))
        ctx.close()
    # aparelho lento: 45 ms de trabalho por quadro. O vigia leva tudo ao estado final e deixa só os laços
    ctx = apoio.novo_contexto(b, 1366, 900, movimento="no-preference"); apoio.preparar(ctx); pg = ctx.new_page()
    entrar(pg, "Acesso total")
    ir(pg, "gestao")
    pg.wait_for_timeout(1500)
    final = pg.evaluate("""async () => { const pesar = () => { const f = performance.now() + 45; while (performance.now() < f); if (!window.solto) requestAnimationFrame(pesar); }; requestAnimationFrame(pesar);
      location.hash = '#/hoje'; while (!document.querySelector('.arco')) await new Promise((r) => setTimeout(r, 5)); await new Promise((r) => setTimeout(r, 700)); window.solto = true;
      return [document.querySelector('.anel-meio b').textContent, document.querySelector('.numero.grande .valor').textContent, document.getAnimations().filter((a) => a.playState === 'running' && !(a instanceof CSSTransition)).length]; }""")
    caso("aparelho lento: em 0,7 s tudo está no estado final, só com os laços", final == ["80,0%", "160", 1], str(final))
    ctx.close()
    # toque: a luz do ponteiro não existe
    ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    ctx.add_init_script("sessionStorage.setItem('multiplica.modo', 'exemplo')")
    apoio.preparar(ctx); pg = ctx.new_page()
    entrar(pg, "Acesso total")
    pg.locator(".cartao-rede").tap(position={"x": 20, "y": 200})
    caso("toque: sem luz do ponteiro", pg.locator("[data-luz]").count() == 0)
    ctx.close()


# ---------- G1: fundo e vidro ----------
def teste_fundo(b):
    from io import BytesIO
    from PIL import Image
    sys.path.insert(0, str(RAIZ / "ferramentas"))
    import contraste
    temas = contraste.ler(str(RAIZ / "css" / "tokens.css"))
    for tema in ("claro", "escuro"):
        for largura, altura in ((280, 800), (390, 844), (768, 1024), (1366, 768), (1920, 1080), (2560, 1440)):
            ctx = apoio.novo_contexto(b, largura, altura, tema, movimento="no-preference"); apoio.preparar(ctx); pg = ctx.new_page()
            pg.goto(apoio.BASE + "app/entrar.html"); pg.wait_for_selector(".form-entrar")
            pg.evaluate("document.querySelector('.entrar').style.visibility = 'hidden'")
            # a menor razão do texto sobre o vidro, no pior pixel do fundo, contra o que contraste.py mede
            t = temas[tema]
            previsto = {n: min(contraste.razao(contraste.cor(t[n]), contraste._pilha(t, "vidro", f)) for f in contraste.fundos(t)) for n in ("tinta-2", "tinta-3", "multiplica", "abraco", "alerta", "critico", "bom")}
            pior = {n: 99 for n in previsto}
            for momento in (0, 12000, 24000, 36000, 47000):  # a volta inteira das luzes tem 48 s
                pg.evaluate("(m) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = m; })", momento)
                pg.wait_for_timeout(80)
                im = Image.open(BytesIO(pg.screenshot())).convert("RGB").resize((max(1, largura // 8), max(1, altura // 8)))
                for px in set(im.getdata()):
                    fundo = contraste._pilha(t, "vidro", (*px, 1.0))
                    for n in pior:
                        pior[n] = min(pior[n], contraste.razao(contraste.cor(t[n]), fundo))
            baixo = {n: round(v, 2) for n, v in pior.items() if v < 4.5}
            caso(f"fundo {tema} em {largura}: texto e estado com 4,5:1 no pior pixel", not baixo, f"menor {min(pior.values()):.2f} {baixo or ''}")
            ctx.close()
    # vidro sem desfoque próprio: o fundo já é difuso, e o desfoque não muda a imagem que se vê
    ctx = apoio.novo_contexto(b, 1366, 900); apoio.preparar(ctx); pg = ctx.new_page()
    entrar(pg, "Acesso total")
    pg.wait_for_timeout(300)
    um = Image.open(BytesIO(pg.screenshot())).convert("RGB")
    # .grande é o número solto dentro do cartão: não tem vidro
    pg.evaluate("document.querySelectorAll('.cartao:not(.grande)').forEach((e) => { e.style.backdropFilter = 'blur(22px)'; })")
    pg.wait_for_timeout(300)
    dois = Image.open(BytesIO(pg.screenshot())).convert("RGB")
    from PIL import ImageChops
    difs = [max(px) for px in ImageChops.difference(um, dois).getdata()]
    perto = 100 * sum(d <= 6 for d in difs) / len(difs)
    caso("vidro: o desfoque no cartão não muda a imagem (99% dos pixels a até 6 de 255)", perto >= 99, f"{perto:.2f}% dos pixels, média {sum(difs) / len(difs):.2f} de 255")
    # navegador sem backdrop-filter: superfície opaca
    ctx.close()
    ctx = apoio.novo_contexto(b, 390, 844); apoio.preparar(ctx)
    css = (RAIZ / "css" / "tokens.css").read_text(encoding="utf-8").replace("(backdrop-filter: blur(1px))", "(nao-existe: 1)")
    ctx.route(apoio.BASE + "css/tokens.css", lambda r: r.fulfill(status=200, body=css, content_type="text/css"))
    pg = ctx.new_page()
    entrar(pg, "Acesso total")
    cores = pg.evaluate("[...document.querySelectorAll('.cartao-rede, .topo, .barra')].map((e) => getComputedStyle(e).backgroundColor)")
    caso("sem backdrop-filter: cartão, topo e barra opacos", all(c.startswith("rgb(") for c in cores), str(cores))
    ctx.close()


# ---------- cada ação do inventário acionada, com o que ela manda ao servidor ----------
def pedido(pg, nome):
    """os argumentos da última chamada desta função, guardados por espiar()"""
    return pg.evaluate("(n) => (window.pedidos || []).filter((p) => p[0] === n).at(-1)?.[1] ?? null", nome)


def simular_saidas(ctx):
    """área de transferência guardada em window.copiado e WhatsApp simulado: devolve a lista dos destinos abertos"""
    ctx.add_init_script("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copiado = t; } } })")
    fora = []
    ctx.route(re.compile(r"^https://wa\.me/"), lambda r: (fora.append(r.request.url), r.fulfill(status=200, content_type="text/html", body="<title>simulado</title>")))
    return fora


def abrir_zap(ctx, alvo, fora):
    antes = len(fora)
    with ctx.expect_page() as nova:
        alvo.click()
    nova.value.wait_for_load_state(); nova.value.close()
    return fora[-1] if len(fora) == antes + 1 else ""


def pagina_espiada(b, largura=1366, altura=900):
    ctx, pg = nova_pagina(b, largura, altura)
    espiar(ctx)
    return ctx, pg, simular_saidas(ctx)


def da_lista(d, rotulo, texto, nome):
    """digita num campo com lista e toca na opção"""
    d.get_by_label(rotulo).press_sequentially(texto)
    d.locator("[role=option]", has_text=re.compile(f"^{nome}")).first.click()


def aviso(pg, texto):
    pg.wait_for_function("(t) => document.querySelector('.avisos')?.innerText.includes(t)", arg=texto, timeout=12000)


def teste_acoes_convite(b):
    ctx, pg, fora = pagina_espiada(b, 390, 844)
    # o convite com todos os campos a mais ligados
    base = json.loads(json.dumps(BASE_EX))
    next(c for c in base["campanhas"] if c["id"] == "c-renata")["campos_cadastro"] = ["email", "cpf", "nascimento", "segmento", "endereco", "redes"]
    ctx.route(apoio.BASE + "exemplo/base.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(base)))
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")
    cel = pg.get_by_label("Celular com WhatsApp")
    pg.get_by_label("País do celular").select_option("PT")
    caso("Ação no convite: trocar o país troca a regra do celular", cel.get_attribute("placeholder") == "Só números")
    pg.get_by_label("Nome completo").fill("Joana Teste Prado")
    cel.press_sequentially("912345678")
    cidade = pg.get_by_label("Cidade", exact=True)
    cidade.press_sequentially("americ")
    pg.wait_for_selector("[role=option]")
    cidade.press("Escape")
    caso("Ação no convite: Esc fecha a lista de cidades e guarda o texto", pg.locator("[role=listbox]:visible").count() == 0 and cidade.input_value() == "americ")
    pg.locator("summary").click()
    caso("Ação no convite: Mais sobre você abre os campos recolhidos", all(pg.get_by_label(r).first.is_visible() for r in ("CEP da sua casa", "E-mail", "CPF", "Área de atuação")))
    caso("Convite: não pede data de nascimento, rua, número, complemento nem bairro", not re.search(r"nascimento|\bRua\b|Número|Complemento|Bairro", pg.locator(".form-convite").inner_text()) and pg.locator(".form-convite input[type=date]").count() == 0)
    pg.get_by_label("CEP da sua casa").press_sequentially("13465000")
    pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('Fica gravado assim: Americana - SP')")
    pg.get_by_label("Como quer aparecer").fill("Joana do Bairro")
    pg.get_by_label("E-mail").fill("joana@exemplo.com.br")
    pg.get_by_label("CPF").press_sequentially("52998224725")
    area = pg.get_by_label("Área de atuação")
    area.press_sequentially("a")
    pg.locator("[role=option]:visible").first.click()
    pg.locator(".rede-linha select").first.select_option("facebook")
    pg.locator(".rede-linha input").first.fill("joana.exemplo")
    pg.get_by_role("button", name="Incluir outra rede").click()
    pg.locator(".rede-linha select").nth(1).select_option("instagram")
    pg.locator(".rede-linha input").nth(1).fill("joana_exemplo")
    pg.get_by_role("button", name="Incluir outra rede").click()
    antes = pg.locator(".rede-linha").count()
    pg.locator(".rede-linha").last.get_by_role("button", name="Tirar").click()
    caso("Ação no convite: incluir e tirar rede", (antes, pg.locator(".rede-linha").count()) == (3, 2))
    pg.get_by_role("button", name="Ler o texto").nth(1).click()
    caso("Ação no convite: Ler o texto das mensagens abre o termo certo", "Texto da autorização de mensagens" in pg.locator("dialog.janela[open]").inner_text() and pg.locator("[name=cons-mensagens]").is_checked() is False)
    fechar_janela(pg)
    pg.locator("[name=cons-cadastro]").check()
    pg.locator("[name=cons-mensagens]").check()
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.wait_for_timeout(300)
    caso("Ação no convite: sem declarar 16 anos, não envia e diz o motivo", "convite_cadastrar" not in chamadas(pg) and "16 anos" in pg.locator(".form-convite [role=alert]:visible, .form-convite .erro:visible").first.inner_text())
    pg.get_by_label("Tenho 16 anos ou mais").check()
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.wait_for_selector(".link-proprio")
    d = pedido(pg, "convite_cadastrar")["p_dados"]
    caso("Ação no convite: país e celular vão no cadastro", d["pais"] == "PT" and d["celular"].endswith("912345678"), f"{d['pais']} {d['celular']}")
    caso("Ação no convite: e-mail, CPF, declaração de idade e área vão no cadastro", (d["email"], d["cpf"], d["tem_16_anos"]) == ("joana@exemplo.com.br", "52998224725", True) and bool(d["segmento"]), str({k: d.get(k) for k in ("email", "cpf", "tem_16_anos", "segmento")}))
    caso("Ação no convite: do endereço vai só o CEP, e a data de nascimento não vai", d["cep"] == "13465000" and not {"logradouro", "numero", "complemento", "bairro", "nascimento"} & set(d), str(sorted(d)))
    caso("Ação no convite: as 2 redes vão no cadastro", [r["rede"] for r in d["redes"]] == ["facebook", "instagram"], str(d["redes"]))
    caso("Ação no convite: as 2 autorizações vão no cadastro", d["consentimentos"] == {"cadastro": True, "mensagens": True}, str(d["consentimentos"]))
    url = pg.locator("#meu-link").inner_text()
    pg.get_by_role("button", name="Copiar link").click()
    caso("Ação depois do envio: Copiar link leva o link próprio", pg.evaluate("window.copiado").endswith(url) and pg.locator("[data-copiar]").inner_text() == "Link copiado", url)
    caso("Ação depois do envio: Mandar no WhatsApp abre com o link, destino simulado", url.split("/")[-1] in abrir_zap(ctx, pg.get_by_role("link", name="Mandar no WhatsApp"), fora))
    # você já está na rede: os mesmos 2 botões, com o link que a pessoa já tem
    p = next(x for x in BASE_EX["pessoas"] if x["nome"] == "Paula Souza")
    pg.goto(apoio.BASE + "feira-de-campinas")
    preencher_basico(pg, "Paula Souza", p["celular"][3:])
    escolher_cidade(pg)
    aceitar(pg)
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.wait_for_selector(".link-proprio")
    pg.get_by_role("button", name="Copiar link").click()
    caso("Ação em Você já está na rede: Copiar link leva o link que a pessoa já tem", pg.locator("h1").inner_text().startswith("Você já está na rede") and pg.evaluate("window.copiado").endswith("/paula-souza"))
    caso("Ação em Você já está na rede: Mandar no WhatsApp abre com o link, destino simulado", "paula-souza" in abrir_zap(ctx, pg.get_by_role("link", name="Mandar no WhatsApp"), fora))
    # Meus dados
    pg.goto(apoio.BASE + "paula-souza?meus-dados")
    pg.wait_for_selector("h1:text('Meus dados')")
    pg.get_by_role("button", name="Voltar").click()
    pg.wait_for_selector("h1.chamou")
    caso("Ação em Meus dados: Voltar leva ao convite", pg.locator("h1").inner_text() == "Paula te chamou")
    pg.get_by_role("button", name="Meus dados").click()
    pg.wait_for_selector("h1:text('Meus dados')")
    pg.get_by_label("País do celular").select_option("PT")
    caso("Ação em Meus dados: trocar o país troca a regra do celular", pg.get_by_label("Celular do seu cadastro").get_attribute("placeholder") == "Só números")
    pg.get_by_label("País do celular").select_option("BR")
    pg.get_by_label("Celular do seu cadastro").press_sequentially(p["celular"][3:])
    pg.get_by_text("Apagar o meu cadastro").click()
    pg.get_by_role("button", name="Enviar o pedido").click()
    pg.wait_for_selector("h1:text('Pedido enviado')")
    r = pedido(pg, "titular_pedir")
    caso("Ação em Meus dados: Apagar o meu cadastro manda o pedido e diz o prazo", r["p_tipo"] == "excluir" and "48 horas" in pg.locator("main").inner_text(), str(r["p_tipo"]))
    pg.get_by_role("button", name="Voltar").click()
    pg.wait_for_selector("h1.chamou")
    caso("Ação em Pedido enviado: Voltar leva ao convite", pg.locator("h1").inner_text() == "Paula te chamou")
    # convite desativado, vencido e falha ao abrir
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")
    for codigo, h in (("link_inativo", "Este convite foi desativado"), ("link_vencido", "Este convite venceu")):
        apoio.falhar(pg, convite_abrir=codigo)
        pg.reload()
        pg.wait_for_function("(t) => document.querySelector('main').innerText.includes(t)", arg=h)
        caso(f"Convite: '{h}' diz o que fazer", "Peça um link novo" in pg.locator("main").inner_text() and pg.locator("form").count() == 0)
    apoio.falhar(pg, convite_abrir="sem_resposta")
    pg.reload()
    tentar = pg.get_by_role("button", name="Tentar de novo")
    tentar.wait_for()
    apoio.falhar(pg)
    tentar.click()
    pg.wait_for_selector("h1.chamou")
    caso("Ação no erro do convite: Tentar de novo abre o convite", pg.locator("h1").inner_text() == "Paula te chamou")
    caso("Ações do convite sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    # páginas 404 e de erro: o botão de cada uma
    pasta = RAIZ.parent / "publicacao" / "paginas"
    for arquivo, botao, destino in (("404.html", "Ir para a entrada", apoio.BASE), ("erro.html", "Tentar de novo", apoio.BASE + "a/b/c")):
        ctx, pg = nova_pagina(b)
        vezes, corpo = [], (pasta / arquivo).read_text(encoding="utf-8")
        ctx.route(apoio.BASE + "a/b/c", lambda r: (vezes.append(1), r.fulfill(status=404, content_type="text/html; charset=utf-8", body=corpo))[1])
        pg.goto(apoio.BASE + "a/b/c")
        with pg.expect_navigation():
            pg.get_by_role("link", name=botao).click()
        pg.wait_for_load_state()
        certo = pg.locator("#entrar-ok").count() == 1 if arquivo == "404.html" else len(vezes) == 2
        caso(f"Ação em {arquivo}: {botao}", certo and pg.url.startswith(destino), pg.url)
        ctx.close()


def teste_acoes_convites(b):
    ctx, pg, fora = pagina_espiada(b)
    entrar(pg, "Acesso total")
    ir(pg, "convites")
    pg.locator("[data-acao=criar-link]").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_text("De equipe: cadastra quem vai trabalhar").click()
    pg.wait_for_function("document.querySelector('#lk-perfil option')")
    d.get_by_text("Nomeado: para um evento").click()
    caso("Ação em Criar convite: voltar para Nomeado mostra o dono e esconde o perfil", d.locator("#lk-dono").is_visible() and not d.locator("#lk-perfil").is_visible())
    d.get_by_label("Nome do convite").fill("Renata Lobo")
    usar = d.locator("#lk-slug-r").get_by_role("button", name=re.compile("^Usar "))
    usar.wait_for()
    sugestao = usar.inner_text().replace("Usar ", "")
    usar.click()
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('Livre')")
    caso("Ação em Criar convite: Usar a sugestão preenche o endereço livre", d.get_by_label("Final do link").input_value() == sugestao, sugestao)
    d.get_by_label("Dono do convite").press_sequentially("Paula Souza")
    d.locator(".lk-donos li", has_text="Paula Souza").get_by_role("button", name="Escolher").click()
    d.get_by_role("button", name="Tirar o dono").click()
    caso("Ação em Criar convite: Tirar o dono limpa a escolha", d.locator("[data-escolhido]").inner_text() == "")
    d.get_by_role("button", name="Criar convite").click()
    card = pg.locator(f"[data-link={sugestao}]")
    card.wait_for()
    r = pedido(pg, "link_criar")
    caso("Ação em Criar convite: o convite sai com o endereço da sugestão e sem dono", sugestao in r.values() and "Dono: a campanha" in card.inner_text(), str(r))
    # convite de equipe com outro perfil da lista
    pg.locator("[data-acao=criar-link]").click()
    d.get_by_text("De equipe: cadastra quem vai trabalhar").click()
    pg.wait_for_function("document.querySelector('#lk-perfil option')")
    d.get_by_label("Perfil pedido").select_option(label="Financeiro")
    d.get_by_label("Nome do convite").fill("Equipe de contas")
    pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('Livre')")
    d.get_by_role("button", name="Criar convite").click()
    pg.locator("[data-link=equipe-de-contas]").wait_for()
    caso("Ação em Criar convite: o perfil escolhido fica no convite de equipe", "Perfil escolhido: Financeiro" in pg.locator("[data-link=equipe-de-contas]").inner_text())
    # o endereço que o cartão mostra abre o convite
    endereco = pg.locator("[data-link=feira-de-campinas] .link-endereco").inner_text()
    # o cartão mostra o domínio público; o teste abre o mesmo final de link no servidor daqui
    pg.goto(apoio.BASE + endereco.removeprefix("multipliqueai.com.br/"))
    pg.wait_for_selector("h1.chamou")
    caso("Convites: o endereço do cartão abre o convite", endereco == "multipliqueai.com.br/feira-de-campinas" and pg.url.endswith("/feira-de-campinas") and pg.locator("form.form-convite").count() == 1, endereco)
    caso("Ações de Convites sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    # os convites da organização
    ctx, pg, fora = pagina_espiada(b)
    entrar(pg, "Partido")
    ir(pg, "convites")
    c = pg.locator("[data-link=partido-exemplo]")
    c.locator("[data-copiar]").click()
    caso("Convite de candidatura: Copiar link leva o endereço", pg.evaluate("window.copiado") == "https://multipliqueai.com.br/partido-exemplo")
    c.locator("[data-qr]").click()
    pg.locator("dialog[open] .qr svg").wait_for()
    caso("Convite de candidatura: Mostrar QR abre a janela certa", "QR do convite de candidatura" in pg.locator("dialog[open]").inner_text())
    fechar_janela(pg)
    caso("Convite de candidatura: Mandar no WhatsApp leva o link, com destino simulado", "partido-exemplo" in abrir_zap(ctx, c.locator("a", has_text="Mandar no WhatsApp"), fora))
    caso("Ações dos convites da organização sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_acoes_equipe(b):
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Acesso total")
    ir(pg, "equipe")
    base = contagem(pg)[0]
    pg.locator("[data-acao=incluir-pessoa]").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Nome completo").fill("Lara Teste Regional")
    d.get_by_label("E-mail", exact=True).fill("lara.regional@exemplo.com.br")
    d.get_by_label("Perfil", exact=True).select_option(label="Liderança")
    d.locator("#eq-regiao").select_option(index=1)
    d.locator("#eq-pessoa").press_sequentially("Paula Souza")
    d.locator("[role=option]", has_text="Paula Souza").first.click()
    d.get_by_role("button", name="Incluir", exact=True).click()
    senha = senha_da_janela(pg)
    pg.get_by_role("button", name="Copiar a senha").click()
    caso("Ação em Equipe: Copiar a senha leva a senha da janela", pg.evaluate("window.copiado") == senha)
    concluir_senha(pg)
    r = pedido(pg, "equipe_incluir")
    caso("Ação em Equipe: incluir manda perfil, região e pessoa da rede", all(r.values()) and "pf-renata-lider" in r.values() and "c-renata-1" in r.values(), str({k: v for k, v in r.items() if "acesso" not in k}))
    pg.locator(".rede-topo input").fill("lara teste")
    pg.wait_for_function("document.querySelectorAll('.conteudo tbody tr').length === 1")
    caso("Ação em Equipe: a busca acha pelo nome", contagem(pg) == (1, base + 1))
    pg.locator(".conteudo .linha-abrir").click()
    caso("Ação em Equipe: o nome abre o acesso, com a pessoa da rede", "Paula Souza" in d.inner_text() and "lara.regional@exemplo.com.br" in d.inner_text())
    d.locator("#ac-perfil").select_option(label="Financeiro")
    d.locator("#ac-regiao").select_option("")
    d.get_by_role("button", name="Gravar o acesso").click()
    pg.wait_for_function("document.querySelector('.conteudo tbody').innerText.includes('Financeiro')")
    r = pedido(pg, "equipe_mudar")
    caso("Ação em Equipe: Gravar o acesso manda perfil e região", any(isinstance(v, dict) and v.get("perfil") == "pf-renata-fin" and v.get("regiao") is None for v in r.values()), str(r))
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
    pg.locator(".conteudo .linha-abrir").click()
    d.get_by_role("button", name="Desativar").click()
    pg.wait_for_function("document.querySelector('.conteudo tbody').innerText.includes('Desativado')", timeout=12000)
    caso("Ação em Equipe: Desativar grava depois do aviso", True)
    pg.locator(".conteudo .linha-abrir").click()
    d.get_by_role("button", name="Reativar").click()
    pg.wait_for_function("!document.querySelector('.conteudo tbody').innerText.includes('Desativado')")
    caso("Ação em Equipe: Reativar volta o acesso para Ativo", "Ativo" in pg.locator(".conteudo tbody").inner_text())
    # perfil: tela, permissão e nome
    ir(pg, "perfis")
    pg.locator(".perfil-cartao", has_text="Financeiro").get_by_role("button", name="Mudar perfil").click()
    d.get_by_label("Convites", exact=True).check()
    continuar(pg)
    d.locator("[name=editar]").uncheck()
    d.get_by_role("button", name="Gravar o perfil").click()
    aviso(pg, "Perfil gravado")
    r = next(v for v in pedido(pg, "perfil_mudar").values() if isinstance(v, dict))
    caso("Ação em Mudar perfil: a tela marcada e a permissão tirada vão no pedido", "convites" in r["destinos"] and r["editar"] is False and "Convites" in pg.locator(".perfil-cartao", has_text="Financeiro").inner_text(), str(r))
    caso("Ações de Equipe sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    # organização: Acessos e Perfis
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Partido")
    ir(pg, "acessos")
    base = contagem(pg)[0]
    pg.locator("[data-acao=incluir-pessoa]").click()
    d = pg.locator("dialog.janela[open]")
    caso("Acessos da organização: Incluir pessoa sem região nem pessoa da rede", d.locator("#eq-regiao, #eq-pessoa").count() == 0)
    d.get_by_label("Nome completo").fill("Nilo Teste Partido")
    d.get_by_label("E-mail", exact=True).fill("nilo.partido@exemplo.com.br")
    d.get_by_role("button", name="Incluir", exact=True).click()
    senha_da_janela(pg)
    concluir_senha(pg)
    pg.wait_for_function("(n) => +document.querySelector('.rede-topo [data-total]').dataset.total === n", arg=base + 1)
    caso("Acessos da organização: Incluir pessoa entra na lista, com a senha 1 vez", True)
    pg.locator(".rede-topo input").fill("nilo")
    pg.wait_for_function("document.querySelectorAll('.conteudo tbody tr').length === 1")
    caso("Acessos da organização: a busca acha pelo nome", contagem(pg) == (1, base + 1))
    limpar_filtros(pg)
    toque(pg, "ativo")
    caso("Acessos da organização: filtro Ativos", contagem(pg)[0] == pg.locator(".conteudo tbody tr").count())
    toque(pg, "ativo")
    escolher_filtro(pg, "perfil", "Acesso total")
    caso("Acessos da organização: filtro Perfil", contagem(pg)[0] == pg.locator(".conteudo tbody tr").count() >= 1)
    limpar_filtros(pg)
    pg.locator(".conteudo .linha-abrir", has_text="Nilo").click()
    caso("Acessos da organização: o nome abre o acesso, com perfil, senha e desativar", d.locator("#ac-perfil").count() == 1 and d.locator("#ac-regiao").count() == 0 and d.get_by_role("button", name="Gerar senha nova").count() == 1 and d.get_by_role("button", name="Desativar").count() == 1)
    fechar_janela(pg)
    ir(pg, "perfis")
    base = contagem(pg)[0]
    pg.get_by_role("button", name="Criar perfil").click()
    caixas = d.locator("[name=destino]").count()
    d.get_by_label("Nome do perfil").fill("Apoio de sede")
    d.get_by_label("Candidaturas", exact=True).check()
    continuar(pg)
    permissoes = d.locator(".permissao").count()
    d.get_by_role("button", name="Criar perfil").click()
    novo = pg.locator(".perfil-cartao", has_text="Apoio de sede")
    novo.wait_for()
    caso("Perfis da organização: Criar perfil com 5 telas e 3 permissões para escolher", (caixas, permissoes, contagem(pg)[0]) == (5, 3, base + 1), str((caixas, permissoes)))
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
    novo.get_by_role("button", name="Mudar perfil").click()
    d.get_by_label("Nome do perfil").fill("Apoio da sede nova")
    d.get_by_role("button", name="Gravar o perfil").click()
    pg.locator(".perfil-cartao", has_text="Apoio da sede nova").wait_for()
    caso("Perfis da organização: Mudar perfil grava o nome", True)
    caso("Ações de Acessos da organização sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_acoes_gastos(b):
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Acesso total")
    ir(pg, "gastos")
    base = contagem(pg)[0]
    pg.locator(".rede-topo input").fill("lúcia")
    pg.wait_for_function("document.querySelectorAll('.conteudo tbody tr').length === 1")
    caso("Ação em Gastos: a busca acha pela pessoa", contagem(pg) == (1, base))
    limpar_filtros(pg)
    tipo = "Aluguel de espaço para comitê ou evento"
    escolher_filtro(pg, "tipo", tipo)
    caso("Ação em Gastos: filtro Tipo", contagem(pg)[0] == pg.locator(".conteudo tbody tr", has_text=tipo).count() == 1)
    limpar_filtros(pg)
    # incluir com pessoa e prestação de contas
    pg.locator("[data-acao=incluir-gasto]").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#gs-tipo").select_option(label=tipo)
    d.locator("#gs-pessoa").press_sequentially("Paula Souza")
    d.locator("[role=option]", has_text="Paula Souza").first.click()
    d.get_by_label("Valor combinado").press_sequentially("77700")
    d.locator("#gs-spce").check()
    d.get_by_role("button", name="Incluir gasto").click()
    linha = pg.locator(".conteudo tbody tr", has_text="777,00")
    linha.wait_for()
    r = next(v for v in pedido(pg, "gasto_incluir").values() if isinstance(v, dict))
    caso("Ação em Incluir gasto: tipo, quem recebe, valor e prestação de contas vão no pedido", (r["tipo_gasto"], r["pessoa"], r["valor_combinado"], r["lancado_spce"]) == ("espaco", "c-renata-1", 777, True), str(r))
    # corrigir o tipo e aprovar
    linha.locator(".linha-abrir").click()
    d.get_by_role("button", name="Corrigir").click()
    d.locator("#cg-tipo").select_option("coordenacao")
    d.get_by_role("button", name="Gravar a correção").click()
    aviso(pg, "Gasto corrigido")
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
    caso("Ação em Corrigir gasto: o tipo novo aparece na lista", "Coordenação" in linha.inner_text())
    linha.locator(".linha-abrir").click()
    d.get_by_role("button", name="Aprovar").click()
    pg.wait_for_function("document.querySelector('dialog[open] [role=alert]').textContent.trim()")
    caso("Ação em Gasto: quem registra não aprova o próprio gasto, e a janela diz o motivo", "A aprovar" in linha.inner_text(), d.locator("[role=alert]").first.inner_text())
    fechar_janela(pg)
    linha = pg.locator(".conteudo tbody tr", has_text="Impulsionamento")
    linha.locator(".linha-abrir").click()
    d.get_by_role("button", name="Aprovar").click()
    aviso(pg, "Gasto aprovado")
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
    caso("Ação em Gasto: Aprovar muda a situação", "Aprovado" in linha.inner_text())
    linha.locator(".linha-abrir").click()
    caso("Ação em Gasto: depois de aprovar, sem Aprovar nem Corrigir", d.get_by_role("button", name="Aprovar").count() == 0 and d.get_by_role("button", name="Corrigir").count() == 0)
    d.get_by_role("button", name="Registrar pagamento").click()
    pagina = d.locator(".janela-pagina:not([hidden])")
    pagina.locator("#pg-data").fill("2026-12-01")
    pagina.locator("#pg-forma").select_option("transferencia")
    pagina.get_by_label("Valor pago").fill("")
    pagina.get_by_label("Valor pago").press_sequentially("20000")
    pagina.get_by_role("button", name="Registrar pagamento").click()
    aviso(pg, "Pagamento de")
    r = next(v for v in pedido(pg, "pagamento_incluir").values() if isinstance(v, dict))
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
    caso("Ação em Registrar pagamento: data, forma e valor vão no pedido, e o resto fica a pagar", r == {"data": "2026-12-01", "forma": "transferencia", "valor": 200} and "1.050,50" in linha.inner_text(), str(r))
    # as listas dos totais e de cada pessoa: busca, tipo, situação e abrir
    def conferir_lista(nome, com_situacao):
        lista = d.locator(".lista")
        quantos = lambda: int(d.locator("[data-total]").get_attribute("data-total"))
        d.locator("[data-total]").wait_for()
        total = quantos()
        filtro_da_lista(lista, "Tipo").select_option("coordenacao")
        pg.wait_for_function("(n) => +document.querySelector('dialog[open] [data-total]').dataset.total < n", arg=total)
        n = quantos()
        caso(f"{nome}: filtro Tipo", 0 < n == lista.locator("tbody tr").count() < total, f"{n} de {total}")
        filtro_da_lista(lista, "Tipo").select_option("")
        pg.wait_for_function("(n) => +document.querySelector('dialog[open] [data-total]').dataset.total === n", arg=total)
        filtro_da_lista(lista, "Situação").select_option(com_situacao[0])
        pg.wait_for_function("(n) => +document.querySelector('dialog[open] [data-total]').dataset.total === n", arg=com_situacao[1](total))
        caso(f"{nome}: filtro Situação", True, f"{quantos()} de {total}")
        filtro_da_lista(lista, "Situação").select_option("")
        pg.wait_for_function("(n) => +document.querySelector('dialog[open] [data-total]').dataset.total === n", arg=total)
        lista.locator("input[type=search]").fill("paula")
        pg.wait_for_function("[...document.querySelectorAll('dialog[open] .lista tbody tr')].every((e) => e.innerText.includes('Paula'))")
        caso(f"{nome}: a busca acha pela pessoa", lista.locator("tbody tr").count() >= 1)
        lista.locator(".linha-abrir").first.click()
        d.locator(".janela-pagina:not([hidden]) .ficha-dados").wait_for()
        caso(f"{nome}: a linha abre o gasto na mesma janela", pg.locator("dialog.janela[open]").count() == 1 and "Registrado por" in d.locator(".janela-pagina:not([hidden])").inner_text())
        pg.keyboard.press("Escape")
        d.locator("[data-total]").wait_for()
        caso(f"{nome}: Esc no gasto volta à lista", lista.locator("tbody tr").count() >= 1)
        fechar_janela(pg)
    pg.locator(".conteudo .numeros button.numero").first.click()
    d.locator("[data-soma]").wait_for()
    conferir_lista("Lista do total Combinado", ("a_aprovar", lambda t: 1))
    pg.locator("[data-ver=pessoa]").click()
    esperar_rede(pg)
    pg.locator(".conteudo .linha-abrir", has_text="Paula").click()
    conferir_lista("Gastos de uma pessoa", ("aprovado", lambda t: t - 1))
    caso("Ações de Gastos sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_gravacao_sem_resposta(b):
    """a resposta da gravação se perde: 1 chamada, a tela diz o que houve, e repetir não grava 2 vezes"""
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Acesso total")
    ir(pg, "gastos")
    base = contagem(pg)[0]
    vezes = lambda nome: pg.evaluate("(n) => (window.pedidos || []).filter((p) => p[0] === n).length", nome)

    def incluir(reais):
        pg.locator("[data-acao=incluir-gasto]").click()
        d = pg.locator("dialog.janela[open]")
        d.locator("#gs-tipo").select_option("outros")
        d.get_by_label("Valor combinado").press_sequentially(reais)
        d.get_by_role("button", name="Incluir gasto").click()
        return d

    for codigo, situacao in (("gravou:rede", "o banco gravou e a resposta se perdeu"), ("rede", "o pedido não chegou ao banco")):
        antes = vezes("gasto_incluir")
        apoio.falhar(pg, gasto_incluir=codigo)
        d = incluir("12345" if codigo == "rede" else "54321")
        pg.wait_for_function("document.querySelector('dialog[open] [role=alert]').textContent.trim()")
        texto = d.locator("[role=alert]").last.inner_text()
        caso(f"Gravação sem resposta ({situacao}): 1 chamada só", vezes("gasto_incluir") == antes + 1)
        caso(f"Gravação sem resposta ({situacao}): a janela diz que pode ter gravado e que repetir não duplica", "pode ter sido gravado" in texto and "não grava 2 vezes" in texto, texto)
        apoio.falhar(pg)
        d.get_by_role("button", name="Incluir gasto").click()
        aviso(pg, "incluído")
        base += 1
        pg.wait_for_function("(n) => document.querySelector('.contagem .total')?.dataset.total === String(n)", arg=base)
        caso(f"Gravação sem resposta ({situacao}): depois de repetir, 1 gasto a mais", contagem(pg)[0] == base)

    # gravação que sai com o aviso: a falha oferece "Tentar de novo"
    ir(pg, "metas")
    cartao = pg.locator(".meta-item", has=pg.get_by_role("button", name="Tirar", exact=True)).first
    metas = contagem(pg)[0]
    antes = vezes("meta_tirar")
    apoio.falhar(pg, meta_tirar="rede")
    cartao.get_by_role("button", name="Tirar", exact=True).click()
    aviso(pg, "pode ter sido gravado")
    caso("Gravação sem resposta no aviso: 1 chamada e a meta continua na tela", vezes("meta_tirar") == antes + 1 and pg.locator(".meta-item.saindo").count() == 0)
    apoio.falhar(pg)
    pg.locator(".avisos").get_by_role("button", name="Tentar de novo").click()
    pg.wait_for_function("(n) => document.querySelector('.contagem .total')?.dataset.total === String(n)", arg=metas - 1)
    caso("Gravação sem resposta no aviso: Tentar de novo tira a meta", contagem(pg)[0] == metas - 1)
    ctx.close()


def teste_numeros_e_rotulos(b):
    """número que abre a lista dele, rótulo com a medida e falha que não vira lista vazia"""
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Acesso total")
    soma = pg.locator("[data-soma-dias]")
    n = numero_do_texto(soma.inner_text())
    soma.click()
    caso("Hoje: a soma dos 30 dias abre a lista com o mesmo total", total_da_janela(pg)[0] == n, f"{n}")
    fechar_janela(pg)
    fontes = pg.locator(".fontes button").all_inner_texts()
    caso("Hoje: cada fonte diz a medida", bool(fontes) and all(re.search(r"pessoas? em 14 dias", t) for t in fontes), str(fontes))
    pg.locator(".recentes .linha-abrir").first.click()
    pg.locator("dialog[open] .trilha button").first.click()
    d = pg.locator("dialog[open]")
    d.locator("[data-rede]").wait_for()
    rede = numero_do_texto(d.locator("[data-rede]").inner_text())
    d.locator("[data-rede]").click()
    pg.wait_for_function("document.querySelector('dialog[open] .janela-pagina:not([hidden]) .lista-resumo .total')")
    total = int(pg.locator("dialog[open] .janela-pagina:not([hidden]) .lista-resumo .total").get_attribute("data-total"))
    caso("Ficha: Rede desta pessoa abre a lista com o mesmo total", total == rede, f"{total} e {rede}")
    while pg.locator("dialog.janela[open]").count():
        pg.keyboard.press("Escape")
    # região que não carregou: o acesso guarda a região que tem
    apoio.falhar(pg, regiao_listar="servidor")
    ir(pg, "equipe")
    pg.locator(".conteudo tbody tr", has_text="Liderança").first.locator(".linha-abrir").click()
    caso("Equipe: sem a lista de regiões, a janela diz que ela não carregou", d.locator("[data-sem-regioes]").count() == 1 and d.locator("#ac-regiao").count() == 0)
    d.get_by_role("button", name="Gravar o acesso").click()
    aviso(pg, "Acesso gravado")
    r = pedido(pg, "equipe_mudar")
    caso("Equipe: sem a lista de regiões, a região não vai no pedido", "regiao" not in r["p_dados"], str(r))
    ir(pg, "metas")
    pg.locator("[data-acao=incluir-meta]").click()
    d.locator("[data-escolha] .erro").wait_for()
    caso("Metas: sem a lista de regiões, a janela diz que ela não carregou", "não carregaram" in d.locator("[data-escolha]").inner_text())
    ctx.close()
    # a ficha diz o nome de toda rede social da lista do banco
    corpo = re.sub(r'"rede":"facebook","identificador":"([^"]+)"', lambda m: '"rede":"telegram","identificador":"%s"' % m[1].replace(".", "_"), (apoio.RAIZ / "exemplo" / "base.json").read_text(encoding="utf-8"))
    ctx, pg = nova_pagina(b, 1366, 900)
    ctx.route(re.compile(r"/exemplo/base\.json"), lambda r: r.fulfill(status=200, body=corpo, content_type="application/json; charset=utf-8"))
    entrar(pg, "Acesso total")
    ir(pg, "rede?visao=lista&rede=telegram")
    pg.locator(".conteudo tbody .linha-abrir").first.click()
    pg.locator("dialog[open] .ficha-dados").wait_for()
    caso("Ficha: a rede social aparece com o nome, e não com a chave", "Telegram" in pg.locator("dialog[open]").inner_text() and "telegram" not in pg.locator("dialog[open] .linhas-simples li > span:first-child").all_inner_texts())
    ctx.close()


def teste_perfil_sem_nomes(b):
    """perfil sem a permissão de ver dados pessoais: nem a busca nem o link dizem quem é a pessoa"""
    ctx, pg, _ = pagina_espiada(b)
    gestao = json.loads((RAIZ / "exemplo" / "gestao.json").read_text(encoding="utf-8"))
    next(p for p in gestao["perfis"] if p["id"] == "pf-renata-fin")["destinos"] = ["inicio", "pessoas", "mapa", "gastos"]
    ctx.route(apoio.BASE + "exemplo/gestao.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(gestao)))
    entrar(pg, "Financeiro")
    pg.locator(".conteudo .numero").first.click()
    total_da_janela(pg)
    d = pg.locator("dialog[open]")
    caso("Sem ver nomes: a lista de um número não tem busca por nome", not d.locator("input[type=search]").first.is_visible())
    d.locator("tbody .linha-abrir").first.click()
    d.locator(".ficha-dados").wait_for()
    caso("Sem ver nomes: a ficha não mostra o link de quem convidou", "Entrou pelo link" not in d.inner_text() and "Entrada" in d.inner_text())
    while d.count():
        pg.keyboard.press("Escape")
    ir(pg, "rede?visao=lista")
    pg.wait_for_function("document.querySelector('.conteudo tbody tr') && document.querySelector('.rede-busca').hidden")
    caso("Sem ver nomes: a Rede não tem busca por nome", not pg.locator(".rede-busca").is_visible())
    caso("Sem ver nomes: a lista não tem a coluna de quem trouxe", "Quem trouxe" not in pg.locator(".conteudo thead").inner_text())
    ir(pg, "rede?visao=lista&busca=Paula")
    pg.wait_for_function("!location.hash.includes('busca') && document.querySelector('.conteudo tbody tr')")
    caso("Sem ver nomes: o endereço com um nome perde o filtro", contagem(pg)[0] == 160, str(contagem(pg)))
    chamadas(pg)
    pg.keyboard.press("Control+k")
    d.locator("#busca-tudo").fill("Paula")
    pg.wait_for_function("document.querySelector('dialog[open] .retorno').textContent.includes('não vê nomes')")
    caso("Sem ver nomes: a busca diz o motivo e não pergunta ao banco", "pessoas_listar" not in chamadas(pg))
    # app recém-aberto, sem nenhuma lista lida: nome que existe e nome que não existe dão a mesma resposta
    respostas = []
    for nome in ("Paula", "Zuleica Xavante"):
        ir(pg, "hoje")
        pg.reload()
        pg.wait_for_selector(".conteudo .numero")
        pg.keyboard.press("Control+k")
        d.locator("#busca-tudo").fill(nome)
        pg.wait_for_function("(() => { const t = document.querySelector('dialog[open] .retorno').textContent; return t && !t.startsWith('Buscando'); })()")
        respostas.append(d.inner_text())
        pg.keyboard.press("Escape")
    caso("Sem ver nomes: a busca responde igual para quem está e para quem não está na rede", respostas[0] == respostas[1] and "não vê nomes" in respostas[0], str(respostas))
    totais = []
    for nome in ("Paula", "Zuleica"):
        pg.goto(apoio.BASE + "app/app.html?r=" + nome[:2] + "#/rede?visao=lista&busca=" + nome)
        pg.wait_for_function("!location.hash.includes('busca') && document.querySelector('.conteudo tbody tr')")
        totais.append(contagem(pg)[0])
    caso("Sem ver nomes: abrir o app já com um nome no endereço não diz quem está na rede", totais == [160, 160], str(totais))
    ctx.close()


# código HTML em todo texto que uma pessoa pode digitar: nomes, rótulos, frases e valores do histórico
TEXTO_DE_GENTE = {"nome", "nome_urna", "nome_completo", "marca_nome", "responsavel_nome", "partido_sigla", "rotulo", "perfil", "cargo", "numero", "identificador", "parceiro", "texto", "para",
                  "de", "nota", "convite_texto", "motivo", "descricao", "segmento"}
FURO = """ <img src=x onerror="window.furo=1"><b class='furo'>'"&"""


def com_furo(o, chave="", tudo=False):
    """tudo: dentro de nomes de exibição e do detalhe do histórico, todo texto recebe o código"""
    tudo = tudo or chave in ("nomes_exibicao", "textos_convite", "detalhe")
    if isinstance(o, dict):
        return {k: com_furo(v, k, tudo) for k, v in o.items()}
    if isinstance(o, list):
        return [com_furo(v, chave, tudo) for v in o]
    return o + FURO if isinstance(o, str) and (tudo or chave in TEXTO_DE_GENTE) else o


def teste_texto_com_codigo(b):
    """todo texto do banco traz código HTML: a tela mostra as letras e nenhum elemento nasce dele"""
    import json
    corpos = {f: json.dumps(com_furo(json.loads((apoio.RAIZ / "exemplo" / f"{f}.json").read_text(encoding="utf-8")))) for f in ("base", "gestao")}
    escritas = [0]

    def limpa(pg, onde):
        pg.wait_for_timeout(120)
        r = pg.evaluate("[document.querySelectorAll('img[src=x], .furo').length, window.furo || 0, document.body.textContent.split('<img src=x').length - 1]")
        escritas[0] += r[2]
        caso(f"Texto com código, {onde}: nenhum elemento nasce do texto", r[:2] == [0, 0], str(r))

    def pagina():
        ctx, pg = nova_pagina(b, 1366, 900)
        for f, corpo in corpos.items():
            ctx.route(re.compile(rf"/exemplo/{f}\.json"), lambda r, _, c=corpo: r.fulfill(status=200, body=c, content_type="application/json; charset=utf-8"))
        return ctx, pg

    ctx, pg = pagina()
    for slug in ("paula-souza", "joao-mendes"):
        pg.goto(apoio.BASE + slug)
        pg.wait_for_selector("h1.chamou")
        limpa(pg, f"convite {slug}")
    ctx.close()
    da_campanha = ["hoje", "rede", "rede?visao=rede", "rede?visao=rede&rede_de=c-renata-1", "rede?visao=lista&grupo=liderancas", "rede?visao=pedidos", "rede?visao=mapa&cidade=3509502", "rede?visao=regioes", "convites", "gestao", "equipe",
                   "perfis", "metas", "aliados", "simular", "gastos", "gastos?por=pessoa", "historico", "planilhas", "ajustes", "frente"]
    for email, acesso, rotas in (("total@exemplo.com.br", "Renata Lobo", da_campanha), ("lideranca@exemplo.com.br", None, ["hoje", "rede", "convites"]),
                                 ("partido@exemplo.com.br", None, ["candidaturas", "convites", "gestao", "acessos", "perfis", "historico", "marca"]),
                                 ("plataforma@exemplo.com.br", "Plataforma", ["organizacoes", "gestao", "plataforma_admins", "plataforma_acessos", "plataforma_acessos?alvo=c-renata", "plataforma_historico"])):
        ctx, pg = pagina()
        pg.goto(apoio.BASE + "app/entrar.html")
        pg.get_by_label("E-mail").fill(email)
        pg.locator("#senha").fill("exemplo-2026")
        pg.locator("#entrar-ok").click()
        pg.wait_for_selector(".cartao-acesso, .conteudo h1")
        limpa(pg, f"{email}, escolha do acesso")
        if pg.locator(".cartao-acesso").count():
            pg.locator(".cartao-acesso", has_text=acesso).first.click()
        esperar_tela(pg)
        for rota in rotas:
            ir(pg, rota)
            pg.wait_for_function("!document.querySelector('.conteudo [aria-busy=true]')")
            limpa(pg, f"{email}, {rota}")
            # o detalhe da 1ª linha: ficha, acesso, perfil, gasto, registro
            linha = pg.locator(".conteudo .linha-abrir:visible")
            if linha.count() and not pg.locator("dialog.janela[open]").count():
                linha.first.click()
                pg.wait_for_timeout(400)  # abre a janela ou a árvore da pessoa
                limpa(pg, f"{email}, {rota}, depois de tocar na 1ª linha")
            if pg.locator("dialog.janela[open]").count():
                pg.reload()
                esperar_tela(pg)
        caso(f"Texto com código, {email}: sem erro de console", not pg.erros, "; ".join(pg.erros)[:300])
        ctx.close()
    caso("Texto com código: as letras aparecem na tela, como texto", escritas[0] > 200, str(escritas[0]))


def ficha_de(pg, pid):
    """abre a ficha pela linha da Lista e devolve a janela"""
    pg.locator(f".conteudo tr[data-k='{pid}'] .linha-abrir").click()
    d = pg.locator("dialog.janela[open]")
    d.locator(".ficha-dados").wait_for()
    return d


def teste_mensagens(b):
    """quem não autorizou mensagens não aparece em nenhum ponto de contato, em nenhum perfil"""
    por_id = {p["id"]: p for p in BASE_EX["pessoas"]}
    perfis = [("Acesso total", lambda pg: entrar(pg, "Acesso total"), "c-renata", {}, True, True), ("Liderança", lambda pg: entrar(pg, "Liderança"), "c-renata", {"raiz": "c-renata-1"}, True, True),
              ("Sem nomes", lambda pg: entrar_por(pg, "semnomes@exemplo.com.br"), "c-caio", {}, False, True), ("Consulta", lambda pg: entrar_por(pg, "consulta@exemplo.com.br"), "c-caio", {}, True, False)]
    for perfil, abrir, camp, f, ve, contata in perfis:
        ctx, pg, _ = pagina_espiada(b)
        abrir(pg)
        esperar_tela(pg)
        # Hoje: a ação de mensagem conta e lista só quem autorizou
        ir(pg, "hoje")
        textos = pg.locator(".fazer li b").all_inner_texts()
        caso(f"{perfil}: Hoje não manda mensagem sem falar da autorização", all("autoriz" in t for t in textos if re.match("Chame|Dê boas", t)), str(textos))
        for li in pg.locator(".fazer li", has_text=re.compile("autoriz")).all():
            t = li.locator("b").inner_text()
            espera = [p for p in pessoas_do_exemplo(camp, grupo="sem_contato" if t.startswith("Chame") else "novos_7d", **f) if autorizou(p)]
            li.locator("button").click()
            total = total_da_janela(pg)[0]
            caso(f"{perfil}: {t} = lista = conta em Python", total == len(espera) == int(re.search(r"\d+", t).group()) and pg.locator("dialog[open] .sem-mensagem").count() == 0, f"{total} x {len(espera)}")
            fechar_janela(pg)
        # Rede: o filtro nas 2 pontas, e a linha de quem não autorizou diz isso
        for v, nome in (("mensagens", "Autorizou"), ("sem_mensagens", "Não autorizou")):
            espera = pessoas_do_exemplo(camp, mensagens=v, **f)
            abrir_rede(pg, f"visao=lista&mensagens={v}")
            marcadas = pg.locator(".conteudo tbody .sem-mensagem").count()
            caso(f"{perfil}: filtro {nome} = conta em Python, com a marca em cada linha", contagem(pg)[0] == len(espera) > 0 and marcadas == (0 if v == "mensagens" else pg.locator(".conteudo tbody tr").count()), f"{contagem(pg)} x {len(espera)}, {marcadas} marcas")
            etiqueta = f"Autorização de mensagens: {nome}"
            caso(f"{perfil}: etiqueta {etiqueta}, com o x", pg.locator(".chips .chip").inner_text().startswith(etiqueta) and pg.locator(".chips .chip button").get_attribute("aria-label") == f"Tirar o filtro {etiqueta}")
        # as fichas: 3 sem autorização e 1 com
        ids = pg.locator(".conteudo tbody tr").evaluate_all("(l) => l.slice(0, 3).map((x) => x.dataset.k)")
        for pid in ids:
            d = ficha_de(pg, pid)
            links = d.locator("a[href*='wa.me'], a[href*='t.me']").count()
            aviso_ = d.locator("[data-sem-mensagem]")
            caso(f"{perfil}, ficha sem autorização: sem link de conversa" + (", com o aviso no lugar" if ve else ""), not autorizou(por_id[pid]) and links == 0 and (aviso_.count() == 1 and aviso_.inner_text() == "Não autorizou mensagens" if ve else True), f"{links} links")
            bt = d.get_by_role("button", name="Registrar contato feito")
            caso(f"{perfil}, ficha: registrar contato só para quem pode", bt.count() == int(contata))
            if contata:
                bt.click()
                corpo = d.locator(".janela-pagina:not([hidden])")
                tipos = corpo.get_by_label("Como foi o contato").locator("option").all_inner_texts()
                caso(f"{perfil}, contato com quem não autorizou: sem Mensagem, com o motivo", tipos == ["Escolha", "Ligação", "Visita", "Evento"] and "não autorizou mensagens" in corpo.inner_text(), str(tipos))
                pg.keyboard.press("Escape")
            fechar_janela(pg)
        pg.locator(".chips .chip button").click()
        esperar_rede(pg)
        caso(f"{perfil}: o x tira o filtro", contagem(pg)[0] == len(pessoas_do_exemplo(camp, **f)) and "mensagens=" not in pg.url)
        abrir_rede(pg, "visao=lista&mensagens=mensagens")
        d = ficha_de(pg, pg.locator(".conteudo tbody tr").first.get_attribute("data-k"))
        caso(f"{perfil}, ficha com autorização: o botão abre a conversa" if ve else f"{perfil}, ficha com autorização: sem ver o celular, sem botão", d.locator("a[href^='https://wa.me/']").count() == int(ve) and d.locator("[data-sem-mensagem]").count() == 0)
        fechar_janela(pg)
        if contata:
            # em volume: 1 pessoa sem autorização na escolha tira Mensagem da lista
            abrir_rede(pg, "visao=lista")
            linhas = pg.locator(".conteudo tbody tr")
            sem = linhas.filter(has=pg.locator(".sem-mensagem")).first
            com = linhas.filter(has_not=pg.locator(".sem-mensagem")).first
            com.locator("input").check()
            pg.locator(".barra-acao").get_by_role("button", name="Registrar contato feito").click()
            tipos = d.get_by_label("Como foi o contato").locator("option").all_inner_texts()
            caso(f"{perfil}, em volume: com autorização, Mensagem está na lista", "Mensagem" in tipos)
            fechar_janela(pg)
            sem.locator("input").check()
            pg.locator(".barra-acao").get_by_role("button", name="Registrar contato feito").click()
            tipos = d.get_by_label("Como foi o contato").locator("option").all_inner_texts()
            caso(f"{perfil}, em volume: 1 sem autorização tira Mensagem e a tela diz quantas", "Mensagem" not in tipos and "1 pessoa escolhida não autorizou mensagens." in d.inner_text(), d.inner_text()[:200])
            fechar_janela(pg)
        caso(f"{perfil}: mensagens sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()


def teste_mensagens_filtros(b):
    """o filtro nas 3 visões, sozinho e com outro, pelo endereço e por Mais filtros"""
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    conferir_filtro(pg, "Autorizou mensagens", "&mensagens=mensagens", mensagens="mensagens")
    conferir_filtro(pg, "Não autorizou, sem contato e Campinas", "&mensagens=sem_mensagens&grupo=sem_contato&cidade=3509502", mensagens="sem_mensagens", grupo="sem_contato", cidade="3509502")
    abrir_rede(pg, "visao=lista")
    mais_filtros(pg, consentimento="sem_mensagens")
    caso("Mais filtros: Autorização de mensagens liga o filtro e vai no endereço", "mensagens=sem_mensagens" in pg.url and contagem(pg)[0] == len(pessoas_do_exemplo(mensagens="sem_mensagens")))
    with pg.expect_download() as d:
        pg.locator("[data-baixar]").click()
    linhas = linhas_csv(baixado(d.value))
    i = linhas[0].split(";").index("Autorizou mensagens")
    caso("Planilha: a coluna da autorização, com o filtro", len(linhas) - 1 == contagem(pg)[0] and {x.split(";")[i] for x in linhas[1:]} == {"Não"}, linhas[1][:200])
    ctx.close()


def teste_mensagens_banco_antigo(b):
    """banco sem as migrações 60 a 63: a tela conta de novo, esconde o que o banco não faz e a ficha confere pelas autorizações"""
    ctx, pg = nova_pagina(b, 1366, 900)
    js = (RAIZ / "js" / "exemplo" / "servidor.js").read_text(encoding="utf-8")
    alvo = "  return r === undefined ? null : structuredClone(r);"
    assert alvo in js
    antigo = """  const velho = structuredClone(r ?? null);
  for (const l of [velho, ...(velho?.linhas || []), ...(velho?.ultimas || []), ...(velho?.diretas || [])]) if (l && typeof l === 'object') delete l.mensagens;
  if (nome === 'listas_cadastro') delete velho.autorizacoes;
  if (nome === 'gasto_listar') delete velho.muda_spce;
  if (nome === 'meta_listar') velho.forEach((m) => { delete m.entradas_7d; delete m.dias_restantes; });
  if (nome === 'inicio' && velho.acoes) {
    const v = (k) => velho.numeros.find((n) => n.chave === k).valor;
    velho.acoes = velho.acoes.filter((a) => !a.filtro).concat({ chave: 'sem_contato', valor: v('sem_contato'), texto: `Chame ${v('sem_contato')} pessoas sem contato registrado.` }).slice(-3);
    if (velho.meta) velho.meta = { pessoas: velho.meta.pessoas, valor: velho.meta.valor };
  }
  return velho;"""
    ctx.route(apoio.BASE + "js/exemplo/servidor.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body=js.replace(alvo, antigo)))
    entrar(pg, "Acesso total")
    ir(pg, "hoje")
    n = sum(autorizou(p) for p in pessoas_do_exemplo(grupo="sem_contato"))
    li = pg.locator(".fazer li", has_text="Chame")
    caso("Banco antigo, Hoje: a ação conta só quem autorizou", li.locator("b").inner_text() == f"Chame {n} pessoas sem contato que autorizaram mensagens.", li.inner_text())
    caso("Banco antigo, Hoje: a meta fica sem o ritmo do prazo", "Até o prazo" not in pg.locator(".rede-texto").inner_text())
    li.locator("button").click()
    caso("Banco antigo, Hoje: a lista dá o mesmo número", total_da_janela(pg)[0] == n)
    fechar_janela(pg)
    abrir_rede(pg, "visao=lista")
    na_tela = pg.locator(".conteudo tbody tr").evaluate_all("(l) => l.map((x) => x.dataset.k)")
    pid = next(p["id"] for p in pessoas_do_exemplo(mensagens="sem_mensagens") if p["id"] in na_tela)
    d = ficha_de(pg, pid)
    caso("Banco antigo, ficha: sem botão, com o aviso", d.locator("a[href*='wa.me']").count() == 0 and d.locator("[data-sem-mensagem]").count() == 1)
    fechar_janela(pg)
    pg.locator("[data-mais]").click()
    d.locator("#mf-consentimento").wait_for()
    caso("Banco antigo, Mais filtros: só a opção que o banco conhece", d.locator("#mf-consentimento option").all_inner_texts() == ["Todos", "Autorizou"])
    fechar_janela(pg)
    ir(pg, "gastos")
    pg.locator(".conteudo tbody .linha-abrir").first.click()
    d.locator("[data-spce]").wait_for()
    caso("Banco antigo, gasto: a marca aparece e não muda", d.get_by_role("button", name=re.compile("lançado|lançamento")).count() == 0)
    fechar_janela(pg)
    ir(pg, "metas")
    caso("Banco antigo, Metas: a tela fica como antes", pg.locator("[data-ritmo]").count() == 0 and pg.locator(".meta-item").count() > 0)
    caso("Banco antigo sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_selecao_a_vista(b):
    """a seleção da Lista acompanha o que está à vista: nenhuma ação alcança pessoa fora da lista"""
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Acesso total")
    abrir_rede(pg, "visao=lista")
    na_tela = lambda: pg.locator(".conteudo tbody tr").evaluate_all("(l) => l.map((x) => x.dataset.k)")
    marcadas = lambda: pg.locator(".conteudo tbody input:checked").evaluate_all("(l) => l.map((x) => x.dataset.k)")
    barra = pg.locator(".app > .barra-acao")

    def marcar(n=2):
        for i in range(n):
            pg.locator(".conteudo tbody input[type=checkbox]").nth(i).check()
        assert barra.is_visible() and len(marcadas()) == n
        return marcadas()

    def limpa(o_que):
        esperar_rede(pg)
        pg.locator(".conteudo .lista").first.wait_for()
        caso(f"Seleção: {o_que} limpa", not barra.is_visible() and marcadas() == [], str(marcadas()))

    def pagina(botao, n):
        pg.locator(".conteudo .paginas").get_by_role("button", name=botao).click()
        pg.wait_for_function("(n) => document.querySelector('.conteudo .paginas span').textContent.startsWith(`Página ${n}`)", arg=n)

    antes = marcar()
    pagina("Próxima", 2)
    limpa("outra página de dados")
    pagina("Anterior", 1)
    caso("Seleção: voltar à página não traz a seleção antiga", na_tela()[:2] == antes and marcadas() == [] and not barra.is_visible())
    marcar()
    toque(pg, "confirmar")
    limpa("ligar um filtro")
    marcar()
    toque(pg, "confirmar")
    limpa("desligar o filtro")
    marcar()
    escolher_na_lista(pg, "municipio", "campinas")
    limpa("escolher a cidade")
    marcar()
    pg.go_back()
    pg.wait_for_function("!location.hash.includes('cidade=')")
    limpa("o Voltar do navegador")
    marcar()
    pg.locator(".rede-busca input").fill("ana")
    pg.wait_for_function("location.hash.includes('busca=ana')")
    limpa("a busca")
    pg.locator(".rede-busca input").fill("")
    pg.wait_for_function("!location.hash.includes('busca=')")
    esperar_rede(pg)
    for v in ("rede", "mapa"):
        marcar()
        pg.locator(f"[data-visao={v}]").click()
        pg.wait_for_function("(v) => location.hash.includes('visao=' + v)", arg=v)
        esperar_rede(pg)
        pg.locator("[data-visao=lista]").click()
        pg.wait_for_function("location.hash.includes('visao=lista')")
        pg.locator(".conteudo tbody tr").first.wait_for()
        limpa(f"ir à visão {v} e voltar")
    # enquanto a lista nova não chega, a barra não está lá para tocar
    marcar()
    pg.evaluate("sessionStorage.setItem('multiplica.exemplo.falhar', JSON.stringify({ pessoas_listar: 'segurar' }))")
    pg.locator("[data-toque=confirmar]").click()
    pg.locator(".conteudo [data-estado=carregando]").first.wait_for()
    caso("Seleção: com a lista carregando, sem barra de ação", not barra.is_visible())
    pg.evaluate("sessionStorage.removeItem('multiplica.exemplo.falhar')")
    ctx.close()

    # a janela da ação aberta e a lista trocada por trás dela: nada é gravado
    for acao, escolhas, botao in (("Registrar contato feito", ((0, "ligacao"), (1, "respondeu")), "Registrar contato"), ("Mudar papel", ((0, "coordenacao"),), "Mudar papel")):
        ctx, pg, _ = pagina_espiada(b)
        entrar(pg, "Acesso total")
        abrir_rede(pg, "visao=lista")
        barra = pg.locator(".app > .barra-acao")
        marcar()
        barra.get_by_role("button", name=acao).click()
        d = pg.locator("dialog.janela[open]")
        for i, v in escolhas:
            d.locator(f"#esc-{i}").select_option(v)
        # o mesmo que a busca digitada, que muda a lista 250 ms depois
        pg.evaluate("(() => { const i = document.querySelector('.rede-busca input'); i.value = 'ana'; i.dispatchEvent(new Event('input')); })()")
        pg.wait_for_function("location.hash.includes('busca=ana')")
        esperar_rede(pg)
        if d.count():
            d.get_by_role("button", name=botao).last.click()
            aviso(pg, "A lista mudou e nada foi gravado.")
        pg.wait_for_timeout(300)
        caso(f"Seleção, {acao}: a lista mudou com a janela aberta e nada foi gravado", pedido(pg, "pessoa_acao") is None and marcadas() == [], str(pedido(pg, "pessoa_acao")))
        ctx.close()

    # o que a ação manda é o que estava marcado e à vista, em cada ação e depois de trocar o filtro
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Acesso total")
    abrir_rede(pg, "visao=lista")
    barra = pg.locator(".app > .barra-acao")
    antes = marcar(3)
    toque(pg, "confirmar")
    agora = marcar(2)
    vista = na_tela()
    with pg.expect_download():
        barra.get_by_role("button", name="Baixar planilha").click()
    ids = pedido(pg, "pessoa_acao")["p_ids"]
    caso("Seleção: a planilha leva só quem está marcado na lista à vista", ids == agora and set(ids) <= set(vista), f"{antes} | {agora} | {ids}")
    agora = marcar(2)
    barra.get_by_role("button", name="Marcar celular confirmado").click()
    pg.wait_for_function("window.pedidos.filter((p) => p[0] === 'pessoa_acao').length === 2", timeout=20000)
    ids = pedido(pg, "pessoa_acao")["p_ids"]
    pg.wait_for_function("(i) => !document.querySelector(`.conteudo tr[data-k='${i}']`)", arg=agora[0])
    caso("Seleção: quem saiu do filtro depois da ação não fica marcado", ids == agora and marcadas() == [] and not barra.is_visible(), str(ids))
    caso("Seleção sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_redes_da_ficha(b):
    """rótulo de rede social só com a conta ao lado, com o dado como o banco manda"""
    ctx, pg = nova_pagina(b, 390, 844)
    js = (RAIZ / "js" / "exemplo" / "servidor.js").read_text(encoding="utf-8")
    alvo = "redes: c.ver && p.redes.length ?"
    assert alvo in js
    casos = {"c-renata-1": [{"rede": "facebook"}, {"rede": "instagram", "identificador": "maria.ficticia", "exibir": "@maria.ficticia", "link": "https://www.instagram.com/maria.ficticia/"}, {"rede": "x", "exibir": "  ", "link": "https://x.com/"}],
             "c-renata-2": [{"rede": "facebook", "exibir": None, "link": None}], "c-renata-3": [{"rede": "facebook", "exibir": "id:100001234567", "link": "https://www.facebook.com/profile.php?id=100001234567"}]}
    ctx.route(apoio.BASE + "js/exemplo/servidor.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body=js.replace(alvo, f"redes: ({json.dumps(casos)})[p.id] ? ({json.dumps(casos)})[p.id] : {alvo[7:]}")))
    entrar(pg, "Acesso total")
    for pid, esperado in (("c-renata-1", [["Instagram", "@maria.ficticia"]]), ("c-renata-2", []), ("c-renata-3", [["Facebook", "id:100001234567"]])):
        nome = next(p["nome"] for p in BASE_EX["pessoas"] if p["id"] == pid)
        abrir_rede(pg, "visao=lista&busca=" + nome.replace(" ", "+"))
        d = ficha_de(pg, pid)
        bloco = d.locator(".ficha-bloco", has=pg.locator("h3", has_text="Redes sociais"))
        lido = bloco.locator("li").evaluate_all("(l) => l.map((x) => [...x.children].map((y) => y.textContent.trim()))")
        caso(f"Ficha, redes de {pid}: só as que têm conta", lido == esperado and bloco.count() == int(bool(esperado)), str(lido))
        fechar_janela(pg)
    ctx.close()
    # em 280 px, nada da ficha passa da margem da janela
    ctx, pg = nova_pagina(b, 280, 800)
    entrar(pg, "Liderança")
    abrir_rede(pg, "visao=lista")
    passam = []
    for i in range(6):
        pg.locator(".conteudo tbody .linha-abrir").nth(i).click()
        pg.locator("dialog.janela[open] .ficha-dados").wait_for()
        passam += pg.evaluate("""() => { const c = document.querySelector('dialog.janela[open] .janela-corpo'), l = c.getBoundingClientRect().right - parseFloat(getComputedStyle(c).paddingRight) + 1;
          return [...c.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > l).map((e) => `${e.tagName}.${e.className} ${e.textContent.slice(0, 30)}`); }""")
        fechar_janela(pg)
    caso("Ficha em 280 px: 6 fichas dentro da margem da janela", passam == [], str(passam[:4]))
    ctx.close()
    # modo exemplo: cada pessoa com rede social mostra todas, com nome, conta e link
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    com_face = [p for p in BASE_EX["pessoas"] if p["campanha_id"] == "c-renata" and any(r["rede"] == "facebook" for r in p["redes"])][:6]
    certas = []
    for p in com_face:
        abrir_rede(pg, "visao=lista&busca=" + p["nome"].replace(" ", "+"))
        d = ficha_de(pg, p["id"])
        li = d.locator(".ficha-bloco", has=pg.locator("h3", has_text="Redes sociais")).locator("li")
        certas.append(li.count() == len(p["redes"]) == li.locator("a[href^='https://']").count() and all(len(t.strip()) > 3 for t in li.locator("a").all_inner_texts()))
        fechar_janela(pg)
    caso(f"Modo exemplo: {len(com_face)} fichas com Facebook, todas com a conta e o link", len(certas) == 6 and all(certas), str(certas))
    caso("Redes da ficha sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def frases_da_meta():
    """(nome, rede do exemplo, meta, entradas em 7 dias, dias até o prazo): cada caso da frase"""
    return (("antes do prazo", 160, 200, 99, 298), ("depois do prazo", 160, 220, 13, 30), ("muito depois", 160, 16000, 3, 1000), ("0 entrada", 160, 1000, 0, 10), ("prazo hoje", 160, 200, 70, 0), ("prazo vencido", 160, 200, 13, -25))


def teste_frase_da_meta(b):
    """a frase inteira cabe em 280 px, nos 2 temas, em Hoje e em Metas, com o mesmo texto"""
    for tema in ("claro", "escuro"):
        for nome, total, meta, d7, dias in frases_da_meta():
            ctx, pg = nova_pagina(b, 280, 800, tema=tema)
            meta_de_teste(ctx, total, meta, d7, dias)
            entrar(pg, "Acesso total")
            caso(f"Frase da meta, {nome}: tema {tema} na tela", pg.locator("html").get_attribute("data-tema") == tema, str(pg.locator("html").get_attribute("data-tema")))
            lidos = []
            for rota, onde in (("hoje", ".rede-texto"), ("metas", "[data-ritmo]")):
                ir(pg, rota)
                el = pg.locator(onde).first
                el.wait_for()
                lidos.append(apoio.ler_ritmo(el.inner_text()))
                cabe = el.evaluate("""(e) => { const r = document.createRange(); r.selectNodeContents(e); const l = innerWidth; let a = e, corta = false;
                  for (; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.textOverflow === 'ellipsis' || (s.overflowY === 'hidden' && a.scrollHeight > a.clientHeight + 1)) corta = true; }
                  return !corta && [...r.getClientRects()].every((x) => x.left >= 0 && x.right <= l + 0.5) && document.documentElement.scrollWidth <= l; }""")
                caso(f"Frase da meta, {nome}, {rota}, 280 px, {tema}: cabe inteira", cabe, el.inner_text())
            esperada = apoio.frase_ritmo(total, meta, d7, dias)
            caso(f"Frase da meta, {nome}, {tema}: Hoje e Metas com o mesmo texto", lidos == [esperada, esperada], f"{lidos} | {esperada}")
            ctx.close()


def meta_de_teste(ctx, total, meta, d7, dias):
    """troca, na resposta do servidor de exemplo, só os números da meta da candidatura"""
    js = (RAIZ / "js" / "exemplo" / "servidor.js").read_text(encoding="utf-8")
    alvo = "  return r === undefined ? null : structuredClone(r);"
    assert alvo in js
    n = json.dumps({"pessoas": meta, "entradas_7d": d7, "dias_restantes": dias})
    troca = f"""  if (nome === 'inicio' && r?.meta) Object.assign(r.meta, {n}, {{ valor: {total} }});
  if (nome === 'meta_listar') r.filter((m) => m.alvo_tipo === 'campanha').forEach((m) => Object.assign(m, {n}, {{ atual: {total} }}));
{alvo}"""
    ctx.route(apoio.BASE + "js/exemplo/servidor.js", lambda r: r.fulfill(status=200, content_type="text/javascript", body=js.replace(alvo, troca)))


def teste_ritmo_e_fontes(b):
    """o prazo da meta, a marca da prestação de contas, as ajudas de cenário e a fonte"""
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Acesso total")
    ir(pg, "hoje")
    no_hoje = pg.locator(".rede-texto").inner_text()
    ir(pg, "metas")
    na_meta = pg.locator(".meta-item").first.locator("[data-ritmo]").inner_text()
    caso("Ritmo: Hoje e Metas dizem a mesma frase", na_meta in no_hoje and na_meta == apoio.frase_ritmo(160, 200, 99, 298), f"{no_hoje} | {na_meta}")
    pg.locator(".rede-topo .bt-ajuda").click()
    d = pg.locator("dialog.janela[open]")
    caso("Ritmo: o ? traz a conta", "divididas pelos dias até o prazo" in d.inner_text() and "divididas por 7" in d.inner_text())
    fechar_janela(pg)
    # prestação de contas: marca e desmarca num gasto já aprovado, com a trilha no Histórico
    ir(pg, "gastos")
    linha = pg.locator(".conteudo tbody tr", has_text="Coordenação")
    for antes, botao, depois in (("Não", "Marcar como lançado", "Sim"), ("Sim", "Desmarcar o lançamento", "Não")):
        linha.locator(".linha-abrir").first.click()
        d.locator("[data-spce]").wait_for()
        caso(f"Gasto: a janela diz {antes}", d.locator("[data-spce]").inner_text() == antes)
        d.get_by_role("button", name=botao).click()
        pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
        r = next(v for v in pedido(pg, "gasto_mudar").values() if isinstance(v, dict))
        caso(f"Gasto: {botao} manda só a marca", r == {"lancado_spce": depois == "Sim"}, str(r))
        esperar_tela(pg)
    ir(pg, "historico")
    t = pg.locator(".conteudo tbody").inner_text()
    caso("Histórico: marcar e desmarcar aparecem", "marcou um gasto como lançado na prestação de contas" in t and "desmarcou o lançamento" in t, t[:200])
    # cenários: ajuda de cada valor de partida e do corte, com fonte em nova aba
    ir(pg, "simular")
    for tipo, campos in (("Alianças", ["#cn-tx-forte", "#cn-tx-media", "#cn-tx-fraca"]), ("Dobradinha", ["#cn-tx"]), ("Meta de votos", ["#cn-vpc", "#cn-cpl"])):
        pg.locator("[data-acao=novo-cenario]").click()
        d.get_by_label("Nome do cenário").fill("Cenário da ajuda")
        d.get_by_label("Tipo de conta").select_option(label=tipo)
        continuar(pg)
        for c in campos:
            valor = d.locator(c).input_value()
            d.locator(".campo", has=pg.locator(c)).locator(".bt-ajuda").click()
            caso(f"Cenários, {c}: o ? diz que é valor de partida", "Valor de partida; troque pelo da sua campanha. Não é dado oficial." in d.locator(".janela-pagina:not([hidden])").inner_text())
            pg.keyboard.press("Escape")
            caso(f"Cenários, {c}: a ajuda volta ao formulário com o que estava escrito", d.locator(c).input_value() == valor != "")
        fechar_janela(pg)
    pg.locator(".resultado[data-tipo=quociente] dt .bt-ajuda").first.click()
    links = d.locator("a").evaluate_all("(l) => l.map((a) => [new URL(a.href).hostname, a.target, a.rel])")
    caso("Cenários, corte das sobras: a resolução, a lei e a decisão, em nova aba", links == [["www.tse.jus.br", "_blank", "noopener noreferrer"], ["www.planalto.gov.br", "_blank", "noopener noreferrer"], ["portal.stf.jus.br", "_blank", "noopener noreferrer"]] and "art. 109" in d.inner_text(), str(links))
    fechar_janela(pg)
    pg.locator(".cenario-item", has_text="Quociente: cenário base").get_by_role("button", name="Mudar cenário").click()
    d.locator("[data-passo='1']").click()
    d.locator("#cn-fonte").fill("TSE, resultado de 2022")
    d.get_by_role("button", name="Gravar o cenário").click()
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
    pg.locator("[data-fonte]", has_text="TSE, resultado de 2022").wait_for()
    caso("Cenários: a fonte gravada aparece no cartão da conta", pg.locator("[data-fonte]", has_text="não informada").count() == 1)
    caso("Ritmo, gastos e cenários sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_acoes_cenarios(b):
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Acesso total")
    ir(pg, "simular")
    d = pg.locator("dialog.janela[open]")

    def novo(nome, tipo, preencher):
        pg.locator("[data-acao=novo-cenario]").click()
        d.get_by_label("Nome do cenário").fill(nome)
        d.get_by_label("Tipo de conta").select_option(label=tipo)
        continuar(pg)
        preencher()
        d.get_by_role("button", name="Criar cenário").click()
        pg.locator(".cenario-item", has_text=nome).wait_for()
        pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
        r = pedido(pg, "cenario_gravar")
        r = next((v for v in r.values() if isinstance(v, dict) and "parametros" in v), None) or {"parametros": next(v for v in r.values() if isinstance(v, dict))}
        return r["parametros"], marcar_so(pg, nome)

    def quociente():
        d.get_by_label("Vagas em disputa").press_sequentially("10")
        d.locator("[data-nome]").nth(0).fill("Lista Um"); d.locator("[data-votos]").nth(0).press_sequentially("50000")
        d.locator("[data-nome]").nth(1).fill("Lista Dois"); d.locator("[data-votos]").nth(1).press_sequentially("30000")
        d.get_by_role("button", name="Incluir lista").click()
        d.locator("[data-nome]").nth(2).fill("Lista Três"); d.locator("[data-votos]").nth(2).press_sequentially("20000")
        d.locator(".linha-partido").nth(1).get_by_role("button").click()
        d.get_by_label("A sua lista").select_option(label="Lista Três")
    p, card = novo("Conta de listas", "Quociente eleitoral", quociente)
    caso("Ação em Novo cenário: incluir lista, tirar lista, votos e a sua lista vão na conta", p == {"vagas": 10, "nossa": 1, "listas": [{"nome": "Lista Um", "votos": 50000}, {"nome": "Lista Três", "votos": 20000}]}, str(p))
    card.locator("summary").first.click()
    caso("Ação em Cenários: o detalhe da conta abre com a tabela", card.locator("details[open] table tbody tr").count() >= 1)

    def aliancas():
        for k, v in (("forte", "30"), ("media", "12,5"), ("fraca", "4")):
            d.locator(f"#cn-tx-{k}").fill(v)
    p, card = novo("Conta de apoios", "Alianças", aliancas)
    caso("Ação em Novo cenário, alianças: as 3 taxas vão na conta", p == {"taxas": {"forte": 30, "media": 12.5, "fraca": 4}} and card.get_attribute("data-tipo") == "aliancas", str(p))

    def dobradinha():
        d.locator("#cn-parceiro").fill("Parceira Exemplo")
        d.locator("#cn-tx").fill("15")
        d.locator("#cn-municipios").fill("3509502; 1000; 2000; 800000\n3548500; 300; 900")
    p, card = novo("Conta com parceira", "Dobradinha", dobradinha)
    caso("Ação em Novo cenário, dobradinha: parceira, transferência e votos por cidade vão na conta", (p["parceiro"], p["transferencia"], len(p["municipios"])) == ("Parceira Exemplo", 15, 2) and card.get_attribute("data-tipo") == "dobradinha", str(p))

    def meta():
        d.locator("#cn-votos").press_sequentially("45000")
        d.locator("#cn-vpc").fill("2,5")
        d.locator("#cn-cpl").fill("30")
        d.locator("#cn-referencia").fill("3509502; 12000")
    p, card = novo("Conta de meta", "Meta de votos", meta)
    caso("Ação em Novo cenário, meta: votos, contatos, lideranças e referência vão na conta", (p["votos"], p["votos_por_contato"], p["contatos_por_lideranca"], len(p["referencia"])) == (45000, 2.5, 30, 1) and card.get_attribute("data-tipo") == "meta", str(p))
    # aliado com cargo, cidade, votos, força e relação
    ir(pg, "aliados")
    pg.locator("[data-acao=incluir-aliado]").click()
    d.get_by_label("Nome do aliado").fill("Aliado com Cidade")
    d.locator("#al-cargo").fill("Vereador")
    d.locator("#al-cidade").press_sequentially("campinas")
    d.locator("[role=option]", has_text=re.compile("^Campinas")).first.click()
    d.get_by_label("Votos na última eleição").press_sequentially("1500")
    d.get_by_label("Força do apoio").select_option("forte")
    d.get_by_label("Relação com a candidatura").select_option("outro_partido")
    d.get_by_role("button", name="Incluir aliado").click()
    linha = pg.locator(".conteudo tbody tr", has_text="Aliado com Cidade")
    linha.wait_for()
    t = linha.inner_text()
    caso("Ação em Incluir aliado: cargo, cidade, votos, força e relação aparecem na lista", all(x in t for x in ("Vereador", "Campinas", "1.500", "Forte", "Outro partido")), t.replace("\n", " | "))
    caso("Ações de Cenários e Aliados sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_acoes_ajustes(b):
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Acesso total")
    ir(pg, "ajustes")
    pg.locator("#aj-nome").fill("Renata do Exemplo")
    pg.locator("#aj-situacao").select_option("suspensa")
    pg.get_by_role("button", name="Gravar os ajustes").click()
    aviso(pg, "Ajustes gravados")
    r = next(v for v in pedido(pg, "campanha_ajustar").values() if isinstance(v, dict))
    caso("Ação em Ajustes: nome de exibição e situação vão no pedido", (r["nome_urna"], r["situacao"]) == ("Renata do Exemplo", "suspensa"), str(r))
    ir(pg, "metas")
    d = pg.locator("dialog.janela[open]")
    base = contagem(pg)[0]
    for tipo, escolher, alvo in (("regiao", lambda: d.locator("#mt-regiao").select_option(label="Litoral"), "Litoral"),
                                 ("municipio", lambda: da_lista(d, "Cidade", "american", "Americana"), "Americana"),
                                 ("pessoa", lambda: da_lista(d, "Pessoa da rede", "Lúcia Ferraz", "Lúcia Ferraz"), "Lúcia Ferraz")):
        pg.get_by_role("button", name="Incluir meta").click()
        d.locator("#mt-alvo").select_option(tipo)
        d.locator("[data-escolha] input, [data-escolha] select").first.wait_for()
        escolher()
        d.get_by_label("Meta em pessoas").press_sequentially("1200")
        d.locator("#mt-ate").fill("2027-05-10")
        d.get_by_role("button", name="Gravar a meta").click()
        base += 1
        pg.wait_for_function("(n) => +document.querySelector('.rede-topo [data-total]').dataset.total === n", arg=base)
        r = next(v for v in pedido(pg, "meta_gravar").values() if isinstance(v, dict))
        t = pg.locator(".meta-item", has_text=alvo).last.inner_text()
        caso(f"Ação em Incluir meta: {tipo}, com pessoas e prazo", (r["alvo_tipo"], r["pessoas"], r["ate"]) == (tipo, 1200, "2027-05-10") and "1.200" in t, str(r))
        pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
    caso("Ações de Ajustes e Metas sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_acoes_organizacao(b):
    # Frente: candidatura municipal, com cidade
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Frente")
    pg.get_by_role("button", name="Nova candidatura").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#nc-nome").fill("Olga Teste Cidade"); d.locator("#nc-urna").fill("Olga da Cidade")
    continuar(pg)
    d.locator("#nc-cargo").select_option(label="Vereador"); d.locator("#nc-uf").select_option("SP")
    d.locator("#nc-cidade").press_sequentially("campinas")
    d.locator("[role=option]", has_text=re.compile("^Campinas")).first.click()
    continuar(pg)
    d.get_by_role("button", name="Mudar o final do link").click()
    d.locator("#nc-slug").fill("olga-na-cidade")
    d.locator("#nc-adm-nome").fill("Pessoa Teste Olga"); d.locator("#nc-adm-email").fill("olga.teste@exemplo.com.br")
    d.get_by_role("button", name="Criar candidatura").click()
    senha_da_janela(pg)
    concluir_senha(pg)
    r = next(v for v in pedido(pg, "organizacao_candidatura_criar").values() if isinstance(v, dict))
    caso("Ação em Nova candidatura: cargo, estado, cidade e endereço escrito vão no pedido", (r["ufs"], r["municipio"], r["slug"]) == (["SP"], "3509502", "olga-na-cidade"), str(r))
    # Marca: gravar as 3 escolhas da Frente
    ir(pg, "marca")
    for rotulo, campo, valor, chave in ((re.compile("^O nome do responsável"), "#mc-resp", "Coordenação Exemplo", "responsavel"), (re.compile("^A marca"), "#mc-marca", "Frente Marca Nova", "marca"), (re.compile("^Nada"), None, None, "nada")):
        pg.get_by_label(rotulo).check()
        if campo:
            pg.locator(campo).fill(valor)
        pg.get_by_role("button", name="Gravar a marca").click()
        pg.wait_for_function("(c) => (window.pedidos || []).some((p) => p[0] === 'organizacao_ajustar' && Object.values(p[1]).some((v) => v?.exibicao === c))", arg=chave)
        r = next(v for v in pedido(pg, "organizacao_ajustar").values() if isinstance(v, dict))
        caso(f"Ação em Marca: gravar {chave}", r["exibicao"] == chave and (not valor or valor in r.values()), str(r))
    # Histórico da organização: os 3 filtros
    ir(pg, "historico")
    n = contagem(pg)[0]
    escolher_filtro(pg, "periodo", "Hoje")
    m = contagem(pg)[0]
    limpar_filtros(pg)
    escolher_filtro(pg, "alvo_tipo", "Organização")
    k = contagem(pg)[0]
    limpar_filtros(pg)
    escolher_filtro(pg, "acao", pg.evaluate("document.querySelector('.conteudo tbody') && 'Criou uma candidatura'"))
    caso("Histórico da organização: filtros Período, Tipo e Ação", m <= n and k <= n and 1 <= contagem(pg)[0] <= n, f"{n}, {m}, {k}, {contagem(pg)[0]}")
    caso("Ações da organização sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    # Partido: o estado da candidatura
    ctx, pg, _ = pagina_espiada(b)
    entrar(pg, "Partido")
    d = abrir_mudar(pg, "Renata Lobo")
    d.locator("#md-uf option[value=RJ]").wait_for(state="attached")
    d.locator("#md-uf").select_option("RJ")
    gravar_dados(pg, d)
    r = next(v for v in pedido(pg, "organizacao_candidatura_ajustar").values() if isinstance(v, dict))
    caso("Ação em Mudar dados: só o estado mudado vai no pedido, sem cidade", r == {"ufs": ["RJ"], "municipio": None}, str(r))
    ctx.close()


def teste_acoes_plataforma(b):
    ctx, pg, _ = pagina_espiada(b)
    pg.goto(apoio.BASE + "app/entrar.html")
    apoio.perfis(pg, has_text="Plataforma").click()
    pg.locator("#entrar-ok").click()
    pg.locator(".cartao-acesso", has_text="Plataforma MultipliqueAi").click()
    esperar_tela(pg)
    d = pg.locator("dialog.janela[open]")
    org = pg.locator("[data-organizacao]", has_text="Partido Exemplo").first
    # número somado da plataforma e da organização, com busca pela candidatura
    pg.locator(".conteudo .numeros").first.locator("button.numero").first.click()
    total = total_da_janela(pg)[0]
    d.locator(".lista input[type=search]").fill("renata")
    pg.wait_for_function("document.querySelectorAll('dialog[open] .lista tbody tr').length === 1")
    caso("Ação no número da plataforma: a busca acha a candidatura", total > 1 and "Renata" in d.locator(".lista tbody").inner_text())
    fechar_janela(pg)
    n = org.locator("button.numero").first
    n.click()
    caso("Ação no número da organização: a lista soma o mesmo valor", total_da_janela(pg)[1] == int(n.get_attribute("data-valor")))
    fechar_janela(pg)
    # suspender e ativar a candidatura
    org.locator("summary", has_text="Ver as candidaturas").click()
    li = org.locator("[data-campanha=c-renata]")
    li.wait_for(state="visible")
    caso("Ação em Organizações: Ver as candidaturas abre a lista", True)
    li.get_by_role("button", name=re.compile("^Suspender")).click()
    pg.wait_for_function("[...document.querySelectorAll('[data-campanha=c-renata]')].every((e) => e.textContent.includes('Suspensa'))", timeout=12000)
    caso("Ação em Organizações: Suspender a candidatura grava depois do aviso", "suspensa" in str(pedido(pg, "plataforma_candidatura_mudar")))
    org.locator("summary", has_text="Ver as candidaturas").click()
    li.get_by_role("button", name=re.compile("^Ativar")).click()
    pg.wait_for_function("[...document.querySelectorAll('[data-campanha=c-renata]')].every((e) => e.textContent.includes('Ativa.'))", timeout=12000)
    caso("Ação em Organizações: Ativar a candidatura grava depois do aviso", "ativa" in str(pedido(pg, "plataforma_candidatura_mudar")))
    # criar Frente com o nome do responsável e endereço escrito
    pg.get_by_role("button", name="Criar Frente").click()
    d.locator("#og-nome").fill("Frente das Ações")
    continuar(pg)
    d.get_by_label(re.compile("^O nome do responsável")).check()
    d.locator("#og-resp").fill("Responsável Exemplo")
    continuar(pg)
    d.get_by_role("button", name="Mudar o final do link").click()
    d.locator("#og-slug").fill("frente-acoes-nova")
    d.locator("#og-adm-nome").fill("Pessoa Teste Acoes"); d.locator("#og-adm-email").fill("acoes.frente@exemplo.com.br")
    d.get_by_role("button", name="Criar Frente").click()
    senha_da_janela(pg)
    concluir_senha(pg)
    r = pedido(pg, "plataforma_organizacao_criar")
    p = next(v for v in r.values() if isinstance(v, dict))
    caso("Ação em Criar Frente: nome, o que aparece, responsável, endereço e primeiro acesso vão no pedido", (p["nome"], p["exibicao"], p["responsavel_nome"], p["slug"]) == ("Frente das Ações", "responsavel", "Responsável Exemplo", "frente-acoes-nova") and "acoes.frente@exemplo.com.br" in r.values(), str(p))
    # criar Partido até o fim
    pg.get_by_role("button", name="Criar Partido").click()
    d.locator("#og-nome").fill("Partido das Ações")
    d.locator("#og-partido").press_sequentially("PS")
    d.get_by_role("option").first.click()
    continuar(pg)
    d.get_by_label(re.compile("^Nada")).check()
    continuar(pg)
    d.get_by_role("button", name="Mudar o final do link").click()
    d.locator("#og-slug").fill("partido-acoes-novo")
    d.locator("#og-adm-nome").fill("Pessoa Teste Partido"); d.locator("#og-adm-email").fill("acoes.partido@exemplo.com.br")
    d.get_by_role("button", name="Criar Partido").click()
    senha_da_janela(pg)
    concluir_senha(pg)
    r = pedido(pg, "plataforma_organizacao_criar")
    p = next(v for v in r.values() if isinstance(v, dict))
    caso("Ação em Criar Partido: nome, partido, o que aparece, endereço e primeiro acesso vão no pedido", (p["nome"], p["exibicao"], p["slug"]) == ("Partido das Ações", "nada", "partido-acoes-novo") and p["partido_sigla"].startswith("PS") and "acoes.partido@exemplo.com.br" in r.values(), str(p))
    # desativar e ativar a organização
    nova = pg.locator("[data-organizacao]", has_text="Partido das Ações")
    nova.get_by_role("button", name=re.compile("^Desativar")).click()
    nova.get_by_role("button", name=re.compile("^Ativar")).wait_for(timeout=12000)
    caso("Ação em Organizações: Desativar grava depois do aviso", "Desativada" in nova.inner_text())
    nova.get_by_role("button", name=re.compile("^Ativar")).click()
    nova.get_by_role("button", name=re.compile("^Desativar")).wait_for(timeout=12000)
    caso("Ação em Organizações: Ativar grava depois do aviso", "Ativa." in nova.inner_text())
    # Ver acessos, busca na lista e senha nova de um acesso
    org.get_by_role("link", name="Ver acessos").click()
    pg.locator(".lugar-atual").wait_for()
    esperar_rede(pg)
    caso("Ação em Organizações: Ver acessos abre a lista daquela organização", "Partido Exemplo" in pg.locator(".lugar-atual").inner_text())
    base = contagem(pg)[0]
    nome = pg.locator(".conteudo .linha-abrir").first.inner_text()
    pg.locator(".rede-topo input").fill(nome)
    pg.wait_for_function("(n) => [...document.querySelectorAll('.conteudo .linha-abrir')].every((e) => e.innerText.includes(n))", arg=nome)
    caso("Ação em Acessos da plataforma: a busca acha pelo nome", 1 <= contagem(pg)[0] <= base)
    pg.locator("[data-acao=incluir-acesso]").click()
    d.get_by_label("Nome completo").fill("Acesso com Perfil"); d.get_by_label("E-mail", exact=True).fill("acesso.perfil@exemplo.com.br")
    escolhido = d.get_by_label("Perfil", exact=True).locator("option").last.get_attribute("value")
    d.get_by_label("Perfil", exact=True).select_option(escolhido)
    d.get_by_role("button", name="Incluir", exact=True).click()
    senha_da_janela(pg)
    concluir_senha(pg)
    caso("Ação em Incluir acesso: o perfil escolhido vai no pedido", escolhido in pedido(pg, "plataforma_acesso_incluir").values(), escolhido)
    pg.locator(".conteudo .linha-abrir").first.click()
    d.get_by_role("button", name="Gerar senha nova").click()
    d.get_by_role("button", name="Gerar senha nova").last.click()
    caso("Ação em Acesso da plataforma: Gerar senha nova mostra a senha 1 vez", bool(re.fullmatch(r"[a-z]+-[a-z]+-\d{4}", senha_da_janela(pg))))
    concluir_senha(pg)
    ir(pg, "plataforma_acessos")
    pg.locator(".rede-topo input").fill("renata")
    pg.wait_for_function("document.querySelectorAll('.conteudo tbody tr').length === 1")
    caso("Ação em Acessos da plataforma: a busca acha a organização ou a candidatura", "Renata" in pg.locator(".conteudo tbody").inner_text())
    # Histórico: cada filtro
    ir(pg, "plataforma_historico")
    n = contagem(pg)[0]
    vistos = {}
    pg.locator("[data-escolha=alvo_tipo]").click()
    caso("Histórico da plataforma: o Tipo não oferece Gasto", pg.locator("dialog.janela[open] [role=option]").count() > 3 and pg.locator("dialog.janela[open] [role=option]", has_text="Gasto").count() == 0)
    pg.keyboard.press("Escape")
    for campo, texto in (("acao", "Criou uma organização"), ("alvo_tipo", "Perfil"), ("periodo", "Hoje"), ("organizacao", "Partido Exemplo")):
        escolher_filtro(pg, campo, texto)
        vistos[campo] = contagem(pg)[0]
        limpar_filtros(pg)
        esperar_rede(pg)
    caso("Histórico da plataforma: filtros Ação, Tipo, Período e Organização", all(v < n for v in vistos.values()) and vistos["alvo_tipo"] >= 1, f"{n}: {vistos}")
    caso("Ações da plataforma sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


# ---------- contrato da versão 8 ----------
def entrar_por(pg, email, senha="exemplo-2026"):
    """conta que não está em Perfis para testar"""
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.get_by_label("E-mail", exact=True).fill(email)
    pg.locator("input[type=password]").first.fill(senha)
    pg.locator("#entrar-ok").click()


def teste_perfis_do_lugar(b):
    """Incluir acesso, na plataforma, mostra todos os perfis do lugar, também os que ninguém usa ainda"""
    def abrir(lugar, falha=None):
        ctx, pg = nova_pagina(b, 1366, 900)
        entrar(pg, "Plataforma", 1)
        if falha:
            apoio.falhar(pg, plataforma_perfis=falha)
        ir(pg, "organizacoes")
        pg.locator(".conteudo .cartao", has_text=lugar).get_by_role("link", name="Ver acessos").first.click()
        pg.locator(".lugar-atual").wait_for()
        esperar_rede(pg)
        pg.locator("[data-acao=incluir-acesso]").click()
        d = pg.locator("dialog.janela[open]")
        nomes = [t for t in d.get_by_label("Perfil", exact=True).locator("option").all_inner_texts() if not t.startswith("Escolha")]
        return ctx, nomes, d.inner_text()
    ctx, nomes, texto = abrir("Frente Cidade Viva")
    caso("Incluir acesso na Frente: os 2 perfis do lugar, também o que ninguém usa", nomes == ["Acesso total", "Organização (só números)"], str(nomes))
    caso("Incluir acesso: a janela diz quais perfis existem e onde criar outro", "Perfis deste lugar: Acesso total e Organização (só números)" in texto and "abra Gestão, Perfis" in texto, texto[:300])
    ctx.close()
    ctx, nomes, texto = abrir("Frente Cidade Viva", "funcao_ausente")
    caso("Incluir acesso com o banco antigo: valem os perfis em uso, sem erro na tela", nomes == ["Acesso total"] and "Aparecem os perfis já em uso neste lugar" in texto, f"{nomes} {texto[:200]}")
    ctx.close()


def espiar_copia(ctx):
    ctx.add_init_script("Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.copiado = t; return Promise.resolve(); } } })")


def teste_pedidos_acesso(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    espiar_copia(ctx)
    entrar(pg, "Acesso total")
    ir(pg, "gestao")
    caso("Gestão: o cartão Equipe diz o pedido de acesso", "1 pedido de acesso" in pg.locator("[data-cartao=equipe]").inner_text(), pg.locator("[data-cartao=equipe]").inner_text())
    ir(pg, "equipe")
    base = contagem(pg)[0]
    li = pg.locator("[data-pedido]")
    caso("Pedido de acesso: nome, perfil pedido, Aprovar e Recusar", li.count() == 1 and "Nelson" in li.inner_text() and li.get_by_role("button").count() == 2, li.inner_text())
    li.get_by_role("button", name="Aprovar").click()
    d = pg.locator("dialog.janela[open]")
    caso("Aprovar: a janela traz o e-mail e o perfil do pedido", d.locator("#pa-email").input_value() == "nelson.lacerda@exemplo.com.br" and d.locator("#pa-perfil").input_value() == "pf-renata-lider")
    d.get_by_role("button", name="Aprovar o acesso").click()
    senha = senha_da_janela(pg)
    caso("Aprovar: a senha inicial aparece na janela", bool(re.fullmatch(r"[a-z]+-[a-z]+-\d{4}", senha)))
    d.locator("[data-copiar]").click()
    pg.wait_for_function("window.copiado")
    caso("Aprovar: Copiar leva a senha", pg.evaluate("window.copiado") == senha)
    concluir_senha(pg)
    pg.wait_for_function("!document.querySelector('[data-pedido]')")
    ir(pg, "hoje")
    caso("Hoje: sem pedido de acesso, a tarefa sai", "acesso à equipe" not in pg.locator(".conteudo").inner_text())
    ir(pg, "equipe")
    caso("Aprovado: o pedido sai, o acesso entra e a senha some da tela", contagem(pg)[0] == base + 1 and senha not in pg.content())
    ir(pg, "gestao")
    caso("Gestão: sem pedido, o cartão não fala dele", "pedido de acesso" not in pg.locator("[data-cartao=equipe]").inner_text())
    caso("Pedidos de acesso sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Acesso total")
    ir(pg, "equipe")
    base = contagem(pg)[0]
    pg.locator("[data-ver-pedidos-acesso]").click()
    pg.locator("[data-pedido]").get_by_role("button", name="Recusar").click()
    pg.wait_for_function("!document.querySelector('[data-pedido]')")
    ir(pg, "historico")
    caso("Recusar: o pedido sai, nenhum acesso entra e o Histórico diz", "recusou um pedido de acesso" in pg.locator(".conteudo").inner_text())
    ir(pg, "equipe")
    caso("Recusado: a Equipe continua igual", contagem(pg)[0] == base and pg.locator("[data-pedido]").count() == 0)
    ctx.close()


def teste_pedidos_em_hoje(b):
    # 1 pedido: o toque em Hoje abre a janela de aprovar. O endereço não guarda o pedido
    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Acesso total")
    li = pg.locator(".fazer li", has_text="acesso à equipe")
    caso("Hoje: o pedido de acesso é 1 tarefa, com o número 1 vez e botão próprio", li.count() == 1 and li.inner_text().split("\n") == ["1 pedido de acesso à equipe espera resposta.", "Abrir o pedido"], li.inner_text())
    caso("Hoje: nenhum botão de Fazer agora se repete", len(set(pg.locator(".fazer button").all_inner_texts())) == pg.locator(".fazer button").count(), str(pg.locator(".fazer button").all_inner_texts()))
    li.get_by_role("button").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#pa-perfil").wait_for()
    caso("Hoje: o toque abre 1 janela, a de aprovar o acesso, na Equipe", "Aprovar o acesso de Nelson" in d.locator("h2").inner_text() and pg.locator("dialog").count() == 1 and pg.url.endswith("#/equipe"), pg.url)
    d.locator("[data-fechar]").click()
    pg.reload()
    esperar_tela(pg)
    caso("Recarregar a Equipe não abre a janela de novo", pg.locator("dialog").count() == 0 and pg.locator("[data-pedido]").count() == 1)
    caso("Pedido em Hoje sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()
    # 2 pedidos: a pessoa escolhe na lista do alto da Equipe
    ctx, pg = nova_pagina(b, 390, 844)
    g = json.loads((RAIZ / "exemplo" / "gestao.json").read_text(encoding="utf-8"))
    g["pedidos_acesso"].append({**g["pedidos_acesso"][0], "id": "pa-2", "pessoa_id": "c-renata-10"})
    ctx.route("**/exemplo/gestao.json", lambda r: r.fulfill(status=200, body=json.dumps(g), content_type="application/json"))
    entrar(pg, "Acesso total")
    li = pg.locator(".fazer li", has_text="acesso à equipe")
    caso("Hoje: 2 pedidos no plural", li.inner_text().split("\n") == ["2 pedidos de acesso à equipe esperam resposta.", "Abrir os pedidos"], li.inner_text())
    li.get_by_role("button").click()
    pg.locator("[data-pedido]").first.wait_for()
    caso("2 pedidos: a lista aparece à vista, sem janela", pg.locator("dialog").count() == 0 and pg.locator("[data-pedido]").count() == 2 and pg.locator("[data-acao=aprovar-pedido]").first.bounding_box()["y"] < 844)
    ctx.close()


def teste_perfil_repetido(b):
    for largura, altura in ((390, 844), (1366, 900)):
        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, "Acesso total")
        ir(pg, "perfis")
        antes = contagem(pg)[0]
        pg.get_by_role("button", name="Criar perfil").click()
        d = pg.locator("dialog.janela[open]")
        # a regra fica à vista, e o nome fora dela avisa no próprio campo, sem outra mensagem
        campo = d.get_by_label("Nome do perfil")
        caso(f"{largura}: o campo mostra a regra do nome do perfil", d.locator("#pf-nome-d").inner_text() == "De 3 a 40 caracteres." and campo.get_attribute("maxlength") == "40")
        d.get_by_label("Convites", exact=True).check()
        for nome in ("", "AB"):
            campo.fill(nome)
            continuar(pg)
            caso(f"{largura}: nome com {len(nome)} letras para no campo, com a regra", d.locator("#pf-nome-e").inner_text() == "O nome do perfil tem de 3 a 40 caracteres." and "Passo 1 de 2" in d.inner_text()
                 and campo.get_attribute("aria-invalid") == "true" and campo.evaluate("(e) => e === document.activeElement") and d.locator("[role=alert]").inner_text() == "")
        campo.fill("Financeiro")
        continuar(pg)
        d.get_by_role("button", name="Criar perfil").click()
        campo = d.get_by_label("Nome do perfil")
        campo.wait_for()
        caso(f"{largura}: nome repetido volta ao passo do nome, com a mensagem no campo e o foco nele", d.locator("#pf-nome-e").inner_text() == "Já existe um perfil com este nome. Escolha outro nome." and "Passo 1 de 2" in d.inner_text()
             and campo.get_attribute("aria-invalid") == "true" and campo.evaluate("(e) => e === document.activeElement") and d.locator("[role=alert]").inner_text() == "")
        campo.fill("Financeiro 2")
        caso(f"{largura}: digitar limpa o erro, e a tela marcada continua", d.locator("#pf-nome-e").inner_text() == "" and campo.get_attribute("aria-invalid") is None and d.get_by_label("Convites", exact=True).is_checked())
        continuar(pg)
        d.get_by_role("button", name="Criar perfil").click()
        pg.locator(".perfil-cartao", has_text="Financeiro 2").wait_for()
        caso(f"{largura}: o nome novo entra na lista", contagem(pg)[0] == antes + 1)
        pg.locator(".perfil-cartao", has_text="Financeiro 2").get_by_role("button", name="Mudar perfil").click()
        d.get_by_label("Nome do perfil").fill("Financeiro")
        d.get_by_role("button", name="Gravar o perfil").click()
        pg.wait_for_function("document.querySelector('#pf-nome-e')?.textContent")
        caso(f"{largura}: mudar para um nome que existe também avisa no campo", "Já existe um perfil" in d.locator("#pf-nome-e").inner_text())
        caso(f"{largura}: perfil repetido sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()


def teste_erro_de_regiao(b):
    # nome e nível fora da regra: a mensagem fica no campo dela; a cor, que a janela não tem, fica acima do botão
    for largura, altura in ((390, 844), (1366, 900)):
        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, "Acesso total")
        ir(pg, "rede?visao=regioes")
        pg.locator("[data-acao=criar-regiao]").click()
        d = pg.locator("dialog.janela[open]")
        nome, pai = d.locator("#rg-nome"), d.locator("#rg-pai")
        enviar = d.locator("[type=submit]:visible")
        caso(f"{largura}: o campo mostra a regra do nome da região", d.locator("#rg-nome-d").inner_text() == "De 2 a 60 caracteres.")
        nome.fill("A")
        enviar.click()
        caso(f"{largura}: região com 1 letra avisa no campo", d.locator("#rg-nome-e").inner_text() == "O nome da região tem de 2 a 60 caracteres." and nome.get_attribute("aria-invalid") == "true" and "".join(d.locator("[role=alert]").all_inner_texts()) == "")
        nome.fill("Região de Teste")
        caso(f"{largura}: digitar limpa o erro da região", d.locator("#rg-nome-e").inner_text() == "" and nome.get_attribute("aria-invalid") is None)
        for codigo, campo in (("regiao_nome_invalido", "#rg-nome"), ("regiao_nivel_invalido", "#rg-pai"), ("regiao_pai_invalida", "#rg-pai"), ("regiao_cor_invalida", None)):
            apoio.falhar(pg, regiao_criar=codigo)
            enviar.click()
            pg.wait_for_function("[...document.querySelectorAll('dialog[open] .retorno.erro')].some((e) => e.textContent)")
            ditos = d.locator(".retorno.erro").evaluate_all("(l) => l.filter((e) => e.textContent).map((e) => e.id || 'geral')")
            caso(f"{largura}: {codigo} aparece 1 vez, no lugar certo", ditos == ([f"{campo[1:]}-e"] if campo else ["geral"]), str(ditos))
            caso(f"{largura}: {codigo}: o campo recebe o foco", not campo or d.locator(campo).evaluate("(e) => e === document.activeElement"))
            nome.fill("Região de Teste 2"); pai.select_option(index=0); pai.dispatch_event("input")
        apoio.falhar(pg)
        enviar.click()
        pg.locator("dialog[open] .regiao", has_text="Região de Teste 2").wait_for()
        caso(f"{largura}: depois do erro, a região entra", True)
        caso(f"{largura}: erro de região sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()


# (perfil, acesso, tela, endereço, função que falha)
ESTADOS = (("Acesso total", 0, "Hoje", "hoje", "inicio"), ("Acesso total", 0, "Rede, Lista", "rede?visao=lista", "pessoas_listar"), ("Acesso total", 0, "Rede, Quem trouxe quem", "rede?visao=rede", "rede_abrir"),
           ("Acesso total", 0, "Rede, Mapa", "rede?visao=mapa", "mapa_dados"), ("Acesso total", 0, "Rede, Pedidos", "rede?visao=lista&pedidos=1", "titular_listar"), ("Acesso total", 0, "Regiões", "rede?visao=regioes", "regiao_listar"),
           ("Acesso total", 0, "Convites", "convites", "link_listar"), ("Acesso total", 0, "Gestão", "gestao", "gestao_resumo"), ("Acesso total", 0, "Equipe", "equipe", "equipe_listar"), ("Acesso total", 0, "Perfis", "perfis", "perfil_listar"),
           ("Acesso total", 0, "Metas", "metas", "meta_listar"), ("Acesso total", 0, "Cenários", "simular", "cenario_listar"), ("Acesso total", 0, "Aliados", "aliados", "aliado_listar"), ("Acesso total", 0, "Gastos", "gastos", "gasto_listar"),
           ("Acesso total", 0, "Histórico", "historico", "historico_listar"), ("Acesso total", 0, "Ajustes", "ajustes", "campanha_abrir"),
           ("Partido", 0, "Candidaturas", "candidaturas", "organizacao_resumo"), ("Partido", 0, "Convites da organização", "convites", "link_listar"), ("Partido", 0, "Acessos da organização", "acessos", "equipe_listar"),
           ("Plataforma", 1, "Organizações", "organizacoes", "plataforma_resumo"), ("Plataforma", 1, "Administradores", "plataforma_admins", "plataforma_acessos"), ("Plataforma", 1, "Histórico da plataforma", "plataforma_historico", "plataforma_historico"))


def teste_quatro_estados(b):
    # erro, sem permissão e carregando, no mesmo quadro em toda tela; o vazio, na candidatura nova
    contagem_estados = {}
    atual, ctx, pg = None, None, None
    for perfil, acesso, nome, rota, funcao in ESTADOS:
        if perfil != atual:
            if ctx:
                caso(f"{atual}: os estados sem erro de console", not pg.erros, "; ".join(pg.erros))
                ctx.close()
            ctx, pg = nova_pagina(b, 1366, 900)
            entrar(pg, perfil, acesso)
            atual = perfil
        for codigo, estado in (("servidor", "erro"), ("sem_permissao", "sem-permissao"), ("segurar", "carregando")):
            apoio.falhar(pg, **{funcao: codigo})
            pg.goto(apoio.BASE + f"app/app.html?e={funcao}-{codigo}#/{rota}")
            quadro = pg.locator(f"[data-estado={estado}]:visible") if estado != "carregando" else pg.locator("[data-estado=carregando], .resumo[aria-busy=true]")
            try:
                quadro.first.wait_for(timeout=15000, state="attached")
            except Error:
                caso(f"{nome}: {estado}", False, pg.locator("body").inner_text()[:160]); continue
            pg.wait_for_timeout(150)
            if estado == "carregando":
                certo, dito = quadro.count() >= 1 and pg.locator("[data-estado=erro], [data-estado=sem-permissao]").count() == 0, str(quadro.count())
            else:
                texto = dito = quadro.first.inner_text().replace("\n", " ")
                pagina = pg.locator("body").inner_text().lower()
                botoes = pg.get_by_role("button", name="Tentar de novo").count()
                selo = quadro.first.locator(".selo").inner_text().lower()
                if estado == "erro":
                    certo = quadro.count() == 1 and botoes == 1 and selo == "erro" and "Não foi possível carregar" in texto and texto.lower().count("tente de novo") == 1
                else:
                    certo = quadro.count() == 1 and botoes == 0 and selo == "sem permissão" and "O seu perfil não mostra" in texto and "eça o acesso a quem coordena a campanha" in texto and "tentar de novo" not in pagina and "não carregou" not in pagina
            caso(f"{nome}: {estado}", certo, dito)
            contagem_estados[estado] = contagem_estados.get(estado, 0) + 1
        apoio.falhar(pg)
    ctx.close()
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar_por(pg, "solo@exemplo.com.br"); esperar_tela(pg)
    for nome, rota in (("Aliados", "aliados"), ("Cenários", "simular"), ("Gastos", "gastos"), ("Histórico", "historico"), ("Regiões", "rede?visao=regioes"), ("Rede, Pedidos", "rede?visao=lista&pedidos=1"), ("Rede, Mapa", "rede?visao=mapa"), ("Rede, filtro sem ninguém", "rede?visao=lista&busca=xyzxyz")):
        pg.goto(apoio.BASE + f"app/app.html?v={nome[:4]}{len(nome)}#/{rota}")
        q = pg.locator(("dialog[open] " if "regioes" in rota else "") + "[data-estado=vazio]:visible")
        try:
            q.first.wait_for(timeout=8000)
        except Error:
            pass
        caso(f"{nome}: vazio diz o que fazer", q.count() == 1 and len(q.first.locator("p").inner_text()) > 20 and q.first.locator(".selo").count() == 1, pg.locator(".conteudo").inner_text()[:120].replace("\n", " "))
        contagem_estados["vazio"] = contagem_estados.get("vazio", 0) + 1
    ctx.close()
    print("Estados conferidos:", json.dumps(contagem_estados, ensure_ascii=False))


# ---------- acessibilidade com axe-core ----------
AXE = RAIZ.parent / "publicacao" / "node_modules" / "axe-core" / "axe.min.js"
AXE_RODAR = """() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'], resultTypes: ['violations', 'incomplete'] }).then((r) => {
  const curto = (l) => l.map((v) => ({ id: v.id, impacto: v.impact, ajuda: v.help, nos: v.nodes.map((n) => n.target.flat().join(' ')), dado: v.nodes[0]?.any?.[0]?.message || v.nodes[0]?.none?.[0]?.message || '' }));
  return { violacoes: curto(r.violations), a_ver: curto(r.incomplete) }; })"""


def axe_em(b, tema, largura):
    if not AXE.is_file():
        caso("axe-core instalado (npm ci em publicacao)", False, str(AXE)); return
    fonte = AXE.read_text(encoding="utf-8")
    ctx = apoio.novo_contexto(b, largura, 844 if largura < 500 else 900, tema)
    apoio.preparar(ctx)
    pg = ctx.new_page()
    leves, a_ver, telas = {}, {}, []

    def medir(nome):
        pg.wait_for_timeout(350)
        if not pg.evaluate("!!window.axe"):
            pg.evaluate(fonte)
        r = pg.evaluate(AXE_RODAR)
        telas.append(nome)
        graves = [v for v in r["violacoes"] if v["impacto"] in ("critical", "serious")]
        for v in r["violacoes"]:
            if v not in graves:
                leves.setdefault((v["id"], v["impacto"], v["ajuda"]), []).append(nome)
        for v in r["a_ver"]:
            a_ver.setdefault((v["id"], v["impacto"] or "", v["ajuda"]), []).append(nome)
        caso(f"axe {tema} {largura}: {nome}", not graves, json.dumps([{**v, "nos": v["nos"][:3], "n": len(v["nos"])} for v in graves], ensure_ascii=False)[:900] if graves else "")

    def tela(rota, nome=None):
        ir(pg, rota); medir(nome or rota)

    def fechar():
        # a janela com página de trás fecha 1 página por vez
        for _ in range(4):
            if pg.locator("dialog[open]").count():
                pg.keyboard.press("Escape"); pg.wait_for_timeout(120)

    def janela(abre, nome):
        abre.click()
        pg.locator("dialog[open]").first.wait_for()
        pg.wait_for_function("!document.querySelector('dialog[open] [data-estado=carregando]')")
        medir(nome)
        fechar()

    pg.goto(apoio.BASE + "paula-souza"); pg.wait_for_selector("h1.chamou")
    medir("convite")
    pg.locator("details.completar summary").click(); pg.locator("form button[type=submit]").click()
    medir("convite com erro")
    pg.goto(apoio.BASE + "equipe-renata"); pg.wait_for_selector("form.form-convite"); medir("convite de equipe")
    pg.goto(apoio.BASE + "nao-existe-este"); pg.wait_for_selector("[data-estado=vazio]"); medir("convite que não existe")
    pg.goto(apoio.BASE + "app/entrar.html"); pg.wait_for_selector("[data-perfis]"); medir("entrar")
    pg.goto(apoio.BASE + "app/sem-conexao.html"); pg.wait_for_selector("h1"); medir("sem internet")
    entrar(pg, "Acesso total")
    for rota in ("hoje", "rede", "rede?visao=rede", "rede?visao=liderancas", "rede?visao=pedidos", "rede?visao=mapa", "rede?visao=mapa&cidade=3509502", "rede?visao=lista&papel=apoiador", "convites", "gestao",
                 "equipe", "perfis", "metas", "gastos", "gastos?por=pessoa", "simular", "aliados", "planilhas", "historico", "ajustes", "frente"):
        tela(rota)
    ir(pg, "hoje")
    janela(pg.locator(".conteudo button.numero").first, "janela: lista de um número")
    janela(pg.locator(".recentes .linha-abrir").first, "janela: ficha")
    janela(pg.locator("#topo [data-conta]"), "janela: conta")
    janela(pg.locator("[data-buscar]"), "janela: busca")
    ir(pg, "rede")
    janela(pg.locator("[data-mais]:visible, [data-filtros]:visible"), "janela: mais filtros")
    if pg.locator("[data-abre-escolha=municipio]").is_visible():
        janela(pg.locator("[data-abre-escolha=municipio]"), "janela: escolher cidade")
    else:
        abrir_filtros(pg)
        pg.locator("dialog[open] [data-lugar=municipio]").click()
        pg.locator("dialog.janela[open] [role=option]").first.wait_for()
        medir("janela: escolher cidade")
        fechar()

    ir(pg, "rede?visao=mapa")
    janela(pg.locator("[data-acao=regioes]"), "janela: regiões")
    ir(pg, "rede?visao=regioes")
    pg.locator("[data-acao=criar-regiao]").click()
    pg.locator("dialog[open] #rg-nome").fill("A"); pg.locator("dialog[open] [type=submit]:visible").click()
    medir("janela: criar região, com erro no campo"); fechar()
    ir(pg, "convites")
    janela(pg.get_by_role("button", name="Criar convite"), "janela: criar convite")
    janela(pg.locator(".link-cartao").first.get_by_role("button", name="Mostrar QR"), "janela: QR")
    ir(pg, "equipe")
    janela(pg.get_by_role("button", name="Incluir pessoa"), "janela: incluir na equipe")
    ir(pg, "perfis")
    pg.get_by_role("button", name="Criar perfil").first.click()
    continuar(pg)
    medir("janela: criar perfil, com erro no campo"); fechar()
    for rota, botao in (("metas", "Incluir meta"), ("gastos", "Incluir gasto"), ("aliados", "Incluir aliado"), ("simular", "Novo cenário")):
        ir(pg, rota)
        janela(pg.get_by_role("button", name=botao).first, f"janela: {botao}")
    ir(pg, "rede?visao=lista&mensagens=sem_mensagens"); medir("rede: não autorizou mensagens")
    pg.locator(".conteudo .linha-abrir").first.click(); pg.locator("dialog[open] [data-sem-mensagem]").wait_for(); medir("janela: ficha de quem não autorizou")
    pg.get_by_role("button", name="Registrar contato feito").click(); medir("janela: contato com quem não autorizou"); fechar()
    ir(pg, "gastos"); janela(pg.locator(".conteudo .linha-abrir").first, "janela: gasto")
    ir(pg, "simular"); janela(pg.locator(".resultado dt .bt-ajuda").first, "janela: corte das sobras")
    pg.locator(".cenario-item", has_text="Alianças").get_by_role("button", name="Mudar cenário").click()
    pg.locator("dialog[open] [data-passo='1']").click(); medir("janela: cenário de alianças"); fechar()
    for codigo, nome in (("servidor", "erro"), ("sem_permissao", "sem-permissao")):
        apoio.falhar(pg, historico_listar=codigo)
        pg.goto(apoio.BASE + f"app/app.html?x={codigo}#/historico"); pg.wait_for_selector(f"[data-estado={nome}]"); medir(f"estado: {nome}")
    apoio.falhar(pg)
    entrar(pg, "Liderança")
    for rota in ("hoje", "rede", "convites"):
        tela(rota, f"liderança: {rota}")
    entrar(pg, "Frente")
    for rota in ("candidaturas", "convites", "gestao", "acessos", "perfis", "marca", "historico"):
        tela(rota, f"organização: {rota}")
    entrar(pg, "Plataforma", escolher=1)
    for rota in ("organizacoes", "gestao", "plataforma_admins", "plataforma_acessos", "plataforma_acessos?alvo=o-partido", "plataforma_historico"):
        tela(rota, f"plataforma: {rota}")
    ctx.close()
    print(f"axe {tema} {largura}: {len(telas)} telas e janelas")
    for titulo_, d in (("leve ou moderado", leves), ("para olhar", a_ver)):
        for (i, imp, ajuda), onde in sorted(d.items()):
            print(f"axe {titulo_}: {i} [{imp}] {ajuda}. {len(onde)} telas: {', '.join(onde[:4])}")


def teste_axe_claro_celular(b):
    axe_em(b, "claro", 390)


def teste_axe_claro_mesa(b):
    axe_em(b, "claro", 1366)


def teste_axe_escuro_celular(b):
    axe_em(b, "escuro", 390)


def teste_axe_escuro_mesa(b):
    axe_em(b, "escuro", 1366)


def teste_mapa_municipio_novo(b):
    # município instalado em 2025: tem forma e a mesma base de população dos outros
    ctx, pg = nova_pagina(b, 1366, 900)
    base = json.loads((RAIZ / "exemplo" / "base.json").read_text(encoding="utf-8"))
    for i, p in enumerate([p for p in base["pessoas"] if p["campanha_id"] == "c-renata"][5:25]):
        p.update(municipio_cod="5107925" if i < 4 else "5101837", uf="MT")
    ctx.route("**/exemplo/base.json", lambda r: r.fulfill(status=200, body=json.dumps(base), content_type="application/json"))
    entrar(pg, "Acesso total")
    ir(pg, "rede?visao=mapa&cidade=5101837&medida=por_mil")
    pg.locator(".mapa-info .foco-nome").wait_for()
    info = pg.locator(".mapa-info").inner_text()
    caso("Boa Esperança do Norte: população com a base certa", "Boa Esperança do Norte - MT" in info and f"População: {POP_BEN} (" in info and "2026)." in info and "Censo" not in info, info)
    forma = pg.locator("path[data-cod='5101837']").bounding_box()
    caso("Boa Esperança do Norte: tem forma no mapa", forma["width"] > 2 and forma["height"] > 2, str(forma))
    pg.get_by_role("button", name="Pessoas por 1.000 habitantes").click()
    leg = pg.locator(".legenda p").first.inner_text()
    caso("Legenda da taxa: 1 base só, com a fonte e o ano", leg.startswith("Pessoas por 1.000 habitantes. População: ") and leg.count("2026") == 1 and "Boa Esperança" not in leg and "Censo" not in leg, leg)
    caso("Mapa do município novo sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_convite_equipe(b):
    ctx, pg = nova_pagina(b, 390, 1000)  # em 390 x 844 este cadastro vem em passos: teste_convite_no_centro_celular
    pg.goto(apoio.BASE + "equipe-renata")
    pg.locator(".form-convite").wait_for()
    form = pg.locator(".form-convite")
    caso("Convite de equipe: o e-mail está à vista e a tela diz que a equipe confirma", form.get_by_label("E-mail").is_visible() and "a equipe confirma o seu acesso" in form.inner_text())
    preencher_basico(pg, "Nova Equipe", "19987650001")
    escolher_cidade(pg)
    aceitar(pg)
    pg.get_by_role("button", name="Entrar na rede").click()
    caso("Convite de equipe: sem e-mail, não envia", "Confira o e-mail" in pg.locator(".erro-form").inner_text(), pg.locator(".erro-form").inner_text())
    form.get_by_label("E-mail").fill("equipe.nova@exemplo.com.br")
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.locator("[data-espera]").wait_for()
    caso("Convite de equipe: depois do envio, a tela manda esperar", "não tente entrar no app" in pg.locator("[data-espera]").inner_text())
    ctx.close()


def teste_convite_repetido(b):
    """a resposta do cadastro se perde: o 2º toque não cadastra de novo"""
    ctx, pg = nova_pagina(b, 390, 844)
    pg.goto(apoio.BASE + "paula-souza")
    pg.locator(".form-convite").wait_for()
    preencher_basico(pg, "Repetida Silva", "19987650002")
    escolher_cidade(pg)
    aceitar(pg)
    apoio.falhar(pg, convite_cadastrar="gravou:rede")
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.wait_for_function("document.querySelector('.erro-form').textContent.trim()")
    apoio.falhar(pg)
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.wait_for_function("!document.querySelector('.form-convite')")
    texto = pg.locator("#convite").inner_text()
    caso("Convite com a resposta perdida: o 2º toque mostra o cadastro feito", "já está na rede" not in texto and "Não foi possível" not in texto and pg.locator("#convite .qr, #convite [data-copiar], #convite button", has_text="Copiar").count() >= 1, texto[:160])
    ctx.close()
    ctx, pg = nova_pagina(b, 390, 844)
    pg.goto(apoio.BASE + "paula-souza")
    pg.locator(".form-convite").wait_for()
    preencher_basico(pg, "Tente Souza", "19987650003")
    escolher_cidade(pg)
    aceitar(pg)
    apoio.falhar(pg, convite_cadastrar="tente_de_novo")
    pg.get_by_role("button", name="Entrar na rede").click()
    pg.wait_for_function("document.querySelector('.erro-form').textContent.trim()")
    caso("Convite com tente_de_novo: a tela não diz que alguém já está na rede", pg.locator(".erro-form").inner_text() == "O cadastro não foi gravado. Tente de novo.", pg.locator(".erro-form").inner_text())
    ctx.close()


def teste_senha_perdida(b):
    """incluir acesso com a resposta perdida: 1 acesso só, e a janela oferece Gerar senha nova"""
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "equipe")
    base = contagem(pg)[0]
    pg.locator("[data-acao=incluir-pessoa]").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Nome completo").fill("Senha Perdida")
    d.get_by_label("E-mail", exact=True).fill("senha.perdida@exemplo.com.br")
    apoio.falhar(pg, equipe_incluir="gravou:rede")
    d.locator("[type=submit]").click()
    pg.wait_for_function("document.querySelector('dialog[open] [role=alert]').textContent.trim()")
    apoio.falhar(pg)
    d.locator("[type=submit]").click()
    d.locator("[data-gerar]").wait_for()
    caso("Senha perdida: a janela diz que gravou e que a senha se perdeu", "foi gravado" in d.inner_text() and "se perdeu" in d.inner_text())
    d.locator("[data-gerar]").click()
    caso("Senha perdida: Gerar senha nova mostra a senha", bool(re.fullmatch(r"[a-z]+-[a-z]+-\d{4}", senha_da_janela(pg))))
    concluir_senha(pg)
    pg.wait_for_function("(n) => document.querySelector('.contagem .total')?.dataset.total === String(n)", arg=base + 1)
    caso("Senha perdida: 1 acesso a mais, não 2", contagem(pg)[0] == base + 1)
    ctx.close()


def teste_espera_entrada(b):
    ctx, pg = nova_pagina(b, 390, 844)
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.get_by_label("E-mail", exact=True).fill("total@exemplo.com.br")
    ok = pg.locator("#entrar-ok")
    for i in range(5):
        pg.locator("input[type=password]").first.fill("errada-123")
        ok.click()
        pg.wait_for_function("document.querySelector('.form-entrar [role=alert]').textContent.trim()")
    espera = pg.locator("[data-espera]")
    espera.wait_for(state="visible", timeout=8000)  # a tela lê espera.js só agora
    caso("Entrar: no 5º erro, a tela conta os segundos e segura o botão", ok.is_disabled() and bool(re.search(r"Espere [123] segundos? para tentar de novo", espera.inner_text())), espera.inner_text())
    pg.wait_for_function("!document.querySelector('#entrar-ok').disabled", timeout=8000)
    pg.locator("input[type=password]").first.fill("exemplo-2026")
    ok.click()
    pg.wait_for_selector(".cartao-acesso, .conteudo h1")
    caso("Entrar: no fim da espera, o botão volta e a senha certa entra", True)
    ctx.close()


def teste_planilha_paginas(b):
    """160 pessoas em páginas de 7: progresso, Cancelar e soma que não bate"""
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    pg.evaluate("sessionStorage.setItem('multiplica.exemplo.por_pagina', '7')")
    ir(pg, "rede")
    total = contagem(pg)[0]
    pg.evaluate("""() => { window.vistos = []; new MutationObserver(() => { const e = document.querySelector('.baixando [role=status]'); if (e) vistos.push(e.textContent); }).observe(document.body, { childList: true, subtree: true, characterData: true }); }""")
    nome, csv = baixar_do_topo(pg)
    vistos = pg.evaluate("window.vistos")
    caso("Planilha em páginas: o arquivo tem todas as linhas, 1 cabeçalho e nenhuma repetida", len(linhas_csv(csv)) == total + 1 and len(set(linhas_csv(csv))) == total + 1, f"{len(linhas_csv(csv)) - 1} de {total}")
    caso("Planilha em páginas: o progresso anda à vista", f"14 de {total} linhas." in vistos, str(vistos[:3]))
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")

    baixados = []
    pg.on("download", lambda x: baixados.append(x))
    pg.evaluate("""() => new MutationObserver((_, o) => { const c = document.querySelector('.baixando button'); if (c) { o.disconnect(); c.click(); } }).observe(document.body, { childList: true, subtree: true })""")
    pg.locator(".rede-topo [data-baixar]").click()
    aviso(pg, "Download cancelado")
    pg.wait_for_timeout(600)
    caso("Planilha em páginas: Cancelar para e não grava arquivo", not baixados and pg.locator("dialog.janela[open]").count() == 0)
    caso("Planilha em páginas sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

    ctx = apoio.novo_contexto(b, 1366, 900)
    apoio.preparar(ctx)
    # o banco diz 1 linha a mais do que manda
    fonte = (RAIZ / "js" / "exemplo" / "gestao.js").read_text(encoding="utf-8")
    assert "{ total: todas.length }), proxima" in fonte
    ctx.route(apoio.BASE + "js/exemplo/gestao.js", lambda r: r.fulfill(status=200, body=fonte.replace("{ total: todas.length }), proxima", "{ total: todas.length + 1 }), proxima"), content_type="text/javascript"))
    pg = ctx.new_page()
    entrar(pg, "Acesso total")
    ir(pg, "rede")
    baixados = []
    pg.on("download", lambda x: baixados.append(x))
    pg.locator(".rede-topo [data-baixar]").click()
    aviso(pg, "não foi gravada")
    pg.wait_for_timeout(400)
    caso("Planilha com a soma diferente do total: a tela diz e não entrega arquivo", not baixados)
    ctx.close()


def teste_historico_periodo(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    # o servidor de exemplo corta em 3 linhas; a tela só oferece o período acima de 20.000, então o total vem alto
    g = json.loads((RAIZ / "exemplo" / "gestao.json").read_text(encoding="utf-8"))
    modelo = next(a for a in g["auditoria"] if a["campanha_id"] == "c-renata")
    g["auditoria"] = [{**modelo, "quando": f"2026-11-{1 + i % 28:02d}T12:00:00-03:00"} for i in range(20010)]
    ctx.route(apoio.BASE + "exemplo/gestao.json", lambda r: r.fulfill(status=200, body=json.dumps(g), content_type="application/json"))
    entrar(pg, "Acesso total")
    ir(pg, "historico")
    pg.locator("[data-acao=baixar-periodo]").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_role("button", name="Baixar o período").click()
    caso("Histórico por período: sem a 1ª data, a janela pede as 2", "2 datas" in d.locator("[role=alert]").inner_text())
    d.get_by_label("De").fill("2026-11-03")
    d.get_by_label("Até").fill("2026-11-04")
    with pg.expect_download() as x:
        d.get_by_role("button", name="Baixar o período").click()
    csv = baixado(x.value)
    esperado = sum(1 for a in g["auditoria"] if a["quando"][:10] in ("2026-11-03", "2026-11-04"))
    caso("Histórico por período: só os 2 dias, sem corte", len(linhas_csv(csv)) - 1 == esperado and "cortado" not in x.value.suggested_filename, f"{len(linhas_csv(csv)) - 1} de {esperado}")
    ctx.close()


def teste_permissao_do_banco(b):
    """dado_pessoal e editar de meus_acessos decidem os botões: quem só lê não vê ação de gravar, quem não vê nomes não vê nome"""
    gravar = "[data-acao^=incluir], [data-acao^=criar], [data-acao=novo-convite], [data-pedido] button"
    for email, edita, ve in (("consulta@exemplo.com.br", False, True), ("semnomes@exemplo.com.br", True, False)):
        ctx, pg = nova_pagina(b, 1366, 900)
        entrar_por(pg, email)
        pg.wait_for_selector(".conteudo h1")
        esperar_tela(pg)
        base = json.loads((RAIZ / "exemplo" / "base.json").read_text(encoding="utf-8"))
        nomes = [p["nome"] for p in base["pessoas"] if p["campanha_id"] == "c-caio"]
        achados, botoes, erros = [], [], []
        for rota in ("inicio", "rede", "convites", "gestao", "metas", "gastos", "aliados", "simular", "equipe", "perfis", "historico"):
            ir(pg, rota)
            texto = pg.locator(".conteudo").inner_text()
            achados += [(rota, n) for n in nomes if n in texto]
            botoes += [(rota, x) for x in pg.locator(gravar).all_inner_texts()]
            if pg.locator("[data-estado=erro]").count():
                erros.append(rota)
        caso(f"{email}: nenhuma tela em erro", not erros and not pg.erros, f"{erros} {pg.erros[:2]}")
        if not edita:
            caso(f"{email}: quem só lê não vê botão de gravar, fora de Gastos, que tem permissão própria", botoes == [("gastos", "Incluir gasto")], str(botoes))
            caso(f"{email}: quem vê dado pessoal lê os nomes", len(achados) > 0)
        if not ve:
            caso(f"{email}: sem dado pessoal, nenhum nome de pessoa na tela", not achados, str(achados[:4]))
        ctx.close()


def teste_mapa_de_uma_pessoa(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "rede?visao=rede")
    pg.locator(".descer").first.click()
    pg.locator("[data-no-mapa]").first.wait_for()
    pg.locator("[data-no-mapa]").first.click()
    pg.wait_for_url(re.compile("visao=mapa"))
    esperar_tela(pg)
    pg.locator(".conteudo svg, .conteudo canvas").first.wait_for()
    caso("Ver no Mapa: o Mapa abre só com a rede da pessoa, e o endereço guarda o filtro", "rede_de=" in pg.url and pg.locator(".rede-filtros .chip").count() == 1, pg.url)
    caso("Ver no Mapa sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_janela_atrasada(b):
    # o servidor lento segura o arquivo da janela; a pessoa troca de tela antes de ele chegar
    def segurar(ctx, arquivo):
        presos, solto = [], []
        ctx.route(f"**/js/telas/{arquivo}", lambda r: apoio.servir(r) if solto else presos.append(r))

        def soltar(pg):
            solto.append(True)
            for r in presos:
                apoio.servir(r)
            pg.evaluate("(a) => import(`/js/telas/${a}`).then(() => new Promise((ok) => setTimeout(ok, 300)))", arquivo)
        return soltar

    tocar_busca = lambda pg: (abrir_busca(pg, "maria"), pg.locator(".busca-achados [role=option]:has(.avatar)").first.click(), pg.locator("dialog.janela [data-fechar]").last.click())
    casos = (("a ficha de quem entrou agora", "inicio", "ficha.js", lambda pg: pg.locator(".recentes .linha-abrir").first.click()),
             ("a lista de um número", "inicio", "abrir-lista.js", lambda pg: pg.locator(".faixa-numeros button").first.click()),
             ("a lista das entradas em 30 dias", "inicio", "abrir-lista.js", lambda pg: pg.locator("[data-soma-dias]").click()),
             ("os filtros da Rede", "rede", "mais-filtros.js", lambda pg: pg.locator("[data-mais]").click()),
             ("as regiões do Mapa", "rede?visao=mapa", "regioes.js", lambda pg: pg.locator("[data-acao=regioes]").click()),
             ("a ficha achada na busca", "inicio", "ficha.js", tocar_busca))
    for nome, rota, arquivo, tocar in casos:
        ctx, pg = nova_pagina(b, 1366, 900)
        soltar = segurar(ctx, arquivo)
        entrar(pg, "Acesso total")
        ir(pg, rota)
        tocar(pg)
        ir(pg, "gastos")
        soltar(pg)
        caso(f"Servidor lento: {nome} não abre sobre a tela seguinte", pg.locator("dialog").count() == 0 and "gastos" in pg.url)
        caso(f"Servidor lento: {nome}, sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()
    # quem espera na tela recebe a janela, e 2 toques abrem 1 só
    ctx, pg = nova_pagina(b, 1366, 900)
    soltar = segurar(ctx, "ficha.js")
    entrar(pg, "Acesso total")
    for _ in range(2):
        pg.locator(".recentes .linha-abrir").first.click()
    soltar(pg)
    pg.locator("dialog.janela .ficha-topo").wait_for()
    caso("Servidor lento: 2 toques na mesma pessoa abrem 1 ficha", pg.locator("dialog .janela-pagina").count() == 1, str(pg.locator("dialog .janela-pagina").count()))
    ctx.close()


# ---------- onda B7 ----------
# cada etiqueta ligada: caixa inteira dentro do cabeçalho, com respiro, alvo de 44 px e sem palavra partida
LIGADOS = """() => { const topo = document.querySelector('.rede-topo').getBoundingClientRect(), cx = document.querySelector('.ligados'), fora = [];
  const pecas = [...cx.querySelectorAll(':scope > .toque, .toque-duplo, .chip, [data-limpar]')].filter((e) => e.checkVisibility());
  for (const e of pecas) { const r = e.getBoundingClientRect(), nome = e.textContent;
    if (r.left < topo.left + 6 || r.right > topo.right - 6 || r.top < 0 || r.bottom > innerHeight) fora.push('fora: ' + nome);
    for (const b of e.matches('button') ? [e] : e.querySelectorAll('button')) { const q = b.getBoundingClientRect(); if (Math.min(q.width, q.height) < 43.9) fora.push('alvo menor que 44: ' + nome); }
    const t = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let n; (n = t.nextNode());) for (const m of n.data.matchAll(/\\S+/g)) { const k = document.createRange(); k.setStart(n, m.index); k.setEnd(n, m.index + m[0].length);
      const l = [...k.getClientRects()].filter((x) => x.width > 0); if (new Set(l.map((x) => Math.round(x.top))).size > 1) fora.push('palavra partida: ' + m[0]);
      if (l.some((x) => x.left < r.left - 0.5 || x.right > r.right + 0.5)) fora.push('texto fora da etiqueta: ' + m[0]);
      if (l.some((x) => x.top < r.top + 4 || x.bottom > r.bottom - 4)) fora.push('texto encosta na borda: ' + m[0]); } }
  pecas.forEach((a, i) => pecas.slice(i + 1).forEach((b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); if (x.left < y.right - 0.5 && y.left < x.right - 0.5 && x.top < y.bottom - 0.5 && y.top < x.bottom - 0.5) fora.push('sobreposto: ' + a.textContent + ' e ' + b.textContent); }));
  const mais = cx.querySelector('.mais-ligados'), etiquetas = pecas.filter((e) => !e.matches('[data-limpar], .mais-ligados')), abre = document.querySelector('[data-filtros]');
  return { n: pecas.length, limpar: pecas.at(-1)?.matches('[data-limpar]') || false, fora, topo: Math.round(topo.height), etiquetas: etiquetas.length, mais: mais ? +mais.textContent.slice(1) : 0,
    linhas: new Set(pecas.map((e) => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2))).size, abre: abre.checkVisibility() ? abre.textContent : '' }; }"""


def ligados_ok(r, largura, n):
    """600 px ou mais: todas as etiquetas e Limpar filtros. Celular: 1 etiqueta inteira; com 2 ou mais, 1 linha com as que cabem e "+N", ou só o botão Filtros (n)"""
    if r["fora"]:
        return False
    if largura >= 600:
        return r["n"] == n + 1 and r["limpar"]
    if n == 1:
        return r["etiquetas"] == 1
    if not r["etiquetas"]:
        return r["mais"] == 0 and r["abre"] == f"Filtros ({n})"
    return r["linhas"] == 1 and r["etiquetas"] + r["mais"] == n and (r["mais"] > 0 or r["abre"] == f"Filtros ({n})")
FILTROS_B7 = {1: "celular=pendente", 2: "cidade=3509502&celular=pendente", 4: "regiao=r-campinas&cidade=3509502&celular=pendente&mensagens=sem_mensagens"}


def teste_filtros_a_vista(b):
    """do celular à largura em que os filtros cabem, os ligados e o Limpar filtros ficam à vista, inteiros, com 1, 2 e 4 filtros, nas 3 visões"""
    for largura in (280, 320, 360, 390, 768, 1024, 1240):
        ctx, pg = nova_pagina(b, largura, 800)
        entrar(pg, "Acesso total")
        for visao in ("lista", "rede", "mapa"):
            for n, f in FILTROS_B7.items():
                ir(pg, f"rede?visao={visao}&{f}")
                esperar_rede(pg)
                pg.wait_for_function("!/(3509502|r-campinas)/.test(document.querySelector('.ligados').textContent)")
                r = pg.evaluate(LIGADOS)
                caso(f"{largura} px, {visao}, {n} filtros: etiquetas à vista, inteiras, e Limpar filtros", ligados_ok(r, largura, n) and sem_lateral(pg), str(r))
        if pg.locator(".ligados [data-tirar]:visible").count():
            pg.locator(".ligados [data-tirar]:visible").first.focus()
            pg.keyboard.press("Enter")
        else:  # nenhuma etiqueta coube: tira pela janela
            d = abrir_filtros(pg)
            d.locator("#mf-situacao").select_option("")
            d.get_by_role("button", name="Aplicar os filtros").focus()
            pg.keyboard.press("Enter")
            pg.wait_for_function("!document.querySelector('dialog[open]')")
        esperar_rede(pg)
        caso(f"{largura} px: tirar 1 filtro pelo teclado não perde o foco", pg.evaluate("document.activeElement !== document.body && !!document.activeElement.closest('.rede-topo')"))
        if largura < 600:
            toque(pg, "liderancas")
            caso(f"{largura} px: ligar um filtro na janela o liga no cabeçalho, com o foco no botão que abre a janela", pg.evaluate("document.activeElement.matches('[data-filtros], [data-mais-ligados]') && document.activeElement.checkVisibility() && !!document.querySelector('.ligados [data-toque=liderancas]')"))
        else:
            pg.locator("[data-toque=liderancas]").focus()
            pg.keyboard.press("Enter")
            esperar_rede(pg)
            caso(f"{largura} px: ligar um filtro leva a etiqueta para cima, com o foco nela", pg.evaluate("document.activeElement.matches('.ligados [data-toque=liderancas]')"))
        limpar_filtros(pg)
        esperar_rede(pg)
        caso(f"{largura} px: Limpar filtros tira todos, e a caixa some", pg.locator(".ligados").is_hidden() and pg.locator("[data-limpar]").is_hidden() and "celular" not in pg.url)
        caso(f"{largura} px: sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()
    # a caixa só existe enquanto a faixa rola de lado: na mesa, a ordem dos filtros é a de sempre
    ctx, pg = nova_pagina(b, 390, 800)
    entrar(pg, "Acesso total")
    ir(pg, "rede?visao=lista&celular=pendente")
    esperar_rede(pg)
    pg.set_viewport_size({"width": 1366, "height": 800})
    pg.wait_for_function("!document.querySelector('.ligados').children.length")
    caso("Girar para a tela larga devolve a etiqueta à faixa", pg.locator(".faixa > [data-toque=confirmar][aria-pressed=true]").count() == 1)
    ctx.close()


# a janela inteira, sem nada passando da borda dela
FORA_DA_JANELA = """() => { const d = document.querySelector('dialog.janela[open]'), r = d.getBoundingClientRect(); return [...d.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && q.height && !e.closest('thead') && (q.right > r.right + 0.5 || q.left < r.left - 0.5); }).map((e) => e.tagName + ' ' + e.textContent.trim().slice(0, 30)); }"""


def teste_pagamentos_no_celular(b):
    """a janela do gasto: em tela estreita, os pagamentos viram lista; na mesa, tabela"""
    gasto = next(g for g in G_EX["gastos"] if len(g["pagamentos"]) > 1)
    for largura in (280, 320, 360, 390, 768, 1366, 2560):
        ctx, pg = nova_pagina(b, largura, 800)
        entrar(pg, "Acesso total")
        ir(pg, "gastos")
        pg.locator(".conteudo .linha-abrir").nth(0).wait_for()
        for i in range(pg.locator(".conteudo .linha-abrir").count()):
            pg.locator(".conteudo .linha-abrir").nth(i).click()
            pg.locator("dialog.janela[open] .ficha-dados").wait_for()
            if pg.locator("dialog.janela[open] .parcelas tbody tr").count() == len(gasto["pagamentos"]):
                break
            fechar_janela(pg)
        linhas = pg.locator("dialog.janela[open] .parcelas tbody tr")
        fora = pg.evaluate(FORA_DA_JANELA)
        dentro = pg.evaluate("(() => { const d = document.querySelector('dialog.janela[open]'); return [d, ...d.querySelectorAll('*')].filter((e) => !e.closest('thead')).every((e) => getComputedStyle(e).overflowX === 'visible' || e.scrollWidth <= e.clientWidth + 1); })()")
        caso(f"Gasto em {largura} px: nada passa da janela nem rola de lado", linhas.count() == 2 and not fora and dentro, str(fora[:4]))
        lista = linhas.first.evaluate("(e) => getComputedStyle(e).display === 'grid'")
        caso(f"Gasto em {largura} px: {'lista' if largura < 768 else 'tabela'} de pagamentos", lista == (largura < 768))
        texto = linhas.first.inner_text().replace("\u00a0", " ")
        caso(f"Gasto em {largura} px: data, forma e valor inteiros", "10/11/2026" in texto and "Pix" in texto and "1.500,00" in texto, texto)
        ctx.close()


def informados(pg, nome, tipo):
    """os números que a tela mostra ao mudar o cenário: a janela é a fonte, lida campo a campo"""
    pg.locator(".cenario-item", has_text=nome).get_by_role("button", name="Mudar cenário").click()
    d = pg.locator("dialog.janela[open]")
    pg.locator("dialog[open] [data-passo='1']").click()
    v = lambda x: d.locator(x).input_value()
    cidades = lambda x: [[p.strip() for p in l.split(";")] for l in v(x).split("\n") if l.strip()]
    if tipo == "quociente":
        sua = d.locator("#cn-nossa option:checked").inner_text()
        campo = lambda x: d.locator(x).evaluate_all("(l) => l.map((e) => e.value)")
        linhas = [("Vagas em disputa", "", v("#cn-vagas"))]
        for n, q, cands in zip(campo("[data-nome]"), campo("[data-votos]"), campo("[data-candidatos]"), strict=True):
            linhas += [("Votos da sua lista" if n == sua else "Votos da lista", n, q)] + [("Votos do candidato", n, x) for x in re.split(r"[;\s]+", cands) if x]
        fonte = v("#cn-fonte") or "não informada"
    else:
        fonte = "não informada"
        if tipo == "aliancas":
            linhas = [(f"Taxa do apoio {t}", "", v(f"#cn-tx-{k}")) for k, t in (("forte", "forte"), ("media", "médio"), ("fraca", "fraco"))]
        elif tipo == "dobradinha":
            linhas = [("Transferência", v("#cn-parceiro"), v("#cn-tx"))] + [(n, c[0], q) for c in cidades("#cn-municipios") for n, q in zip(("Nossos votos", "Votos do parceiro", "Eleitores"), c[1:])]
        else:
            linhas = [("Meta de votos", "", v("#cn-votos")), ("Votos por contato", "", v("#cn-vpc")), ("Contatos por liderança", "", v("#cn-cpl"))] + [("Votação de referência", c[0], c[1]) for c in cidades("#cn-referencia")]
    fechar_janela(pg)
    return [(o, onde, q.replace(".", ""), fonte) for o, onde, q in linhas]


def teste_planilha_cenarios(b):
    """a planilha de cenários aberta e conferida contra a tela, cenário a cenário, pelos 2 caminhos de baixar"""
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "simular")
    # 1 cenário com fonte, e com o nome que pede aspas no CSV
    pg.locator(".cenario-item", has_text="Quociente: cenário base").get_by_role("button", name="Mudar cenário").click()
    d = pg.locator("dialog.janela[open]")
    pg.locator("dialog[open] [data-passo='1']").click()
    d.locator("#cn-fonte").fill("TSE; resultado de 2022")
    d.get_by_role("button", name="Gravar o cenário").click()
    pg.wait_for_function("!document.querySelector('dialog.janela[open]')")
    esperar_tela(pg)
    cs = [c for c in G_EX["cenarios"] if c["campanha_id"] == "c-renata"]
    _, topo = baixar_do_topo(pg)
    ir(pg, "planilhas")
    cartao = pg.locator("[data-planilha=cenarios]")
    caso("Planilha de cenários: o cartão diz quantos cenários, não linhas", cartao.locator("[data-linhas]").inner_text() == f"{len(cs)} cenários", cartao.inner_text())
    csv = baixar_planilha(pg, "cenarios")
    aviso = pg.locator(".avisos .aviso").last.inner_text()
    linhas = list(leitor_csv(csv))
    caso("Planilha de cenários: igual por Gestão, Cenários e por Planilhas", csv == topo)
    caso("Planilha de cenários: cabeçalho em linguagem da tela", linhas[0] == ["Cenário", "Tipo", "O que foi informado", "Lista, candidatura ou cidade", "Código IBGE da cidade", "Número", "Medida", "Fonte", "Criado em", "Mudado em"], str(linhas[0]))
    caso("Planilha de cenários: o aviso diz as linhas do arquivo", f"com {len(linhas) - 1} linhas" in aviso, aviso)
    nomes = {f["id"]: f["properties"]["nome"] for f in json.loads((RAIZ / "dados" / "geo" / "SP.json").read_text(encoding="utf-8"))["features"]}
    ir(pg, "simular")
    for c in cs:
        tela = informados(pg, c["nome"], c["tipo"])
        dela = [l for l in linhas[1:] if l[0] == c["nome"]]
        limpo = [(l[2].removesuffix(" (valor de partida)"), l[4].strip('="') or l[3], l[5].replace(".", ""), l[7]) for l in dela]
        caso(f"Planilha de cenários, {c['nome']}: {len(tela)} números iguais aos da tela, com a fonte", limpo == tela, str([x for x in zip(limpo, tela) if x[0] != x[1]][:3]))
        caso(f"Planilha de cenários, {c['nome']}: cidade com nome e código, medida em toda linha", all(l[6] and (not l[4] or l[3] == f"{nomes[l[4].strip(chr(34) + '=')]} - SP") for l in dela))
        partida = [l for l in dela if "valor de partida" in l[2]]
        caso(f"Planilha de cenários, {c['nome']}: diz o valor de partida só no que ninguém informou", len(partida) == (3 if c["parametros"] == {} else 0), str(len(partida)))
    ir(pg, "historico")
    caso("Histórico: o download diz quantos cenários", f"baixou a planilha de cenários, com {len(cs)} cenários." in pg.locator(".conteudo").inner_text())
    caso("Planilha de cenários sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()

# ---------- onda B8 ----------
APELIDOS = G_EX["nomes_exibicao"]["pessoas"]


def base_com_saida():
    """BASE_EX com 2 pessoas que saíram da rede e deixaram gente abaixo: 1 na rede da Liderança e 1 na região de Campinas"""
    base = json.loads(json.dumps(BASE_EX))
    gente = {p["id"]: p for p in base["pessoas"] if p["campanha_id"] == "c-renata"}

    def acima(p):
        return [] if not p["indicado_por"] else [p["indicado_por"], *acima(gente[p["indicado_por"]])]
    abaixo = {k: sum(k in acima(p) for p in gente.values()) for k in gente}
    lider = next(m["pessoa_id"] for m in BASE_EX["membros"] if m["conta"] == "lideranca@exemplo.com.br" and m["campanha_id"] == "c-renata")
    um = max((p for p in gente.values() if lider in acima(p)), key=lambda p: abaixo[p["id"]])
    outra = max((p for p in gente.values() if len(acima(p)) > 1 and lider not in acima(p) and p["id"] != lider and p["municipio_cod"] in CAMPINAS), key=lambda p: abaixo[p["id"]])
    assert abaixo[um["id"]] and abaixo[outra["id"]]
    for p in (um, outra):
        p["removido_em"] = "2026-12-01T10:00:00-03:00"
    return base, lider


def abrir_arvore(pg):
    """abre todos os ramos, grupos e Carregar mais, até não sobrar nenhum"""
    for _ in range(400):
        pg.wait_for_function("!document.querySelector('.arvore .esqueleto')")
        b = pg.locator(".arvore .abrir-ramo[aria-expanded=false], .arvore [data-mais]")
        if not b.count():
            return
        b.first.click()


LER_ARVORE = """() => { const n = (e) => parseInt((e?.textContent || '0').replace(/\\D/g, ''), 10) || 0, ruins = [], nos = [];
  const soma = (ul) => [...ul.querySelectorAll(':scope > li:not(.arvore-mais)')].reduce((s, li) => { const no = li.querySelector(':scope > .no'), dentro = li.querySelector(':scope > .arvore');
    if (no.matches('.grupo')) { const t = +no.querySelector('[data-grupo]').dataset.grupo; if (soma(dentro) !== t) ruins.push(no.textContent.trim() + ': ' + t); return s + t; }
    const conta = no.querySelector('.no-quem .t-legenda').textContent, eu = /^Candidatura/.test(conta) || /fora do filtro/.test(conta) ? 0 : 1, rede = n(no.querySelector('[data-na-rede] b'));
    if ((dentro ? soma(dentro) : 0) !== rede) ruins.push(no.querySelector('.descer').textContent + ': ' + rede);
    if (eu) nos.push(no.querySelector('.descer').textContent); return s + eu + rede; }, 0);
  const total = soma(document.querySelector('.arvore'));
  return { total, nos, ruins, grupos: [...document.querySelectorAll('.no.grupo')].map((g) => g.innerText.replace(/\\s+/g, ' ').trim()), nota: +document.querySelector('.arvore-nota [data-soma]').dataset.soma }; }"""


def teste_arvore_inteira(b):
    """topo, soma dos ramos, pessoas na árvore e Lista: o mesmo total, com quem veio por pessoa de fora num grupo no alto"""
    saiu, lider = base_com_saida()
    for nome, base in (("exemplo", BASE_EX), ("com 2 pessoas que saíram", saiu)):
        gente = {p["id"]: p for p in base["pessoas"] if p["campanha_id"] == "c-renata"}

        def na_rede(p):
            return p["indicado_por"] == lider or (p["indicado_por"] and na_rede(gente[p["indicado_por"]]))
        for perfil, dentro in (("Coordenação regional", lambda p: p["municipio_cod"] in CAMPINAS), ("Liderança", na_rede), ("Acesso total", lambda p: True)):
            for largura in (390, 1366):
                for filtro, vale in (("", lambda p: True), ("&celular=pendente", lambda p: p["situacao"] == "pendente")):
                    if perfil == "Acesso total" and largura == 390:
                        continue
                    certas = sorted((p.get("nome_exibicao") or APELIDOS.get(p["id"]) or p["nome"]) for p in gente.values() if not p.get("removido_em") and p["papel"] != "candidato" and dentro(p) and vale(p))
                    ctx, pg = nova_pagina(b, largura, 900)
                    if base is not BASE_EX:
                        ctx.route(apoio.BASE + "exemplo/base.json", lambda r: r.fulfill(status=200, body=json.dumps(saiu), content_type="application/json"))
                    if perfil == "Coordenação regional":
                        entrar_por(pg, "regiao@exemplo.com.br")
                        esperar_tela(pg)
                    else:
                        entrar(pg, perfil)
                    abrir_rede(pg, "visao=rede" + filtro)
                    topo = contagem(pg)[0]
                    pg.locator(".arvore").first.wait_for()
                    abrir_arvore(pg)
                    r = pg.evaluate(LER_ARVORE)
                    rotulo = f"{perfil}, {largura} px, {nome}{', só a confirmar' if filtro else ''}"
                    caso(f"{rotulo}: topo = nota = soma dos ramos = pessoas na árvore", topo == r["nota"] == r["total"] == len(certas) and sorted(r["nos"]) == certas and not r["ruins"], f"{topo}, {r['nota']}, {r['total']}, {len(r['nos'])}, {len(certas)} {r['ruins'][:3]}")
                    grupos = " | ".join(r["grupos"])
                    espera = "de fora da sua área" if perfil == "Coordenação regional" else "saiu da rede" if base is saiu else ""
                    caso(f"{rotulo}: o grupo diz de onde vieram", (espera in grupos if espera else not grupos) and ("de fora" not in grupos or perfil == "Coordenação regional"), grupos[:200])
                    caso(f"{rotulo}: nada passa da borda", sem_lateral(pg))
                    abrir_rede(pg, "visao=lista" + filtro)
                    caso(f"{rotulo}: a Lista tem o mesmo total", contagem(pg)[0] == topo)
                    caso(f"{rotulo}: sem erro de console", not pg.erros, "; ".join(pg.erros))
                    ctx.close()


def teste_arvore_banco_antigo(b):
    """banco com menos de 66 migrações: a árvore abre e diz quantas pessoas não aparecem; falha de conexão vira quadro com Tentar de novo"""
    ctx, pg = nova_pagina(b, 390, 900)
    entrar_por(pg, "regiao@exemplo.com.br")
    esperar_tela(pg)
    apoio.falhar(pg, rede_de_fora="funcao_ausente")
    abrir_rede(pg, "visao=rede")
    pg.locator(".arvore .arvore").wait_for()
    aviso_ = pg.locator(".arvore .arvore > li.apoio")
    caso("Banco antigo: o ramo diz quantas pessoas não aparecem e onde estão", aviso_.count() == 1 and re.search(r"Outras \d+ pessoas não aparecem aqui: vieram por alguém de fora da sua área\. A Lista mostra todas\.", aviso_.inner_text()), aviso_.inner_text() if aviso_.count() else "")
    caso("Banco antigo: sem grupo e sem erro na tela", pg.locator(".no.grupo").count() == 0 and pg.locator(".conteudo .estado").count() == 0)
    apoio.falhar(pg, rede_de_fora="rede")
    abrir_rede(pg, "visao=lista")
    abrir_rede(pg, "visao=rede")
    pg.locator(".conteudo .estado").wait_for()
    caso("Sem conexão no grupo: quadro com Tentar de novo", pg.locator(".conteudo .estado button").count() == 1)
    apoio.falhar(pg)
    pg.locator(".conteudo .estado button").click()
    pg.locator(".no.grupo").first.wait_for()
    caso("Tentar de novo traz o grupo", pg.locator(".no.grupo").count() == 1)
    pg.locator(".no.grupo .abrir-ramo").focus()
    pg.keyboard.press("Enter")
    caso("O grupo abre pelo teclado", pg.locator(".no.grupo .abrir-ramo").get_attribute("aria-expanded") == "true" and pg.locator("li:has(> .grupo) > .arvore > li").count() > 0)
    pg.keyboard.press("Enter")
    caso("O grupo fecha pelo teclado", pg.locator("li:has(> .grupo) > .arvore").count() == 0)
    ctx.close()


FORA = "Pessoa de fora da sua área"


def teste_quem_trouxe_de_fora(b):
    """sem quem trouxe à vista, a Lista, a ficha e as planilhas dizem que é pessoa de fora da área"""
    gente = {p["id"]: p for p in BASE_EX["pessoas"] if p["campanha_id"] == "c-renata"}
    dela = [p for p in gente.values() if p["municipio_cod"] in CAMPINAS and p["papel"] != "candidato"]
    # o cadastro do próprio acesso (c-renata-2) mora fora da região e fica à vista: quem veio por ele tem o nome dele
    de_fora = [p for p in dela if gente[p["indicado_por"]]["municipio_cod"] not in CAMPINAS and p["indicado_por"] != "c-renata-2"]
    for largura in (280, 390, 1366):
        ctx, pg = nova_pagina(b, largura, 900)
        entrar_por(pg, "regiao@exemplo.com.br")
        esperar_tela(pg)
        abrir_rede(pg, "visao=lista")
        n = 0
        while True:
            esperar_rede(pg)
            cel = pg.locator("td[data-rotulo='Quem trouxe']").all_inner_texts()
            n += sum(FORA in t for t in cel)
            caso(f"{largura} px: toda linha diz quem trouxe", all(t.strip() for t in cel), str(cel[:3]))
            prox = pg.locator(".paginas [data-p='1']")
            if not prox.is_visible() or prox.is_disabled():
                break
            prox.click()
        caso(f"{largura} px: a Lista diz pessoa de fora só em quem veio por ela", n == len(de_fora) > 0, f"{n} de {len(de_fora)}")
        pg.locator("tr", has_text=FORA).first.locator(".linha-abrir").click()
        pg.locator("dialog .ficha-bloco").first.wait_for()
        bloco = pg.locator("dialog .ficha-bloco", has=pg.locator("h3", has_text="Quem trouxe"))
        caso(f"{largura} px: a ficha diz o mesmo", bloco.count() == 1 and FORA in bloco.inner_text(), pg.locator("dialog").last.inner_text()[:300])
        fechar_janela(pg)
        if largura == 1366:
            for params, grupo in (("visao=lista", dela), ("visao=lista&grupo=liderancas", None)):
                abrir_rede(pg, params)
                linhas = list(leitor_csv(baixar_do_topo(pg)[1]))
                i = linhas[0].index("Quem trouxe")
                certo = len(de_fora) if grupo else None
                achou = sum(x[i] == FORA for x in linhas[1:])
                caso(f"Planilha, {params}: Quem trouxe preenchido em toda linha", all(x[i] for x in linhas[1:]) and (achou == certo if grupo else achou > 0), f"{achou} de {len(linhas) - 1}")
            abrir_rede(pg, "visao=lista")
            pg.locator("tr", has_text=FORA).first.locator("input").check()
            with pg.expect_download() as d:
                pg.locator(".barra-acao button", has_text="Baixar planilha").click()
            caso("Planilha das marcadas: diz pessoa de fora", FORA in baixado(d.value))
        ctx.close()
    ctx, pg = nova_pagina(b, 390, 900)
    entrar(pg, "Acesso total")
    abrir_rede(pg, "visao=lista")
    caso("Acesso total: ninguém é de fora da área", FORA not in pg.locator(".conteudo").inner_text())
    ctx.close()


# rótulo que o CSS põe antes do valor, sem valor à vista
ROTULO_SOZINHO = """() => [...document.querySelectorAll('td[data-rotulo]')].filter((t) => t.checkVisibility() && getComputedStyle(t, '::before').content !== 'none' && !t.innerText.trim()).map((t) => t.dataset.rotulo)
  .concat([...document.querySelectorAll('dl dt')].filter((d) => d.checkVisibility() && !(d.nextElementSibling?.innerText || '').trim()).map((d) => d.textContent))"""


def teste_rotulo_com_valor(b):
    """no celular, nenhuma lista mostra rótulo sem valor, em nenhum perfil"""
    telas = {"Acesso total": ["rede?visao=lista", "rede?visao=lista&grupo=liderancas", "equipe", "gastos", "gastos?por=pessoa", "aliados", "historico", "convites", "simular", "metas", "perfis"], "Partido": ["candidaturas", "convites", "acessos", "perfis", "historico"],
             "Plataforma": ["organizacoes", "plataforma_admins", "plataforma_acessos", "plataforma_historico"], "Liderança": ["rede?visao=lista", "rede?visao=lista&grupo=liderancas", "convites"], "Coordenação regional": ["rede?visao=lista", "rede?visao=lista&grupo=liderancas"]}
    for perfil, rotas in telas.items():
        ctx, pg = nova_pagina(b, 390, 900)
        if perfil == "Coordenação regional":
            entrar_por(pg, "regiao@exemplo.com.br")
            esperar_tela(pg)
        else:
            entrar(pg, perfil, int(perfil == "Plataforma"))
        for rota in rotas:
            ir(pg, rota)
            r = pg.evaluate(ROTULO_SOZINHO)
            caso(f"{perfil}, {rota}: nenhum rótulo sem valor", not r, str(r[:4]))
        ctx.close()
    # a regra é da tabela, e não de cada tela: uma célula sem valor em qualquer coluna some no celular e fica na mesa
    ctx, pg = nova_pagina(b, 390, 900)
    entrar(pg, "Acesso total")
    ir(pg, "equipe")
    pg.evaluate("document.querySelector('td[data-rotulo=Perfil]').replaceChildren()")
    caso("Célula sem valor some no celular", not pg.evaluate(ROTULO_SOZINHO) and not pg.locator("td[data-rotulo=Perfil]").first.is_visible())
    pg.set_viewport_size({"width": 1366, "height": 900})
    caso("Na mesa, a célula vazia guarda a coluna", pg.locator("td[data-rotulo=Perfil]").first.evaluate("(t) => getComputedStyle(t).display") == "table-cell")
    ctx.close()


# as telas com faixa de filtro, todas do mesmo componente: rota, filtros ligados e quantos são
FAIXAS = {
    "Acesso total": [("convites", "situacao=ativo", 1), ("convites", "situacao=ativo&tipo=nomeado", 2), ("gastos", "situacao=a_aprovar&tipo=coordenacao", 2), ("aliados", "forca=forte&relacao=outro_partido", 2), ("equipe", "situacao=ativo&perfil=Coordenação regional", 2),
                     ("perfis", "origem=criado", 1), ("metas", "situacao=aberta&alvo_tipo=municipio", 2), ("simular", "tipo=quociente", 1), ("historico", "acao=pessoa_registrar_contato&alvo_tipo=pessoa&periodo=7", 3)],
    "Partido": [("convites", "situacao=ativo", 1), ("acessos", "situacao=ativo&perfil=Organização (só números)", 2), ("perfis", "origem=fixo", 1), ("historico", "alvo_tipo=pessoa&periodo=30", 2)],
    "Plataforma": [("organizacoes", "tipo=frente&situacao=desativada", 2), ("plataforma_acessos", "que=organizacao", 1), ("plataforma_historico", "alvo_tipo=pessoa&periodo=30", 2)],
}


def teste_filtros_iguais(b):
    """toda faixa de filtro usa o componente da Rede: ligados e Limpar filtros à vista e inteiros, de 280 a 1240 px"""
    for perfil, telas in FAIXAS.items():
        for largura in (280, 390, 768, 1240):
            ctx, pg = nova_pagina(b, largura, 800)
            entrar(pg, perfil, int(perfil == "Plataforma"))
            for rota, f, n in telas:
                ir(pg, f"{rota}?{f}")
                r = pg.evaluate(LIGADOS)
                caso(f"{largura} px, {perfil}, {rota}, {n}: etiquetas à vista, inteiras, e Limpar filtros", ligados_ok(r, largura, n) and sem_lateral(pg), str(r))
                caso(f"{largura} px, {perfil}, {rota}: só os desligados rolam de lado", pg.evaluate("document.querySelectorAll('.rede-filtros').length === 1 && !document.querySelector('.faixa [aria-pressed=true]') && getComputedStyle(document.querySelector('.rede-filtros')).overflowX === 'visible'"))
                if pg.locator("[data-limpar]").is_visible():
                    pg.locator("[data-limpar]").focus()
                    pg.keyboard.press("Enter")
                else:
                    limpar_filtros(pg)
                pg.wait_for_function("!document.querySelector('.ligados').children.length")
                caso(f"{largura} px, {perfil}, {rota}: Limpar filtros tira todos, e o foco fica nos filtros", pg.locator("[data-limpar]").count() == 0 and "?" not in pg.url.split("#")[1] and pg.evaluate("!!document.activeElement.closest('.rede-filtros, [data-filtros]')"), pg.url)
            ctx.close()
    ctx, pg = nova_pagina(b, 390, 800)
    entrar(pg, "Acesso total")
    ir(pg, "convites")
    toque(pg, "pausado")
    caso("Convites, 390: ligar um filtro na janela põe a etiqueta à vista, com o foco no botão Filtros", pg.evaluate("document.activeElement.matches('[data-filtros]') && document.querySelector('.ligados [data-toque=pausado]').checkVisibility()"))
    pg.locator("[data-toque=pausado]").focus()
    pg.keyboard.press("Enter")
    caso("Convites, 390: tirar o filtro leva o foco para o botão Filtros", pg.evaluate("document.activeElement.matches('[data-filtros]') && !document.querySelector('.ligados').children.length"))
    pg.set_viewport_size({"width": 768, "height": 1024})
    pg.locator(".faixa [data-toque=pausado]").wait_for()  # a faixa volta quando o navegador avisa a largura nova
    pg.locator("[data-toque=pausado]").focus()
    pg.keyboard.press("Enter")
    caso("Convites: ligar um filtro leva a etiqueta para cima, com o foco nela", pg.evaluate("document.activeElement.matches('.ligados [data-toque=pausado]')"))
    pg.keyboard.press("Enter")
    caso("Convites: tirar o filtro devolve a etiqueta à faixa, com o foco nela", pg.evaluate("document.activeElement.matches('.faixa [data-toque=pausado]')"))
    pg.keyboard.press("Enter")
    pg.set_viewport_size({"width": 1366, "height": 800})
    pg.wait_for_function("!document.querySelector('.ligados').children.length")
    caso("Convites: girar para a tela larga devolve a etiqueta à faixa", pg.locator(".faixa > [data-toque=pausado][aria-pressed=true]").count() == 1)
    ctx.close()



# ---------- onda B9 ----------
def gastos_so_com_permissao(b, largura):
    """quem não tem a permissão não vê, não lê e não baixa nada de Gastos; quem tem recebe a tela inteira"""
    rotas = ("inicio", "rede", "rede?visao=rede", "rede?visao=mapa", "convites", "gestao", "equipe", "perfis", "metas", "simular", "aliados", "planilhas", "historico", "ajustes", "frente")
    assunto = re.compile(r"gasto|financ|pagament|prestação de contas|contratad", re.I)
    ctx, pg = nova_pagina(b, 1366, 900)
    pg.goto(apoio.BASE + "app/entrar.html")
    apoio.perfis(pg).first.wait_for()
    caso("Entrar: a lista de contas de teste não cita Gastos nem Financeiro", not assunto.search(pg.locator("body").inner_text()))
    ctx.close()
    for perfil, email in (("Liderança", None), ("Coordenação regional", None), ("Equipe sem nomes", "semnomes@exemplo.com.br"), ("Organização (só números)", "numeros@exemplo.com.br")):
        ctx, pg = nova_pagina(b, largura, 900)
        baixados = []
        pg.on("request", lambda r: baixados.append(r.url))
        espiar(ctx)
        if email:
            entrar_por(pg, email); pg.wait_for_selector(".cartao-acesso, .conteudo h1"); esperar_tela(pg)
        else:
            entrar(pg, perfil)
        achados = []
        for rota in rotas:
            ir(pg, rota)
            pg.wait_for_timeout(150)
            if assunto.search(pg.locator("body").inner_text()):
                achados.append(rota)
            ajuda = pg.locator(".conteudo .bt-ajuda:visible")
            if ajuda.count():
                ajuda.first.click(); pg.locator("dialog[open]").wait_for()
                if assunto.search(pg.locator("dialog[open]").inner_text()):
                    achados.append(rota + " ajuda")
                pg.keyboard.press("Escape")
        pg.locator("[data-buscar]").first.click()
        d = pg.locator("dialog.janela[open]")
        for termo in ("gastos", "financeiro"):
            d.locator("input").first.fill(termo); pg.wait_for_timeout(400)
            if d.locator(".busca-item", has_text=assunto).count():
                achados.append("busca " + termo)
        pg.keyboard.press("Escape")
        caso(f"{perfil} em {largura}: nenhuma tela, ajuda nem busca cita Gastos", not achados, str(achados))
        caso(f"{perfil} em {largura}: o código de Gastos não é pedido ao servidor", not [u for u in baixados if "/js/total/" in u] and not [n for n in chamadas(pg) if re.search("gasto|pagamento", n)])
        caso(f"{perfil} em {largura}: o endereço de Gastos responde como o que não existe", como_inexistente(pg, "gastos") and como_inexistente(pg, "gastos?por=pessoa"))
        caso(f"{perfil} em {largura}: sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()
    ctx, pg = nova_pagina(b, 1366, 900)
    baixados = []
    pg.on("request", lambda r: baixados.append(r.url))
    entrar(pg, "Acesso total")
    ir(pg, "gastos")
    caso("Acesso total: recebe o código e a tela Gastos", bool([u for u in baixados if u.endswith("/js/total/gastos.js")]) and titulo(pg) == "Gastos")
    ctx.close()


def teste_gastos_so_com_permissao(b):
    gastos_so_com_permissao(b, 1366)


def teste_gastos_so_com_permissao_celular(b):
    gastos_so_com_permissao(b, 390)


def teste_perfil_com_gastos(b):
    """só o Acesso total dá a permissão, e a janela não a oferece junto com a área restrita"""
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    ir(pg, "perfis")
    pg.get_by_role("button", name="Criar perfil").first.click()
    d = pg.locator("dialog.janela[open]")
    d.locator("#pf-nome").fill("Tesouraria")
    d.locator("[name=destino][value=inicio]").check()
    continuar(pg)
    d.get_by_label("Ver e lançar gastos", exact=True).check()
    areas = [d.get_by_label("Ver só a própria rede", exact=True), d.get_by_label("Ver só a própria região", exact=True)]
    caso("Criar perfil: com Gastos marcado, a área restrita não pode ser marcada", all(x.is_disabled() and not x.is_checked() for x in areas))
    d.get_by_label("Ver e lançar gastos", exact=True).uncheck()
    areas[1].check()
    caso("Criar perfil: com área restrita, Gastos não pode ser marcado, na permissão e na tela", d.get_by_label("Ver e lançar gastos", exact=True).is_disabled() and d.locator("[name=destino][value=gastos]").is_disabled())
    ctx.close()


def teste_faixa_larga(b):
    """de 1241 a 1366 px a faixa quebra linha: nada rola de lado nem fica cortado, com 0, 1 e 6 filtros ligados"""
    filtros = ("", "&mensagens=sem_mensagens", "&mensagens=sem_mensagens&cidade=3509502&area=saude&grupo=liderancas,novos_7d&celular=pendente&papel=lideranca")
    medir = """() => { const c = document.querySelector('.rede-topo').getBoundingClientRect(), f = document.querySelector('.faixa');
      const p = [...document.querySelectorAll('.rede-filtros button, .rede-filtros .chip')].filter((e) => e.getClientRects().length);
      return { n: p.length, fora: p.filter((e) => { const r = e.getBoundingClientRect(); return r.left < c.left || r.right > c.right || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent), rola: f.scrollWidth - f.clientWidth, pagina: document.documentElement.scrollWidth - innerWidth }; }"""
    for perfil in ("Acesso total", "Liderança"):
        ctx, pg = nova_pagina(b, 1366, 768)
        entrar(pg, perfil)
        for f in filtros:
            abrir_rede(pg, "visao=lista" + f)
            ruins = []
            for largura in (1241, 1260, 1280, 1300, 1320, 1340, 1366):
                pg.set_viewport_size({"width": largura, "height": 768}); pg.wait_for_timeout(100)
                m = pg.evaluate(medir)
                if not m["n"] or m["fora"] or m["rola"] > 0 or m["pagina"] > 0:
                    ruins.append((largura, m))
            caso(f"{perfil}: faixa inteira de 1241 a 1366 px com {f.count('&')} filtros", not ruins, str(ruins))
        # a etiqueta tem o mesmo desenho do filtro ligado
        abrir_rede(pg, "visao=lista&mensagens=sem_mensagens&cidade=3509502")
        desenho = """(s) => { const e = document.querySelector(s), t = e.matches('.chip') ? e : e.querySelector('.toque'), x = e.querySelector('.chip > button, .tirar'), a = getComputedStyle(e), c = getComputedStyle(t), d = getComputedStyle(x);
          return [a.backgroundColor, a.boxShadow, a.borderRadius, Math.round(e.getBoundingClientRect().height), c.color, c.fontSize, c.fontWeight, c.paddingLeft, d.fontSize, d.fontWeight, d.color, Math.round(x.getBoundingClientRect().width)]; }"""
        if perfil == "Acesso total":
            a, c = pg.evaluate(desenho, ".rede-filtros .chip"), pg.evaluate(desenho, ".toque-duplo.ligado")
            caso("Etiqueta de Autorização de mensagens: mesmo desenho do filtro Cidade", a == c and "Autorização de mensagens: Não autorizou" in pg.locator(".rede-filtros .chip").inner_text(), f"{a} x {c}")
        ctx.close()


def teste_ajustes_280(b):
    # em 280 px, nada dos 3 passos de Ajustes entra na margem direita do cartão
    ctx, pg = nova_pagina(b, 280, 800)
    entrar(pg, "Acesso total")
    ir(pg, "ajustes")
    pg.locator("#aj-situacao").wait_for()
    for passo in ("Candidatura", "Texto", "Campos"):
        fora = pg.evaluate("""() => { const f = document.querySelector('.form-ajustes'), lim = f.getBoundingClientRect().right - parseFloat(getComputedStyle(f).paddingRight) + 0.5;
          return [...f.querySelectorAll('*')].filter((e) => e.offsetParent && e.getBoundingClientRect().right > lim).map((e) => e.tagName + '.' + e.className); }""")
        caso(f"Ajustes em 280 px, passo {passo}: nada passa da margem do cartão", not fora, str(fora[:4]))
        if passo != "Campos":
            continuar(pg)
    ctx.close()


def teste_b9_telas(b):
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar(pg, "Acesso total")
    # área de atuação: filtro em Mais filtros, etiqueta com "x", lista com o mesmo total da base
    abrir_rede(pg, "visao=lista")
    pg.locator("[data-mais]").click()
    d = pg.locator("dialog.janela[open]")
    area = d.get_by_label("Área de atuação")
    area.wait_for()
    opcoes = area.locator("option").all_inner_texts()
    caso("Mais filtros: Área de atuação vem de uma lista", len(opcoes) > 5, str(opcoes[:4]))
    area.select_option(label="Saúde")
    d.get_by_role("button", name=re.compile("Mostrar|Aplicar|Ver")).last.click()
    esperar_rede(pg)
    n = sum(p.get("segmento") == "saude" and p["papel"] != "candidato" for p in BASE_EX["pessoas"] if p["campanha_id"] == "c-renata")
    caso("Filtro Área de atuação: etiqueta, endereço e contagem", contagem(pg)[0] == n and "area=saude" in pg.url and "Área de atuação: Saúde" in pg.locator(".rede-filtros .chip").inner_text(), f"{contagem(pg)} x {n}")
    _, csv = baixar_do_topo(pg)
    caso("Planilha da Rede: coluna Área de atuação com o filtro", len(linhas_csv(csv)) - 1 == n and "Área de atuação" in linhas_csv(csv)[0], csv[:200])
    # Convites: entradas por link e por QR somam o total do cartão
    ir(pg, "convites")
    pares = pg.locator("[data-origem]").all_inner_texts()
    caso("Convites: cada cartão com entrada divide por link e por QR", len(pares) >= 1 and all(re.search(r"\d+ pelo link e \d+ pelo QR", x) for x in pares), str(pares[:3]))
    # Cenários: gravar sem mexer nas taxas mantém a marca
    ir(pg, "simular")
    pg.locator("[data-acao=novo-cenario]").click()
    d = pg.locator("dialog.janela[open]")
    d.get_by_label("Nome do cenário").fill("Conta sem mexer")
    d.get_by_label("Tipo de conta").select_option(label="Alianças")
    continuar(pg)
    d.locator("#cn-tx-forte").wait_for()
    d.get_by_role("button", name="Criar cenário").click()
    pg.locator(".cenario-item", has_text="Conta sem mexer").wait_for()
    _, csv = baixar_do_topo(pg)
    dela = [l for l in linhas_csv(csv) if "Conta sem mexer" in l]
    caso("Cenário gravado sem mexer nas taxas: a marca (valor de partida) continua na planilha", sum("(valor de partida)" in l for l in dela) == 3, str(dela))
    # Ajustes: a prévia põe cada campo no lugar em que o convite o mostra
    ir(pg, "ajustes")
    previa = pg.locator(".previa-convite .t-legenda").inner_text()
    pg.goto(apoio.BASE + "paula-souza"); pg.wait_for_selector("h1.chamou")
    dentro = pg.locator("details.completar [name=cons-idade]").count()
    junto = pg.locator(".consentimentos [name=cons-idade]").count()
    recolhidos = previa.split("Mais sobre você")[1]
    caso("Ajustes: a prévia diz a declaração de 16 anos fora de Mais sobre você, como no convite", junto == 1 and dentro == 0 and "a declaração de 16 anos" in previa.split("Mais sobre você")[0] and "16 anos" not in recolhidos and "CEP" in recolhidos, previa)
    caso("Telas da B9 sem erro de console", not pg.erros, "; ".join(pg.erros))
    ctx.close()


def teste_link_pronto(b):
    """Criar Frente, Criar Partido, Nova candidatura e Ajustes: o link pronto segue o nome e a edição; o erro abre o campo"""
    longo = "frente-em-defesa-das-aguas-e-das-cidades"  # 40 caracteres, o máximo

    def link(d):
        return d.locator(".final-do-link .link-endereco").inner_text()

    def cabe(pg):
        return pg.evaluate("(() => { const c = document.querySelector('dialog[open] .janela-corpo'), l = c.querySelector('.link-endereco').getBoundingClientRect(), r = c.getBoundingClientRect(); return c.scrollWidth <= c.clientWidth && l.left >= r.left && l.right <= r.right && document.documentElement.scrollWidth <= innerWidth; })()")
    for largura, altura in ((390, 844), (1366, 768)):
        ctx, pg, _ = pagina_espiada(b, largura, altura)
        pg.goto(apoio.BASE + "app/entrar.html")
        apoio.perfis(pg, has_text="Plataforma").click()
        pg.locator("#entrar-ok").click()
        pg.locator(".cartao-acesso", has_text="Plataforma MultipliqueAi").click()
        esperar_tela(pg)
        ir(pg, "organizacoes")
        d = pg.locator("dialog.janela[open]")
        for tipo, titulo_link in (("Frente", "Link para ligar candidaturas a esta Frente"), ("Partido", "Link para ligar candidaturas a este Partido")):
            onde = f"Criar {tipo} em {largura}"
            pg.get_by_role("button", name=f"Criar {tipo}").click()
            d.locator("#og-nome").fill("Campanha")
            if tipo == "Partido":
                d.locator("#og-partido").press_sequentially("PS")
                d.get_by_role("option").first.click()
            continuar(pg); continuar(pg)
            caso(f"{onde}: o link sai do nome, com o que ele faz e o campo fechado", titulo_link in d.inner_text() and link(d) == "multipliqueai.com.br/campanha" and not d.locator("#og-slug").is_visible(), link(d))
            caso(f"{onde}: o foco vai ao nome do passo, com o link pronto à vista", pg.evaluate("(() => { const a = document.activeElement, l = document.querySelector('dialog[open] .link-endereco').getBoundingClientRect(), p = document.querySelector('dialog[open] .pe-janela').getBoundingClientRect(); return a.tagName === 'H3' && !!a.closest('.passos-topo') && l.top >= 0 && l.bottom <= p.top; })()"))
            d.locator("#og-adm-nome").fill("Pessoa Teste Link"); d.locator("#og-adm-email").fill(f"link.{tipo.lower()}@exemplo.com.br")
            criar = d.get_by_role("button", name=f"Criar {tipo}")
            criar.click()
            caso(f"{onde}: final reservado abre o campo, com o foco e o motivo", pg.evaluate("document.activeElement.id") == "og-slug" and "é reservado" in d.locator("form [role=alert]").inner_text() and not d.get_by_role("button", name="Mudar o final do link").is_visible())
            d.locator("#og-slug").fill("frente-cidade-viva" if tipo == "Frente" else "partido-exemplo")
            pg.evaluate("document.activeElement.blur()")
            criar.click()
            pg.wait_for_function("document.querySelector('dialog[open] form [role=alert]').textContent.includes('já está em uso')")
            caso(f"{onde}: final já usado leva o foco ao campo", pg.evaluate("document.activeElement.id") == "og-slug" and d.locator("#og-slug").get_attribute("aria-invalid") == "true")
            d.locator("#og-slug").fill(longo)
            caso(f"{onde}: o link acompanha a edição, e 40 caracteres cabem na janela", link(d) == f"multipliqueai.com.br/{longo}" and cabe(pg), link(d))
            fechar_janela(pg)
        erros = [e for e in pg.erros]
        caso(f"Link pronto da plataforma em {largura} sem erro de console", not erros, "; ".join(erros))
        ctx.close()
        ctx, pg, _ = pagina_espiada(b, largura, altura)
        entrar(pg, "Frente")
        onde = f"Nova candidatura em {largura}"
        pg.get_by_role("button", name="Nova candidatura").click()
        d = pg.locator("dialog.janela[open]")
        d.locator("#nc-nome").fill("Olga Teste Link"); d.locator("#nc-urna").fill("Olga do Link")
        continuar(pg)
        d.locator("#nc-cargo").select_option("depest"); d.locator("#nc-uf").select_option("SP")
        continuar(pg)
        caso(f"{onde}: o link sai do nome de urna, com o que ele faz", "Link para as pessoas entrarem na rede desta candidatura" in d.inner_text() and link(d) == "multipliqueai.com.br/olga-do-link", link(d))
        d.get_by_role("button", name="Mudar o final do link").click()
        caso(f"{onde}: Mudar o final do link abre o campo com o foco", pg.evaluate("document.activeElement.id") == "nc-slug" and d.get_by_label("Final do link").input_value() == "olga-do-link")
        d.locator("#nc-slug").fill(longo)
        caso(f"{onde}: o link acompanha a edição, e 40 caracteres cabem na janela", link(d) == f"multipliqueai.com.br/{longo}" and cabe(pg), link(d))
        d.locator("#nc-slug").fill("a")
        d.get_by_role("button", name="Criar candidatura").click()
        caso(f"{onde}: final inválido mantém o campo aberto, com o foco", pg.evaluate("document.activeElement.id") == "nc-slug" and "3 a 40" in d.locator("form [role=alert]").inner_text())
        d.locator("#nc-slug").fill("renata-lobo")
        d.locator("#nc-adm-nome").fill("Pessoa Teste Link"); d.locator("#nc-adm-email").fill("link.candidatura@exemplo.com.br")
        d.get_by_role("button", name="Criar candidatura").click()
        pg.wait_for_function("document.querySelector('dialog[open] form [role=alert]').textContent.includes('já está em uso')")
        caso(f"{onde}: final já usado leva o foco ao campo", pg.evaluate("document.activeElement.id") == "nc-slug")
        fechar_janela(pg)
        caso(f"{onde} sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()
        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, "Acesso total")
        ir(pg, "ajustes")
        dd = pg.locator(".ficha-dados .link-endereco")
        caso(f"Ajustes em {largura}: Link de convite mostra o link inteiro", dd.inner_text() == "multipliqueai.com.br/" + next(c["slug"] for c in BASE_EX["campanhas"] if c["id"] == "c-renata") and "Link de convite" in pg.locator(".ficha-dados").inner_text() and sem_lateral(pg), dd.inner_text())
        ir(pg, "frente")
        pg.get_by_label("Link de convite da organização").fill("  ")
        pg.get_by_role("button", name="Entrar na organização").click()
        caso(f"Frente em {largura}: campo vazio pede o link", pg.locator(".form-vinculo [role=alert]").inner_text() == "Cole o link de convite da organização.")
        ctx.close()


def teste_ano_e_final_do_link(b):
    """Onda B17: o ano da eleição segue o cargo e aceita outro; o final do link muda em Ajustes e em Convites da organização, e o antigo abre; quem já tem login recebe o aviso"""
    for largura, altura in ((390, 844), (1366, 768)):
        # ---------- ano da eleição ----------
        ctx, pg, _ = pagina_espiada(b, largura, altura)
        entrar(pg, "Partido")
        onde = f"Nova candidatura em {largura}"
        pg.get_by_role("button", name="Nova candidatura").click()
        d = pg.locator("dialog.janela[open]")
        d.locator("#nc-nome").fill("Olga Teste Ano"); d.locator("#nc-urna").fill("Olga do Ano")
        continuar(pg)
        eleicoes = pg.evaluate("import('/js/exemplo/servidor.js').then((m) => m.chamar('listas_cadastro', {})).then((l) => l.eleicoes)")
        ano, campo = d.get_by_label("Ano da eleição"), d.locator("[data-ano]")
        caso(f"{onde}: sem cargo, o ano não aparece", campo.is_hidden())
        d.locator("#nc-cargo").select_option("vereador")
        caso(f"{onde}: Vereador mostra o ano que o servidor calcula", ano.is_visible() and ano.input_value() == str(eleicoes["vereador"]) and eleicoes["vereador"] % 4 == 0, ano.input_value())
        d.locator("#nc-cargo").select_option("depest")
        caso(f"{onde}: Deputado Estadual troca o ano", ano.input_value() == str(eleicoes["depest"]) and eleicoes["depest"] % 4 == 2, ano.input_value())
        caso(f"{onde}: a dica do ano cabe na janela", pg.evaluate("(() => { const c = document.querySelector('dialog[open] .janela-corpo'); return c.scrollWidth <= c.clientWidth; })()"))
        d.locator("#nc-uf").select_option("SP"); d.locator("#nc-numero").fill("99778")
        ano.fill("19x9")
        continuar(pg)
        caso(f"{onde}: ano incompleto é recusado, com o foco no campo", "ano da eleição" in d.locator("form [role=alert]").inner_text() and pg.evaluate("document.activeElement.id") == "nc-ano", ano.input_value())
        faixa = pg.evaluate("import('/js/exemplo/servidor.js').then((m) => m.chamar('listas_cadastro', {})).then((l) => l.eleicao_faixa)")
        for fora in (faixa["de"] - 1, faixa["ate"] + 1, 2100):
            ano.fill(str(fora))
            continuar(pg)
            caso(f"{onde}: {fora} é recusado com a mesma mensagem de Mudar dados, com o foco no campo", d.locator("form [role=alert]").inner_text() == f"O ano da eleição vai de {faixa['de']} a {faixa['ate']}." and pg.evaluate("document.activeElement.id") == "nc-ano", d.locator("form [role=alert]").inner_text())
        caso(f"{onde}: a ajuda da criação não muda", "É o ano da próxima eleição do cargo. Mude se for outro." in d.inner_text())
        ano.fill("2034")
        d.locator("#nc-cargo").select_option("depfed")
        caso(f"{onde}: o ano que a pessoa digitou não muda com o cargo", ano.input_value() == "2034")
        continuar(pg)
        d.locator("#nc-adm-nome").fill("Pessoa Teste Ano"); d.locator("#nc-adm-email").fill("frente@exemplo.com.br")
        d.get_by_role("button", name="Criar candidatura").click()
        d.locator("[data-aviso]").wait_for()
        r = pedido(pg, "organizacao_candidatura_criar")["p_dados"]
        caso(f"{onde}: o pedido leva o ano digitado", r["eleicao_ano"] == 2034, str(r))
        caso(f"{onde}: quem já tem login recebe o aviso do acesso novo, sem senha", "acesso novo" in d.inner_text() and "já tem login" in d.inner_text() and d.locator(".senha-caixa").count() == 0, d.inner_text()[:200])
        concluir_senha(pg)
        pg.wait_for_function("document.querySelector('.conteudo').innerText.includes('Olga do Ano')")
        caso(f"{onde}: a candidatura mostra 2034", "2034" in pg.locator(".candidatura-linha", has_text="Olga do Ano").inner_text())

        # ---------- convite da organização ----------
        ir(pg, "convites")
        antigo = pg.locator(".link-cartao").first.get_attribute("data-link")
        pg.get_by_role("button", name="Mudar o final do link").first.click()
        d.locator("#ml-slug").fill(f"partido-novo-{largura}")
        d.get_by_role("button", name="Gravar o link").click()
        pg.locator(f"[data-link=partido-novo-{largura}]").wait_for()
        caso(f"Convites da organização em {largura}: o convite mostra o final novo", pg.locator(f"[data-link={antigo}]").count() == 0)
        pg.goto(apoio.BASE + f"convite.html?c={antigo}")
        pg.get_by_text("Este convite é para candidaturas").first.wait_for()
        caso(f"Convites da organização em {largura}: o final antigo abre o convite", "não existe" not in pg.locator("body").inner_text())
        caso(f"Ano e convite da organização em {largura} sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()

        # ---------- final do link da candidatura ----------
        ctx, pg, _ = pagina_espiada(b, largura, altura)
        entrar(pg, "Acesso total")
        ir(pg, "ajustes")
        onde = f"Ajustes em {largura}"
        d = pg.locator("dialog.janela[open]")
        dd, abre = pg.locator(".ficha-dados .link-endereco"), pg.get_by_role("button", name="Mudar o final do link")
        antigo = dd.inner_text().split("/")[-1]
        pg.locator("#aj-nome").fill("Nome Sem Gravar")
        abre.click()
        campo = d.get_by_label("Final do link")
        caso(f"{onde}: a janela abre com o final atual, o foco e a nota do link antigo", campo.input_value() == antigo and pg.evaluate("document.activeElement.id") == "ml-slug" and campo.get_attribute("aria-invalid") is None and "continuam a abrir" in d.inner_text())
        gravar = d.get_by_role("button", name="Gravar o link")
        gravar.click()
        caso(f"{onde}: o mesmo final não vai ao banco", "é o mesmo" in d.locator("form [role=alert]").inner_text() and "link_final_mudar" not in chamadas(pg))
        for texto, erro in (("ab", "3 a 40"), ("entrar", "reservado"), ("partido-exemplo", "já foi de outro convite")):
            campo.fill(texto); gravar.click()
            pg.wait_for_function("(t) => document.querySelector('dialog[open] form [role=alert]').textContent.includes(t)", arg=erro)
            caso(f"{onde}: {texto} é recusado, com o motivo e o foco no campo", pg.evaluate("document.activeElement.id") == "ml-slug" and campo.get_attribute("aria-invalid") == "true")
        longo = "campanha-em-defesa-das-aguas-das-cidades"  # 40 caracteres, o máximo
        campo.fill(longo)
        caso(f"{onde}: o link segue a edição, e 40 caracteres cabem", d.locator(".link-endereco").inner_text().endswith(longo) and pg.evaluate("(() => { const c = document.querySelector('dialog[open] .janela-corpo'); return c.scrollWidth <= c.clientWidth; })()"))
        gravar.click()
        pg.wait_for_function("!document.querySelector('dialog[open]')")
        caso(f"{onde}: a tela mostra o final novo e guarda o que ainda não foi gravado", dd.inner_text().endswith(longo) and pg.locator("#aj-nome").input_value() == "Nome Sem Gravar", dd.inner_text())
        caso(f"{onde}: o aviso diz que o antigo continua", "link antigo continua" in pg.locator(".avisos").inner_text())
        abre.click()
        caso(f"{onde}: abrir de novo mostra o final que ficou", campo.input_value() == longo)
        fechar_janela(pg)
        ir(pg, "historico")
        caso(f"{onde}: a mudança entra no Histórico", f"mudou o final do link do convite: de {antigo} para {longo}" in pg.locator(".conteudo").inner_text())
        ir(pg, "convites")
        pg.wait_for_selector(".link-cartao")
        caso(f"{onde}: Convites não mostra o final antigo", pg.locator(f"[data-link={antigo}]").count() == 0)
        for s in (antigo, longo):
            pg.goto(apoio.BASE + f"convite.html?c={s}")
            pg.wait_for_selector("input[autocomplete=name], #nome")
            caso(f"{onde}: {s} abre o convite", "Renata" in pg.locator("body").inner_text())
        caso(f"{onde} sem erro de console", not pg.erros, "; ".join(pg.erros))
        ctx.close()
        ctx, pg = nova_pagina(b, largura, altura)
        pg.goto(apoio.BASE + "app/entrar.html")
        pg.get_by_label("E-mail", exact=True).fill("consulta@exemplo.com.br"); pg.locator("#senha").fill("exemplo-2026"); pg.locator("#entrar-ok").click()
        pg.wait_for_selector(".cartao-acesso, .conteudo h1")
        ir(pg, "ajustes")
        caso(f"{onde}: quem só lê vê o link, sem o botão", pg.locator(".ficha-dados .link-endereco").count() == 1 and pg.get_by_role("button", name="Mudar o final do link").count() == 0)
        ctx.close()


# inteiro na tela e dentro da parte da janela que rola
A_VISTA = """(e) => { const r = e.getBoundingClientRect(), c = e.closest('.janela-corpo')?.getBoundingClientRect() || { top: 0, bottom: innerHeight }, m = [...e.closest('.janela-corpo')?.querySelectorAll('.pe-janela') || []].find((p) => !p.contains(e))?.getBoundingClientRect().top ?? c.bottom;
  return r.height > 0 && r.top >= Math.max(0, c.top) - 1 && r.bottom <= Math.min(innerHeight, c.bottom, m) + 1; }"""


def teste_janelas_a_vista(b):
    """onda B13: o link pronto, Concluir, Aplicar os filtros e os botões das janelas ficam à vista sem rolar, também no celular deitado"""
    a_vista = lambda alvo: alvo.evaluate(A_VISTA)
    for largura, altura in ((390, 660), (346, 462), (844, 390)):
        t = f"{largura} x {altura}"
        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, "Plataforma", 1)
        d = pg.locator("dialog.janela[open]")

        def acesso(nome, email, pre, titulo):
            d.locator(f"#{pre}-adm-nome").fill(nome)
            d.locator(f"#{pre}-adm-email").fill(email)
            d.locator("[type=submit]").click()
            d.locator(".senha-caixa").wait_for()
            caso(f"{t}, {titulo}: Concluir à vista sem rolar", a_vista(d.get_by_role("button", name="Concluir")))
            caso(f"{t}: o título não repete o tipo", d.locator("h2").inner_text() == titulo, d.locator("h2").inner_text())
            d.get_by_role("button", name="Concluir").click()
            pg.wait_for_function("!document.querySelector('dialog[open]')")

        for tipo, nome, titulo in (("Frente", f"Frente Amostra {largura}", f"Frente Amostra {largura} criada"), ("Partido", f"Amostra {largura}", f"Partido Amostra {largura} criado")):
            ir(pg, "organizacoes")
            pg.get_by_role("button", name=f"Criar {tipo}").first.click()
            d.locator("#og-nome").fill(nome)
            if tipo == "Partido":
                d.locator("#og-partido").press_sequentially("PS")
                d.locator("[role=option]").first.click()
            for _ in range(2):
                caso(f"{t}, Criar {tipo}: Continuar à vista", a_vista(d.locator("[data-continuar]")))
                d.locator("[data-continuar]").click()
            caso(f"{t}, Criar {tipo}, passo 3: o link pronto e o botão à vista ao abrir", a_vista(d.locator(".final-do-link .link-endereco")) and a_vista(d.locator("[type=submit]")))
            caso(f"{t}, Criar {tipo}, passo 3: o foco vai ao nome do passo", pg.evaluate("document.activeElement.tagName") == "H3")
            d.locator("[type=submit]").click()
            caso(f"{t}, Criar {tipo}: o erro fica à vista, com o foco no campo", a_vista(d.locator(".pe-janela [role=alert]")) and d.locator("[role=alert]").inner_text() != "" and pg.evaluate("document.activeElement.id") == "og-adm-nome")
            acesso("Nina Prova", f"nina{tipo}{largura}@exemplo.com.br", "og", titulo)
        ctx.close()

        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, "Frente")
        d = pg.locator("dialog.janela[open]")
        ir(pg, "candidaturas")
        pg.get_by_role("button", name="Nova candidatura").first.click()
        d.locator("#nc-nome").fill("Pessoa da Prova")
        d.locator("#nc-urna").fill(f"Prova {largura}")
        d.locator("[data-continuar]").click()
        d.locator("#nc-cargo").select_option("depest")
        d.locator("#nc-uf").select_option("SP")
        d.locator("[data-continuar]").click()
        caso(f"{t}, Nova candidatura, passo 3: o link pronto e o botão à vista ao abrir", a_vista(d.locator(".final-do-link .link-endereco")) and a_vista(d.locator("[type=submit]")))
        acesso("Nina Prova", f"nina{largura}@exemplo.com.br", "nc", f"Candidatura de Prova {largura} criada")
        ctx.close()

        ctx, pg = nova_pagina(b, largura, altura)
        entrar(pg, "Acesso total")
        d = pg.locator("dialog.janela[open]")
        ir(pg, "equipe")
        pg.get_by_role("button", name="Incluir pessoa").click()
        caso(f"{t}, Incluir pessoa: o botão à vista", a_vista(d.locator("[type=submit]")))
        d.locator("#eq-nome").fill("Pessoa da Prova")
        d.locator("#eq-email").fill(f"pessoa{largura}@exemplo.com.br")
        d.locator("[type=submit]").click()
        d.locator(".senha-caixa").wait_for()
        caso(f"{t}, Equipe: Concluir à vista sem rolar", a_vista(d.get_by_role("button", name="Concluir")))
        d.get_by_role("button", name="Concluir").click()
        abrir_rede(pg, "visao=lista")
        pg.locator("[data-mais]:visible, [data-filtros]:visible").click()
        d.locator("#mf-papel").wait_for()
        for rolar in (0, 9999):
            d.locator(".janela-corpo").evaluate("(e, y) => e.scrollTo(0, y)", rolar)
            caso(f"{t}, Mais filtros: Aplicar e Limpar à vista, com o miolo em {rolar}", a_vista(d.get_by_role("button", name="Aplicar os filtros")) and a_vista(d.get_by_role("button", name="Limpar estes")))
        d.locator("[name=grupo]").last.focus()
        caso(f"{t}, Mais filtros: o último grupo não fica atrás do pé", a_vista(d.locator("[name=grupo]").last))
        pg.keyboard.press("Escape")
        for rota in ("gastos?tipo=coordenacao", "aliados?forca=forte", "equipe?situacao=ativo"):
            ir(pg, rota)
            limpar = pg.locator("[data-limpar]")
            caso(f"{t}, {rota}: Limpar filtros à vista ao abrir", limpar.evaluate("(e) => { const b = document.querySelector('.barra'); return e.getBoundingClientRect().bottom <= (b.offsetHeight ? b.getBoundingClientRect().top : innerHeight); }"), str(limpar.bounding_box()))
        ctx.close()


def teste_onda_b13(b):
    """rede social com 1 @, legenda, barra de seleção, nome de perfil, perfil que o acesso não vê, código da senha em 280 px e foco à vista"""
    ctx, pg = nova_pagina(b, 390, 844)
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")
    pg.locator("details.completar summary").click()
    rede = pg.locator(".rede-linha").first
    caso("Convite: o exemplo da rede social não repete o @ da frente do campo", rede.locator(".prefixo").inner_text() == "@" and "@" not in rede.locator("input").get_attribute("placeholder"))
    rede.locator("input").press_sequentially("@@maria.silva")
    caso("Convite: digitar @ não repete o sinal", rede.locator("input").input_value() == "maria.silva" and rede.locator(".retorno").inner_text() == "Fica gravado assim: @maria.silva", rede.locator(".retorno").inner_text())
    ctx.close()

    ctx, pg = nova_pagina(b, 390, 844)
    for final, nome in (("renata-lobo", None), ("festa-do-peao", "Festa do Peão")):
        pg.goto(apoio.BASE + final)
        pg.wait_for_selector("h1.chamou")
        texto = pg.locator(".quem").inner_text()
        caso(f"Convite {final}: só o nome de evento aparece a quem se cadastra", "Link da campanha" not in texto and (nome is None or nome in texto), texto)
    ctx.close()

    for largura in (280, 346, 390, 844):
        ctx, pg = nova_pagina(b, largura, 844)
        entrar(pg, "Acesso total")
        abrir_rede(pg, "visao=lista")
        for i in (0, 1):
            pg.locator(".conteudo tbody input[type=checkbox]").nth(i).check()
        fora = pg.locator(".barra-acao").evaluate("(b) => { const c = b.getBoundingClientRect(); return [...b.children].filter((e) => { const r = e.getBoundingClientRect(); return r.left < c.left || r.right > c.right || r.bottom > c.bottom + 1 || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent).concat(b.scrollWidth > b.clientWidth + 1 ? ['rola de lado'] : []); }")
        caso(f"{largura} px, Lista: a barra de seleção mostra todas as ações inteiras", not fora and sem_lateral(pg), str(fora))
        ctx.close()

    ctx, pg = nova_pagina(b, 390, 844)
    entrar(pg, "Acesso total")
    abrir_rede(pg, "visao=mapa&papel=apoiador")
    # no celular, as 4 medidas são 1 campo de escolha
    pg.locator(".mapa-medida select").select_option(label="Por 1.000 habitantes")
    pg.wait_for_function("document.querySelector('.legenda').innerText.includes('por 1.000')")
    casas = {len(n) for x in pg.locator(".legenda li").all_inner_texts() for n in re.findall(r"\d,(\d+)", x)}
    caso("Mapa: a legenda por 1.000 habitantes usa as mesmas casas em todas as faixas", len(casas) == 1, str(pg.locator(".legenda li").all_inner_texts()))
    # o nome do link da campanha é da equipe: aparece em Mudar convite, e não no convite público
    ir(pg, "convites")
    pg.locator("[data-link=renata-lobo]").get_by_role("button", name="Mudar convite").click()
    caso("Mudar convite: o link da campanha abre com o nome que o banco dá", pg.locator("#lm-rotulo").input_value() == "Link da campanha")
    pg.keyboard.press("Escape")
    # Ver por dia do link da campanha: o período e o total do cartão
    ir(pg, "convites")
    pg.locator("[data-link=renata-lobo]").get_by_role("button", name="Ver por dia").click()
    d = pg.locator("dialog.janela[open]")
    d.locator("[data-total]").wait_for()
    no_cartao = pg.locator("[data-link=renata-lobo] .mini-numeros dd").all_inner_texts()
    caso("Ver por dia: tem dia com visita e diz o total do cartão", d.locator("tbody tr").count() > 0 and f"{no_cartao[0]} visitas e {no_cartao[1]} pessoas" in d.locator("[data-total]").inner_text(), d.locator("[data-dias]").inner_text())
    pg.keyboard.press("Escape")
    # nome de perfil repetido com outra caixa e sem acento
    ir(pg, "perfis")
    pg.get_by_role("button", name="Criar perfil").first.click()
    d.locator("#pf-nome").fill("  COORDENACAO  regional")
    d.locator("[name=destino]").first.check()
    d.locator("[data-continuar]").click()
    d.locator("[type=submit]").click()
    pg.wait_for_function("document.querySelector('#pf-nome-e')?.textContent")
    caso("Perfis: nome igual com outra escrita é recusado no campo do nome", d.locator("#pf-nome-e").inner_text() == "Já existe um perfil com este nome. Escolha outro nome." and pg.evaluate("document.activeElement.id") == "pf-nome")
    ctx.close()

    # quem não vê a permissão: a Equipe não diz "Outro perfil" nem o nome dele, na lista, no filtro e na planilha
    ctx, pg = nova_pagina(b, 1366, 900)
    entrar_por(pg, "semnomes@exemplo.com.br")
    esperar_tela(pg)
    ir(pg, "equipe")
    texto = pg.locator(".conteudo").inner_text()
    caso("Equipe: o perfil que o acesso não vê sai com o texto comum", "Perfil criado pela equipe" in texto and "Outro perfil" not in texto and "Consulta" not in texto, texto[:300])
    with pg.expect_download() as x:
        pg.locator("[data-baixar]").click()
    planilha = baixado(x.value)
    caso("Equipe: a planilha usa o mesmo texto", "Perfil criado pela equipe" in planilha and "Outro perfil" not in planilha, planilha[:300])
    ctx.close()

    for altura in (653, 800):
        ctx, pg = nova_pagina(b, 280, altura)
        pg.goto(apoio.BASE + "app/entrar.html")
        pg.get_by_role("button", name="Esqueci a senha").click()
        pg.get_by_label("E-mail").fill("lideranca@exemplo.com.br")
        pg.get_by_role("button", name="Enviar código").click()
        codigo = pg.get_by_label("Código de 6 números")
        codigo.wait_for()
        links = lambda: pg.locator(".saidas .bt").evaluate_all("(l) => l.length === 2 && l.every((e) => e.getBoundingClientRect().bottom <= innerHeight && e.getBoundingClientRect().height >= 44)")
        caso(f"280 x {altura}, código da senha: os 2 links à vista", links())
        codigo.fill("123456")
        pg.locator("#senha-nova").fill("senha-nova-77")
        pg.locator("[type=submit]").click()
        pg.wait_for_function("document.querySelector('.form-entrar [role=alert]').textContent")
        caso(f"280 x {altura}, código da senha, com erro: os 2 links à vista", links())
        ctx.close()


def teste_foco_visivel(b):
    """a tecla Tab mostra onde está em todo elemento de cada tela, nos 2 temas"""
    for tema in ("claro", "escuro"):
        ctx, pg = nova_pagina(b, 1366, 900)
        if tema == "escuro":
            pg.add_init_script("localStorage.setItem('multiplica.tema', 'escuro')")
        for perfil, rotas in (("Acesso total", ("hoje", "rede", "rede?visao=rede", "rede?visao=mapa", "convites", "gestao", "equipe", "perfis", "metas", "simular", "aliados", "gastos", "planilhas", "historico", "ajustes", "frente")),
                              ("Partido", ("candidaturas", "convites", "acessos", "marca")), ("Plataforma", ("organizacoes", "plataforma_admins", "plataforma_acessos", "plataforma_historico"))):
            entrar(pg, perfil, int(perfil == "Plataforma"))
            for rota in rotas:
                ir(pg, rota)
                pg.evaluate("document.body.tabIndex = -1; document.body.focus(); document.body.removeAttribute('tabindex')"); apoio.rolar_miolo(pg, 0)  # o Tab começa do alto da página
                sem, vistos = set(), 0
                for _ in range(30):
                    pg.keyboard.press("Tab")
                    r = pg.evaluate("""() => { const e = document.activeElement; if (!e || e === document.body) return null;
                      const tem = (x) => { const s = getComputedStyle(x); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2) || s.boxShadow !== 'none'; };
                      return [tem(e) || tem(e.parentElement) || (e.closest('label') && tem(e.closest('label'))), `${e.tagName}.${e.className}:${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30)}`]; }""")
                    if r is None:
                        break
                    vistos += 1
                    if not r[0]:
                        sem.add(r[1])
                caso(f"Foco à vista, {tema}, {perfil}, {rota}: {vistos} elementos pela tecla Tab", vistos > 3 and not sem, str(sorted(sem)[:4]))
        ctx.close()


def leitor_csv(texto):
    import csv
    return csv.reader(texto.lstrip("\ufeff").splitlines(), delimiter=";")


if __name__ == "__main__":
    with sync_playwright() as p:
        navegador = apoio.abrir(p)
        grupos = (teste_janelas_a_vista, teste_onda_b13, teste_foco_visivel, teste_convite, teste_frente_e_nomeado, teste_slug_inexistente, teste_celular_repetido, teste_viacep_fora, teste_meus_dados,
                  teste_entrada, teste_inicio_total, teste_pessoas, teste_gravacao_atrasada, teste_mapa, teste_convites, teste_lideranca, teste_organizacoes,
                  teste_estados, teste_equipe, teste_gastos, teste_simular, teste_simular_celular, teste_sobras, teste_planilhas, teste_historico, teste_historico_cortado, teste_perfil_recusado, teste_gestao_cartoes, teste_ajustes,
                  teste_organizacao_d, teste_plataforma, teste_emails_enviados, teste_busca_abre_emails, teste_trocar_celular, teste_nome_exibicao, teste_nada, teste_mudar_dados, teste_achados_d2, teste_acessibilidade,
                  teste_casca_candidatura, teste_casca_equipe, teste_casca_organizacao, teste_casca_primeiro_acesso, teste_enderecos_antigos, teste_busca, teste_busca_uma_janela, teste_filtros_da_lista_em_janela, teste_titulos_que_abrem, teste_ver_os_dias_vizinhos, teste_rede_contas_toques, teste_rede_contas_lugar, teste_rede_contas_mais, teste_rede_contas_perfis,
                  teste_rede_filtros, teste_rede_perfis, teste_rede_lideres, teste_rede_janelas, teste_rede_planilha, teste_rede_grande, teste_hoje_meta, teste_hoje_celular, teste_paginas_de_erro, teste_janela_de_filtros, teste_gastos_equipe_celular, teste_entrada_baixa, teste_entrada_no_centro_claro, teste_entrada_no_centro_escuro, teste_convite_no_centro_celular, teste_convite_no_centro_mesa, teste_entrada_com_teclado, teste_tema_claro_de_partida, teste_nada_cobre_entrada_claro, teste_nada_cobre_entrada_escuro, teste_nada_cobre_convite_claro, teste_nada_cobre_convite_escuro, teste_nada_cobre_equipe_claro, teste_nada_cobre_equipe_escuro, teste_nada_cobre_meus_dados, teste_filtros_em_toda_tela, teste_etiquetas_em_linha, teste_mudar_ano, teste_totais_de_gastos, teste_cenarios_celular, teste_faixa_com_nome_longo, teste_hoje_baixa, teste_equipe_aviso, teste_mapa_lista, teste_frase_do_convite, teste_convite_computador_baixo, teste_tabela_de_datas, teste_hoje_inteira, teste_exemplo_b16, teste_tela_larga, teste_efeitos, teste_fundo,
                  teste_acoes_convite, teste_acoes_convites, teste_acoes_equipe, teste_acoes_gastos, teste_gravacao_sem_resposta, teste_numeros_e_rotulos, teste_perfil_sem_nomes, teste_texto_com_codigo, teste_acoes_cenarios, teste_acoes_ajustes, teste_acoes_organizacao, teste_acoes_plataforma,
                  teste_mensagens, teste_mensagens_filtros, teste_mensagens_banco_antigo, teste_ritmo_e_fontes, teste_selecao_a_vista, teste_redes_da_ficha, teste_frase_da_meta,
                  teste_pedidos_acesso, teste_convite_cabe, teste_convite_equipe, teste_convite_repetido, teste_senha_perdida, teste_espera_entrada, teste_planilha_paginas, teste_historico_periodo, teste_permissao_do_banco, teste_mapa_de_uma_pessoa, teste_janela_atrasada, teste_pedidos_em_hoje, teste_perfil_repetido, teste_mapa_municipio_novo,
                  teste_erro_de_regiao, teste_filtros_a_vista, teste_pagamentos_no_celular, teste_planilha_cenarios, teste_arvore_inteira, teste_arvore_banco_antigo, teste_quem_trouxe_de_fora, teste_rotulo_com_valor, teste_filtros_iguais, teste_quatro_estados, teste_axe_claro_celular, teste_axe_claro_mesa, teste_axe_escuro_celular, teste_gastos_so_com_permissao, teste_gastos_so_com_permissao_celular, teste_perfil_com_gastos, teste_faixa_larga, teste_ajustes_280, teste_b9_telas, teste_link_pronto, teste_ano_e_final_do_link, teste_axe_escuro_mesa)
        so = sys.argv[1:]
        if so == ["--grupos"]:  # paralelo.py pergunta quais são
            print("\n".join(t.__name__ for t in grupos))
            sys.exit(0)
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
