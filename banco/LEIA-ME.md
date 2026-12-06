# Banco da Multiplica (schema `multiplica`)

Banco da aplicação real, para o Supabase Arquivologia. O desenho está em `PROJETO.md`, seções 3.1 a 3.8 e 8.2 a 8.6, mantido pelo cérebro da operação. Este documento diz como aplicar, como voltar e o que cada função recebe e devolve.

Autor: Bruno-LSO. Versão 3, de 06/12/2026.

## 1. Pastas

| Pasta | Conteúdo |
|---|---|
| `migracoes/` | 19 migrações, só de acréscimo, por data e hora (`AAAAMMDDHHMM_nome.sql`). As 13 primeiras estão em produção desde 06/12/2026 |
| `voltas/` | A volta de cada migração, com o mesmo nome |
| `cargas/` | Dados de referência: `gerar_cargas.py` gera `0100_uf_municipio.sql` e `0200_referencia.sql`; `partido_tse.py` gera `0300_partido.sql` a partir do arquivo de candidaturas do TSE; `gerar_palavras.py` gera `0400_palavra_senha.sql` a partir de `palavras_senha.txt` e `bloqueio_palavras.txt` |
| `exemplo/` | `gerar_exemplo.py` gera `0100_exemplo.sql`: dados e contas fictícios só para teste local. Nunca aplicar no Supabase |
| `testes/` | Provas com PGlite (Postgres em Node). `node_modules` fica fora do git |

## 2. Ordem de aplicação no Supabase

Banco novo, do zero:

1. Aplicar as 19 migrações de `migracoes/`, na ordem do nome. A 1ª instala `ltree` no schema `extensions` (pgcrypto, unaccent e pg_trgm já estão lá).
2. Aplicar as 4 cargas de `cargas/`, na ordem do nome (seções 4 e 8.4).
3. Criar a chave do CPF no Vault (seção 3).
4. No painel do Supabase, expor o schema na API (seção 6).
5. Criar o primeiro administrador da plataforma (seção 8.5).

Banco de produção, com as 13 primeiras já aplicadas:

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202612061600_contas.sql` | `conta`, `sessao`, `plataforma_admin`, `palavra_senha`; `membro.usuario` passa a apontar para `conta`; perfis de organização da seção 8.6. Para com `membro_nao_vazio` se `membro` tiver linha |
| 2 | `202612061601_login.sql` | `conta_atual()`, regra da senha, senha inicial, `entrar`, `sair`, `senha_trocar`, `conta_minha` |
| 3 | `202612061602_organizacao_ve_tudo.sql` | troca `auth.uid()` por `conta_atual()`; a organização abre e edita as candidaturas dela |
| 4 | `202612061603_plataforma.sql` | funções `plataforma_*` |
| 5 | `202612061604_permissoes_contas.sql` | RLS e `revoke` nas tabelas novas; `grant` das funções com login para `anon` e `authenticated` |
| 6 | `202612061605_escopo_sem_pessoa.sql` | corrige `no_escopo` para acesso sem pessoa ligada (seção 12) |
| 7 | `cargas/0400_palavra_senha.sql` | 1.611 palavras da senha inicial |
| 8 | `select multiplica.plataforma_iniciar('<nome>', '<e-mail>');` | primeiro administrador; devolve a senha inicial 1 vez |

Não aplicar `exemplo/0100_exemplo.sql` no Supabase. O arquivo para sozinho quando encontra o papel `supabase_admin`.

Para voltar: aplicar os arquivos de `voltas/` na ordem inversa do nome. Para voltar só as 6 novas: `202612061605` até `202612061600`, nessa ordem. A volta da `202612061600` para com `membro_nao_vazio` se `membro` tiver linha e com `perfil_de_organizacao` se houver perfil personalizado de organização: as duas coisas dependem do login próprio. A volta apaga `conta`, `sessao`, `plataforma_admin` e `palavra_senha` com o conteúdo. A volta da 1ª migração apaga o schema e deixa as extensões, porque pgcrypto, unaccent e pg_trgm servem a outros schemas. Tirar `ltree` à mão só se nenhum schema usar.

Migração futura que criar tabela ou função repete o padrão da 13ª e da 18ª: RLS ligado, `revoke` geral (inclusive de `public`: função criada nasce executável por `public`) e `grant execute` só no que a tela chama.

## 3. Chave do CPF no Vault

As migrações não criam a chave. O CPF é gravado cifrado (`pgp_sym_encrypt`) e com um hash HMAC-SHA256 para a unicidade. As duas contas usam o segredo `multiplica_cpf` do Vault.

Rodar uma vez, no editor SQL do Supabase, antes do primeiro cadastro com CPF:

```sql
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'base64'), 'multiplica_cpf',
                           'Chave do CPF da Multiplica. Não trocar: o CPF gravado deixa de abrir.');
