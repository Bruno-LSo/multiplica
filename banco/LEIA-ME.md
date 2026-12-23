# Banco da Multiplica (schema `multiplica`)

Banco da aplicação real, para o Supabase Arquivologia. O desenho está em `PROJETO.md`, seções 3.1 a 3.8 e 8.2 a 8.6, mantido pelo cérebro da operação. Este documento diz como aplicar, como voltar e o que cada função recebe e devolve.

Autor: Bruno-LSO. Versão 6, de 23/12/2026.

## 1. Pastas

| Pasta | Conteúdo |
|---|---|
| `migracoes/` | 30 migrações, só de acréscimo, por data e hora (`AAAAMMDDHHMM_nome.sql`). As 25 primeiras estão em produção desde 06/12/2026 e as 4 da versão 5 (`2026120618*`) desde 07/12/2026; a da versão 6 (`202612231600`) espera aplicação |
| `voltas/` | A volta de cada migração, com o mesmo nome |
| `cargas/` | Dados de referência: `gerar_cargas.py` gera `0100_uf_municipio.sql` e `0200_referencia.sql`; `partido_tse.py` gera `0300_partido.sql` a partir do arquivo de candidaturas do TSE; `gerar_palavras.py` gera `0400_palavra_senha.sql` a partir de `palavras_senha.txt` e `bloqueio_palavras.txt` |
| `exemplo/` | `gerar_exemplo.py` gera `0100_exemplo.sql`: dados e contas fictícios só para teste local. Nunca aplicar no Supabase |
| `testes/` | Provas com PGlite (Postgres em Node). `node_modules` fica fora do git |

## 2. Ordem de aplicação no Supabase

Banco novo, do zero:

1. Aplicar as 30 migrações de `migracoes/`, na ordem do nome. A 1ª instala `ltree` no schema `extensions` (pgcrypto, unaccent e pg_trgm já estão lá).
2. Aplicar as 4 cargas de `cargas/`, na ordem do nome (seções 4 e 8.4).
3. Criar a chave do CPF no Vault (seção 3).
4. No painel do Supabase, expor o schema na API (seção 6).
5. Criar o primeiro administrador da plataforma (seção 8.5).

Banco de produção, com as 29 primeiras e as 4 cargas já aplicadas (versão 6, leitura com login depois de 1 minuto de sessão):

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202612231600_sessao_em_leitura.sql` | `conta_atual` não renova `usada_em` em transação só de leitura; `acesso_contexto` e as 22 funções de tela com login que estavam `STABLE` passam a `VOLATILE`; recarrega o cache do PostgREST com `notify pgrst` (seção 8.8) |

Nenhuma carga nova, nenhuma tabela, nenhum `grant`. A prova 21 mostra o defeito com as 29 primeiras, aplica a migração, volta e aplica de novo.

Banco de produção, com as 25 primeiras e as 4 cargas já aplicadas (versão 5, nome que aparece e organização que escolhe aparecer; aplicado em 07/12/2026):

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202612061800_nome_exibicao.sql` | colunas `conta.nome_exibicao` e `pessoa.nome_exibicao`; `norm_nome_exibicao`, `nome_mostrar`, gatilhos `pessoa_nome_exibicao` e `conta_nome_exibicao`; `conta_nome_mudar`; as saídas com nome passam por `nome_mostrar` (seção 8.7) |
| 2 | `202612061801_exibicao_organizacao.sql` | troca a restrição `organizacao_regra_partido_frente` por `organizacao_regra_partido_frente_exibicao` (Partido com `marca` ou `nada`); `apresentacao`, `quem_ve`, `organizacao_ajustar`, `plataforma_organizacao_criar` (Frente nasce com `nada`), `organizacao_resumo` (seção 10) |
| 3 | `202612061802_candidatura_ajustar.sql` | `candidatura_gravar` (interna), `organizacao_candidatura_ajustar`, `plataforma_candidatura_mudar` com partido, cargo, UF, município e número; `historico_listar` sem partido e número para a Frente |
| 4 | `202612061803_permissoes_a5.sql` | `revoke` de `public` em todo o schema e `grant` de `conta_nome_mudar` e `organizacao_candidatura_ajustar` para `anon` e `authenticated` |

Nenhuma carga nova. A prova 19 monta o estado de produção (conferido por md5 com o catálogo do Arquivologia em 06/12/2026), grava dados (contas sem nome de exibição, organizações com cada exibição), aplica as 4, volta as 4 e aplica de novo.

Banco de produção da versão 4, com as 19 primeiras e as 4 cargas já aplicadas (aplicado em 06/12/2026):

| Passo | Arquivo | O que faz |
|---|---|---|
| 1 | `202612061700_filtros_rede_links.sql` | filtros `entrada_de`, `entrada_ate` e `sub_rede_de`; filtro `fonte` sem a própria fonte; `novos_14d` em `rede_abrir`; cadastros de `link_listar` pela conta única; `link_reativar` |
| 2 | `202612061701_metas.sql` | colunas `meta.criado_por`, `meta.criado_em`, `meta.removido_em` e `campanha.meta_ate`; `meta_listar`, `meta_gravar`, `meta_tirar`; `regiao_listar` com meta e número atual |
| 3 | `202612061702_ajustes_candidatura.sql` | coluna `campanha.convite_texto`; `campanha_abrir`, `campanha_ajustar`; `convite_abrir` devolve `texto` |
| 4 | `202612061703_simular_votos.sql` | colunas `aliado.removido_em`, `cenario.mudado_em`, `cenario.removido_em`; aliados, cenários e `cenario_calcular` |
| 5 | `202612061704_gastos_planilhas_historico.sql` | `gasto_listar` com saldo e totais; `gasto_mudar`; planilhas novas; `plataforma_historico` sem detalhe onde a plataforma não é membro |
| 6 | `202612061705_permissoes_telas.sql` | `revoke` de `public` em todo o schema e `grant` das 14 funções novas da tela para `anon` e `authenticated` |

Nenhuma carga nova. A prova 16 monta o estado de produção (conferido por md5 com o catálogo do Arquivologia em 06/12/2026), aplica as 6, volta as 6 e aplica de novo.

Banco de produção da versão 3, com as 13 primeiras já aplicadas (aplicado em 06/12/2026):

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

