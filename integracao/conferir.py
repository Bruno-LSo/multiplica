# integracao/conferir.py
# Cada número por 3 caminhos: o que a tela mostra, o total da lista que abre e uma consulta direta nas tabelas.
# A consulta anda na rede por indicado_por (recursiva) e não usa nenhuma função do schema: é um caminho separado do banco.
from comum import nv

DIA_SP = "(({}) at time zone 'America/Sao_Paulo')::date"


def consulta(banco, chave, extra="", dentro="", raiz=None):
    """quantas pessoas (ou municípios) na regra do número. raiz: só a rede de uma pessoa, sem ela."""
    novo = banco >= 40  # versão 7: candidatura fora da conta e dias do calendário de São Paulo
    base = "p.removido_em is null" + (" and p.papel <> 'candidato'" if novo else "")

    def entrou(alias, dias):
        return f"{DIA_SP.format(alias + '.entrada_em')} >= {DIA_SP.format('now()')} - {dias - 1}" if novo else f"{alias}.entrada_em >= now() - interval '{dias} days'"
    lider = "p.papel <> 'candidato' and (p.papel = 'lideranca' or (select count(*) from pessoa f where f.indicado_por = p.id and f.removido_em is null) >= 3)"
    regra = {
        "rede_total": "true", "diretas": f"p.indicado_por = '{raiz}'", "confirmados": "p.situacao = 'confirmado'", "pendentes": "p.situacao = 'pendente'",
        "novos_7d": entrou("p", 7), "novos_14d": entrou("p", 14), "novos_30d": entrou("p", 30), "liderancas": lider,
        "liderancas_ativas": lider + f" and exists (with recursive b as (select id, entrada_em, removido_em from pessoa where indicado_por = p.id union all select f.id, f.entrada_em, f.removido_em from pessoa f join b on f.indicado_por = b.id) select 1 from b where b.removido_em is null and {entrou('b', 14)})",
        "cidades": "true", "sem_contato": "not exists (select 1 from contato_feito k where k.pessoa_id = p.id)",
    }[chave]
    if raiz:
        dentro = f" and p.id in (with recursive d as (select id from pessoa where indicado_por = '{raiz}' union all select f.id from pessoa f join d on f.indicado_por = d.id) select id from d)"
    conta = "count(distinct p.municipio_cod)" if chave == "cidades" else "count(*)"
    return f"select {conta} from pessoa p where p.campanha_id = '%s' and {base} and ({regra}){dentro}{extra}"


def pelo_banco(p, campanha, chave, raiz=None, extra=""):
    if chave == "pedidos_abertos":
        return p.um(f"select count(*) from pedido_titular where campanha_id = '{campanha}' and tipo = 'excluir' and atendido_em is null")
    return p.um((consulta(p.banco, chave, raiz=raiz, extra=extra) % campanha))


def chaves_da_tela(p, rotulo, funcao, campanha=None):
    """rótulo -> chave, da última resposta desta função para este aparelho"""
    r = p.chamadas(rotulo=rotulo, funcao=funcao, status=200)[-1]["resposta"]
    if campanha:
        r = next(c for c in r["candidaturas"] if c["campanha_id"] == campanha)
    return {n["rotulo"].lower(): n["chave"] for n in r["numeros"]}


def hoje(p, pg, perfil, campanha, raiz=None):
    """tela Hoje: cada número abre a lista com o mesmo total, igual à consulta direta"""
    d = p.ver(pg, perfil, "hoje")
    chaves = chaves_da_tela(p, pg.rotulo, "inicio")
    botoes = pg.locator(".conteudo button.numero")
    for i in range(botoes.count()):
        n = botoes.nth(i)
        nome, valor = n.locator(".nome").inner_text(), int(n.get_attribute("data-valor"))
        chave = chaves[nome.lower()]
        n.click()
        if chave == "pedidos_abertos":
            pg.wait_for_function("location.hash.includes('pedidos=1')")
            nv.esperar_rede(pg)
            total = nv.contagem(pg)[0]
            p.ir(pg, "hoje")
        else:
            total = nv.total_da_janela(pg)[0]
            p.fechar_janelas(pg)
        p.igual(f"{perfil}, Hoje, {nome}: tela = lista = banco", valor, total, pelo_banco(p, campanha, chave, raiz))
    return d


FILTROS_REDE = [("", "rede_total", ""), ("grupo=liderancas", "liderancas", ""), ("grupo=novos_7d", "novos_7d", ""), ("celular=pendente", "pendentes", ""), ("grupo=sem_contato", "sem_contato", ""),
                ("cidade=3509502", "rede_total", " and p.municipio_cod = '3509502'"), ("papel=lideranca", "rede_total", " and p.papel = 'lideranca'")]


def rede(p, pg, perfil, campanha, raiz=None):
    """as 3 visões: a contagem do alto com cada filtro, a soma do mapa e as linhas da planilha"""
    for q, chave, extra in FILTROS_REDE:
        d = p.ver(pg, perfil, "rede?visao=lista" + ("&" + q if q else ""))
        linhas = pg.locator(".conteudo tbody tr").count()
        # Lideranças vem em cartões ou tabela, conforme a tela: a contagem do alto e a planilha bastam
        esperado = pelo_banco(p, campanha, chave, raiz, extra)
        p.igual(f"{perfil}, Rede, Lista {q or 'sem filtro'}: alto = banco", d["contagem"], esperado)
        if "liderancas" not in q:
            p.igual(f"{perfil}, Rede, Lista {q or 'sem filtro'}: linhas = banco", linhas, min(esperado, 50))
    d = p.ver(pg, perfil, "rede?visao=rede")
    p.igual(f"{perfil}, Rede, Quem trouxe quem: alto = banco", d["contagem"], pelo_banco(p, campanha, "rede_total", raiz))
    if pg.locator(".rede-topo .visao", has_text="Mapa").count():
        d = p.ver(pg, perfil, "rede?visao=mapa")
        r = p.chamadas(rotulo=pg.rotulo, funcao="mapa_dados", status=200)[-1]["resposta"]
        p.igual(f"{perfil}, Rede, Mapa: alto = soma dos municípios = banco", d["contagem"], sum(m["valor"] for m in r["municipios"]), pelo_banco(p, campanha, "rede_total", raiz))
        p.igual(f"{perfil}, Rede, Mapa: municípios = banco", len([m for m in r["municipios"] if m["valor"]]), pelo_banco(p, campanha, "cidades", raiz))
    p.ir(pg, "rede?visao=lista")
    nome, csv = p.baixar(pg, lambda: pg.locator(".rede-topo [data-baixar]").click())
    linhas = nv.linhas_csv(csv)
    p.igual(f"{perfil}, Rede: linhas da planilha = banco", len(linhas) - 1, pelo_banco(p, campanha, "rede_total", raiz))
    return csv
