# web/testes/larguras.py
# Mede rolagem lateral, sobreposição, palavra quebrada e texto cortado em cada tela, de 280 a 2560 px, nos 2 temas.
# Com --capturas <pasta>, salva as capturas em 390, 768, 1366 e 1920 px.
# Uso: py -3.12 web/testes/larguras.py [--capturas <pasta>]
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
import apoio  # noqa: E402

LARGURAS = {280: 800, 320: 800, 390: 844, 768: 1024, 1366: 768, 1920: 1080, 2560: 1440}
CAPTURAR = {390, 768, 1366, 1920}
PASTA = Path(sys.argv[sys.argv.index("--capturas") + 1]) if "--capturas" in sys.argv else None

MEDIR = r"""() => {
  const raiz = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
  // fora da conta: o que está em <details> fechado e o que um ancestral recorta (cabeçalho oculto da tabela, texto só para leitor de tela)
  const recortado = (el) => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.clipPath !== 'none' || (e.tagName === 'DETAILS' && !e.open && !el.closest('summary'))) return true; } return false; };
  const visivel = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0' && !recortado(el); };
  const fixo = (el) => { for (let e = el; e && e !== raiz; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  const temTexto = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const alvos = [...raiz.querySelectorAll('*')].filter((el) => (temTexto(el) || /^(INPUT|SELECT|TEXTAREA|SVG|IMG)$/i.test(el.tagName)) && visivel(el) && !fixo(el) && !(el.closest('svg') && el.tagName.toLowerCase() !== 'svg'));
  const rets = alvos.map((el) => el.getBoundingClientRect());
  const sobre = [];
  for (let i = 0; i < alvos.length; i++) for (let j = i + 1; j < alvos.length; j++) {
    const a = alvos[i], b = alvos[j];
    if (a.contains(b) || b.contains(a)) continue;
    const r = rets[i], s = rets[j];
    const w = Math.min(r.right, s.right) - Math.max(r.left, s.left), h = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
    if (w > 1 && h > 1) sobre.push(`${a.tagName}.${a.className}:"${(a.textContent || '').trim().slice(0, 20)}" x ${b.tagName}.${b.className}:"${(b.textContent || '').trim().slice(0, 20)}"`);
  }
  const quebras = [];
  const it = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    const el = n.parentElement;
    if (!el || !visivel(el) || el.closest('script,style')) continue;
    const re = /[^\s]{2,}/g; let m;
    while ((m = re.exec(n.textContent))) {
      const rg = document.createRange(); rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
      const tops = new Set([...rg.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top)));
      if (tops.size > 1) quebras.push(m[0]);
    }
  }
  const cortes = [], reticencias = [];
  for (const el of raiz.querySelectorAll('*')) {
    if (!visivel(el) || !el.textContent.trim() || el.closest('.so-leitor') || el.tagName === 'DIALOG') continue;
    const s = getComputedStyle(el);
    // corte = conteúdo maior que a caixa num eixo que esconde o que sobra (rolagem própria não conta)
    const cortaX = /hidden|clip/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1;
    const cortaY = /hidden|clip/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1;
    if (cortaX || cortaY) (s.textOverflow === 'ellipsis' ? reticencias : cortes).push(`${el.tagName}.${el.className}`);
  }
  const doc = document.documentElement;
  const lateral = Math.max(doc.scrollWidth - innerWidth, ...[...document.querySelectorAll('dialog[open] .janela-corpo')].map((c) => c.scrollWidth - c.clientWidth));
  return { lateral: Math.max(0, lateral), sobreposicoes: sobre, quebras, cortes, reticencias, altura: doc.scrollHeight };
}"""