Para voltar: aplicar os arquivos de `voltas/` na ordem inversa do nome. Para voltar só a da versão 6: `202612231600`. Essa volta traz de novo o defeito da seção 8.8. Para voltar só as 4 da versão 5: `202612061803` até `202612061800`, nessa ordem. Essa volta devolve as funções mudadas com o texto exato da versão 4 e apaga as colunas `nome_exibicao` com o conteúdo. A volta da `202612061801` para com `partido_com_nada` se algum Partido estiver com `nada`: a restrição antiga só aceita a marca. Mude o Partido para `marca` antes de voltar. Para voltar só as 6 da versão 4: `202612061705` até `202612061700`, nessa ordem. Essa volta devolve as funções mudadas com o texto exato da versão 3 e apaga o que só existe na versão 4: o texto curto do convite (`convite_texto`), o prazo da meta da campanha (`meta_ate`), as metas gravadas por `meta_gravar` e as tiradas, e os aliados e cenários tirados. Metas, aliados e cenários que vieram de antes ficam. Para voltar as 6 da versão 3: `202612061605` até `202612061600`, nessa ordem. A volta da `202612061600` para com `membro_nao_vazio` se `membro` tiver linha e com `perfil_de_organizacao` se houver perfil personalizado de organização: as duas coisas dependem do login próprio. A volta apaga `conta`, `sessao`, `plataforma_admin` e `palavra_senha` com o conteúdo. A volta da 1ª migração apaga o schema e deixa as extensões, porque pgcrypto, unaccent e pg_trgm servem a outros schemas. Tirar `ltree` à mão só se nenhum schema usar.