```

O comando gera a chave dentro do banco, sem mostrar o valor. Sem a chave, o cadastro com CPF devolve `chave_cpf_ausente`; o cadastro sem CPF segue normal. Trocar ou apagar a chave deixa os CPFs gravados ilegíveis e quebra a conferência de CPF repetido.

## 4. Partidos do TSE

Fonte oficial: o arquivo de candidaturas dos dados abertos do TSE.

| Item | Valor |
|---|---|
| Link | `https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2026.zip` |
| Ano usado | 2026 |
| Data do download | 06/12/2026 (arquivo gerado pelo TSE em 06/12/2026, às 08h30) |
| Conteúdo | 29 CSVs (Brasil, `BR` e 27 UFs), separador ponto e vírgula, latin-1 |
| Colunas lidas | `NR_PARTIDO`, `SG_PARTIDO`, `NM_PARTIDO` |
| Partidos | 30. Nenhuma sigla repetida, nenhum número repetido |
| Conferência | o CSV do Brasil e a soma dos CSVs por UF dão os mesmos 30 partidos |

Limite da fonte: o arquivo traz os partidos com candidatura em 2026, não o cadastro de partidos registrados no TSE. Partido registrado sem candidatura em 2026 não entra. A página do cadastro (`tse.jus.br/partidos/partidos-registrados-no-tse`) recusou o acesso automático (403) em 06/12/2026.

Os nomes ficam como estão no arquivo do TSE, em maiúsculas. O nome do PSTU vem com 2 espaços seguidos e ficou assim.

O zip traz dado pessoal de candidato e não vai para o git. Para gerar de novo:

```
py -3.12 -I banco/cargas/partido_tse.py <pasta fora do repositório>/consulta_cand_2026.zip <data do download AAAA-MM-DD>
```

O script lê só as 3 colunas do partido, confere os 2 caminhos e para se houver sigla ou número repetido.

## 5. Como a tela chama o banco

1. Tudo por RPC no schema `multiplica`. No supabase-js: `supabase.schema('multiplica').rpc('convite_abrir', { p_slug })`.
2. Sempre por POST (o padrão do `rpc`). `convite_abrir`, `convite_cadastrar` e o limite de tentativas gravam, e o PostgREST abre GET em transação só de leitura.
3. Funções públicas devolvem `{"ok": true, ...}` ou `{"ok": false, "erro": "<código>", "mensagem": "<texto>"}`. O erro volta como resposta para o limite de tentativas ficar gravado.
4. Funções com login levantam erro: o PostgREST devolve HTTP 400 com `message` = código e `details` = texto em português.
5. `p_acesso` é o `acesso` de `meus_acessos()`: o id da linha em `membro` ou, para a organização que abre uma candidatura dela, o id da campanha. Toda função com login confere se o acesso é da conta da sessão e está ativo.
6. Login próprio, sem o Supabase Auth. A tela chama `entrar(p_email, p_senha)`, guarda o `token` só na memória da aba e manda em toda chamada o cabeçalho `x-multiplica-sessao: <token>`. No supabase-js: `createClient(url, chave_anon, { global: { headers: { 'x-multiplica-sessao': token } } })`. A chave usada é a `anon`; quem decide é a sessão.
7. Sem cabeçalho, com token desconhecido, com sessão vencida ou encerrada, ou com a conta inativa, toda função com login levanta `sessao_invalida`: a tela volta para a entrada. Com `trocar_senha`, a tela abre a troca da senha inicial.
8. Número clicável: cada número traz `chave`. A lista que soma o número é `pessoas_listar(p_acesso, {"chave": "<chave>"})`; para `cidades`, é `mapa_dados(p_acesso, 'rede_total')`.

## 6. O que fazer no painel do Supabase

1. Settings, API, Exposed schemas: incluir `multiplica`. Sem isso, o PostgREST não enxerga as funções.
2. Authentication: o Multiplica não usa. A conta fica em `multiplica.conta`. `equipe_incluir` cria a conta pelo e-mail, se não existir, e devolve a senha inicial 1 vez.
3. Conferir que o PostgREST repassa o cabeçalho `x-multiplica-sessao` em `request.headers` (o Supabase repassa todo cabeçalho da chamada).
4. Conferir que o PostgREST repassa `cf-connecting-ip` ou `x-forwarded-for` em `request.headers`. O limite por origem usa o primeiro que existir. Sem cabeçalho, todas as chamadas caem na mesma origem (`sem-origem`).
5. Rodar o Security Advisor depois de aplicar.

## 7. Funções públicas (anon e authenticated)

| Função | Entrada | Saída | Limite por origem |
|---|---|---|---|
| `entrar(p_email text, p_senha text)` | e-mail (maiúsculas e espaços não importam) e senha | `ok`, `token` (64 caracteres hexadecimais, 1 vez), `expira_em`, `trocar_senha`, `nome`, `plataforma`. Recusa: `entrada_recusada`, a mesma resposta para e-mail inexistente, senha errada, conta inativa e conta bloqueada (seção 8.2) | 30 em 10 min |
| `sair()` | o cabeçalho da sessão | `ok`. Encerra a sessão do cabeçalho. Sem sessão, responde `ok` igual | sem limite |
| `convite_abrir(p_slug text)` | slug do link | `ok`, `slug`, `tipo` (pessoal, nomeado, equipe, candidatura), `rotulo` (nomeado), `quem_chamou` (primeiro nome; nome de urna quando é o candidato), `trazidas` (link pessoal: indicações diretas), `apresentacao` (seção 10), `campos` (opcionais ligados), `termos` [`tipo`, `versao`, `texto`, `obrigatorio`] (sem o termo `organizacao`), `quem_ve` (quem vê o cadastro: a candidatura e, se houver, a organização; na Frente, sem partido), `exclusao` ("Para parar as mensagens ou apagar o seu cadastro, use o seu link e escolha Meus dados."). Soma 1 visita em `link_dia` | 120 em 10 min |
| `convite_cadastrar(p_slug text, p_dados jsonb)` | `nome`, `pais` (ISO2, padrão BR), `celular`, `municipio` (código IBGE), `canal` (`link` ou `qr`), `consentimentos` {`cadastro`, `mensagens`} (`organizacao` é ignorado); e, se a campanha ligou: `email`, `cpf`, `nascimento` (AAAA-MM-DD), `segmento`, `cep`, `logradouro`, `numero`, `sem_numero`, `complemento`, `bairro`, `titulo_eleitor`, `zona`, `secao`, `redes` [{`rede`, `conta`}] | `ok`, `slug` (link pessoal novo), `nome` (como ficou gravado), `nivel` (posição na rede), `situacao`. Celular repetido: `erro` = `celular_ja_na_rede`; `link` só quando o primeiro nome também bate (seção 7.1) | 20 em 10 min |
| `listas_cadastro()` | | `ok`, `paises` [`iso2`, `nome`, `ddi`], `ddds` [`ddd`, `uf`], `ufs`, `redes` [`chave`, `nome`, `prefixo`, `dica`, `exemplo`, `regra`], `segmentos` | 60 em 10 min |
| `municipios_buscar(p_texto text, p_uf text default null)` | texto (2 letras ou mais, sem acento ou com) e UF opcional | `ok`, `municipios` [`cod`, `nome`, `uf`], até 20, quem começa com o texto primeiro, depois pela população | 300 em 10 min |
| `titular_pedir(p_slug text, p_pais text, p_celular text, p_tipo text)` | o link pessoal da própria pessoa, o país e o celular dela, e o tipo: `excluir` ou `parar_mensagens` | `ok`, `tipo`, `mensagem`. A mesma resposta para pedido aceito e para dados que não batem (seção 7.3). `revogar_organizacao` devolve `tipo_indisponivel` | 10 em 10 min |

Campo que a campanha não ligou em `campos_cadastro` é ignorado: não é gravado.

As 7 públicas têm `grant` para `anon` e `authenticated`.

### 7.1 Celular já cadastrado

`convite_cadastrar` só devolve o link de quem já está na rede quando o celular e o primeiro nome batem com o cadastro. O primeiro nome é comparado sem acento, em minúsculas e sem espaço sobrando.

| Situação | Resposta |
|---|---|
| Celular e primeiro nome batem, pessoa ativa, link ativo | `ok: false`, `erro: celular_ja_na_rede`, `mensagem`, `link` (slug de quem já está) |
| Só o celular bate; nome vazio; pessoa removida | `ok: false`, `erro: celular_ja_na_rede`, `mensagem`: "Este celular já está na rede. Confira o nome ou fale com quem te chamou." Sem slug, sem nome, sem outro dado |

Motivo: ninguém descobre o nome nem o link de outra pessoa pelo número.

### 7.2 Celular de outro país

Regra do padrão E.164 da UIT, igual para todo país diferente do Brasil:

1. Só dígitos. Espaço, parêntese, ponto, hífen, barra e + são tirados; letra é recusada (`celular_so_digitos`).
2. Número nacional com 4 dígitos ou mais.
3. DDI mais número com até 15 dígitos.
4. Número com + ou 00 na frente vem com o DDI, que tem de ser o do país escolhido (`celular_ddi_diferente`). Sem + nem 00, o número é o nacional.

Grava `+` DDI número. O Brasil segue a regra própria: DDD da tabela `ddd`, 9 e mais 8 dígitos.

As colunas `digitos_min` e `digitos_max` saíram da tabela `pais`, da carga e de `listas_cadastro`: a regra do Brasil não as usava, e as faixas por país vinham de conhecimento geral, sem fonte. A lista de 33 países e DDIs segue igual.

### 7.3 Pedido do titular (LGPD, art. 18; Resolução TSE 23.610, arts. 10 e 33)

1. O slug tem de ser o link pessoal da própria pessoa e o celular tem de ser o dela. O celular passa pela mesma regra do cadastro.
2. `parar_mensagens` revoga na hora o consentimento `mensagens` (grava `revogado_em`) e fica em `pedido_titular` já atendido, com `atendido_por` nulo (atendimento automático). Desde a versão 3, a organização vê o cadastro sempre (`PROJETO.md`, seção 8.6): `revogar_organizacao` devolve `tipo_indisponivel`, com o texto "A organização da candidatura vê o cadastro, como diz o convite. Para sair, peça a exclusão do cadastro." Os consentimentos `organizacao` gravados antes ficam como estão e deixam de valer como trava.
3. `excluir` abre o pedido, com `prazo_em` = `pedido_em` mais 48 horas. Um 2º `excluir` com o 1º aberto não abre outro.
4. A resposta depende só do tipo. Slug errado, link que não é pessoal, link de outra pessoa, celular errado ou em formato inválido: a resposta é a mesma do pedido aceito. A tentativa sem par fica no histórico (`titular_pedir_sem_par`), sem o celular.
5. Tipo fora da lista devolve `tipo_invalido`; `revogar_organizacao` devolve `tipo_indisponivel`. Esses erros não dependem dos dados da pessoa.
6. `pedido_titular` só aceita inclusão e o registro do atendimento (`atendido_em`, `atendido_por`). Outra alteração, exclusão e truncate devolvem `pedido_so_inclusao`.

## 8. Funções com login (sessão no cabeçalho; anon e authenticated)

| Função | Quem | Devolve |
|---|---|---|
| `conta_minha()` | toda sessão, mesmo com troca pendente | `id`, `nome`, `email`, `trocar_senha`, `plataforma` |
| `senha_trocar(p_atual, p_nova)` | toda sessão, mesmo com troca pendente | `ok`, `sessoes_encerradas`. Encerra as outras sessões da conta |
| `meus_acessos()` | todo login | [`acesso`, `tipo` (campanha ou organizacao), `campanha_id`, `organizacao_id`, `via_organizacao`, `organizacao`, `nome`, `cargo`, `perfil`, `perfil_tipo`, `destinos`]. Para Acesso total e perfil personalizado de organização, 1 linha a mais por candidatura ativa da organização, com `acesso` = id da campanha e `via_organizacao` = id da organização |
| `metricas()` | todo login (antes, sem login) | registro dos números: [`chave`, `rotulo`, `medida`, `cor`, `lista`, `contextos`, `descricao`, `filtro`] |
| `inicio(p_acesso)` | campanha e organização | campanha: `perfil`, `candidatura`, `meu_link`, `acoes` (até 3: `texto`, `chave`, `valor`), `numeros` [`chave`, `rotulo`, `medida`, `cor`, `lista`, `valor`], `meta` {`pessoas`, `valor`} (Acesso total), `crescimento` [`dia`, `entradas`] (30 dias), `ultimas` (5), `fontes` (Acesso total: `pessoa_id`, `nome`, `novos_14d`, `filtro`). Organização: o mesmo de `organizacao_resumo` |
| `pessoas_listar(p_acesso, p_filtro jsonb, p_pagina int)` | campanha; organização com `campanha` no filtro | `total`, `pagina`, `por_pagina` (50), `filtro`, `linhas`. Filtro: `chave`, `regiao`, `municipio`, `uf`, `papel`, `situacao`, `fonte`, `indicado_por`, `link`, `rede`, `texto`, `consentimento`, `campanha`. Organização com perfil que vê dado pessoal recebe todas as pessoas, sem depender de consentimento, na mesma linha da campanha; "Organização (só números)" recebe `sem_permissao` |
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
| `equipe_listar(p_acesso)` | Acesso total | acessos da campanha ou organização, com nome e e-mail da conta |
| `equipe_incluir(p_acesso, p_nome, p_email, p_perfil, p_regiao, p_pessoa)` | Acesso total com edição | `acesso`, `conta`, `conta_nova`, `senha_inicial` (só para conta nova, 1 vez). Cria a conta se o e-mail não existir. Mudou a assinatura: antes era `(p_acesso, p_email, p_perfil, p_pessoa, p_regiao)` |
| `equipe_senha_nova(p_acesso, p_membro)` | Acesso total com edição | `conta`, `senha_inicial`. Encerra as sessões da conta. Recusa a própria conta (`nao_pode_a_si`) e conta com acesso em outro lugar ou da plataforma (`conta_em_outro_lugar`) |
| `organizacao_candidatura_criar(p_acesso, p_dados, p_admin_nome, p_admin_email)` | Acesso total da organização | `campanha_id`, `slug`, `acesso`, `conta`, `conta_nova`, `senha_inicial`. Dados: `nome`, `nome_urna`, `cargo`, `numero`, `partido_sigla` (Frente), `eleicao_ano`, `ufs`, `municipio`, `slug`, `meta_pessoas`, `campos_cadastro`. No Partido, a candidatura é do partido dele. A resposta não traz partido nem número |
| `equipe_mudar(p_acesso, p_membro, p_dados {perfil, regiao, pessoa, ativo})` | Acesso total | nada. Ninguém muda o próprio acesso |
| `perfil_listar(p_acesso)`, `perfil_criar(p_acesso, p_dados)`, `perfil_mudar(p_acesso, p_perfil, p_dados)` | Acesso total | perfis; os fixos não mudam |
| `gasto_listar(p_acesso)` | perfil com financeiro | gastos com `pago` e `pagamentos` |
| `gasto_incluir(p_acesso, p_dados {pessoa, tipo_gasto, valor_combinado, contrato_arquivo, lancado_spce})` | financeiro | id do gasto |
| `pagamento_incluir(p_acesso, p_gasto, p_dados {data, valor, forma, comprovante_arquivo})` | financeiro | id. A soma nunca passa do combinado |
| `gasto_aprovar(p_acesso, p_gasto)` | financeiro; quem registrou não aprova | nada |
| `organizacao_resumo(p_acesso)` | organização | `organizacao` (apresentação), `candidaturas` [`campanha_id`, `desde`, `apresentacao`, `numeros`] |
| `organizacao_campanha_incluir(p_acesso, p_slug_organizacao)` | Acesso total da campanha | apresentação. A campanha entra na organização pelo convite de candidatura |
| `organizacao_ajustar(p_acesso, p_dados {exibicao, marca_nome, marca_logo, responsavel_nome})` | Acesso total da organização | apresentação. Partido exibe sempre a marca |
| `planilha(p_acesso, p_qual, p_filtro)` | campanha: `pessoas`, `numeros`, `links`, `gastos`; organização: `numeros` e `pessoas` (todas, com perfil que vê dado pessoal; "só números" baixa só `numeros`) | `qual`, `linhas`. Grava no histórico |
| `historico_listar(p_acesso, p_filtro {acao, alvo_tipo, desde, ate}, p_pagina)` | Acesso total | `total`, `pagina`, `por_pagina`, `linhas` |
| `titular_listar(p_acesso)` | Acesso total da campanha | `total`, `linhas` [`pedido`, `tipo`, `pessoa_id`, `nome` (com `ver_dados`), `pedido_em`, `prazo_em`, `vencido`]: os pedidos sem atendimento, do prazo mais curto ao mais longo. Grava no histórico |
| `titular_atender(p_acesso, p_pedido)` | Acesso total da campanha com edição | `pedido`, `tipo`, `atendido_em`. `excluir` anonimiza a pessoa (seção 8.1). Grava no histórico |

Mudança de saída em `inicio`: para Acesso total, a 1ª ação de `acoes` é o pedido do titular com o prazo mais curto: `texto` ("Atenda o pedido de exclusão de um titular. Prazo até DD/MM às HH:MM."), `chave` = `pedidos_abertos`, `valor`, `pedido` e `prazo_em`. Os números de `inicio` e da planilha `numeros` só trazem `pedidos_abertos` para o perfil Acesso total.

### 8.1 Anonimização (atender `excluir`)

| Campo | Depois |
|---|---|
| `nome` | "Pessoa removida" |
| `celular_e164`, `email`, `cpf_cifrado`, `cpf_hash`, `nascimento` | nulos |
| Endereço (`cep`, `logradouro`, `numero`, `complemento`, `bairro`) | nulos; `sem_numero` falso |
| `titulo_eleitor`, `zona`, `secao` | nulos |
| Redes (`pessoa_rede`) | apagadas |
| Links da pessoa (pessoal e nomeados) | desativados; o slug, que sai do nome, troca por `removida-` e 16 caracteres hexadecimais. As chaves estrangeiras do slug mudam em cascata |
| Consentimentos vigentes | revogados |
| `removido_em` | gravado (mantém a data se a pessoa já tinha sido removida) |

O nó fica na rede: `caminho`, `nivel`, `indicado_por` e `fonte_inicial` não mudam, para não quebrar o caminho de quem veio abaixo. A pessoa removida sai de toda lista, planilha, ficha e dos números de pessoas ativas. A sub-rede continua contada. Na trilha da ficha de quem veio abaixo, o nó aparece como "Pessoa removida". Município e UF ficam, porque são obrigatórios e não identificam a pessoa sozinhos.

O celular só fica nulo na pessoa anonimizada: a restrição `pessoa_celular_ou_anonimizada` recusa celular nulo em pessoa ativa.

### 8.2 Login próprio

| Item | Regra |
|---|---|
| Conta | `multiplica.conta`: e-mail único em minúsculas, nome, `senha_hash` (bcrypt, `crypt` com `gen_salt('bf', 10)`), `trocar_senha`, `ativo`, `falhas`, `bloqueada_ate` |
| Sessão | `multiplica.sessao`: só o SHA-256 do token (`token_hash`). O token sai 1 vez, em `entrar`, e nunca é gravado |
| Validade | 12 horas sem uso ou 7 dias depois de criada, o que vier antes. `usada_em` renova no máximo 1 vez por minuto |
| Bloqueio | 5 senhas erradas seguidas bloqueiam a conta por 15 minutos. Entrada certa zera a contagem |
| Regra da senha | 10 a 72 caracteres (e até 72 bytes, o limite do bcrypt), 1 letra e 1 número no mínimo, diferente do e-mail |
| Senha inicial | sai 1 vez na resposta de quem cria a conta; a conta nasce com `trocar_senha`. Até trocar, só `conta_minha`, `senha_trocar` e `sair` respondem; as outras levantam `trocar_senha` |
| Tempo parecido | `entrar` calcula o bcrypt também quando o e-mail não existe, com um hash fixo |
| Histórico | `auditoria` com `conta_id`: `entrar`, `entrar_falha` (motivo `sem_conta`, `conta_inativa`, `bloqueada` ou `senha`), `conta_bloqueio`, `senha_troca`, `senha_nova`, `sair`. Nunca a senha nem o token |
| Internas | `conta_atual()`, `sessao_cabecalho()`, `senha_validar`, `senha_inicial`, `senha_nova_gravar`, `conta_garantir`, `auditar_conta`: sem `grant` |

As 4 tabelas novas têm RLS ligado, nenhuma política e nenhum `grant`. `select` direto de `anon` ou `authenticated` dá erro de permissão.

### 8.3 Organização vê tudo (`PROJETO.md`, seção 8.6)

1. Acesso total da organização tem `ver_dados_pessoais`, `editar` e `financeiro`. Ele abre cada candidatura ativa da organização passando o id da campanha como `p_acesso` e age como Acesso total dela: lê, edita, inclui equipe, cria perfil da candidatura.
2. Perfil personalizado da organização abre as candidaturas do mesmo jeito e segue `ver_dados_pessoais`, `editar` e `financeiro`.
3. "Organização (só números)" (o perfil fixo antes chamado "Organização") vê só os números, pelo acesso da organização.
4. Dado pessoal sai sem depender de consentimento. A candidatura desvinculada, encerrada ou de organização inativa deixa de abrir.
5. Na Frente, nenhuma saída traz partido nem número de urna, inclusive quando a Frente abre a candidatura (prova 5).
6. A edição feita pela organização fica no histórico da candidatura em nome do acesso da organização.

### 8.4 Senha inicial

Formato: 4 palavras e 2 dígitos, com hífen (`palavra-palavra-palavra-palavra-NN`). As palavras saem de `palavra_senha` (carga `0400`, 1.611 palavras, de 4 a 7 letras de a a z, sem acento, fora da lista de bloqueio). O sorteio usa `gen_random_bytes` com rejeição, sem viés. Entropia: 4 × log2(1.611) + log2(100) = 49,26 bits. Com menos de 1.024 palavras, `senha_inicial` levanta `palavras_ausentes`.

### 8.5 Plataforma (D16)

Administrador da plataforma: conta em `plataforma_admin`. Vê os números e o histórico de tudo. Dado pessoal, só onde também é membro.

| Função | Devolve |
|---|---|
| `plataforma_iniciar(p_nome, p_email)` | `conta`, `senha_inicial`. Sem `grant`: só o dono do banco, no editor SQL. A 2ª chamada levanta `plataforma_ja_iniciada` |
| `plataforma_resumo()` | `organizacoes` [`organizacao_id`, `tipo`, `nome`, `slug`, `ativo`, `candidaturas` [`campanha_id`, `nome_urna`, `cargo`, `slug`, `situacao`, `numeros`, `desde`]], `avulsas` (candidaturas sem organização). Os mesmos números de `organizacao_resumo` |
| `plataforma_organizacao_criar(p_dados, p_admin_nome, p_admin_email)` | `organizacao_id`, `slug`, `acesso`, `conta`, `conta_nova`, `senha_inicial`. Só a plataforma cria organização |
| `plataforma_organizacao_mudar(p_organizacao, p_dados)` | `organizacao_id`, `nome`, `ativo` |
| `plataforma_candidatura_mudar(p_campanha, p_dados)` | `campanha_id`, `nome_urna`, `situacao` |
| `plataforma_acessos(p_alvo default null)` | sem alvo: os administradores; com organização ou campanha: os acessos de lá |
| `plataforma_acesso_incluir(p_alvo, p_nome, p_email, p_perfil)` | `acesso`, `conta`, `conta_nova`, `senha_inicial` |
| `plataforma_acesso_tirar(p_membro)` | `acesso`, `ativo` |
| `plataforma_senha_nova(p_conta)` | `conta`, `senha_inicial`. Encerra as sessões da conta |
| `plataforma_admin_incluir(p_nome, p_email)` | `conta`, `conta_nova`, `senha_inicial` |
| `plataforma_admin_tirar(p_conta)` | `conta`, `administradores`. O último não sai (`ultimo_administrador`) |
| `plataforma_historico(p_filtro, p_pagina)` | `total`, `pagina`, `por_pagina` (50), `linhas` [`quando`, `quem` (e-mail da conta), `campanha_id`, `organizacao_id`, `acao`, `alvo_tipo`, `alvo_id`, `detalhe`]. Filtro: `acao`, `alvo_tipo`, `campanha`, `organizacao`, `conta`, `desde`, `ate` |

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
| `pedidos_abertos` | Pedidos do titular a atender | pedidos | Acesso total |

`pedidos_abertos` tem `lista` = `pedidos`: o filtro `{"chave": "pedidos_abertos"}` abre `titular_listar`. A conta é a dos pedidos sem atendimento da campanha, a mesma da lista. `pessoas_listar` e `mapa_dados` recusam essa chave com `chave_de_outra_lista`.

Os outros números saem de `pessoas_filtradas`, a conta única. `inicio`, `organizacao_resumo`, `mapa_dados`, `planilha`, `rede_abrir` e `pessoas_listar` passam por ela. Liderança: 3 indicações diretas ou mais, ou papel `lideranca`, sem o candidato. Liderança ativa: liderança com 1 entrada ou mais na sub-rede em 14 dias.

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
| Frente sem partido (inclui as saídas do pedido do titular e da organização que abre a candidatura) | `t5_frente.mjs` | 95 |
| Números iguais à lista e ao SQL direto (inclui `pedidos_abertos`) | `t6_numeros.mjs` | 92 |
| Rede em 6 níveis e troca de indicador | `t7_rede.mjs` | 26 |
| Medição e planos; `entrar` e `conta_atual()` com 50.000 sessões | `t8_medicao.mjs` | tempos e 3 casos |
| Celular já cadastrado e pedido do titular | `t9_titular.mjs` | 56 |
| Países (E.164) e partidos do TSE | `t10_referencia.mjs` | 20 |
| Login, sessão, bloqueio, regra da senha, senha inicial (1.000 sorteios) | `t11_login.mjs` | 68 |
| Permissão com o login próprio, organização, plataforma | `t12_contas_permissao.mjs` | 87 |
| Ida e volta das 6 novas a partir do estado de produção | `t13_producao.mjs` | 18 |

O PGlite simula o mínimo do Supabase: schema `extensions`, papéis `anon`, `authenticated` e `service_role`, `auth.users` e `auth.uid()` (as 13 primeiras migrações citam `auth.users`, como em produção), cabeçalhos em `request.headers` e `vault.decrypted_secrets` com uma chave de teste. A sessão de teste é gravada direto em `multiplica.sessao`, só pelo hash, e o token vai no cabeçalho `x-multiplica-sessao`.

Medição local (PGlite, 06/12/2026): `conta_atual()` custa 0,153 ms por chamada com 50.004 sessões, pelo índice `sessao_pkey`; `entrar` com a senha certa custa 101,5 ms (mediana de 7), quase todo no bcrypt.

## 12. Códigos de erro novos na versão 3

| Código | Onde | Quando |
|---|---|---|
| `entrada_recusada` | `entrar` | e-mail inexistente, senha errada, conta inativa ou bloqueada: a mesma resposta |
| `muitas_tentativas` | `entrar` | mais de 30 entradas da mesma origem em 10 minutos |
| `sessao_invalida` | toda função com login | sem cabeçalho, token desconhecido, sessão vencida ou encerrada, conta inativa |
| `trocar_senha` | toda função com login, salvo `conta_minha` e `senha_trocar` | a conta está com a senha inicial |
| `senha_curta`, `senha_longa`, `senha_sem_letra`, `senha_sem_numero`, `senha_igual_email` | `senha_trocar` | a senha nova fora da regra (seção 8.2) |
| `senha_atual_errada`, `senha_repetida` | `senha_trocar` | a senha atual não confere; a nova é igual à atual |
| `email_obrigatorio` | criação de conta | e-mail vazio |
| `ja_na_equipe` | `equipe_incluir`, `plataforma_acesso_incluir` | a conta já tem acesso ali |
| `nao_pode_a_si`, `conta_em_outro_lugar`, `fora_do_escopo` | `equipe_senha_nova` | a própria conta; conta com acesso em outro lugar ou da plataforma; acesso de outra equipe |
| `slug_em_uso`, `dados_invalidos`, `partido_invalido`, `tipo_invalido` | criação de candidatura e de organização | endereço repetido; dado fora da regra; partido fora da lista; tipo fora de Partido e Frente |
| `plataforma_ja_iniciada` | `plataforma_iniciar` | já existe administrador |
| `ultimo_administrador`, `nao_e_administrador`, `ja_administrador` | `plataforma_admin_*` | sobraria 0 administrador; a conta não é ou já é administradora |
| `perfil_de_outro_lugar`, `alvo_nao_existe`, `acesso_nao_existe`, `conta_nao_existe`, `organizacao_nao_existe`, `campanha_nao_existe` | funções `plataforma_*` | o alvo não existe ou o perfil não é do alvo |
| `filtro_invalido` | `plataforma_historico` | id ou data inválida no filtro |
| `palavras_ausentes` | `senha_inicial` | `palavra_senha` com menos de 1.024 palavras |
| `tipo_indisponivel` | `titular_pedir` | o tipo `revogar_organizacao` |
| `membro_nao_vazio` | migração 14 e volta dela | `membro` tem linha |
| `perfil_de_organizacao` | volta da migração 14 | há perfil personalizado de organização |

### 12.1 Correção da migração 19

`no_escopo` devolvia nulo quando o acesso não tinha pessoa ligada (`pessoa_id` nulo) e a pessoa pedida estava fora da área. `exigir_escopo` deixava passar, e o acesso abria a ficha de pessoa de outra campanha pelo id. A falha veio da migração 11 e está em produção. A migração 19 (`202612061605_escopo_sem_pessoa.sql`) corrige; a prova 13 mostra o antes e o depois.

### 12.2 Códigos de erro novos na versão 2

| Código | Onde | Quando |
|---|---|---|
| `celular_ja_na_rede` (mudou) | `convite_cadastrar` | o celular já está na campanha. O `link` só volta quando o primeiro nome também bate |
| `celular_tamanho_pais` (mudou) | celular de outro país | número nacional com menos de 4 dígitos, ou DDI mais número com mais de 15 |
| `celular_ddi_diferente` | celular de outro país | o número começa com + ou 00 e o código não é o do país escolhido |
| `celular_so_digitos` | celular de outro país | o número tem letra ou sinal fora de espaço, parêntese, ponto, hífen, barra e + |
| `tipo_invalido` | `titular_pedir` | tipo fora de `excluir`, `parar_mensagens` e `revogar_organizacao` |
| `pedido_nao_existe` | `titular_atender` | o pedido não existe na campanha do acesso |
| `pedido_ja_atendido` | `titular_atender` | o pedido já tem `atendido_em` |
| `pedido_so_inclusao` | tabela `pedido_titular` | alteração fora do registro do atendimento, exclusão ou truncate |
| `chave_de_outra_lista` | `pessoas_listar`, `mapa_dados`, `planilha` | a chave do número abre outra lista (`pedidos_abertos`) |

## 13. Histórico de versões

| Versão | Data | Autor | Mudança |
|---|---|---|---|
| 1 | 06/12/2026 | Bruno-LSO | Criação: 13 migrações, cargas, exemplo, 8 provas |
| 2 | 06/12/2026 | Bruno-LSO | Celular repetido só devolve o link com o primeiro nome; pedido do titular (`pedido_titular`, `titular_pedir`, `titular_listar`, `titular_atender`, número `pedidos_abertos`); celular de outro país pela regra E.164, sem `digitos_min` e `digitos_max`; carga de 30 partidos do arquivo de candidaturas de 2026 do TSE; provas 9 e 10. Migrações mudadas no lugar, antes da 1ª aplicação |
| 3 | 06/12/2026 | Bruno-LSO | Login próprio (`conta`, `sessao`, `entrar`, `sair`, cabeçalho `x-multiplica-sessao`), sem `auth.uid()`; senha inicial de 4 palavras (carga `0400`); organização vê e edita tudo das candidaturas dela (seção 8.3); plataforma (D16); correção de `no_escopo`; migrações 14 a 19 só de acréscimo, com volta; provas 11, 12 e 13 |

