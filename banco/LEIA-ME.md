# Banco da Multiplica (schema `multiplica`)

Banco da aplicação real, para o Supabase Arquivologia. O desenho está em `PROJETO.md`, seções 3.1 a 3.8, mantido pelo cérebro da operação. Este documento diz como aplicar, como voltar e o que cada função recebe e devolve.

Autor: Bruno-LSO. Versão 1, de 06/12/2026.

## 1. Pastas

| Pasta | Conteúdo |
|---|---|
| `migracoes/` | 13 migrações, só de acréscimo, por data e hora (`AAAAMMDDHHMM_nome.sql`) |
| `voltas/` | A volta de cada migração, com o mesmo nome |
| `cargas/` | Dados de referência: `gerar_cargas.py` gera `0100_uf_municipio.sql` e `0200_referencia.sql`; `partido_tse.py` gera `0300_partido.sql` a partir do arquivo do TSE |
| `exemplo/` | `gerar_exemplo.py` gera `0100_exemplo.sql`: dados fictícios só para teste local. Nunca aplicar no Supabase |
| `testes/` | Provas com PGlite (Postgres em Node). `node_modules` fica fora do git |

## 2. Ordem de aplicação no Supabase

1. Aplicar as 13 migrações de `migracoes/`, na ordem do nome. A 1ª instala `ltree` no schema `extensions` (pgcrypto, unaccent e pg_trgm já estão lá).
2. Aplicar `cargas/0100_uf_municipio.sql` e `cargas/0200_referencia.sql`.
3. Gerar e aplicar `cargas/0300_partido.sql` (seção 4).
4. Criar a chave do CPF no Vault (seção 3).
5. No painel do Supabase, expor o schema na API (seção 6).

Não aplicar `exemplo/0100_exemplo.sql` no Supabase. O arquivo grava em `auth.users` e para sozinho quando encontra o papel `supabase_admin`.

Para voltar: aplicar os arquivos de `voltas/` na ordem inversa do nome. A volta da 1ª migração apaga o schema e deixa as extensões, porque pgcrypto, unaccent e pg_trgm servem a outros schemas. Tirar `ltree` à mão só se nenhum schema usar.

Migração futura que criar tabela ou função repete o padrão da 13ª: RLS ligado, `revoke` geral e `grant execute` só no que a tela chama.

## 3. Chave do CPF no Vault

As migrações não criam a chave. O CPF é gravado cifrado (`pgp_sym_encrypt`) e com um hash HMAC-SHA256 para a unicidade. As duas contas usam o segredo `multiplica_cpf` do Vault.

Rodar uma vez, no editor SQL do Supabase, antes do primeiro cadastro com CPF:

```sql
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'base64'), 'multiplica_cpf',
                           'Chave do CPF da Multiplica. Não trocar: o CPF gravado deixa de abrir.');
```

O comando gera a chave dentro do banco, sem mostrar o valor. Sem a chave, o cadastro com CPF devolve `chave_cpf_ausente`; o cadastro sem CPF segue normal. Trocar ou apagar a chave deixa os CPFs gravados ilegíveis e quebra a conferência de CPF repetido.

## 4. Partidos do TSE

Em 06/12/2026, a página oficial `https://www.tse.jus.br/partidos/partidos-registrados-no-tse` recusou o acesso automático (403). A carga não foi escrita de memória.

1. Abrir a página no navegador.
2. Copiar a tabela para um CSV em UTF-8, com `;` e o cabeçalho `sigla;nome;numero`.
3. Rodar `py -3.12 -I banco/cargas/partido_tse.py <arquivo.csv> <AAAA-MM-DD>`. O script confere sigla, nome e número de 2 dígitos sem repetição, e grava a fonte e a data no `0300_partido.sql`.

## 5. Como a tela chama o banco

1. Tudo por RPC no schema `multiplica`. No supabase-js: `supabase.schema('multiplica').rpc('convite_abrir', { p_slug })`.
2. Sempre por POST (o padrão do `rpc`). `convite_abrir`, `convite_cadastrar` e o limite de tentativas gravam, e o PostgREST abre GET em transação só de leitura.
3. Funções públicas devolvem `{"ok": true, ...}` ou `{"ok": false, "erro": "<código>", "mensagem": "<texto>"}`. O erro volta como resposta para o limite de tentativas ficar gravado.
4. Funções com login levantam erro: o PostgREST devolve HTTP 400 com `message` = código e `details` = texto em português.
5. `p_acesso` é o `acesso` de `meus_acessos()`: o id da linha em `membro`. Toda função com login confere se o acesso é do login (`auth.uid()`) e está ativo.
6. Número clicável: cada número traz `chave`. A lista que soma o número é `pessoas_listar(p_acesso, {"chave": "<chave>"})`; para `cidades`, é `mapa_dados(p_acesso, 'rede_total')`.