Migração futura que criar tabela ou função repete o padrão da 13ª e da 18ª: RLS ligado, `revoke` geral (inclusive de `public`: função criada nasce executável por `public`) e `grant execute` só no que a tela chama. Função com login é `VOLATILE`, mesmo quando só lê (seção 8.8).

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
2. Sempre por POST (o padrão do `rpc`). `convite_abrir`, `convite_cadastrar` e o limite de tentativas gravam, e o PostgREST abre GET em transação só de leitura. Função `STABLE` ou `IMMUTABLE` também roda em transação só de leitura, inclusive em POST (seção 8.8).
3. Funções públicas devolvem `{"ok": true, ...}` ou `{"ok": false, "erro": "<código>", "mensagem": "<texto>"}`. O erro volta como resposta para o limite de tentativas ficar gravado.
4. Funções com login levantam erro: o PostgREST devolve HTTP 400 com `message` = código e `details` = texto em português.
5. `p_acesso` é o `acesso` de `meus_acessos()`: o id da linha em `membro` ou, para a organização que abre uma candidatura dela, o id da campanha. Toda função com login confere se o acesso é da conta da sessão e está ativo.
6. Login próprio, sem o Supabase Auth. A tela chama `entrar(p_email, p_senha)`, guarda o `token` em `sessionStorage` (ou em `localStorage`, se a pessoa marcar "Manter neste aparelho", `PROJETO.md` seção 8.2) e manda em toda chamada o cabeçalho `x-multiplica-sessao: <token>`. No supabase-js: `createClient(url, chave_anon, { global: { headers: { 'x-multiplica-sessao': token } } })`. A chave usada é a `anon`; quem decide é a sessão.
7. Sem cabeçalho, com token desconhecido, com sessão vencida ou encerrada, ou com a conta inativa, toda função com login levanta `sessao_invalida`: a tela volta para a entrada. Com `trocar_senha`, a tela abre a troca da senha inicial.
8. Número clicável: cada número traz `chave`. A lista que soma o número é `pessoas_listar(p_acesso, {"chave": "<chave>"})`; para `cidades`, é `mapa_dados(p_acesso, 'rede_total')`.
9. Desde a versão 4, os números novos trazem `filtro`: o filtro de `pessoas_listar` que abre a lista com o mesmo total. Valem para cada dia de `link_listar`, cada link, cada fonte do Início, cada meta e cada região. O dia do crescimento do Início abre com `{"entrada_de": dia, "entrada_ate": dia}`.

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
| `convite_abrir(p_slug text)` | slug do link | `ok`, `slug`, `tipo` (pessoal, nomeado, equipe, candidatura), `rotulo` (nomeado), `quem_chamou` (primeiro nome; nome de urna quando é o candidato), `trazidas` (link pessoal: indicações diretas), `apresentacao` (seção 10), `campos` (opcionais ligados), `termos` [`tipo`, `versao`, `texto`, `obrigatorio`] (sem o termo `organizacao`), `texto` (texto curto do convite que a campanha gravou em `campanha_ajustar`, ou nulo; versão 4), `quem_ve` (quem vê o cadastro: a candidatura e, se houver, a organização; na Frente, sem partido), `exclusao` ("Para parar as mensagens ou apagar o seu cadastro, use o seu link e escolha Meus dados."). Soma 1 visita em `link_dia` | 120 em 10 min |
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
| `conta_minha()` | toda sessão, mesmo com troca pendente | `id`, `nome` (o nome que aparece), `nome_completo`, `nome_exibicao`, `email`, `trocar_senha`, `plataforma` |
| `conta_nome_mudar(p_nome_exibicao text)` | todo login (com troca pendente: `trocar_senha`) | o mesmo de `conta_minha`. A conta da sessão muda o próprio nome de exibição; nulo ou vazio volta ao nome completo. Formato da seção 8.7 (`nome_exibicao_invalido`). Grava no histórico (`conta_nome_mudar`, antes e depois) só quando muda |
| `senha_trocar(p_atual, p_nova)` | toda sessão, mesmo com troca pendente | `ok`, `sessoes_encerradas`. Encerra as outras sessões da conta |
| `meus_acessos()` | todo login | [`acesso`, `tipo` (campanha ou organizacao), `campanha_id`, `organizacao_id`, `via_organizacao`, `organizacao`, `nome`, `cargo`, `perfil`, `perfil_tipo`, `destinos`]. Para Acesso total e perfil personalizado de organização, 1 linha a mais por candidatura ativa da organização, com `acesso` = id da campanha e `via_organizacao` = id da organização |
| `metricas()` | todo login (antes, sem login) | registro dos números: [`chave`, `rotulo`, `medida`, `cor`, `lista`, `contextos`, `descricao`, `filtro`] |
| `inicio(p_acesso)` | campanha e organização | campanha: `perfil`, `candidatura`, `meu_link`, `acoes` (até 3: `texto`, `chave`, `valor`), `numeros` [`chave`, `rotulo`, `medida`, `cor`, `lista`, `valor`], `meta` {`pessoas`, `valor`} (Acesso total), `crescimento` [`dia`, `entradas`] (30 dias), `ultimas` (5), `fontes` (Acesso total: `pessoa_id`, `nome`, `novos_14d`, `filtro`). Organização: o mesmo de `organizacao_resumo` |
| `pessoas_listar(p_acesso, p_filtro jsonb, p_pagina int)` | campanha; organização com `campanha` no filtro | `total`, `pagina`, `por_pagina` (50), `filtro`, `linhas`. Filtro: `chave`, `regiao`, `municipio`, `uf`, `papel`, `situacao`, `fonte`, `indicado_por`, `link`, `rede`, `texto`, `consentimento`, `campanha`, `entrada_de` e `entrada_ate` (AAAA-MM-DD, dia no fuso de São Paulo, os 2 inclusos), `sub_rede_de` (id de pessoa: a rede abaixo dela, sem ela). `total` é o da lista filtrada. `fonte` conta quem veio pela rede da fonte, sem a própria fonte (a mesma conta de `fontes` no Início). Data ou id inválido: `filtro_invalido`. Organização com perfil que vê dado pessoal recebe todas as pessoas, sem depender de consentimento, na mesma linha da campanha; "Organização (só números)" recebe `sem_permissao` |
| `pessoa_abrir(p_acesso, p_pessoa)` | campanha | ficha: dados da linha, `nome_completo` e `nome_exibicao` (só com `ver_dados`), `cpf_informado` (nunca o CPF), `nascimento`, `segmento`, `endereco`, `titulo`, `canal`, `entrou_pelo_link`, `meu_link`, `fonte_inicial`, `trilha`, `redes`, `consentimentos`, `contatos`, `rede` |
| `pessoa_acao(p_acesso, p_ids uuid[], p_acao, p_valor jsonb)` | campanha | `acao`, `afetadas`, `linhas` (planilha). Ações: `registrar_contato` {`tipo`, `resultado`}, `marcar_confirmado`, `marcar_pendente`, `mudar_papel` {`papel`}, `nome_exibicao` {`nome_exibicao`} (com edição; vazio volta ao nome completo; sem a chave: `nome_exibicao_invalido`), `remover`, `baixar_planilha` |
| `pessoa_trocar_indicador(p_acesso, p_pessoa, p_novo)` | Acesso total com edição | `pessoa`, `indicado_por`, `afetadas`. Recalcula caminho, nível e fonte da sub-rede e grava no histórico |
| `rede_abrir(p_acesso, p_pessoa default null)` | campanha | `pessoa`, `meu_link`, `numeros` {`rede`, `diretas`, `novos_7d`, `novos_14d`, `cidades`}, `diretas` (cada uma com `rede` e `novos_14d`), `trilha`. Sem pessoa e sem nó do login: as raízes, cada uma com `rede` e `novos_14d`. `rede` e `novos_14d` são iguais ao total de `pessoas_listar` com `{"sub_rede_de": id}` e com `{"sub_rede_de": id, "chave": "novos_14d"}`, inclusive no perfil preso a uma região. Liderança ativa = `novos_14d` maior que 0 |
| `mapa_dados(p_acesso, p_indicador default 'rede_total', p_campanha default null)` | campanha; organização informa a campanha | `indicador`, `total`, `municipios` [`cod`, `nome`, `uf`, `valor`] |
| `regiao_listar(p_acesso)` | campanha | regiões com `municipios`, `pessoas` e `atual` (o mesmo número: pessoas na rede da região, no escopo de quem pede), `meta` {`id`, `pessoas`, `ate`} ou nulo, `filtro` (`{"regiao": id}`) |
| `meta_listar(p_acesso)` | campanha | [`id`, `alvo_tipo` (`campanha`, `regiao`, `municipio`, `pessoa`), `alvo_id`, `alvo_nome`, `pessoas`, `ate`, `atual`, `filtro`]. A meta da campanha é `campanha.meta_pessoas` (a mesma do Início) e tem `id` = id da campanha. `atual` = total de `pessoas_listar` com `filtro`. Perfil preso à própria rede ou a uma região vê só as metas de pessoa da área dele |
| `meta_gravar(p_acesso, p_dados {alvo_tipo, alvo_id, pessoas, ate})` | Acesso total com edição (a organização, pela seção 8.3) | `meta`, `alvo_tipo`, `alvo_id`, `pessoas`, `ate`. 1 meta vigente por alvo: gravar de novo troca a vigente. `alvo_id` vazio para `campanha`; id de região, código IBGE ou id de pessoa da campanha nos outros. Grava no histórico com o antes |
| `meta_tirar(p_acesso, p_meta)` | Acesso total com edição | `meta`, `removida`. Nada se apaga: a meta ganha `removido_em`. Com o id da campanha, limpa a meta da campanha |
| `campanha_abrir(p_acesso)` | Acesso total | `campanha_id`, `candidatura` (de `apresentacao`: na Frente, sem partido e sem número), `slug`, `eleicao_ano`, `nome_urna`, `situacao`, `situacoes` (`ativa`, `suspensa`), `campos_cadastro`, `campos_opcionais` [`chave`, `nome`, `ligado`], `convite_texto`, `convite_texto_max` (140), `meta` {`pessoas`, `ate`}, `editaveis` |
| `campanha_ajustar(p_acesso, p_dados)` | Acesso total com edição | o mesmo de `campanha_abrir`. Muda só `nome_urna` (nome de exibição, 2 a 30 caracteres), `campos_cadastro`, `convite_texto` (1 a 140 caracteres, texto simples, sem `<`, `>` nem caractere de controle; nulo apaga) e `situacao` (`ativa` ou `suspensa`). Partido, cargo, UF, número e município: `campo_nao_editavel`. Grava no histórico o antes e o depois |
| `regiao_criar(p_acesso, p_nome, p_nivel, p_pai, p_cor)` | Acesso total com edição | id da região |
| `regiao_mudar(p_acesso, p_regiao, p_dados {nome, cor})` | Acesso total com edição | nada |
| `regiao_municipio_incluir(p_acesso, p_regiao, p_municipios text[], p_excecao)` | Acesso total com edição | quantos entraram |
| `regiao_municipio_tirar(p_acesso, p_regiao, p_municipios text[])` | Acesso total com edição | quantos saíram |
| `link_listar(p_acesso)` | campanha e organização | links com `visitas`, `cadastros`, `filtro`, `vencido` e `dias` (30 dias: `dia`, `visitas`, `cadastros`, `filtro`). Acesso total vê os nomeados e de equipe; liderança vê os próprios. Desde a versão 4, `cadastros` é a conta única: pessoas ativas que entraram pelo link, no escopo de quem pede, igual ao total de `pessoas_listar` com `filtro`. Quem saiu da rede deixa de contar (antes, a soma de `link_dia` seguia com ela) |
| `link_criar(p_acesso, p_slug, p_tipo, p_rotulo, p_dono, p_perfil, p_validade)` | Acesso total (nomeado e equipe); liderança (nomeado em nome próprio) | `slug`, `tipo`, `rotulo` |
| `link_desativar(p_acesso, p_slug)` | dono do link ou Acesso total | nada |
| `link_reativar(p_acesso, p_slug)` | as mesmas de `link_desativar` | nada. Link já ativo: nada muda. Link vencido: `link_vencido`. Link de pessoa que saiu da rede: `link_de_pessoa_removida`. Fora da área: `fora_do_escopo`. Grava no histórico |
| `slug_livre(p_slug)` | todo login | `livre`, `slug`, `motivo`, `mensagem`, `sugestao` |
| `equipe_listar(p_acesso)` | Acesso total | acessos da campanha ou organização: `nome` (o nome que aparece), `nome_completo`, `email` da conta e `pessoa` (o nome que aparece da pessoa ligada) |
| `equipe_incluir(p_acesso, p_nome, p_email, p_perfil, p_regiao, p_pessoa)` | Acesso total com edição | `acesso`, `conta`, `conta_nova`, `senha_inicial` (só para conta nova, 1 vez). Cria a conta se o e-mail não existir, sem nome de exibição: a própria pessoa escolhe depois (`conta_nome_mudar`). Mudou a assinatura: antes era `(p_acesso, p_email, p_perfil, p_pessoa, p_regiao)` |
| `equipe_senha_nova(p_acesso, p_membro)` | Acesso total com edição | `conta`, `senha_inicial`. Encerra as sessões da conta. Recusa a própria conta (`nao_pode_a_si`) e conta com acesso em outro lugar ou da plataforma (`conta_em_outro_lugar`) |
| `organizacao_candidatura_criar(p_acesso, p_dados, p_admin_nome, p_admin_email)` | Acesso total da organização | `campanha_id`, `slug`, `acesso`, `conta`, `conta_nova`, `senha_inicial`. Dados: `nome`, `nome_urna`, `cargo`, `numero`, `partido_sigla` (Frente), `eleicao_ano`, `ufs`, `municipio`, `slug`, `meta_pessoas`, `campos_cadastro`. No Partido, a candidatura é do partido dele. A resposta não traz partido nem número. A conta nasce sem nome de exibição |
| `organizacao_candidatura_ajustar(p_acesso, p_campanha, p_dados)` | Acesso total da organização com edição, numa candidatura ativa dela | `campanha_id`, `candidatura` (de `apresentacao`), `dados` {`cargo`, `ufs`, `municipio`, `numero`, `partido_sigla`}, `editaveis`. Muda `partido_sigla`, `cargo`, `ufs`, `municipio` e `numero` com as validações da criação. Na Frente, `partido_sigla` e `numero` dão `campo_nao_editavel` e a saída não traz os 2: a Frente pede a mudança à plataforma. No Partido, o partido continua o dele (`partido_diferente`). Grava no histórico da candidatura o antes e o depois, só o que mudou |
| `equipe_mudar(p_acesso, p_membro, p_dados {perfil, regiao, pessoa, ativo})` | Acesso total | nada. Ninguém muda o próprio acesso |
| `perfil_listar(p_acesso)`, `perfil_criar(p_acesso, p_dados)`, `perfil_mudar(p_acesso, p_perfil, p_dados)` | Acesso total | perfis; os fixos não mudam |
| `gasto_listar(p_acesso)` | perfil com financeiro | Mudou na versão 4: `gastos` (cada um com `valor_combinado`, `pago`, `saldo` e `pagamentos`) e `totais` {`gastos`, `combinado`, `pago`, `saldo`, `aprovados`, `combinado_aprovado`, `a_aprovar`, `combinado_a_aprovar`}. Antes, a saída era só a lista. Os totais saem das mesmas linhas |
| `gasto_mudar(p_acesso, p_gasto, p_dados {valor_combinado, tipo_gasto})` | financeiro | `gasto`, `valor_combinado`, `tipo_gasto`. Só antes da aprovação (`gasto_ja_aprovado`); o combinado nunca fica abaixo do pago (`combinado_abaixo_do_pago`). Outra chave: `campo_nao_editavel`. Grava no histórico o antes e o depois |
| `gasto_incluir(p_acesso, p_dados {pessoa, tipo_gasto, valor_combinado, contrato_arquivo, lancado_spce})` | financeiro | id do gasto |
| `pagamento_incluir(p_acesso, p_gasto, p_dados {data, valor, forma, comprovante_arquivo})` | financeiro | id. A soma nunca passa do combinado |
| `gasto_aprovar(p_acesso, p_gasto)` | financeiro; quem registrou não aprova | nada |
| `organizacao_resumo(p_acesso)` | organização | `organizacao` (apresentação), `organizacao_nome` e `exibicao` (o membro vê o nome da organização mesmo com `nada`), `candidaturas` [`campanha_id`, `desde`, `apresentacao`, `numeros`] |
| `organizacao_campanha_incluir(p_acesso, p_slug_organizacao)` | Acesso total da campanha | apresentação. A campanha entra na organização pelo convite de candidatura |
| `organizacao_ajustar(p_acesso, p_dados {exibicao, marca_nome, marca_logo, responsavel_nome})` | Acesso total da organização | apresentação. Partido: `marca` ou `nada` (`partido_exibe_marca` para `responsavel`). Frente: `marca`, `responsavel` ou `nada`. Liderança e perfil sem Acesso total: `sem_permissao` |
| `planilha(p_acesso, p_qual, p_filtro)` | campanha: `pessoas`, `liderancas`, `numeros`, `links`, `gastos` (financeiro), `equipe` e `historico` (Acesso total); organização: `numeros`, `pessoas` e `liderancas` (com `campanha` no filtro; perfil que vê dado pessoal), `links`, `equipe`, `historico` ("só números" baixa só `numeros`) | `qual`, `linhas`. `pessoas` e `liderancas` aceitam os filtros de `pessoas_listar`, inclusive os novos; `liderancas` traz `rede` em cada linha; `historico` usa o filtro de `historico_listar` e junta todas as páginas. `pessoas` traz `nome_completo` ao lado de `nome` (só com `ver_dados`); `equipe` traz as colunas de `equipe_listar`, com `nome_completo`. As linhas são as mesmas da tela, no mesmo escopo: nenhuma traz hash, senha ou token, e na Frente nenhuma traz partido ou número. Grava no histórico |
| `aliado_listar(p_acesso)` | perfil com o destino `simular` | [`id`, `nome`, `cargo`, `municipio_cod`, `municipio`, `uf`, `base`, `forca`, `relacao`, `criado_em`] |
| `aliado_gravar(p_acesso, p_dados {id, nome, cargo, municipio, base, forca, relacao})` | `simular` com edição | `id`. Sem `id`, inclui; com `id`, muda. `forca`: `forte`, `media` (ou "média"), `fraca`. `relacao`: `mesmo_partido`, `federacao`, `outro_partido`, `sem_partido`. `base`: votos do aliado na última eleição, digitados por quem usa. Município fora das UFs da candidatura: `municipio_fora_da_campanha` |
| `aliado_tirar(p_acesso, p_aliado)` | `simular` com edição | `id`, `removido`. Nada se apaga: o aliado ganha `removido_em` |
| `cenario_listar(p_acesso)` | `simular` | [`id`, `tipo`, `nome`, `parametros`, `criado_em`, `mudado_em`] |
| `cenario_gravar(p_acesso, p_dados {id, tipo, nome, parametros})` | `simular` com edição | `id`. As entradas passam pela conta antes de gravar: cenário fora da regra não grava (`cenario_invalido`) |
| `cenario_tirar(p_acesso, p_cenario)` | `simular` com edição | `id`, `removido` |
| `cenario_calcular(p_acesso, p_dados)` | `simular` | a conta do cenário (seção 8.6), sem gravar. Entrada: `{tipo, parametros}` ou `{cenario: id}` de um cenário gravado (a saída ganha `cenario` e `nome`) |
| `historico_listar(p_acesso, p_filtro {acao, alvo_tipo, desde, ate}, p_pagina)` | Acesso total | `total`, `pagina`, `por_pagina`, `linhas`. Cada linha ganhou `nome`: o nome que aparece de quem fez. Para conta da Frente, `detalhe` sai sem `partido_sigla`, `partido` e `numero` |
| `titular_listar(p_acesso)` | Acesso total da campanha | `total`, `linhas` [`pedido`, `tipo`, `pessoa_id`, `nome` e `nome_completo` (com `ver_dados`), `pedido_em`, `prazo_em`, `vencido`]: os pedidos sem atendimento, do prazo mais curto ao mais longo. Grava no histórico |
| `titular_atender(p_acesso, p_pedido)` | Acesso total da campanha com edição | `pedido`, `tipo`, `atendido_em`. `excluir` anonimiza a pessoa (seção 8.1). Grava no histórico |

