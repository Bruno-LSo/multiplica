# web/testes/fluidez.py
# Tempo de quadro com os efeitos ligados, em 390 px, com a CPU 4 vezes mais lenta (Emulation.setCPUThrottlingRate).
# Mede 3 momentos: a tela Hoje abrindo (anel, números, barras e entrada), Hoje parada (só as luzes e o pulso) e Hoje
# rolando. Cada momento: o intervalo entre 2 quadros pedidos à página (requestAnimationFrame). Repete tudo sem os
# efeitos ("reduzir movimento"), para separar o custo do efeito do custo da tela.
# O Chrome abre com janela, porque só assim usa a placa de vídeo da máquina. --sem-janela mede sem a placa.
# Uso: py -3.12 web/testes/fluidez.py [--sem-janela] [--saida <arquivo.json>]
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
import apoio  # noqa: E402

QUADROS = """async (ms) => { const t = []; let a = await new Promise(requestAnimationFrame); const fim = a + ms;
  while (a < fim) { const b = await new Promise(requestAnimationFrame); t.push(b - a); a = b; } return t; }"""
ROLAR = """async (ms) => { const t = []; let a = await new Promise(requestAnimationFrame); const ini = a, m = """ + apoio.MIOLO + """, max = m.scrollHeight - m.clientHeight;
  while (a < ini + ms) { const b = await new Promise(requestAnimationFrame); t.push(b - a); a = b; m.scrollTo(0, max * (1 - Math.cos((a - ini) / ms * 2 * Math.PI)) / 2); } return t; }"""
# começa quando a tela entra na página: antes disso, quem trabalha é o servidor de exemplo, que em produção é o banco
ABRIR = """async (ms) => { const entrou = new Promise((ok) => new MutationObserver((_, o) => { if (document.querySelector('.crescimento')) { o.disconnect(); ok(performance.now()); } }).observe(document.querySelector('#conteudo'), { childList: true, subtree: true }));
  location.hash = '#/hoje'; let a = await entrou; const t = [], fim = a + ms; while (a < fim) { await new Promise(requestAnimationFrame); const b = performance.now(); t.push(b - a); a = b; } return t; }"""


def resumo(t):
    o = sorted(t)
    pct = lambda p: round(o[min(len(o) - 1, int(len(o) * p))], 1)  # noqa: E731
    return {"quadros": len(t), "por_segundo": round(1000 * len(t) / sum(t), 1), "mediana_ms": pct(0.5), "p95_ms": pct(0.95), "maior_ms": round(o[-1], 1),
            "acima_de_34_ms": sum(x > 34 for x in t)}


def main():
    saida = Path(sys.argv[sys.argv.index("--saida") + 1]) if "--saida" in sys.argv else None
    tudo = {}
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", headless="--sem-janela" in sys.argv)
        for movimento in ("no-preference", "reduce"):
            for tema in ("claro", "escuro"):
                ctx = apoio.novo_contexto(b, 390, 844, tema, movimento=movimento)
                apoio.preparar(ctx)
                pg = ctx.new_page()
                pg.goto(apoio.BASE + "app/entrar.html")
                pg.locator(".perfil-teste").first.click()
                pg.locator("#entrar-ok").click()
                pg.locator(".cartao-acesso").first.click()
                pg.wait_for_selector(".crescimento")
                pg.goto(apoio.BASE + "app/app.html#/gestao")
                pg.wait_for_selector(".gestao")
                pg.wait_for_timeout(1200)
                cdp = ctx.new_cdp_session(pg)
                cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
                nome = f"{'com efeitos' if movimento != 'reduce' else 'sem efeitos'}, {tema}"
                tudo[nome] = {"abrindo": resumo(pg.evaluate(ABRIR, 2000))}
                pg.wait_for_timeout(500)
                tudo[nome].update(parada=resumo(pg.evaluate(QUADROS, 3000)), rolando=resumo(pg.evaluate(ROLAR, 3000)))
                for momento, r in tudo[nome].items():
                    print(f"{nome:20} {momento:8} {r}")
                ctx.close()
        b.close()
    if saida:
        saida.write_text(json.dumps(tudo, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