## 6. O que fazer no painel do Supabase

1. Settings, API, Exposed schemas: incluir `multiplica`. Sem isso, o PostgREST não enxerga as funções.
2. Authentication: o login é o do próprio projeto. Quem entra na equipe precisa criar a conta antes; `equipe_incluir` procura o login pelo e-mail.
3. Conferir que o PostgREST repassa `cf-connecting-ip` ou `x-forwarded-for` em `request.headers`. O limite por origem usa o primeiro que existir. Sem cabeçalho, todas as chamadas caem na mesma origem (`sem-origem`).
4. Rodar o Security Advisor depois de aplicar.

## 7. Funções públicas (anon e authenticated)

| Função | Entrada | Saída | Limite por origem |
|---|---|---|---|
| `convite_abrir(p_slug text)` | slug do link | `ok`, `slug`, `tipo` (pessoal, nomeado, equipe, candidatura), `rotulo` (nomeado), `quem_chamou` (primeiro nome; nome de urna quando é o candidato), `trazidas` (link pessoal: indicações diretas), `apresentacao` (seção 10), `campos` (opcionais ligados), `termos` [`tipo`, `versao`, `texto`, `obrigatorio`], `exclusao` (texto do canal de exclusão). Soma 1 visita em `link_dia` | 120 em 10 min |
| `convite_cadastrar(p_slug text, p_dados jsonb)` | `nome`, `pais` (ISO2, padrão BR), `celular`, `municipio` (código IBGE), `canal` (`link` ou `qr`), `consentimentos` {`cadastro`, `mensagens`, `organizacao`}; e, se a campanha ligou: `email`, `cpf`, `nascimento` (AAAA-MM-DD), `segmento`, `cep`, `logradouro`, `numero`, `sem_numero`, `complemento`, `bairro`, `titulo_eleitor`, `zona`, `secao`, `redes` [{`rede`, `conta`}] | `ok`, `slug` (link pessoal novo), `nome` (como ficou gravado), `nivel` (posição na rede), `situacao`. Celular repetido: `erro` = `celular_ja_na_rede` e `link` (o link de quem já está) | 20 em 10 min |
| `listas_cadastro()` | | `ok`, `paises` [`iso2`, `nome`, `ddi`, `digitos_min`, `digitos_max`], `ddds` [`ddd`, `uf`], `ufs`, `redes` [`chave`, `nome`, `prefixo`, `dica`, `exemplo`, `regra`], `segmentos` | 60 em 10 min |
| `municipios_buscar(p_texto text, p_uf text default null)` | texto (2 letras ou mais, sem acento ou com) e UF opcional | `ok`, `municipios` [`cod`, `nome`, `uf`], até 20, quem começa com o texto primeiro, depois pela população | 300 em 10 min |

Campo que a campanha não ligou em `campos_cadastro` é ignorado: não é gravado.

## 8. Funções com login (authenticated)