def main():
    medidas = []
    estado_inicio = {"modo": "normal"}

    def rota_inicio(route):
        if estado_inicio["modo"] == "segurar":
            return  # nunca responde: a tela fica no esqueleto
        if estado_inicio["modo"] == "falhar":
            return route.fulfill(status=500, body="")
        route.fallback()

    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome")
        for tema in ("claro", "escuro"):
            for largura, altura in LARGURAS.items():
                ctx = apoio.novo_contexto(b, largura, altura, tema)
                apoio.preparar(ctx)
                ctx.route("**/exemplo/inicio/**", rota_inicio)
                pg = ctx.new_page()

                def registrar(tela, longa=False):
                    pg.wait_for_timeout(250)
                    m = pg.evaluate(MEDIR)
                    m.update(tela=tela, largura=largura, tema=tema)
                    medidas.append(m)
                    ruim = m["lateral"] or m["sobreposicoes"] or m["quebras"] or m["cortes"]
                    print(f"{tema:6} {largura:5} {tela:22} lateral {m['lateral']:3}  sobre {len(m['sobreposicoes']):2}  quebras {len(m['quebras']):2}  cortes {len(m['cortes']):2}  reticências {len(m['reticencias'])}" + ("  <<" if ruim else ""))
                    if PASTA and largura in CAPTURAR:
                        PASTA.mkdir(parents=True, exist_ok=True)
                        pg.screenshot(path=str(PASTA / f"{tela}-{largura}-{tema}.png"))
                        if longa and m["altura"] > altura + 4:
                            pg.add_style_tag(content=".barra{position:absolute!important} body{position:relative}")
                            pg.screenshot(path=str(PASTA / f"{tela}-{largura}-{tema}-pagina.png"), full_page=True)
                            pg.evaluate("document.querySelectorAll('style').forEach(s => s.textContent.includes('.barra{position:absolute') && s.remove())")

                # convite
                pg.goto(apoio.BASE + "paula-souza")
                pg.wait_for_selector("h1.chamou")
                registrar("convite-1")
                pg.get_by_role("button", name="Entrar na rede").click()
                pg.wait_for_selector("form.form-convite")
                registrar("convite-2")
                pg.get_by_label("Nome completo").fill("Maria da Silva")
                pg.get_by_label("Celular com WhatsApp").press_sequentially("19991234567")
                pg.get_by_label("CEP da sua casa").press_sequentially("13010111")
                pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('Campinas - SP')")
                pg.locator("[name=cons-cadastro]").check()
                pg.locator("form button[type=submit]").click()
                pg.wait_for_selector(".qr svg")
                registrar("convite-3")
                pg.goto(apoio.BASE + "nao-existe-este")
                pg.wait_for_selector("[data-estado=vazio]")
                registrar("convite-inexistente")

                # entrada e Acesso total
                pg.goto(apoio.BASE + "entrar.html")
                pg.wait_for_selector(".perfil-teste")
                registrar("entrar")
                pg.locator(".perfil-teste").first.click()
                pg.locator("#entrar-ok").click()
                pg.wait_for_selector(".cartao-acesso")
                registrar("entrar-escolha")
                pg.locator(".cartao-acesso").first.click()
                pg.wait_for_selector(".conteudo h2")
                pg.wait_for_timeout(700)
                registrar("inicio-total", longa=True)
                pg.locator(".conteudo button.numero", has_text="Celular confirmado").click()
                pg.locator("dialog[open] [data-total]").wait_for()
                registrar("janela-lista")
                pg.keyboard.press("Escape")
                pg.goto(apoio.BASE + "app.html#/pessoas")
                pg.wait_for_selector("[data-estado=vazio]")
                registrar("estado-vazio")
                estado_inicio["modo"] = "segurar"
                pg.goto(apoio.BASE + "app.html#/inicio")
                pg.reload()
                pg.wait_for_selector("[data-estado=carregando]")
                registrar("estado-carregando")
                estado_inicio["modo"] = "falhar"
                pg.reload()
                pg.wait_for_selector("[data-estado=erro]")
                registrar("estado-erro")
                estado_inicio["modo"] = "normal"

                # Liderança
                pg.goto(apoio.BASE + "entrar.html")
                pg.locator(".perfil-teste").nth(1).click()
                pg.locator("#entrar-ok").click()
                pg.wait_for_selector(".link-lider")
                pg.wait_for_timeout(700)
                registrar("inicio-lideranca", longa=True)
                pg.goto(apoio.BASE + "app.html#/gastos")
                pg.wait_for_selector("[data-estado=sem-permissao]")
                registrar("estado-sem-permissao")

                # Organização: Frente
                pg.goto(apoio.BASE + "entrar.html")
                pg.locator(".perfil-teste").nth(3).click()
                pg.locator("#entrar-ok").click()
                pg.wait_for_selector(".candidatura-linha")
                pg.wait_for_timeout(700)
                registrar("candidaturas-frente", longa=True)
                ctx.close()
        b.close()

    saida = Path(__file__).parent / "larguras-resultado.json"
    if PASTA:
        saida = PASTA.parent / "larguras-resultado.json"
    saida.write_text(json.dumps(medidas, ensure_ascii=False, indent=1), encoding="utf-8")
    ruins = [m for m in medidas if m["lateral"] or m["sobreposicoes"] or m["quebras"] or m["cortes"]]
    print(f"\nTelas medidas: {len(medidas)}. Com problema: {len(ruins)}.")
    print("rolagem lateral:", sum(1 for m in medidas if m["lateral"]), "| sobreposições:", sum(len(m["sobreposicoes"]) for m in medidas),
          "| palavras quebradas:", sum(len(m["quebras"]) for m in medidas), "| cortes:", sum(len(m["cortes"]) for m in medidas))
    sys.exit(1 if ruins else 0)


if __name__ == "__main__":
    main()
