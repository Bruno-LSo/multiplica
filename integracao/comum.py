# integracao/comum.py
# Ferramentas do roteiro real: 1 aparelho por pessoa, contra a pilha local (rodar.mjs), e a conferência dos números.
# Cada aparelho é um contexto novo do Chrome, com rótulo e origem próprios em toda chamada ao banco (porta.mjs anota).
# O Chrome só resolve 127.0.0.1: nenhum endereço de fora responde. Os pedidos do navegador ficam em enderecos.json.
import json
import os
import re
import subprocess
import sys
import time
import urllib.parse
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "web" / "testes"))
import apoio  # noqa: E402
from playwright.sync_api import Error, TimeoutError as TempoEsgotado  # noqa: E402
from playwright.sync_api._generated import Page  # noqa: E402

WEB = "http://127.0.0.1:8790/"
BANCO = "http://127.0.0.1:8791"
PG = os.environ.get("MULTIPLICA_PG", "C:/Program Files/PostgreSQL/17/bin")
apoio.BASE = WEB


# A CSP certa bloqueia eval dentro da página: a espera consulta pelo canal de depuração (igual a navegador_publicado.py).
def wait_for_function(self, expression, *, arg=None, timeout=None, polling=None):
    limite = time.monotonic() + (30000 if timeout is None else timeout) / 1000
    while True:
        try:
            if self.evaluate(expression, arg):
                return
        except Error as e:  # a página trocou no meio da pergunta: pergunta de novo na página nova
            if "context was destroyed" not in str(e):
                raise
        if time.monotonic() > limite:
            raise TimeoutError(f"wait_for_function: {timeout or 30000} ms sem verdadeiro: {str(expression)[:160]}")
        self.wait_for_timeout(30)


Page.wait_for_function = wait_for_function
import navegador as nv  # noqa: E402

ESCUTA = "addEventListener('securitypolicyviolation', (e) => console.error('csp-violacao: ' + e.violatedDirective + ' ' + (e.blockedURI || 'inline') + ' em ' + location.pathname));"