Mudança de saída em `inicio`: para Acesso total, a 1ª ação de `acoes` é o pedido do titular com o prazo mais curto: `texto` ("Atenda o pedido de exclusão de um titular. Prazo até DD/MM às HH:MM."), `chave` = `pedidos_abertos`, `valor`, `pedido` e `prazo_em`. Os números de `inicio` e da planilha `numeros` só trazem `pedidos_abertos` para o perfil Acesso total.

### 8.1 Anonimização (atender `excluir`)

| Campo | Depois |
|---|---|
| `nome` | "Pessoa removida" |
| `nome_exibicao` | nulo (gatilho `pessoa_nome_exibicao`) |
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
| Validade | 12 horas sem uso ou 7 dias depois de criada, o que vier antes. `usada_em` renova no máximo 1 vez por minuto, só em transação de escrita (seção 8.8) |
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
| `plataforma_organizacao_criar(p_dados, p_admin_nome, p_admin_email)` | `organizacao_id`, `slug`, `acesso`, `conta`, `conta_nova`, `senha_inicial`. Só a plataforma cria organização. Sem `exibicao`: Frente nasce com `nada` (antes, `marca`) e Partido com `marca`. A conta nasce sem nome de exibição |
| `plataforma_organizacao_mudar(p_organizacao, p_dados)` | `organizacao_id`, `nome`, `ativo` |
| `plataforma_candidatura_mudar(p_campanha, p_dados)` | `campanha_id`, `nome_urna`, `situacao`, `cargo`, `ufs`, `municipio`, `numero`, `partido_sigla`. Desde a versão 5, muda também partido, cargo, UF, município e número, com as validações de `organizacao_candidatura_ajustar` (a mesma regra, `candidatura_gravar`). É a forma de mudar partido e número numa candidatura de Frente |
| `plataforma_acessos(p_alvo default null)` | sem alvo: os administradores; com organização ou campanha: os acessos de lá. Cada linha com `nome` (o nome que aparece) e `nome_completo` |
| `plataforma_acesso_incluir(p_alvo, p_nome, p_email, p_perfil)` | `acesso`, `conta`, `conta_nova`, `senha_inicial` |
| `plataforma_acesso_tirar(p_membro)` | `acesso`, `ativo` |
| `plataforma_senha_nova(p_conta)` | `conta`, `senha_inicial`. Encerra as sessões da conta |
| `plataforma_admin_incluir(p_nome, p_email)` | `conta`, `conta_nova`, `senha_inicial` |
| `plataforma_admin_tirar(p_conta)` | `conta`, `administradores`. O último não sai (`ultimo_administrador`) |
| `plataforma_historico(p_filtro, p_pagina)` | `total`, `pagina`, `por_pagina` (50), `linhas` [`quando`, `quem` (e-mail da conta), `nome` (o nome que aparece de quem fez), `campanha_id`, `organizacao_id`, `acao`, `alvo_tipo`, `completo`, `alvo_id`, `detalhe`]. Filtro: `acao`, `alvo_tipo`, `campanha`, `organizacao`, `conta`, `desde`, `ate`. Desde a versão 4 (D16), `alvo_id` e `detalhe` só saem com `completo` = verdadeiro: linha sem campanha e sem organização (da própria plataforma), ou linha de campanha ou organização onde a conta da plataforma é membro ativo (inclusive pela organização da candidatura, com perfil diferente de "Organização (só números)"). Nas outras, a linha sai sem os 2 campos |

