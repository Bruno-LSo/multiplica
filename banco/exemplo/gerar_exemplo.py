# banco/exemplo/gerar_exemplo.py
# Gera 0100_exemplo.sql: dados fictícios SÓ PARA TESTE LOCAL (PGlite). Nunca aplicar no Supabase:
# o SQL grava contas fictícias em multiplica.conta e para sozinho se encontrar o papel supabase_admin.
# Conteúdo: 3 partidos fictícios, 2 Partidos (A com a marca, B sem aparecer), 2 Frentes (uma exibe o responsável,
# a outra não aparece), 4 campanhas, cerca de 3.000 pessoas em rede de até 6 níveis abaixo do candidato, links
# nomeados, logins de equipe, contatos, regiões, gastos, metas, aliados, cenários do Simular votos e nomes de exibição.
# Telefones: DDD real e número inventado no formato 9 0XXX-XXXX. E-mails em example.com (RFC 2606).
# Uso: py -3.12 -I banco/exemplo/gerar_exemplo.py
import random
import uuid
from pathlib import Path

AQUI = Path(__file__).resolve().parent
NS = uuid.UUID("6f1c1a52-1d5e-4c0e-9a59-6d756c746970")
rnd = random.Random(20261206)


def uid(*partes):
    return str(uuid.uuid5(NS, "/".join(map(str, partes))))


