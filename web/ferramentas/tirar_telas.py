# web/ferramentas/tirar_telas.py
# Tira as telas que o manifesto mostra na janela de instalar (web/imagens/tela-*.jpg), no modo exemplo, com dado fictício.
# Celular: 390 x 844 com densidade 2. Computador: 1366 x 768. Tema claro.
# Uso: py -3.12 web/ferramentas/tirar_telas.py
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WEB / "testes"))
import apoio  # noqa: E402
import navegador as bateria  # noqa: E402

apoio.BASE = "http://multiplica.local/"  # aparece no link dos cartões de Convites

TELAS = [("celular", 390, 844, 2, "hoje", "hoje"), ("celular", 390, 844, 2, "rede", "rede?visao=lista"), ("celular", 390, 844, 2, "convites", "convites"),
         ("computador", 1366, 768, 1, "hoje", "hoje"), ("computador", 1366, 768, 1, "mapa", "rede?visao=mapa")]


def main():
    with sync_playwright() as p:
        nav = p.chromium.launch(channel="chrome")
        for aparelho, larg, alt, dens, nome, rota in TELAS:
            ctx = nav.new_context(viewport={"width": larg, "height": alt}, device_scale_factor=dens, reduced_motion="reduce")
            ctx.add_init_script("localStorage.setItem('multiplica.tema', 'claro'); sessionStorage.setItem('multiplica.modo', 'exemplo')")
            apoio.preparar(ctx)
            pg = ctx.new_page()
            bateria.entrar(pg, "Acesso total")
            bateria.ir(pg, rota)
            pg.wait_for_load_state("networkidle")
            pg.wait_for_timeout(500)
            alvo = WEB / "imagens" / f"tela-{aparelho}-{nome}.jpg"
            pg.screenshot(path=str(alvo), type="jpeg", quality=86)
            print(alvo.name, alvo.stat().st_size, "bytes")
            ctx.close()
        nav.close()


if __name__ == "__main__":
    main()