### 8.6 Simular votos (versão 4)

A conta é a do protótipo (`app/js/telas2.js`: `CIC.distribuir`, `cenQuociente`, `cenAliancas`, `cenDobradinha`, `cenMeta`), passada para o banco em ponto flutuante. O arredondamento segue o `Math.round` do JavaScript (metade para cima). Empate na maior média fica com a 1ª lista, como no protótipo. A prova 14 compara 26 cenários de quociente, 3 de alianças, 7 de dobradinha e 4 de meta com a cópia da regra em JavaScript.

O banco não tem votos de eleição, eleitorado nem votos de referência por município. Esses números entram digitados por quem usa, nos `parametros`, e a saída nunca inventa o que falta.

| Tipo | `parametros` | Saída |
|---|---|---|
| `quociente` | `vagas` (1 ou mais), `nossa` (posição da nossa lista), `listas` [{`nome`, `votos`}] (votos digitados) | `vagas`, `validos`, `quociente`, `corte_sobras` (80% do quociente, para cima), `nossa`, `nossa_cadeiras`, `proxima_cadeira`, `falta_proxima` (votos a mais para a próxima cadeira, ou nulo), `listas` [{`nome`, `votos`, `parte`, `pelo_quociente`, `pelas_sobras`, `cadeiras`, `abaixo_80`}] |
| `aliancas` | `taxas` {`forte`, `media`, `fraca`} em % (padrão 25, 15 e 5). Os aliados vêm de `aliado_listar` | `total_esperado`, `aliados_fortes`, `base_somada`, `aliados` (com `esperado`), `por_regiao` [{`regiao_id`, `nome`, `valor`}] (regiões do nível 0, sem as de valor 0) |
| `dobradinha` | `transferencia` em % (padrão 20), `parceiro` (nome), `municipios` [{`cod`, `nossos`, `parceiro`, `eleitores` (opcional)}] | `base_comum` (%), `correlacao` (nula se algum município vier sem eleitorado), `ganho`, `municipios_top` (10), `por_regiao` |
| `meta` | `votos`, `votos_por_contato` (padrão 3), `contatos_por_lideranca` (padrão 40), `referencia` [{`cod`, `votos`}] (opcional, digitada) | `contatos_necessarios`, `liderancas_necessarias`, `contatos_hoje` (pessoas na rede, sem o candidato), `liderancas_hoje`, `referencia_informada`, `por_regiao` [{`regiao_id`, `meta`, `contatos_meta`, `contatos_hoje`, `falta`, `liderancas_meta`, `liderancas_hoje`, `filtro`}]. Sem referência, `meta` por região sai nula |

