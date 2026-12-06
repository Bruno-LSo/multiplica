# banco/cargas/gerar_palavras.py: gera 0400_palavra_senha.sql a partir de palavras_senha.txt.
# Confere cada palavra: só a-z, de 4 a 7 letras, fora da lista de bloqueio. Para com erro se alguma falha.
# Uso: py -3.12 -I banco/cargas/gerar_palavras.py
import re
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent

# Bloqueio: palavrão, gíria de duplo sentido, ofensa, arma, morte, droga, política e religião.
# A prova t11 usa a mesma lista (bloqueio_palavras.txt).
BLOQUEIO = set((AQUI / "bloqueio_palavras.txt").read_text(encoding="utf-8").split())


def main():
    texto = (AQUI / "palavras_senha.txt").read_text(encoding="utf-8")
    linhas = [l for l in texto.splitlines() if l.strip() and not l.lstrip().startswith("#")]
    palavras = " ".join(linhas).split()
    erros = [p for p in palavras if not re.fullmatch(r"[a-z]{4,7}", p) or p in BLOQUEIO]
    repetidas = sorted({p for p in palavras if palavras.count(p) > 1})
    if erros or repetidas:
        print("Fora da regra:", " ".join(erros))
        print("Repetidas:", " ".join(repetidas))
        sys.exit(1)
    unicas = sorted(set(palavras))
    if len(unicas) < 1024:
        print(f"Lista curta: {len(unicas)} palavras (mínimo 1.024).")
        sys.exit(1)
    corpo = ",\n".join(f"  ({i}, '{p}')" for i, p in enumerate(unicas, 1))
    sql = ("-- Gerado por banco/cargas/gerar_palavras.py a partir de palavras_senha.txt. Não editar à mão.\n"
           f"-- {len(unicas)} palavras para a senha inicial (4 palavras e 2 dígitos).\n"
           "insert into multiplica.palavra_senha (ordem, palavra) values\n" + corpo +
           "\non conflict (ordem) do nothing;\n")
    (AQUI / "0400_palavra_senha.sql").write_text(sql, encoding="utf-8")
    print(f"Palavras: {len(unicas)}")


if __name__ == "__main__":
    main()