| Função | Quem | Devolve |
|---|---|---|
| `meus_acessos()` | todo login | [`acesso`, `tipo` (campanha ou organizacao), `campanha_id`, `organizacao_id`, `nome`, `cargo`, `perfil`, `perfil_tipo`, `destinos`] |
| `metricas()` | todo login | registro dos números: [`chave`, `rotulo`, `medida`, `cor`, `lista`, `contextos`, `descricao`, `filtro`] |
| `inicio(p_acesso)` | campanha e organização | campanha: `perfil`, `candidatura`, `meu_link`, `acoes` (até 3: `texto`, `chave`, `valor`), `numeros` [`chave`, `rotulo`, `medida`, `cor`, `lista`, `valor`], `meta` {`pessoas`, `valor`} (Acesso total), `crescimento` [`dia`, `entradas`] (30 dias), `ultimas` (5), `fontes` (Acesso total: `pessoa_id`, `nome`, `novos_14d`, `filtro`). Organização: o mesmo de `organizacao_resumo` |
| `pessoas_listar(p_acesso, p_filtro jsonb, p_pagina int)` | campanha; organização com `campanha` no filtro | `total`, `pagina`, `por_pagina` (50), `filtro`, `linhas`. Filtro: `chave`, `regiao`, `municipio`, `uf`, `papel`, `situacao`, `fonte`, `indicado_por`, `link`, `rede`, `texto`, `consentimento`, `campanha`. Organização recebe só quem tem o consentimento `organizacao`: `id`, `nome`, `celular`, `municipio`, `uf` |
| `pessoa_abrir(p_acesso, p_pessoa)` | campanha | ficha: dados da linha, `cpf_informado` (nunca o CPF), `nascimento`, `segmento`, `endereco`, `titulo`, `canal`, `entrou_pelo_link`, `meu_link`, `fonte_inicial`, `trilha`, `redes`, `consentimentos`, `contatos`, `rede` |
| `pessoa_acao(p_acesso, p_ids uuid[], p_acao, p_valor jsonb)` | campanha | `acao`, `afetadas`, `linhas` (planilha). Ações: `registrar_contato` {`tipo`, `resultado`}, `marcar_confirmado`, `marcar_pendente`, `mudar_papel` {`papel`}, `remover`, `baixar_planilha` |
| `pessoa_trocar_indicador(p_acesso, p_pessoa, p_novo)` | Acesso total com edição | `pessoa`, `indicado_por`, `afetadas`. Recalcula caminho, nível e fonte da sub-rede e grava no histórico |
| `rede_abrir(p_acesso, p_pessoa default null)` | campanha | `pessoa`, `meu_link`, `numeros` {`rede`, `diretas`, `novos_7d`, `cidades`}, `diretas` (cada uma com `rede`), `trilha`. Sem pessoa e sem nó do login: as raízes |
| `mapa_dados(p_acesso, p_indicador default 'rede_total', p_campanha default null)` | campanha; organização informa a campanha | `indicador`, `total`, `municipios` [`cod`, `nome`, `uf`, `valor`] |
| `regiao_listar(p_acesso)` | campanha | regiões com `municipios` e `pessoas` |
| `regiao_criar(p_acesso, p_nome, p_nivel, p_pai, p_cor)` | Acesso total com edição | id da região |
| `regiao_mudar(p_acesso, p_regiao, p_dados {nome, cor})` | Acesso total com edição | nada |
| `regiao_municipio_incluir(p_acesso, p_regiao, p_municipios text[], p_excecao)` | Acesso total com edição | quantos entraram |
| `regiao_municipio_tirar(p_acesso, p_regiao, p_municipios text[])` | Acesso total com edição | quantos saíram |
| `link_listar(p_acesso)` | campanha e organização | links com `visitas`, `cadastros` e `dias` (30 dias). Acesso total vê os nomeados e de equipe; liderança vê os próprios |
| `link_criar(p_acesso, p_slug, p_tipo, p_rotulo, p_dono, p_perfil, p_validade)` | Acesso total (nomeado e equipe); liderança (nomeado em nome próprio) | `slug`, `tipo`, `rotulo` |
| `link_desativar(p_acesso, p_slug)` | dono do link ou Acesso total | nada |
| `slug_livre(p_slug)` | todo login | `livre`, `slug`, `motivo`, `mensagem`, `sugestao` |
| `equipe_listar(p_acesso)` | Acesso total | acessos da campanha ou organização |
| `equipe_incluir(p_acesso, p_email, p_perfil, p_pessoa, p_regiao)` | Acesso total | id do acesso. O login precisa existir |
| `equipe_mudar(p_acesso, p_membro, p_dados {perfil, regiao, pessoa, ativo})` | Acesso total | nada. Ninguém muda o próprio acesso |
| `perfil_listar(p_acesso)`, `perfil_criar(p_acesso, p_dados)`, `perfil_mudar(p_acesso, p_perfil, p_dados)` | Acesso total | perfis; os fixos não mudam |
| `gasto_listar(p_acesso)` | perfil com financeiro | gastos com `pago` e `pagamentos` |
| `gasto_incluir(p_acesso, p_dados {pessoa, tipo_gasto, valor_combinado, contrato_arquivo, lancado_spce})` | financeiro | id do gasto |
| `pagamento_incluir(p_acesso, p_gasto, p_dados {data, valor, forma, comprovante_arquivo})` | financeiro | id. A soma nunca passa do combinado |
| `gasto_aprovar(p_acesso, p_gasto)` | financeiro; quem registrou não aprova | nada |
| `organizacao_resumo(p_acesso)` | organização | `organizacao` (apresentação), `candidaturas` [`campanha_id`, `desde`, `apresentacao`, `numeros`] |
| `organizacao_campanha_incluir(p_acesso, p_slug_organizacao)` | Acesso total da campanha | apresentação. A campanha entra na organização pelo convite de candidatura |
| `organizacao_ajustar(p_acesso, p_dados {exibicao, marca_nome, marca_logo, responsavel_nome})` | Acesso total da organização | apresentação. Partido exibe sempre a marca |
| `planilha(p_acesso, p_qual, p_filtro)` | campanha: `pessoas`, `numeros`, `links`, `gastos`; organização: `numeros` e `pessoas` (só quem autorizou) | `qual`, `linhas`. Grava no histórico |
| `historico_listar(p_acesso, p_filtro {acao, alvo_tipo, desde, ate}, p_pagina)` | Acesso total | `total`, `pagina`, `por_pagina`, `linhas` |