Os números de hoje (`contatos_hoje`, `liderancas_hoje`) saem da conta única, com o `filtro` que abre a lista. As chaves de saída não usam a palavra partido: na Frente, a tela mostra "listas".

### 8.7 Nome que aparece (versão 5, D22)

A pessoa e a conta têm o nome completo (`nome`, obrigatório, com nome e sobrenome) e, se quiserem, o nome que aparece (`nome_exibicao`): um apelido ou o nome social.

| Item | Regra |
|---|---|
| Formato (`norm_nome_exibicao`, a regra única) | de 2 a 40 caracteres; letras (com acento), espaço, apóstrofo e hífen; cada palavra com 1 letra ou mais; sem número, sem `@`, ponto, barra ou dois-pontos (e-mail e site não passam); espaços repetidos viram 1; apóstrofo curvo vira reto; a caixa digitada fica; não exige sobrenome. Vazio vira nulo. Fora da regra: `nome_exibicao_invalido` |
| Qual nome aparece (`nome_mostrar(nome, nome_exibicao)`, a função única) | o nome de exibição, quando existe; senão, o nome completo. Toda saída que traz o nome de uma pessoa ou de uma conta passa por ela, no campo `nome` (e em `indicado_por_nome`, `pessoa`, `dono_nome`, `alvo_nome`, `trilha`, `fontes`, `quem_chamou`) |
| Onde sai `nome_completo` | `pessoa_abrir`, `equipe_listar`, `conta_minha`, `plataforma_acessos`, `titular_listar` e as planilhas `pessoas` e `equipe`. Só para quem vê o dado (`ver_dados`): a Liderança que não vê a ficha de alguém não recebe o nome completo dessa pessoa |
| Busca | `nome_busca` guarda os 2 nomes sem acento, separados por barra vertical. O filtro `texto` de `pessoas_listar` acha a pessoa pelos 2, com o mesmo índice trigrama |
| Entradas | `convite_cadastrar`: `nome_exibicao` opcional nos dados. `pessoa_acao`: ação `nome_exibicao`. `conta_nome_mudar`: a conta muda o próprio. `equipe_incluir`, `organizacao_candidatura_criar`, `plataforma_organizacao_criar`, `plataforma_acesso_incluir` e `plataforma_admin_incluir`: a conta nasce sem nome de exibição |
| Celular repetido (D13) | o `link` só volta quando o primeiro nome do nome completo bate. O nome de exibição não conta: ele é escolhido pela pessoa e não confirma quem é |
| Convite | `convite_abrir.quem_chamou`: o nome de exibição de quem convidou; sem ele, o primeiro nome do nome completo, como antes |
| Histórico | `historico_listar` e `plataforma_historico` trazem `nome`, o nome que aparece de quem fez |
| Anonimização | o nome de exibição vira nulo (seção 8.1) |