class Prova:
    """O que toda parte do roteiro divide: navegador, saída, conferências, estado e erros."""

    def __init__(self, navegador, banco, saida):
        self.b, self.banco, self.saida = navegador, banco, Path(saida)
        self.registro = self.saida / "chamadas.jsonl"
        self.defeitos, self.casos, self.passos, self.telas, self.erros, self.enderecos = [], [], [], [], [], {}
        self.arquivo = self.saida / "estado.json"
        self.e = json.loads(self.arquivo.read_text("utf-8")) if self.arquivo.exists() else {"contas": {}, "slugs": {}, "ids": {}}
        self.origens = 0
        self.segurados = []  # aberturas que o wrangler dev prendeu
        self.csvs = {}  # planilhas baixadas: perfil e nome -> texto

    # ---------- registro ----------
    def passo(self, texto):
        self.passos.append(texto)
        print(f"passo {len(self.passos):3d}  {texto}")

    def caso(self, nome, ok, detalhe=""):
        self.casos.append((nome, bool(ok), str(detalhe)))
        print(("  ok    " if ok else "  FALHA ") + nome + (f"  ({str(detalhe)[:300]})" if detalhe != "" and not ok else ""))

    def defeito(self, codigo, nome, ok, detalhe=""):
        """conferência que falha por defeito do banco já relatado: conta à parte, sempre à vista. Quando passar, tire o código."""
        self.defeitos.append((codigo, nome, bool(ok), str(detalhe)))
        print(f"  {'passou' if ok else 'DEFEITO'} {codigo} {nome}  ({str(detalhe)[:300]})")

    def igual(self, nome, *valores):
        self.caso(nome, len({json.dumps(v, sort_keys=True, default=str) for v in valores}) == 1, " x ".join(map(str, valores)))

    def guardar(self):
        self.arquivo.write_text(json.dumps(self.e, ensure_ascii=False, indent=1), "utf-8")

    # ---------- banco local ----------
    def sql(self, consulta, **v):
        """Consulta direta no banco local. Só leitura, menos quando a chamada diz escrever=True."""
        escrever = v.pop("escrever", False)
        args = [f"{PG}/psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", "5479", "-U", "postgres", "-d", f"multiplica_{self.banco}"]
        for k, x in v.items():
            args += ["-v", f"{k}={x}"]
        pre = "" if escrever else "set default_transaction_read_only = on;\n"
        r = subprocess.run(args, input=pre + "set search_path = multiplica, extensions, public;\n" + consulta, capture_output=True, text=True, encoding="utf-8", env={**os.environ, "PGCLIENTENCODING": "UTF8"})
        if r.returncode:
            raise RuntimeError(r.stderr[:600])
        return r.stdout.strip()

    def um(self, consulta, **v):
        t = self.sql(consulta, **v)
        return int(t) if re.fullmatch(r"-?\d+", t) else t

    def chamadas(self, desde=0, **filtro):
        """linhas anotadas pela porta a partir da posição desde; filtro por campo"""
        linhas = [json.loads(x) for x in self.registro.read_text("utf-8").splitlines()[desde:]]
        return [x for x in linhas if all(x.get(k) == v for k, v in filtro.items())]

    def marca(self):
        return len(self.registro.read_text("utf-8").splitlines()) if self.registro.exists() else 0

    # ---------- aparelhos ----------
    def aparelho(self, rotulo, largura=1366, altura=900, tema="claro", cep="fora"):
        self.origens += 1
        ctx = self.b.new_context(viewport={"width": largura, "height": altura}, reduced_motion="reduce", accept_downloads=True, locale="pt-BR", timezone_id="America/Sao_Paulo",
                                 extra_http_headers={"x-prova-rotulo": urllib.parse.quote(rotulo), "x-prova-origem": f"198.51.{100 + self.origens // 250}.{self.origens % 250 + 1}"})
        ctx.add_init_script(f"if (!localStorage.getItem('multiplica.tema')) localStorage.setItem('multiplica.tema', '{tema}')")
        ctx.add_init_script(ESCUTA)
        ctx.add_init_script("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copiado = t; } } })")
        ctx.route(re.compile(r"^https://viacep\.com\.br/"), apoio.viacep_ok if cep == "ok" else lambda r: r.abort("timedout"))
        ctx.route(re.compile(r"^https://wa\.me/"), lambda r: r.fulfill(status=200, content_type="text/html", body="<title>simulado</title>"))
        ctx.on("request", lambda r: self._endereco(r.url))
        ctx.set_default_timeout(12000)
        pg = ctx.new_page()
        pg.rotulo = rotulo
        abrir = pg.goto

        def goto(url, **k):
            """O wrangler dev prende pedido, até de arquivo estático, depois de uns 5 s parado. Abre de novo 1 vez e conta; a 2ª reprova."""
            try:
                return abrir(url, **k)
            except TempoEsgotado:
                self.segurados.append(f"{rotulo} {url[len(WEB):]}")
                print(f"  o servidor local segurou {url}: abro de novo, 1 vez")
                return abrir(url, **k)
        pg.goto = goto
        pg.on("console", lambda m: m.type in ("error", "warning") and self._erro(pg, m.text, m.location.get("url", "")))
        pg.on("pageerror", lambda e: self._erro(pg, "pageerror: " + str(e), ""))
        return pg

    def _endereco(self, url):
        u = urllib.parse.urlparse(url)
        k = f"{u.scheme}://{u.netloc}" if u.netloc else f"{u.scheme}:"
        self.enderecos[k] = self.enderecos.get(k, 0) + 1

    def _erro(self, pg, texto, url):
        self.erros.append({"aparelho": pg.rotulo, "tela": pg.url, "texto": texto, "url": url})

    # ---------- entrar ----------
    def senha_nova(self, chave):
        import secrets
        return "prova-" + secrets.token_hex(5) + "7"

    def conta(self, chave, email, senha):
        self.e["contas"][chave] = {"email": email, "senha": senha, "inicial": senha}
        self.guardar()

    def login(self, pg, chave, senha=None, manter=False, acesso=None):
        c = self.e["contas"][chave]
        if "/app/entrar.html" not in pg.url:
            pg.goto(WEB + "app/entrar.html")
        pg.get_by_label("E-mail").fill(c["email"])
        pg.locator("#senha").fill(senha or c["senha"])
        if manter:
            pg.locator("#manter").check()
        pg.locator("#entrar-ok").click()
        pg.wait_for_function("document.querySelector('.cartao-acesso, .conteudo h1') || [...document.querySelectorAll('.form-entrar h1')].some((h) => h.textContent === 'Crie a sua senha') || document.querySelector('.form-entrar .erro')?.textContent")

    def primeiro_acesso(self, pg, chave):
        """entra com a senha inicial, troca e confere que a troca é obrigatória"""
        c = self.e["contas"][chave]
        self.login(pg, chave)
        self.caso(f"{chave}: a senha inicial obriga a trocar", pg.get_by_role("heading", name="Crie a sua senha").count() == 1)
        nova = self.senha_nova(chave)
        pg.locator("#senha-nova").fill(nova)
        pg.locator("#senha-repetir").fill(nova)
        pg.get_by_role("button", name="Trocar a senha").click()
        c["senha"] = nova
        self.guardar()
        nv.esperar_tela(pg)

    def abrir(self, pg, chave, acesso=None):
        self.login(pg, chave)
        if pg.locator(".cartao-acesso").count():
            pg.locator(".cartao-acesso", has_text=acesso).first.click()
        nv.esperar_tela(pg)

    def ir(self, pg, rota):
        pg.goto(WEB + "app/app.html#/" + rota)
        nv.esperar_tela(pg)
        self.assentar(pg)

    def assentar(self, pg):
        """espera a tela parar de carregar: sem aria-busy e sem estado de carregamento"""
        pg.wait_for_function("!document.querySelector('[aria-busy=true], [data-estado=carregando]')")
        pg.wait_for_timeout(120)

    def aparece(self, pg, nome, texto):
        """o texto entra na tela sozinho depois de gravar: a lista se refaz com 1 leitura, sem abrir a tela de novo"""
        try:
            pg.wait_for_function("document.querySelector('.conteudo').innerText.includes(" + json.dumps(texto) + ")", timeout=10000)
            self.caso(nome, True)
        except (Error, TimeoutError):
            self.caso(nome, False, "não apareceu em 10 segundos")

    def inicial(self, pg, chave, email):
        """lê a senha inicial da janela e guarda; ela aparece 1 vez"""
        senha = nv.senha_da_janela(pg)
        self.conta(chave, email, senha)
        nv.concluir_senha(pg)
        self.assentar(pg)
        self.caso(f"{chave}: a senha inicial some depois de Concluir", senha not in pg.content())
        return senha

    # ---------- ver uma tela ----------
    def ver(self, pg, perfil, rota):
        """abre a tela, guarda o texto, os números e as chamadas: é a base da comparação e das conferências"""
        m, t0 = self.marca(), time.monotonic()
        self.ir(pg, rota)
        ms = round((time.monotonic() - t0) * 1000)
        d = pg.evaluate("""() => { const c = document.querySelector('.conteudo'); const t = c.querySelector('.rede-topo [data-total]'); const b = c.querySelector('.rede-topo [data-base]');
          return { titulo: c.querySelector('h1')?.textContent, texto: c.innerText, contagem: t ? +t.dataset.total : null, base: b ? +b.dataset.base : null,
            numeros: [...c.querySelectorAll('button.numero')].map((n) => [n.querySelector('.nome')?.innerText, +n.dataset.valor]) }; }""")
        d.update(perfil=perfil, rota=rota, ms=ms, chamadas=[{"funcao": x["funcao"], "status": x["status"], "ms": x["ms"]} for x in self.chamadas(m)])
        self.telas.append(d)
        return d

    def baixar(self, pg, clicar):
        with pg.expect_download() as d:
            clicar()
        nome, texto = d.value.suggested_filename, nv.baixado(d.value)
        self.csvs[f"{pg.rotulo}: {nome}"] = texto
        return nome, texto

    def fechar_janelas(self, pg):
        for vez in range(6):
            if not pg.locator("dialog.janela[open]").count():
                return
            try:
                pg.locator("dialog.janela[open] [data-fechar]:visible").last.click(timeout=3000)  # Fechar, ou Voltar na página de cima
            except Error:
                pass  # a janela que grava fecha sozinha entre a contagem e o clique
            pg.wait_for_timeout(80)
        self.caso("a janela fecha", not pg.locator("dialog.janela[open]").count())

    def terminar(self, blocos=()):
        """arquivos da rodada; bloco chamado à parte grava com o nome dele, sem apagar os da rodada inteira"""
        self.saida, inteira = (self.saida / "-".join(blocos) if blocos else self.saida), self.saida
        self.saida.mkdir(exist_ok=True)
        (self.saida / "telas.json").write_text(json.dumps(self.telas, ensure_ascii=False, indent=1), "utf-8")
        (self.saida / "casos.json").write_text(json.dumps({"passos": self.passos, "casos": self.casos, "defeitos": self.defeitos, "erros": self.erros}, ensure_ascii=False, indent=1), "utf-8")
        (self.saida / "planilhas.json").write_text(json.dumps(self.csvs, ensure_ascii=False, indent=1), "utf-8")
        (self.saida / "enderecos.json").write_text(json.dumps(self.enderecos, indent=1), "utf-8")
        self.saida = inteira