## 9. Números (registro em `metrica`)

| Chave | Rótulo | Medida | Contextos |
|---|---|---|---|
| `rede_total` | Pessoas na rede | pessoas | Acesso total, liderança, organização |
| `diretas` | Convidadas por você | pessoas | liderança |
| `confirmados` | Celular confirmado | pessoas | Acesso total, liderança, organização |
| `pendentes` | Celular a confirmar | pessoas | Acesso total |
| `novos_7d` | Entraram em 7 dias | pessoas | Acesso total, liderança, organização |
| `novos_14d` | Entraram em 14 dias | pessoas | Acesso total, organização |
| `liderancas` | Lideranças | pessoas | Acesso total, organização |
| `liderancas_ativas` | Lideranças ativas | pessoas | Acesso total, organização |
| `cidades` | Cidades com pessoas | municípios | Acesso total, liderança, organização |
| `sem_contato` | Falta chamar | pessoas | Acesso total, liderança |

Todo número sai de `pessoas_filtradas`, a conta única. `inicio`, `organizacao_resumo`, `mapa_dados`, `planilha`, `rede_abrir` e `pessoas_listar` passam por ela. Liderança: 3 indicações diretas ou mais, ou papel `lideranca`, sem o candidato. Liderança ativa: liderança com 1 entrada ou mais na sub-rede em 14 dias.

## 10. Partido e Frente

`apresentacao(slug, organizacao, campanha)` é a única função que decide o que aparece. Ela devolve `contexto` (`frente`, `partido` ou `campanha`), `organizacao` e `candidatura`.

1. Contexto de Frente: sem sigla, sem nome de partido e sem número de urna (o número começa pelo número do partido). A organização aparece pela `exibicao`: a marca, o nome do responsável ou nada.
2. O contexto vem do link: link com `organizacao_id` de Frente. O link pessoal de quem entra por um link da Frente herda a Frente.
3. Partido só reúne candidatura do próprio partido. A campanha fica sob 1 Partido ativo no máximo. A Frente aceita qualquer partido.

## 11. Testes locais

```
cd banco/testes
npm install
node rodar.mjs
```

| Prova | Arquivo | Casos |
|---|---|---|
| Ida, volta e nova ida das migrações | `t1_ida_volta.mjs` | 6 |
| Formato (nome, celular, e-mail, CPF, CEP, 9 redes, slug) | `t2_formato.mjs` | 116 |
| Unicidade por campanha e funções públicas | `t3_unicidade_publicas.mjs` | 33 |
| Permissão | `t4_permissao.mjs` | 77 |
| Frente sem partido | `t5_frente.mjs` | 41 |
| Números iguais à lista e ao SQL direto | `t6_numeros.mjs` | 88 |
| Rede em 6 níveis e troca de indicador | `t7_rede.mjs` | 26 |
| Medição e planos | `t8_medicao.mjs` | tempos |

O PGlite simula o mínimo do Supabase: schema `extensions`, papéis `anon`, `authenticated` e `service_role`, `auth.users`, `auth.uid()` pelo `request.jwt.claim.sub`, e `vault.decrypted_secrets` com uma chave de teste.

## 12. Histórico de versões

| Versão | Data | Autor | Mudança |
|---|---|---|---|
| 1 | 06/12/2026 | Bruno-LSO | Criação: 13 migrações, cargas, exemplo, 8 provas |