`nome_mostrar` não tem `set search_path`, de propósito: com `set`, o Postgres não embute a função, e `pessoas_listar` ficou até 34% mais lenta na medição. Ela não é `security definer`, usa só `coalesce`, `nullif` e `pg_catalog.btrim` e não tem `grant`.

### 8.8 Função com login é `VOLATILE` (versão 6)

Regra: toda função com `grant` que usa a sessão é `VOLATILE`, mesmo quando só lê.

| Método | `VOLATILE` | `STABLE` ou `IMMUTABLE` |
|---|---|---|
| POST | transação de escrita | transação só de leitura |
| GET | transação só de leitura | transação só de leitura |

1. Motivo: `conta_atual` renova `usada_em`. Em transação só de leitura, o Postgres recusa o `update` (`25006`, `cannot execute UPDATE in a read-only transaction`) e o PostgREST responde 405.
2. Defeito de 23/12/2026: as 22 funções de leitura com login eram `STABLE`. Elas falhavam em produção quando a sessão passava de 1 minuto sem renovar.
3. `conta_atual` confere a transação antes do `update`. Em transação só de leitura, ela valida a sessão e não renova `usada_em`.
4. A regra das 12 horas sem uso continua. Só a chamada em transação de escrita conta como uso. A tela chama tudo por POST, então toda chamada com login conta.
5. Função interna sem `grant` pode ser `STABLE` quando não alcança escrita. `acesso_contexto` alcança `conta_atual` e é `VOLATILE`.
6. A prova 21 falha se uma função `STABLE` alcançar `insert`, `update`, `delete` ou trava de linha, e se uma função com login não for `VOLATILE`.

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

1. Contexto de Frente: sem sigla, sem nome de partido e sem número de urna (o número começa pelo número do partido). A organização aparece pela `exibicao`: a marca, o nome do responsável ou nada. Frente criada sem `exibicao` nasce com `nada` (D23).
2. Partido (versão 5, D21): `exibicao` = `marca` ou `nada`; criado sem `exibicao`, nasce com `marca`. Restrição `organizacao_regra_partido_frente_exibicao`: Partido com sigla e sem `responsavel`; Frente sem sigla.
3. Com `nada`, igual para Partido e Frente: `apresentacao` devolve `organizacao` nulo, e `convite_abrir`, `quem_ve`, `inicio`, `campanha_abrir` e toda saída vista pela conta da candidatura ou pelo apoiador não trazem nome, marca nem logo da organização. `quem_ve` diz "a coordenação da candidatura" no lugar do nome: o aviso continua (D19). `meus_acessos` só traz o nome da organização para quem é membro dela. Quem é membro da organização (`organizacao_resumo`: `organizacao_nome`, `exibicao`) e a plataforma (`plataforma_resumo`) continuam vendo o nome.
4. Partido com `nada`: o partido do candidato continua na candidatura (`candidatura.partido`, `numero`), porque é dado da candidatura. Só a organização some.
5. Só o Acesso total da organização muda a escolha, por `organizacao_ajustar`.
6. O contexto vem do link: link com `organizacao_id` de Frente. O link pessoal de quem entra por um link da Frente herda a Frente.
7. Partido só reúne candidatura do próprio partido. A campanha fica sob 1 Partido ativo no máximo. A Frente aceita qualquer partido.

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
| Frente sem partido (inclui as saídas do pedido do titular, da organização que abre a candidatura, as 46 saídas novas da versão 4 e as 4 da versão 5) | `t5_frente.mjs` | 146 |
| Números iguais à lista e ao SQL direto (inclui `pedidos_abertos`) | `t6_numeros.mjs` | 92 |
| Rede em 6 níveis e troca de indicador | `t7_rede.mjs` | 26 |
| Medição e planos; filtros novos; antes e depois da versão 4 no mesmo processo (61 pares de chamadas alternadas); `entrar` e `conta_atual()` com 50.000 sessões | `t8_medicao.mjs` | tempos e 9 casos |
| Celular já cadastrado e pedido do titular | `t9_titular.mjs` | 56 |
| Países (E.164) e partidos do TSE | `t10_referencia.mjs` | 20 |
| Login, sessão, bloqueio, regra da senha, senha inicial (1.000 sorteios) | `t11_login.mjs` | 68 |
| Permissão com o login próprio, organização, plataforma | `t12_contas_permissao.mjs` | 87 |
| Ida e volta das 6 da versão 3 a partir do estado de produção da versão 2 | `t13_producao.mjs` | 18 |
| Números das telas da versão 4 iguais à lista e a uma 2ª conta em JavaScript; Simular votos igual ao protótipo | `t14_telas_numeros.mjs` | 216 |
| Permissão das 14 funções novas, organização pela seção 8.3, `plataforma_historico`, planilhas sem senha | `t15_telas_permissao.mjs` | 82 |
| Ida e volta das 6 da versão 4 a partir do estado de produção, conferido por md5 | `t16_producao_a4.mjs` | 21 |
| Nome que aparece: formato, `nome_mostrar` nas 18 funções com nome, busca pelos 2 nomes, `nome_completo` só para quem pode, D13, `conta_nome_mudar`, anonimização | `t17_nome.mjs` | 90 |
| Aparecer ou não: criação, escolha, 83 saídas com organização em `nada`, membro e plataforma veem; dados da candidatura pela organização e pela plataforma; permissão e `grant` | `t18_exibicao.mjs` | 165 |
| Ida e volta das 4 da versão 5 a partir do estado de produção (md5), com dados gravados antes | `t19_producao_a5.mjs` | 29 |
| Antes e depois da versão 5 com 3.000 pessoas (61 pares de chamadas alternadas) e plano da busca | `t20_medicao_a5.mjs` | tempos e 11 casos |
| Função com login no modo de transação do PostgREST: defeito nas 29 primeiras, POST e só leitura nas 22 funções, regra permanente, 12 horas sem uso, ida e volta da versão 6 | `t21_sessao_leitura.mjs` | 68 |

Total: 21 provas, 1.435 casos (versão 5: 20 provas, 1.368 casos; versão 4: 16 provas, 1.065 casos; versão 3: 13 provas, 697 casos). A `t14` varia com o dia: ela conta 1 caso por dia com cadastro nos últimos 30 dias. Deu 216 em 07/12/2026 e 215 em 23/12/2026, na `main` e na versão 6.