def q(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


PRIMEIROS = ["Ana", "Bruna", "Carla", "Daniela", "Elisa", "Fernanda", "Gabriela", "Helena", "Isabela", "Juliana",
             "Karina", "Larissa", "Marina", "Natália", "Olívia", "Paula", "Renata", "Sofia", "Tatiana", "Vanessa",
             "André", "Bruno", "Caio", "Diego", "Eduardo", "Felipe", "Gustavo", "Henrique", "Igor", "João",
             "Lucas", "Marcos", "Nelson", "Otávio", "Pedro", "Rafael", "Sérgio", "Tiago", "Vítor", "Wagner"]
SOBRENOMES = ["Almeida", "Barros", "Campos", "Dias", "Esteves", "Farias", "Gomes", "Henriques", "Lacerda", "Machado",
              "Nogueira", "Oliveira", "Pacheco", "Queiroz", "Ramos", "Siqueira", "Tavares", "Vasconcelos", "Xavier",
              "Zanetti", "Amaral", "Bastos", "Cardoso", "Duarte", "Fontes", "Guedes", "Leal", "Moraes", "Neves", "Prado"]
LIGACAO = ["", "", "", "da ", "de ", "dos "]

# Municípios de SP para sortear (código IBGE e peso). São Paulo, Campinas, Guarulhos, Santos e outros.
MUN_SP = [("3550308", 40), ("3509502", 10), ("3518800", 8), ("3548708", 6), ("3548500", 5), ("3534401", 4),
          ("3552205", 4), ("3547809", 4), ("3543402", 4), ("3549904", 3), ("3530607", 3), ("3506003", 3),
          ("3513801", 2), ("3538709", 2), ("3524402", 2), ("3529401", 2)]
DDD_SP = ["11", "11", "11", "19", "13", "12", "15", "16", "17", "18", "14"]
REDES = ["instagram", "facebook", "tiktok", "x", "youtube", "kwai", "threads", "telegram", "linkedin"]

# Campanhas: chave, nome, nome de urna, cargo, número, sigla, município, slug, total de pessoas, município fixo
CAMPANHAS = [
    ("c1", "Ana Ribeiro Exemplo", "Ana Ribeiro", "depfed", "9701", "PEXA", None, "ana-ribeiro-exemplo", 1500, None),
    ("c2", "Bruno Teles Exemplo", "Bruno Teles", "depest", "97123", "PEXA", None, "bruno-teles-exemplo", 700, None),
    ("c3", "Carla Mendes Exemplo", "Carla Mendes", "vereador", "98100", "PEXB", "3550308", "carla-mendes-exemplo", 500, "3550308"),
    ("c4", "Diego Farias Exemplo", "Diego Farias", "prefeito", "99", "PEXC", "3509502", "diego-farias-exemplo", 300, "3509502"),
]


def sorteia_mun(fixo):
    if fixo and rnd.random() < 0.85:
        return fixo
    codigos, pesos = zip(*MUN_SP)
    return rnd.choices(codigos, pesos)[0]


def main():
    s = ["-- Gerado por banco/exemplo/gerar_exemplo.py. Dados fictícios só para teste local.",
         "do $$ begin",
         "  if exists (select 1 from pg_roles where rolname = 'supabase_admin') then",
         "    raise exception 'Dados de exemplo só para teste local. Não aplicar no Supabase.';",
         "  end if;",
         "end $$;",
         "insert into multiplica.partido (sigla, nome, numero) values",
         "  ('PEXA', 'Partido Exemplo A', '97'), ('PEXB', 'Partido Exemplo B', '98'), ('PEXC', 'Partido Exemplo C', '99')",
         "on conflict (sigla) do nothing;"]

    org_p, org_f = uid("org", "partido"), uid("org", "frente")
    s.append(f"""insert into multiplica.organizacao (id, tipo, nome, partido_sigla, exibicao, marca_nome, slug) values
  ({q(org_p)}, 'partido', 'Partido Exemplo A', 'PEXA', 'marca', 'Partido Exemplo A', 'partido-exemplo-a');
insert into multiplica.organizacao (id, tipo, nome, exibicao, marca_nome, responsavel_nome, slug) values
  ({q(org_f)}, 'frente', 'Frente Exemplo', 'responsavel', 'Frente Exemplo', 'Helena Prado Siqueira', 'frente-exemplo');""")

    for ch, nome, urna, cargo, num, sigla, mun, slug, _, _ in CAMPANHAS:
        campos = "array['email','cpf','segmento','endereco','redes','nascimento']" if ch in ("c1", "c3") else "array['email','redes']"
        s.append(f"insert into multiplica.campanha (id, nome, nome_urna, cargo, numero, partido_sigla, eleicao_ano, ufs, "
                 f"municipio_cod, slug, meta_pessoas, campos_cadastro) values ({q(uid('camp', ch))}, {q(nome)}, {q(urna)}, "
                 f"{q(cargo)}, {q(num)}, {q(sigla)}, 2026, array['SP'], {q(mun)}, {q(slug)}, 5000, {campos});")
    # Partido: c1 e c2. Frente: c2 (PEXA) e c3 (PEXB). c2 fica sob os dois. c4 fica sem organização.
    s.append(f"""insert into multiplica.organizacao_campanha (organizacao_id, campanha_id) values
  ({q(org_p)}, {q(uid('camp', 'c1'))}), ({q(org_p)}, {q(uid('camp', 'c2'))}),
  ({q(org_f)}, {q(uid('camp', 'c2'))}), ({q(org_f)}, {q(uid('camp', 'c3'))});""")

    total = 0
    usuarios = []
    membros = []
    for ci, (ch, nome, urna, cargo, num, sigla, mun, slug, n_pessoas, fixo) in enumerate(CAMPANHAS):
        cid = uid("camp", ch)
        cel_seq = 0

        def celular():
            nonlocal cel_seq
            cel_seq += 1
            return rnd.choice(DDD_SP) + "90" + f"{cel_seq:07d}"

        # Candidato: raiz da rede, nível 0, entrou há 120 dias.
        cand = uid("p", ch, 0)
        s.append(f"insert into multiplica.pessoa (id, campanha_id, nome, celular_e164, municipio_cod, papel, situacao, entrada_em, canal) "
                 f"values ({q(cand)}, {q(cid)}, {q(nome)}, {q(celular())}, {q(fixo or '3550308')}, 'candidato', 'confirmado', "
                 f"now() - interval '120 days', 'presencial');")
        niveis = {0: [(cand, 120 * 24 * 60)]}
        # Tamanho de cada nível (1 a 6) somando n_pessoas - 1.
        fatias = [0.03, 0.10, 0.20, 0.28, 0.24, 0.15]
        tam = [max(1, round((n_pessoas - 1) * f)) for f in fatias]
        tam[-1] += (n_pessoas - 1) - sum(tam)
        nomeados = []
        k = 0
        for nv in range(1, 7):
            niveis[nv] = []
            pais = niveis[nv - 1]
            pesos = [1 + (i % 7 == 0) * 6 for i in range(len(pais))]  # alguns pais trazem muito mais gente
            for _ in range(tam[nv - 1]):
                k += 1
                pai, pai_min = rnd.choices(pais, pesos)[0]
                pid = uid("p", ch, k)
                minutos = rnd.randint(5, max(6, pai_min - 5))
                pnome = f"{rnd.choice(PRIMEIROS)} {rnd.choice(LIGACAO)}{rnd.choice(SOBRENOMES)} {rnd.choice(SOBRENOMES)}"
                situacao = "confirmado" if rnd.random() < 0.6 else "pendente"
                papel = "lideranca" if rnd.random() < 0.03 and nv <= 4 else "apoiador"
                email = f"pessoa{ci + 1}.{k}@example.com" if rnd.random() < 0.4 else None
                via = None
                if nomeados and rnd.random() < 0.08:
                    via_slug, via_dono, via_min = rnd.choice(nomeados)
                    if via_min > minutos:
                        pai, via = via_dono, via_slug
                link_expr = (q(via) if via else
                             f"(select slug from multiplica.link where dono_pessoa = {q(pai)} and tipo = 'pessoal')")
                s.append(
                    "insert into multiplica.pessoa (id, campanha_id, nome, celular_e164, email, municipio_cod, papel, situacao, "
                    "celular_confirmado_em, indicado_por, canal, link_slug, entrada_em) values ("
                    f"{q(pid)}, {q(cid)}, {q(pnome)}, {q(celular())}, {q(email)}, {q(sorteia_mun(fixo))}, {q(papel)}, "
                    f"{q(situacao)}, {'now()' if situacao == 'confirmado' else 'null'}, {q(pai)}, "
                    f"{q(rnd.choice(['link', 'link', 'link', 'qr', 'evento']))}, {link_expr}, now() - interval '{minutos} minutes');")
                niveis[nv].append((pid, minutos))
                if nv == 2 and len(nomeados) < 2 and ch in ("c1", "c3"):
                    ns = f"{'festa-do-peao' if not nomeados else 'zona-leste'}-{ch}"
                    nomeados.append((ns, pid, minutos))
                    s.append(f"insert into multiplica.link (slug, campanha_id, dono_pessoa, tipo, rotulo) values "
                             f"({q(ns)}, {q(cid)}, {q(pid)}, 'nomeado', {q('Festa do Peão' if ns.startswith('festa') else 'Zona Leste')});")
                if rnd.random() < 0.3:
                    rede = rnd.choice(REDES)
                    conta = f"exemplo{ci + 1}x{k}" if rede != "linkedin" else f"exemplo-{ci + 1}-{k}"
                    s.append(f"insert into multiplica.pessoa_rede (pessoa_id, rede, identificador) values ({q(pid)}, {q(rede)}, {q(conta)});")
                s.append(f"insert into multiplica.consentimento (pessoa_id, tipo, termo_versao) values ({q(pid)}, 'cadastro', 1);")
                if rnd.random() < 0.8:
                    s.append(f"insert into multiplica.consentimento (pessoa_id, tipo, termo_versao) values ({q(pid)}, 'mensagens', 1);")
                if ch != "c4" and rnd.random() < 0.3:
                    s.append(f"insert into multiplica.consentimento (pessoa_id, tipo, termo_versao) values ({q(pid)}, 'organizacao', 1);")
        total += 1 + k

        # Equipe: coordenação (Acesso total, ligada ao candidato), tesouraria (Acesso total) e 2 lideranças.
        lid_nos = [p for p, _ in niveis[2][:2]]
        for papel_eq, pessoa in [("coordenacao", cand), ("tesouraria", None), ("lideranca1", lid_nos[0]), ("lideranca2", lid_nos[1])]:
            u = uid("u", ch, papel_eq)
            usuarios.append((u, f"{papel_eq}.{ch}@example.com"))
            perfil = "Liderança" if papel_eq.startswith("lideranca") else "Acesso total"
            membros.append((uid("m", ch, papel_eq), u, cid, None, perfil, pessoa))

        # Contatos feitos: 20% das pessoas, pela coordenação.
        coord = uid("m", ch, "coordenacao")
        todos = [p for nv in range(1, 7) for p, _ in niveis[nv]]
        contatos = [p for p in todos if rnd.random() < 0.2]

        # Regiões (só c1): Capital e Interior.
        regs = []
        if ch == "c1":
            regs = [(uid("r", ch, "capital"), "Capital", ["3550308"]),
                    (uid("r", ch, "interior"), "Interior", ["3509502", "3548500", "3552205", "3543402", "3549904"])]

        # Gastos (c1 e c2): 8 cada, registrados pela coordenação; metade aprovada pela tesouraria.
        gastos = []
        if ch in ("c1", "c2"):
            for g in range(8):
                gid = uid("g", ch, g)
                valor = rnd.choice([0, 800, 1500, 2400, 3200, 5000]) if g else 0
                gastos.append((gid, rnd.choice(niveis[2])[0], rnd.choice(["coordenacao", "mobilizacao", "espaco", "impulsionamento",
                                                                          "transporte", "material", "evento", "outros"]) if valor else "apoio",
                               valor, g % 2 == 0))
        membros_extra = (ch, coord, contatos, regs, gastos)
        membros.append(("extra", membros_extra))

    # Logins da organização.
    for chave, org, perfil in [("partido-admin", org_p, "Acesso total"), ("frente-admin", org_f, "Acesso total"),
                               ("frente-numeros", org_f, "Organização (só números)")]:
        u = uid("u", chave)
        usuarios.append((u, f"{chave}@example.com"))
        membros.append((uid("m", chave), u, None, org, perfil, None))

    # Contas fictícias do login próprio. Senha desconhecida: o hash é de um valor aleatório, sorteado no banco.
    # Os testes entram por sessão gravada direto (base.mjs). Para entrar pela tela local, gere uma senha
    # inicial com plataforma_senha_nova ou equipe_senha_nova.
    s.append("with h as (select extensions.crypt(encode(extensions.gen_random_bytes(16), 'hex'), extensions.gen_salt('bf', 10)) as hash)\n"
             "insert into multiplica.conta (id, email, nome, senha_hash, trocar_senha) select x.id::uuid, x.email, x.nome, h.hash, false\n"
             "  from h, (values\n" + ",\n".join(f"  ({q(u)}, {q(e)}, {q('Conta de teste ' + e.split('@')[0])})" for u, e in usuarios) +
             ") as x (id, email, nome)\non conflict (id) do nothing;")
    extras = []
    for m in membros:
        if m[0] == "extra":
            extras.append(m[1])
            continue
        mid, u, cid, org, perfil, pessoa = m
        dono = f"campanha_id = {q(cid)}" if cid else f"organizacao_id = {q(org)}"
        s.append(f"insert into multiplica.membro (id, usuario, campanha_id, organizacao_id, perfil_id, pessoa_id) values "
                 f"({q(mid)}, {q(u)}, {q(cid)}, {q(org)}, (select id from multiplica.perfil where {dono} and nome = {q(perfil)}), {q(pessoa)});")
    for ch, coord, contatos, regs, gastos in extras:
        cid = uid("camp", ch)
        if contatos:
            s.append("insert into multiplica.contato_feito (campanha_id, pessoa_id, por_membro, tipo, resultado) values\n" +
                     ",\n".join(f"  ({q(cid)}, {q(p)}, {q(coord)}, 'mensagem', {q(rnd.choice(['respondeu', 'sem_resposta', 'confirmou_apoio']))})"
                                for p in contatos) + ";")
        for rid, rnome, muns in regs:
            s.append(f"insert into multiplica.regiao (id, campanha_id, nome, nivel, cor) values ({q(rid)}, {q(cid)}, {q(rnome)}, 0, '#14b8a6');")
            s.append("insert into multiplica.regiao_municipio (regiao_id, municipio_cod) values " +
                     ", ".join(f"({q(rid)}, {q(m)})" for m in muns) + ";")
        tes = uid("m", ch, "tesouraria")
        for gid, pes, tipo, valor, aprovado in gastos:
            s.append(f"insert into multiplica.gasto (id, campanha_id, pessoa_id, tipo_gasto, valor_combinado, registrado_por, aprovado_por, aprovado_em) "
                     f"values ({q(gid)}, {q(cid)}, {q(pes)}, {q(tipo)}, {valor}, {q(coord)}, {q(tes) if aprovado else 'null'}, "
                     f"{'now()' if aprovado else 'null'});")
            if valor:
                s.append(f"insert into multiplica.pagamento (gasto_id, data, valor, forma) values ({q(gid)}, current_date - 10, {valor // 2}, 'pix');")

    # Onda D: metas, aliados e cenários fictícios. Valores fixos, sem sorteio, para não mudar o resto do arquivo.
    # Só colunas que já existem nas migrações 1 a 19: o arquivo também é aplicado no estado de produção (prova 13).
    c1, c2 = uid("camp", "c1"), uid("camp", "c2")
    s.append("insert into multiplica.meta (campanha_id, alvo_tipo, alvo_id, pessoas, ate) values\n"
             f"  ({q(c1)}, 'regiao', {q(uid('r', 'c1', 'capital'))}, 900, '2026-09-30'),\n"
             f"  ({q(c1)}, 'regiao', {q(uid('r', 'c1', 'interior'))}, 400, '2026-09-30'),\n"
             f"  ({q(c1)}, 'municipio', '3509502', 150, null),\n"
             f"  ({q(c1)}, 'pessoa', (select p.id::text from multiplica.pessoa p join multiplica.membro m on m.pessoa_id = p.id\n"
             f"                       where m.id = {q(uid('m', 'c1', 'lideranca1'))}), 60, null);")
    aliados = [(c1, "Prefeita Aliada Exemplo A", "Prefeito", "3509502", 42000, "forte", "mesmo_partido"),
               (c1, "Vereador Aliado Exemplo B", "Vereador", "3550308", 18000, "media", "federacao"),
               (c1, "Liderança Local Exemplo C", "Liderança comunitária", "3548500", 9500, "fraca", "outro_partido"),
               (c1, "Prefeito Aliado Exemplo D", "Prefeito", "3552205", 3200, "media", "sem_partido"),
               (c2, "Vereadora Aliada Exemplo E", "Vereador", "3550308", 7600, "forte", "sem_partido"),
               (c2, "Liderança Local Exemplo F", "Liderança comunitária", "3518800", 2100, "media", "outro_partido")]
    s.append("insert into multiplica.aliado (campanha_id, nome, cargo, municipio_cod, base, forca, relacao) values\n" +
             ",\n".join(f"  ({q(c)}, {q(n)}, {q(cg)}, {q(m)}, {b}, {q(f)}, {q(r)})" for c, n, cg, m, b, f, r in aliados) + ";")
    quoc = ('{"vagas": 70, "nossa": 2, "listas": ['
            '{"nome": "Federação Norte (fictícia)", "votos": 4410000}, {"nome": "Lista Azul (fictícia)", "votos": 3360000}, '
            '{"nome": "Nossa lista (fictícia)", "votos": 2520000}, {"nome": "Lista Verde-água (fictícia)", "votos": 2310000}, '
            '{"nome": "Federação Sul (fictícia)", "votos": 2100000}, {"nome": "Lista Laranja (fictícia)", "votos": 1890000}, '
            '{"nome": "Lista Cinza (fictícia)", "votos": 1260000}, {"nome": "Lista Lilás (fictícia)", "votos": 735000}, '
            '{"nome": "Outras (soma, fictícia)", "votos": 1785000}]}')
    meta = ('{"votos": 120000, "votos_por_contato": 3, "contatos_por_lideranca": 40, "referencia": ['
            '{"cod": "3550308", "votos": 61000}, {"cod": "3509502", "votos": 14000}, {"cod": "3548500", "votos": 6000}, '
            '{"cod": "3552205", "votos": 5200}, {"cod": "3543402", "votos": 4100}, {"cod": "3549904", "votos": 2600}]}')
    s.append("insert into multiplica.cenario (campanha_id, tipo, nome, parametros, criado_por) values\n"
             f"  ({q(c1)}, 'quociente', 'Federal em SP, votos fictícios', {q(quoc)}::jsonb, {q(uid('m', 'c1', 'coordenacao'))}),\n"
             f"  ({q(c1)}, 'meta', 'Meta de 120 mil votos', {q(meta)}::jsonb, {q(uid('m', 'c1', 'coordenacao'))}),\n"
             f"  ({q(c2)}, 'aliancas', 'Aliados da campanha', '{{\"taxas\": {{\"forte\": 25, \"media\": 15, \"fraca\": 5}}}}'::jsonb, "
             f"{q(uid('m', 'c2', 'coordenacao'))});")

    # Onda A5: nome que aparece (1 pessoa em 10, sem o candidato, e 3 contas) e 2 organizações que escolheram não
    # aparecer (Partido Exemplo B e Frente Discreta Exemplo, as 2 sobre c3), cada uma com 1 Acesso total.
    # O bloco só roda com as migrações 26 e 27: o arquivo também é aplicado no estado de produção (provas 13, 16 e 17).
    org_pb, org_fd = uid("org", "partido-b"), uid("org", "frente-discreta")
    apelidos = ["Paulinha", "Zé do Bairro", "Dona Cida", "Tião", "Malu", "Nanda", "Professora Lu", "Seu Jorge"]
    contas_a5 = [(uid("u", "partido-b-admin"), "partido-b-admin@example.com"), (uid("u", "frente-discreta-admin"), "frente-discreta-admin@example.com")]
    s.append(f"""do $a5$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'multiplica' and table_name = 'pessoa' and column_name = 'nome_exibicao') then
    return;
  end if;
  update multiplica.pessoa set nome_exibicao = (array[{", ".join(q(a) for a in apelidos)}])[1 + (seq / 10) % {len(apelidos)}]
   where seq % 10 = 3 and papel <> 'candidato' and removido_em is null;
  update multiplica.conta set nome_exibicao = x.n
    from (values ('coordenacao.c1@example.com', 'Coordenação Ana'), ('lideranca1.c1@example.com', 'Paulinha da Leste'),
                 ('frente-admin@example.com', 'Helena')) as x (e, n)
   where conta.email = x.e;
  insert into multiplica.organizacao (id, tipo, nome, partido_sigla, exibicao, marca_nome, marca_logo, slug) values
    ({q(org_pb)}, 'partido', 'Partido Exemplo B', 'PEXB', 'nada', 'Marca Partido B Exemplo', 'https://example.com/logo-partido-b.png', 'partido-exemplo-b'),
    ({q(org_fd)}, 'frente', 'Frente Discreta Exemplo', null, 'nada', 'Marca Frente Discreta', 'https://example.com/logo-frente-discreta.png', 'frente-discreta-exemplo');
  insert into multiplica.organizacao_campanha (organizacao_id, campanha_id) values
    ({q(org_pb)}, {q(uid('camp', 'c3'))}), ({q(org_fd)}, {q(uid('camp', 'c3'))});
  insert into multiplica.conta (id, email, nome, senha_hash, trocar_senha)
  select x.id::uuid, x.email, x.nome, extensions.crypt(encode(extensions.gen_random_bytes(16), 'hex'), extensions.gen_salt('bf', 10)), false
    from (values {", ".join(f"({q(u)}, {q(e)}, {q('Conta de teste ' + e.split('@')[0])})" for u, e in contas_a5)}) as x (id, email, nome);
  insert into multiplica.membro (id, usuario, organizacao_id, perfil_id) values
    ({q(uid('m', 'partido-b-admin'))}, {q(contas_a5[0][0])}, {q(org_pb)},
     (select id from multiplica.perfil where organizacao_id = {q(org_pb)} and nome = 'Acesso total')),
    ({q(uid('m', 'frente-discreta-admin'))}, {q(contas_a5[1][0])}, {q(org_fd)},
     (select id from multiplica.perfil where organizacao_id = {q(org_fd)} and nome = 'Acesso total'));
end $a5$;""")

    (AQUI / "0100_exemplo.sql").write_text("\n".join(s) + "\n", encoding="utf-8")
    print(f"Pessoas: {total}; logins: {len(usuarios)}; campanhas: {len(CAMPANHAS)}")


if __name__ == "__main__":
    main()
