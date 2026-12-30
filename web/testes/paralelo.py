# web/testes/paralelo.py
# Roda a bateria em partes ao mesmo tempo, com 1 Chrome só. O servidor de navegador do Playwright (launch-server) dá a
# cada parte os próprios contextos, isolados: preferência, armazenamento e rotas de uma parte não passam para outra.
# Uso: py -3.12 web/testes/paralelo.py navegador [grupo ...]
#      py -3.12 web/testes/paralelo.py larguras [--capturas <pasta>] [--larguras 390,768] [--telas simular,ajustes]
#      py -3.12 web/testes/paralelo.py numeros [bloco ...]
#      opções: --partes 8 (partes ao mesmo tempo); --servidor 127.0.0.1:8787 (com navegador: roda a bateria de
#      publicacao/testes/navegador_publicado.py contra o wrangler dev, com a CSP ligada)
# A saída mostra só as falhas e a soma. O texto inteiro de cada parte fica em <pasta temporária>/multiplica-testes.
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from apoio import SEGURO

AQUI = Path(__file__).resolve().parent
PORTA = 9337
LARGURAS = (280, 320, 360, 390, 430, 683, 768, 844, 1024, 1365, 1366, 1370, 1600, 1864, 1920, 2560, 3840, 5120)
# os grupos mais longos saem primeiro
LONGOS = ["teste_gastos_so_com_permissao", "teste_gastos_so_com_permissao_celular", "teste_rede_grande", "teste_rede_contas_mais", "teste_rede_contas_toques", "teste_rede_contas_lugar", "teste_rede_filtros", "teste_rede_lideres", "teste_acessibilidade", "teste_casca_candidatura", "teste_casca_equipe", "teste_casca_organizacao", "teste_busca", "teste_fundo", "teste_nada", "teste_estados", "teste_pessoas"]

SOZINHOS = {"teste_efeitos"}


def opcao(args, nome, padrao=None):
    if nome not in args:
        return padrao
    i = args.index(nome)
    valor = args[i + 1]
    del args[i:i + 2]
    return valor


def main():
    args = sys.argv[1:]
    partes = int(opcao(args, "--partes", 8))
    servidor = opcao(args, "--servidor")
    capturas = opcao(args, "--capturas")
    telas = opcao(args, "--telas")
    larguras = [int(x) for x in opcao(args, "--larguras", ",".join(map(str, LARGURAS))).split(",")]
    qual, so = args[0], args[1:]
    if qual == "larguras":
        # (nome da parte, arquivo, opções)
        lotes = [(f"{t}-{w}", "larguras.py", ["--tema", t, "--larguras", str(w)] + (["--capturas", capturas] if capturas else []) + (["--telas", telas] if telas else [])) for w in reversed(larguras) for t in ("claro", "escuro")]
    elif qual == "numeros":
        lotes = [(x, "numeros.py", [x]) for x in so or subprocess.run([sys.executable, str(AQUI / "numeros.py"), "--blocos"], capture_output=True, text=True, encoding="utf-8").stdout.split()]
    else:
        grupos = so or subprocess.run([sys.executable, str(AQUI / "navegador.py"), "--grupos"], capture_output=True, text=True, encoding="utf-8").stdout.split()
        alvo, extra = ("../../publicacao/testes/navegador_publicado.py", ["--servidor", servidor]) if servidor else ("navegador.py", [])
        lotes = [(g, alvo, extra + [g]) for g in sorted(grupos, key=lambda g: LONGOS.index(g) if g in LONGOS else 99)]
    pasta = Path(tempfile.gettempdir()) / "multiplica-testes"
    pasta.mkdir(exist_ok=True)
    inicio = time.monotonic()

    def rodar(lote):
        nome, arquivo, opcoes = lote
        t0 = time.monotonic()
        r = subprocess.run([sys.executable, str(AQUI / arquivo), *opcoes], capture_output=True, text=True, encoding="utf-8", errors="replace",
                           env={**os.environ, "MULTIPLICA_WS": f"ws://127.0.0.1:{PORTA}/multiplica", "PYTHONIOENCODING": "utf-8"})
        (pasta / f"{qual}-{nome}.txt").write_text(f"{r.stdout}{r.stderr}\n{time.monotonic() - t0:.0f} s\n", encoding="utf-8")
        return nome, r.stdout, r.stderr

    config = pasta / "navegador.json"
    config.write_text(json.dumps({"channel": "chrome", "host": "127.0.0.1", "port": PORTA, "wsPath": "/multiplica",
                                  "args": [SEGURO] + ([f"--host-resolver-rules=MAP teste.local:80 {servidor}"] if servidor else [])}), encoding="utf-8")
    chrome = subprocess.Popen([sys.executable, "-m", "playwright", "launch-server", "--browser", "chromium", "--config", str(config)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
    try:
        if not chrome.stdout.readline().startswith("ws://"):
            sys.exit("O navegador de teste não abriu.")
        with ThreadPoolExecutor(partes) as fila:
            saidas = list(fila.map(rodar, [x for x in lotes if x[0] not in SOZINHOS]))
        # estes medem tempo de quadro: rodam sem companhia
        saidas += [rodar(x) for x in lotes if x[0] in SOZINHOS]
    finally:
        # encerra só o servidor aberto aqui, com o navegador dele
        if os.name == "nt":
            subprocess.run(["taskkill", "/PID", str(chrome.pid), "/T", "/F"], capture_output=True)
        else:
            chrome.terminate()
        chrome.wait()

    total = falhas = csp = 0
    for nome, out, err in saidas:
        if qual == "larguras":
            m = re.search(r"Telas medidas: (\d+)\. Com problema: (\d+)", out)
            ruins = [x for x in out.splitlines() if x.endswith("<<") or x.startswith("         ")]
        elif qual == "numeros":
            m = re.search(r"Números conferidos: (\d+), não conferem: (\d+), blocos com erro: 0", out)
            ruins = [x for x in out.splitlines() if x.startswith("FALHA")]
        else:
            m = re.search(r"Casos: (\d+), passaram: \d+, falharam: (\d+)", out)
            ruins = [x for x in out.splitlines() if x.startswith("FALHA")]
            v = re.search(r"Violações de CSP: (\d+)", out)
            csp += int(v.group(1)) if v else 0
        if m:
            total += int(m.group(1))
            falhas += int(m.group(2))
        else:
            falhas += 1
            ruins += ["parte sem resultado", *(out + err).strip().splitlines()[-6:]]
        for x in ruins:
            print(f"[{nome}] {x}")
    medida, ruim = ("Telas medidas", "com problema") if qual == "larguras" else ("Números conferidos", "não conferem") if qual == "numeros" else ("Casos", "falharam")
    print(f"{medida}: {total}, {ruim}: {falhas}" + (f", violações de CSP: {csp}" if servidor else "") + f". {len(lotes)} partes, 1 navegador, {time.monotonic() - inicio:.0f} s.")
    sys.exit(1 if falhas or csp else 0)


if __name__ == "__main__":
    main()