O PGlite simula o mínimo do Supabase: schema `extensions`, papéis `anon`, `authenticated` e `service_role`, `auth.users` e `auth.uid()` (as 13 primeiras migrações citam `auth.users`, como em produção), cabeçalhos em `request.headers` e `vault.decrypted_secrets` com uma chave de teste. A sessão de teste é gravada direto em `multiplica.sessao`, só pelo hash, e o token vai no cabeçalho `x-multiplica-sessao`.

Parte das instâncias do PGlite 0.6.1 nasce com o `digest` do pgcrypto quebrado (`Cannot use "sha256": Cipher cannot be initialized`). `novoBanco` confere o `digest` na criação, avisa no log e troca a instância. A causa dentro do PGlite não foi achada.

Medição local (PGlite, 06/12/2026): `conta_atual()` custa 0,153 ms por chamada com 50.004 sessões, pelo índice `sessao_pkey`; `entrar` com a senha certa custa 101,5 ms (mediana de 7), quase todo no bcrypt.

## 12. Códigos de erro novos na versão 5

| Código | Onde | Quando |
|---|---|---|
| `nome_exibicao_invalido` | `conta_nome_mudar`, `convite_cadastrar`, `pessoa_acao` (`nome_exibicao`), gatilhos de `conta` e `pessoa` | nome de exibição fora da regra da seção 8.7; em `pessoa_acao`, falta a chave `nome_exibicao` |
| `partido_exibe_marca` (mudou) | `organizacao_ajustar` | Partido com exibição diferente de `marca` e `nada` |
| `campo_nao_editavel` (amplia) | `organizacao_candidatura_ajustar` | chave fora de `partido_sigla`, `cargo`, `ufs`, `municipio` e `numero`; na Frente, `partido_sigla` e `numero` |
| `partido_diferente` | `organizacao_candidatura_ajustar`, `plataforma_candidatura_mudar` | candidatura de Partido com outro partido |
| `partido_invalido`, `dados_invalidos`, `campanha_sem_municipio` e as outras da criação | `organizacao_candidatura_ajustar`, `plataforma_candidatura_mudar` | as mesmas validações da criação da candidatura |
| `fora_do_escopo`, `sem_permissao` | `organizacao_candidatura_ajustar` | candidatura de outra organização; perfil sem Acesso total ou sem edição |
| `partido_com_nada` | volta da migração 27 (`202612061801`) | algum Partido está com `nada` |

### 12.0a Códigos de erro novos na versão 4

| Código | Onde | Quando |
|---|---|---|
| `filtro_invalido` (amplia) | `pessoas_listar`, `planilha` | `entrada_de` ou `entrada_ate` fora de AAAA-MM-DD; `sub_rede_de` que não é id |
| `link_vencido`, `link_de_pessoa_removida` | `link_reativar` | o link passou da validade; a dona do link saiu da rede |
| `alvo_invalido`, `meta_invalida`, `meta_nao_existe` | `meta_gravar`, `meta_tirar` | alvo fora da lista ou de outra campanha; pessoas ou data fora da regra; meta que não existe na campanha |
| `campo_nao_editavel` | `campanha_ajustar`, `gasto_mudar` | partido, cargo, UF, número, município ou outra chave fora da lista; no gasto, chave diferente de `valor_combinado` e `tipo_gasto` |
| `campos_invalidos`, `texto_invalido`, `texto_longo`, `situacao_invalida` | `campanha_ajustar` | campo opcional fora da lista; texto com `<`, `>` ou controle; mais de 140 caracteres; situação diferente de `ativa` e `suspensa` |
| `aliado_nao_existe`, `municipio_fora_da_campanha` | `aliado_gravar`, `aliado_tirar` | aliado que não existe na campanha; município fora das UFs da candidatura |
| `cenario_nao_existe`, `cenario_invalido` | `cenario_*` | cenário que não existe na campanha; entrada fora da regra da conta |
| `gasto_ja_aprovado`, `combinado_abaixo_do_pago`, `valor_invalido`, `tipo_gasto_invalido` | `gasto_mudar` | gasto aprovado; combinado menor que o pago; valor negativo ou inválido; tipo fora da lista |
| `planilha_invalida` | `planilha` | tipo de planilha fora da lista do contexto |

### 12.0 Códigos de erro novos na versão 3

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
| 4 | 06/12/2026 | Bruno-LSO | Funções das telas da onda D, migrações 20 a 25 só de acréscimo, com volta: filtros por dia, link e sub-rede; `fonte` sem a própria fonte; `novos_14d` em `rede_abrir`; `link_listar` pela conta única e `link_reativar`; metas; ajustes da candidatura e texto do convite; Simular votos (aliados, cenários, `cenario_calcular`); `gasto_listar` com saldo e totais e `gasto_mudar`; planilhas de lideranças, equipe e histórico; `plataforma_historico` sem detalhe onde a plataforma não é membro. Correção do texto da sessão guardada (seção 5). Provas 14, 15 e 16; provas 5 e 8 ampliadas |
| 5 | 07/12/2026 | Bruno-LSO | Nome que aparece (D22): `nome_exibicao` em `conta` e `pessoa`, `norm_nome_exibicao`, `nome_mostrar`, `conta_nome_mudar`, `nome_completo` nas saídas da seção 8.7, busca pelos 2 nomes. Organização escolhe aparecer ou não (D21 e D23): Partido com `marca` ou `nada`, Frente nasce com `nada`, com `nada` nenhuma saída de candidatura ou pública traz a organização. Dados da candidatura mudados pela organização (`organizacao_candidatura_ajustar`) e pela plataforma (`plataforma_candidatura_mudar` ampliada). Migrações 26 a 29 só de acréscimo, com volta. Provas 17 a 20; prova 5 ampliada |
| 6 | 23/12/2026 | Bruno-LSO | Correção: leitura com login falhava em produção depois de 1 minuto de sessão. `conta_atual` não grava em transação só de leitura; 22 funções de tela e `acesso_contexto` passam a `VOLATILE` (seção 8.8). Migração 30 só de acréscimo, com volta. Prova 21; `base.mjs` confere o `digest` ao criar cada banco de teste e troca a instância do PGlite que nasce quebrada |
