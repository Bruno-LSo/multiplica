# Arquitetura da Solução

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 05. Arquitetura da Solução | 3.1 | 31/12/2026 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 26/12/2026 | Bruno-LSO | Migração 50 na produção, migrações 51 a 55 prontas, origem provada na produção e versão no ar em 26/12/2026 |
| 1.2 | 26/12/2026 | Bruno-LSO | Migrações 56 a 59, regra única do erro de restrição, 4 estados da tela num quadro só e acessibilidade com axe-core |
| 1.3 | 26/12/2026 | Bruno-LSO | Migrações 60 a 63 e autorização de mensagens como regra única |
| 1.4 | 27/12/2026 | Bruno-LSO | Migração 64: a resposta para na área de quem pede |
| 1.5 | 27/12/2026 | Bruno-LSO | Migração 65: o Histórico para na área de quem pede |
| 1.6 | 27/12/2026 | Bruno-LSO | Migração 66: `rede_de_fora`, a 84ª função da tela |
| 1.7 | 28/12/2026 | Bruno-LSO | Migrações 51 a 66 na produção; migrações 67 a 73: gastos só com a permissão, base da população com ano e fonte, campos sem uso fora; contagem do catálogo com 66 e com 73 |
| 1.8 | 28/12/2026 | Bruno-LSO | "Final do link" no lugar de "endereço" do convite; o nome da coluna no banco não muda |
| 1.9 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi. Domínio próprio, `www` com 301 e páginas que passam pelo Worker |
| 2.0 | 28/12/2026 | Bruno-LSO | Senha por código, envio de e-mail, migrações 74 a 77 e site fora dos buscadores |
| 2.1 | 29/12/2026 | Bruno-LSO | Migração 78: nome de perfil sem repetição e rede social com 1 sinal; migrações 74 a 77 na produção |
| 2.2 | 29/12/2026 | Bruno-LSO | Migração 79: perfis do lugar em Incluir acesso |
| 2.3 | 29/12/2026 | Bruno-LSO | `encher.js`: tamanho do conteúdo em tela de 1920 px ou mais, carregado sob demanda |
| 2.4 | 30/12/2026 | Bruno-LSO | `encher.js` a partir de 1366 px; `passos.js` também no convite, sob demanda |
| 2.5 | 30/12/2026 | Bruno-LSO | Migrações 80 a 83: ano da eleição, limites de e-mail, aviso do acesso novo e final do link que muda |
| 2.6 | 30/12/2026 | Bruno-LSO | Migração 84: ano da eleição em "Mudar dados" |
| 2.7 | 30/12/2026 | Bruno-LSO | Migração 85: a mesma faixa do ano na criação e em "Mudar dados" |
| 2.8 | 30/12/2026 | Bruno-LSO | Migração 85 aplicada |
| 2.9 | 31/12/2026 | Bruno-LSO | Migrações 86 a 88: sobras pelo texto oficial, limite por origem nova e e-mails enviados. Contagem de tabelas e funções com 88 migrações |
| 3.0 | 31/12/2026 | Bruno-LSO | Migrações 89 e 90: código da seção Gastos só com a permissão conferida e tentativas do código de senha por origem. Contagens com 90 migrações; diagrama geral em dia |
| 3.1 | 31/12/2026 | Bruno-LSO | Migrações 89 e 90 na produção. O servidor de rotas confere no banco o código das telas restritas: visão geral e diagrama. Versão do banco em produção e tela de `plataforma_emails` |

## Visão geral

A MultipliqueAi é um site estático que fala com 1 banco. Não há servidor de aplicação próprio. O navegador chama funções do banco, e o banco decide a permissão, a regra de formato e cada número.

| Camada | O que faz | Onde está |
|---|---|---|
| Página | Mostra a tela e avisa do formato enquanto a pessoa digita | `web/` |
| Servidor de rotas | Entrega o convite em `/<slug>` e leva os endereços curtos ao lugar certo. Entrega o código das telas restritas só depois de o banco confirmar a permissão | `publicacao/worker.mjs` |
| Porta do banco | Recebe a chamada e executa 1 função | API do Supabase (PostgREST) |
| Banco | Guarda, confere, calcula e registra | schema `multiplica`, em `banco/` |

### Diagrama de componentes

```mermaid
flowchart LR
    subgraph aparelho["Aparelho da pessoa"]
        PG[Páginas: convite, entrada e app]
        SW[Service worker, só em /app/]
    end
    subgraph cloudflare["Cloudflare, plano grátis"]
        AR[Arquivos estáticos]
        WK[Servidor de rotas]
    end
    subgraph supabase["Supabase"]
        API[API: só o schema exposto]
        subgraph pg["Postgres, schema multiplica"]
            FN[92 funções liberadas]
            FI[158 funções internas]
            TB[(49 tabelas fechadas)]
        end
        CO[Cofre: chave do CPF]
    end
    CEP[ViaCEP]
    PG --> SW --> AR
    PG --> AR
    PG --> WK --> AR
    WK -->|confere a autorização do código restrito| API
    PG -->|POST com sessão e chave| API --> FN --> FI --> TB
    FI --> CO
    PG -->|só o CEP digitado| CEP
```

### Módulos da web

```mermaid
flowchart TB
    TE[js/telas: 1 arquivo por assunto] --> CP[js/componentes: janela, lista, número, busca]
    TE --> CA[js/campos: 1 arquivo por campo]
    TE --> DA[js/dados.js: 1 função por função do banco]
    CO[js/convite.js] --> CA & DA
    CO -.-> PA[js/componentes/passos.js: só em tela baixa]
    EN[js/entrar.js] --> CP & DA
    DA --> RP[js/rpc.js: chamada, sessão e chave]
    RP --> GR[js/gravacao.js: lê, registra ou grava]
    TE --> PE[js/permissoes.js]
    TE --> RO[js/rotas-app.js: mapa do app]
    CA --> RE[js/regras.js: formato]
    CP --> FO[js/formato.js: número, data e moeda]
    CP --> EF[js/efeitos.js: movimento]
    TE -.-> EN[js/componentes/encher.js: só em 1366 px ou mais]
```

### Sequência: gravação com a rede instável

```mermaid
sequenceDiagram
    participant T as Tela
    participant N as Navegador
    participant B as Banco
    T->>N: gravar, com 1 chave por ação
    N->>B: 1º envio
    B->>B: grava e guarda o hash da chave
    B--xN: a resposta se perde
    N->>B: 2º envio, com a mesma chave
    B-->>N: gravacao_repetida
    N-->>T: aviso
    T->>B: lê a lista de novo
    B-->>T: 1 registro só
```

## Diagrama de Classes

O projeto não usa classes de domínio. As regras ficam em funções do banco, e as entidades são as tabelas. O diagrama abaixo mostra as entidades principais e o que cada uma faz.

```mermaid
classDiagram
    class Organizacao {
        tipo: partido ou frente
        exibicao: marca, responsavel ou nada
        criarCandidatura()
        ajustar()
    }
    class Campanha {
        cargo
        ufs
        situacao
        ajustar()
    }
    class Perfil {
        destinos
        ver_dados_pessoais
        editar
        financeiro
    }
    class Membro {
        ativo
    }
    class Conta {
        email
        trocar_senha
        entrar()
        trocarSenha()
    }
    class Pessoa {
        nome
        celular
        caminho
        nivel
        trocarIndicador()
        anonimizar()
    }
    class Link {
        slug
        tipo
        validade
        abrir()
        pausar()
    }
    Organizacao "0..*" -- "0..*" Campanha
    Conta "1" -- "0..*" Membro
    Membro "0..*" -- "1" Perfil
    Membro "0..*" -- "0..1" Campanha
    Membro "0..*" -- "0..1" Organizacao
    Campanha "1" -- "0..*" Pessoa
    Pessoa "0..1" -- "0..*" Pessoa : indicou
    Pessoa "0..1" -- "0..*" Link
    Campanha "0..1" -- "0..*" Link
```

## Documentação do Banco de Dados

Os números abaixo saem do catálogo de um banco montado do zero com os arquivos do repositório. As colunas 30 e 50 foram medidas em 24/12/2026, e as colunas 66 e 73, em 28/12/2026. A produção está na migração 90 desde 31/12/2026.

| Item | Migração 30 | Migração 50 | Migração 66 (produção) | Migração 73 |
|---|---:|---:|---:|---:|
| Tabelas | 39 | 42 | 42 | 43 |
| Tabelas com RLS ligado | 39 | 42 | 42 | 43 |
| Tabelas com leitura para o público | 0 | 0 | 0 | 0 |
| Colunas | 294 | 316 | 316 | 322 |
| Chaves estrangeiras | 71 | 77 | 77 | 77 |
| Funções | 158 | 211 | 218 | 225 |
| Funções que a tela pode chamar | 73 | 83 | 84 | 85 |
| Índices | 86 | 101 | 102 | 104 |
| Gatilhos | 22 | 21 | 21 | 22 |

As 3 tabelas novas da 31 à 50 são `entrada_espera`, `gravacao_chave` e `pedido_acesso`. A da 73 é `populacao_base`.

As migrações 51 a 66 estão na produção desde 27/12/2026. As de 51 a 55 não criam tabela, coluna, índice nem função: continuam 42 tabelas e 211 funções. Elas mudam 5 pontos:

| Migração | O que muda |
|---|---|
| 51 | Nome de perfil repetido devolve `perfil_repetido` |
| 52 | `inicio` traz os pedidos de acesso em "Fazer agora" |
| 53 | `meus_acessos` diz se o perfil tem financeiro, se só vê a própria rede e se é preso à região |
| 54 | 8 palavras reservadas a mais. A lista passa de 42 para 50 |
| 55 | População de Boa Esperança do Norte (MT): de 0 para 5.877 pessoas, na estimativa do IBGE para 2025 |

As migrações 56 a 59 criam 1 função interna, `erro_de_gravacao`: são 212 funções, e a tela continua com 83.

| Migração | O que muda |
|---|---|
| 56 | Regra única do erro de restrição. Nome de perfil fora de 3 a 40 caracteres devolve `perfil_nome_invalido` |
| 57 | Nome, cor e nível de região fora da regra devolvem erro tratado |
| 58 | Gasto, pagamento, link e organização passam pela mesma regra |
| 59 | População de Sorriso e de Nova Ubiratã (MT) pela estimativa do IBGE para 2025 |

As migrações 60 a 63 criam 1 função interna, `autorizam_mensagens`, e 1 índice: são 213 funções, e a tela continua com 83.

| Migração | O que muda |
|---|---|
| 60 | Autorização de mensagens como regra única: filtro, linha da pessoa, planilhas e recusa do contato por mensagem sem autorização |
| 61 | Hoje chama só quem autorizou. Metas e Hoje recebem as entradas de 7 dias e os dias até o prazo |
| 62 | A marca da prestação de contas muda depois da aprovação, com registro no Histórico |
| 63 | O cenário guarda a fonte das vagas e dos votos |

A migração 64 cria 3 funções internas: são 216 funções, e a tela continua com 83.

| Migração | O que muda |
|---|---|
| 64 | A resposta para na área de quem pede. `na_area` é a regra única, e 9 funções passam por ela |

A migração 65 cria 1 função interna, `historico_fora`: são 217 funções, e a tela continua com 83.

| Migração | O que muda |
|---|---|
| 65 | O Histórico e a planilha dele passam pela mesma `na_area`. A linha continua, e no lugar de quem está fora vai "pessoa fora da sua área" |

A migração 66 cria 1 função da tela, `rede_de_fora`: são 218 funções, e a tela passa a ter 84.

| Migração | O que muda |
|---|---|
| 66 | Quem trouxe quem mostra toda pessoa da área. Quem veio por pessoa de fora, ou por quem saiu da rede, vem num grupo no alto do ramo, sem dizer quem trouxe |

As migrações 67 a 73 estão na produção desde 28/12/2026. Elas criam 1 tabela, 1 função da tela, `populacao_listar`, e 6 funções internas: são 225 funções, e a tela passa a ter 85.

| Migração | O que muda |
|---|---|
| 67 | "Pediu para sair" retira a autorização de mensagens na mesma gravação. Só a pessoa a devolve, pelo convite |
| 68 | Gastos só para o Acesso total e para o perfil que recebeu a permissão dele. A permissão não combina com área restrita |
| 69 | O Histórico não fala de gastos a quem não tem a permissão |
| 70 | `populacao_base`: o ano, a fonte e a soma da população, num lugar só |
| 71 | População dos 5.571 municípios pela estimativa do IBGE para 2026 |
| 72 | Campo sem uso deixa de ser aceito. As colunas ficam, vazias |
| 73 | Filtro e coluna da área de atuação. Entradas divididas entre link e QR |

Convenções:

1. Chave `uuid` gerada no banco, salvo tabela de referência.
2. Identificador (CPF, CEP, celular, código do município) sempre em texto normalizado.
3. Data e hora com fuso. Os dias seguem o calendário de São Paulo.
4. Cadastro não se apaga: a linha fica inativa ou anonimizada.
5. Cada regra de formato é 1 função. O gatilho da tabela chama a função.

As migrações 74 a 77 estão na produção desde 28/12/2026. Elas criam 3 tabelas, 3 funções da tela e 8 funções internas: são 236 funções. A tela chama 87. `plataforma_emails` ganhou tela com a migração 88.

| Migração | O que muda |
|---|---|
| 74 | As mensagens dizem "final do link" no lugar de "endereço" |
| 75 | Envio de e-mail num lugar só, `email_enviar`, com limite e registro só de inclusão. Tabelas `email_parametro` e `email_envio` |
| 76 | Quem ganha conta ou senha nova recebe 1 aviso por e-mail, sem a senha |
| 77 | "Esqueci a senha" por código. Tabela `senha_codigo`, com 1 linha por conta |

A migração 78 está na produção desde 29/12/2026. Ela cria 2 índices únicos em `perfil` e muda 2 funções internas, `erro_de_gravacao` e `norm_rede`. As funções continuam 236.

| Migração | O que muda |
|---|---|
| 78 | O nome do perfil não se repete na mesma candidatura ou organização, sem contar maiúscula, acento e espaço a mais. "@@maria" grava "maria" |

A migração 79 está na produção desde 29/12/2026. Ela cria 1 função da tela, `plataforma_perfis`: são 237 funções, e a tela chama 88.

| Migração | O que muda |
|---|---|
| 79 | A administração da plataforma lê todos os perfis do lugar ao incluir um acesso, também os que ninguém usa. A resposta traz o nome e o tipo, sem as permissões |

As migrações 80 a 83 entraram em 30/12/2026. Elas criam 1 função da tela, `link_final_mudar`, e 4 internas: são 242 funções, e a tela chama 89.

| Migração | O que muda |
|---|---|
| 80 | O ano da eleição sai do cargo. `eleicao_proxima` é a única conta, e `listas_cadastro` entrega o ano de cada cargo à tela |
| 81 | O total de e-mails por dia não passa com pedidos simultâneos. "Esqueci a senha" ganha limite por origem |
| 82 | Quem já tem conta e ganha outro acesso recebe 1 aviso por e-mail |
| 83 | O final do link da candidatura, da Frente e do Partido muda depois de criado. O final antigo continua a abrir o convite |

A migração 84 entrou em 30/12/2026. Nenhuma função entra ou sai: são 242.

| Migração | O que muda |
|---|---|
| 84 | "Mudar dados" aceita o ano da eleição, do ano de hoje a 8 anos à frente. A regra está em `candidatura_gravar`, que serve à organização e à plataforma |

A migração 85 entrou em 30/12/2026. Ela cria 2 funções internas, `eleicao_faixa` e `eleicao_ano_ler`: são 244 funções, e a tela chama 89.

| Migração | O que muda |
|---|---|
| 85 | A criação e "Mudar dados" usam a mesma faixa do ano, de `eleicao_faixa`. `listas_cadastro` entrega a faixa à tela |

As migrações 86 a 88 entraram em 31/12/2026. Elas criam 2 tabelas e 5 funções internas, e 1 função sai: são 48 tabelas e 248 funções. A tela chama 90.

| Migração | O que muda |
|---|---|
| 86 | As sobras seguem a Resolução TSE nº 23.677/2021. `cadeiras_distribuir` é a única conta das cadeiras e diz a fase de cada uma. Os percentuais 10, 80 e 20 ficam em `regra_eleitoral`, com a fonte e a eleição em que começam a valer. `quociente_distribuir` sai |
| 87 | "Esqueci a senha": o pedido de origem que nunca entrou na conta não gasta o limite da pessoa. Tabela `conta_origem` |
| 88 | `plataforma_emails` ganha filtro, páginas e endereço mascarado. A tela é a janela "E-mails enviados" |

As migrações 89 e 90 entraram em 31/12/2026. Elas criam 1 tabela e 2 funções liberadas: são 49 tabelas e 250 funções. A tela chama 91.

| Migração | O que muda |
|---|---|
| 89 | Autorização curta para o código das telas restritas. Tabela `acesso_bilhete` |
| 90 | Código de senha: tentativa de outra origem não gasta as 5 de quem pediu |

### Modelo ER: relações entre todas as tabelas

As 43 tabelas da migração 73, com as 77 chaves estrangeiras, as 2 tabelas das migrações 86 e 87 e a da migração 89. Relações iguais entre as mesmas 2 tabelas aparecem 1 vez. As tabelas sem linha não têm chave estrangeira.

```mermaid
erDiagram
    campanha |o--o{ auditoria : ""
    campanha |o--o{ link : ""
    campanha |o--o{ membro : ""
    campanha |o--o{ perfil : ""
    campanha ||--o{ aliado : ""
    campanha ||--o{ cenario : ""
    campanha ||--o{ contato_feito : ""
    campanha ||--o{ gasto : ""
    campanha ||--o{ meta : ""
    campanha ||--o{ organizacao_campanha : ""
    campanha ||--o{ pedido_acesso : ""
    campanha ||--o{ pedido_titular : ""
    campanha ||--o{ pessoa : ""
    campanha ||--o{ pessoa_rede : ""
    campanha ||--o{ regiao : ""
    campanha ||--o{ resumo_dia : ""
    canal |o--o{ pessoa : ""
    cargo ||--o{ campanha : ""
    conta |o--o{ auditoria : ""
    conta |o--o{ conta : ""
    conta |o--o{ plataforma_admin : ""
    conta ||--o{ membro : ""
    conta ||--o{ conta_origem : ""
    sessao ||--o{ acesso_bilhete : ""
    conta ||--o{ sessao : ""
    conta ||--o| plataforma_admin : ""
    gasto ||--o{ pagamento : ""
    link |o--o{ consentimento : ""
    link |o--o{ pessoa : ""
    link ||--o{ link_dia : ""
    link ||--o{ pedido_acesso : ""
    membro |o--o{ auditoria : ""
    membro |o--o{ cenario : ""
    membro |o--o{ gasto : ""
    membro |o--o{ link : ""
    membro |o--o{ membro : ""
    membro |o--o{ meta : ""
    membro |o--o{ pagamento : ""
    membro |o--o{ pedido_acesso : ""
    membro |o--o{ pedido_titular : ""
    membro ||--o{ contato_feito : ""
    membro ||--o{ gasto : ""
    municipio |o--o{ aliado : ""
    municipio |o--o{ campanha : ""
    municipio ||--o{ pessoa : ""
    municipio ||--o{ regiao_municipio : ""
    municipio ||--o{ resumo_dia : ""
    organizacao |o--o{ auditoria : ""
    organizacao |o--o{ link : ""
    organizacao |o--o{ membro : ""
    organizacao |o--o{ perfil : ""
    organizacao ||--o{ organizacao_campanha : ""
    pais ||--o{ pessoa : ""
    partido |o--o{ campanha : ""
    partido |o--o{ organizacao : ""
    perfil |o--o{ link : ""
    perfil ||--o{ membro : ""
    perfil ||--o{ pedido_acesso : ""
    pessoa |o--o{ gasto : ""
    pessoa |o--o{ link : ""
    pessoa |o--o{ membro : ""
    pessoa |o--o{ pessoa : ""
    pessoa ||--o{ consentimento : ""
    pessoa ||--o{ contato_feito : ""
    pessoa ||--o{ pedido_acesso : ""
    pessoa ||--o{ pedido_titular : ""
    pessoa ||--o{ pessoa_rede : ""
    rede_social ||--o{ pessoa_rede : ""
    regiao |o--o{ membro : ""
    regiao |o--o{ regiao : ""
    regiao ||--o{ regiao_municipio : ""
    segmento |o--o{ pessoa : ""
    termo ||--o{ consentimento : ""
    tipo_gasto ||--o{ gasto : ""
    uf ||--o{ ddd : ""
    uf ||--o{ municipio : ""
    uf ||--o{ pessoa : ""
    entrada_espera
    gravacao_chave
    metrica
    palavra_reservada
    palavra_senha
    populacao_base
    regra_eleitoral
    tentativa
```

### Referência

| Tabela | Para que serve | Colunas | Chaves estrangeiras |
|---|---|---|---|
| `uf` | 27 unidades da federação | 4 | 0 |
| `ddd` | 67 códigos de área, com o estado | 2 | 1 |
| `municipio` | 5.571 municípios do IBGE, com a população da base em uso | 7 | 1 |
| `populacao_base` | Ano, fonte, endereço, data e soma de cada base da população. A de maior ano está em uso (migração 70) | 6 | 0 |
| `pais` | 33 países, com o código do telefone | 4 | 0 |
| `partido` | 30 partidos do TSE | 3 | 0 |
| `cargo` | 9 cargos, com a abrangência | 4 | 0 |
| `segmento` | 21 áreas de atuação | 3 | 0 |
| `canal` | 5 formas de chegada à rede | 2 | 0 |
| `rede_social` | 9 redes sociais, com a regra do identificador | 14 | 0 |
| `tipo_gasto` | 9 tipos de gasto | 3 | 0 |
| `palavra_reservada` | 42 palavras que não viram final de link de convite. São 50 com a migração 54 | 1 | 0 |
| `palavra_senha` | 1.611 palavras para a senha inicial | 2 | 0 |
| `metrica` | 11 números, com rótulo, medida e lista | 8 | 0 |
| `termo` | 3 textos de autorização, com a versão | 5 | 0 |
| `regra_eleitoral` | Percentuais das cadeiras, com a fonte e a eleição em que começam a valer. Hoje tem 1 linha: 10%, 80% e 20%, desde 2024 (migração 86) | 6 | 0 |

```mermaid
erDiagram
    uf {
        texto sigla PK
        texto cod_ibge
        texto nome
        texto regiao
    }
    ddd {
        texto ddd PK
        texto uf FK
    }
    municipio {
        texto cod_ibge PK
        texto nome
        texto nome_busca
        texto uf FK
        inteiro populacao
        texto regiao_imediata
        texto regiao_intermediaria
    }
    populacao_base {
        inteiro ano PK
        data publicada_em
        texto fonte
        texto endereco
        inteiro municipios
        inteiro soma
    }
    pais {
        texto iso2 PK
        texto nome
        texto ddi
        inteiro ordem
    }
    partido {
        texto sigla PK
        texto nome
        texto numero
    }
    cargo {
        texto chave PK
        texto nome
        texto abrangencia
        inteiro ordem
    }
    segmento {
        texto chave PK
        texto nome
        inteiro ordem
    }
    canal {
        texto chave PK
        texto nome
    }
    rede_social {
        texto chave PK
        texto nome
        texto prefixo
        texto padrao
        booleano minusculo
        texto url_modelo
        texto url_regex
        texto_lista dominios
        texto regra_texto
        texto dica
        texto exemplo
        texto fonte_regra
        inteiro ordem
        booleano ativa
    }
    tipo_gasto {
        texto chave PK
        texto nome
        inteiro ordem
    }
    palavra_reservada {
        texto palavra PK
    }
    palavra_senha {
        inteiro ordem PK
        texto palavra
    }
    metrica {
        texto chave PK
        texto rotulo
        texto medida
        texto cor
        texto lista
        texto_lista contextos
        texto descricao
        inteiro ordem
    }
    termo {
        texto tipo PK
        inteiro versao PK
        texto texto
        texto situacao
        data_hora vigente_desde
    }
    uf ||--o{ ddd : "uf"
    uf ||--o{ municipio : "uf"
```

### Quem comanda, login e acesso

| Tabela | Para que serve | Colunas | Chaves estrangeiras |
|---|---|---|---|
| `conta` | Login próprio, com a senha em hash | 12 | 1 |
| `sessao` | Sessão aberta. Guarda só o hash do código | 7 | 1 |
| `conta_origem` | Origens que já entraram em cada conta, só o hash. A linha sem uso há 180 dias sai na próxima entrada (migração 87) | 3 | 1 |
| `acesso_bilhete` | Autorizações de 60 segundos para o código das telas restritas, só o hash. A vencida sai no pedido seguinte (migração 89) | 3 | 1 |
| `plataforma_admin` | Contas que administram a plataforma | 3 | 2 |
| `entrada_espera` | Espera por origem e e-mail depois de senha errada | 5 | 0 |
| `gravacao_chave` | Chaves usadas em 24 horas, para não gravar 2 vezes | 3 | 0 |
| `tentativa` | Contagem das chamadas públicas por origem | 4 | 0 |
| `organizacao` | Partido ou Frente, e o que aparece dela | 11 | 1 |
| `campanha` | Candidatura: cargo, lugar, texto do convite e situação | 17 | 3 |
| `organizacao_campanha` | Ligação da candidatura com a organização | 5 | 2 |
| `perfil` | O que cada perfil abre e pode fazer | 12 | 2 |
| `membro` | Acesso de 1 conta a 1 candidatura ou organização | 10 | 7 |
| `pedido_acesso` | Pedido feito pelo link de equipe | 12 | 6 |
| `auditoria` | Histórico, só de inclusão | 10 | 4 |

```mermaid
erDiagram
    conta {
        uuid id PK
        texto email
        texto nome
        texto senha_hash
        booleano trocar_senha
        booleano ativo
        inteiro falhas
        data_hora bloqueada_ate
        data_hora ultimo_acesso
        uuid criada_por FK
        data_hora criada_em
        texto nome_exibicao
    }
    sessao {
        texto token_hash PK
        uuid conta_id FK
        data_hora criada_em
        data_hora usada_em
        data_hora expira_em
        data_hora encerrada_em
        texto origem_hash
    }
    plataforma_admin {
        uuid conta_id PK,FK
        data_hora criada_em
        uuid criada_por FK
    }
    entrada_espera {
        texto origem_hash PK
        texto email_hash PK
        inteiro falhas
        data_hora ate
        data_hora quando
    }
    gravacao_chave {
        texto chave_hash PK
        texto dono PK
        data_hora quando
    }
    tentativa {
        texto origem_hash PK
        texto funcao PK
        data_hora janela PK
        inteiro quantas
    }
    organizacao {
        uuid id PK
        texto tipo
        texto nome
        texto partido_sigla FK
        texto exibicao
        texto marca_nome
        texto marca_logo
        texto responsavel_nome
        texto slug
        booleano ativo
        data_hora criado_em
    }
    campanha {
        uuid id PK
        texto nome
        texto nome_urna
        texto cargo FK
        texto numero
        texto partido_sigla FK
        inteiro eleicao_ano
        texto_lista ufs
        texto municipio_cod FK
        texto slug
        inteiro meta_pessoas
        texto_lista niveis_regiao
        texto_lista campos_cadastro
        texto situacao
        data_hora criado_em
        data meta_ate
        texto convite_texto
    }
    organizacao_campanha {
        uuid organizacao_id PK,FK
        uuid campanha_id PK,FK
        data desde
        data ate
        texto situacao
    }
    perfil {
        uuid id PK
        uuid campanha_id FK
        uuid organizacao_id FK
        texto nome
        texto tipo
        texto_lista destinos
        booleano ver_dados_pessoais
        booleano editar
        booleano financeiro
        booleano so_propria_rede
        booleano preso_a_regiao
        booleano fixo
    }
    membro {
        uuid id PK
        uuid usuario FK
        uuid campanha_id FK
        uuid organizacao_id FK
        uuid perfil_id FK
        uuid regiao_id FK
        uuid pessoa_id FK
        uuid criado_por FK
        booleano ativo
        data_hora criado_em
    }
    pedido_acesso {
        uuid id PK
        uuid campanha_id FK
        uuid pessoa_id FK
        texto link_slug FK
        uuid perfil_id FK
        texto email
        booleano ja_estava
        data_hora pedido_em
        texto situacao
        data_hora decidido_em
        uuid decidido_por FK
        uuid membro_id FK
    }
    auditoria {
        inteiro id PK
        data_hora quando
        uuid membro FK
        uuid campanha_id FK
        uuid organizacao_id FK
        texto acao
        texto alvo_tipo
        texto alvo_id
        json detalhe
        uuid conta_id FK
    }
    conta |o--o{ conta : "criada_por"
    conta ||--o{ sessao : "conta_id"
    conta ||--o| plataforma_admin : "conta_id"
    conta |o--o{ plataforma_admin : "criada_por"
    partido |o--o{ organizacao : "partido_sigla"
    cargo ||--o{ campanha : "cargo"
    municipio |o--o{ campanha : "municipio_cod"
    partido |o--o{ campanha : "partido_sigla"
    campanha ||--o{ organizacao_campanha : "campanha_id"
    organizacao ||--o{ organizacao_campanha : "organizacao_id"
    campanha |o--o{ perfil : "campanha_id"
    organizacao |o--o{ perfil : "organizacao_id"
    campanha |o--o{ membro : "campanha_id"
    membro |o--o{ membro : "criado_por"
    organizacao |o--o{ membro : "organizacao_id"
    perfil ||--o{ membro : "perfil_id"
    pessoa |o--o{ membro : "pessoa_id"
    regiao |o--o{ membro : "regiao_id"
    conta ||--o{ membro : "usuario"
    campanha ||--o{ pedido_acesso : "campanha_id"
    membro |o--o{ pedido_acesso : "decidido_por"
    link ||--o{ pedido_acesso : "link_slug"
    membro |o--o{ pedido_acesso : "membro_id"
    perfil ||--o{ pedido_acesso : "perfil_id"
    pessoa ||--o{ pedido_acesso : "pessoa_id"
    campanha |o--o{ auditoria : "campanha_id"
    conta |o--o{ auditoria : "conta_id"
    membro |o--o{ auditoria : "membro"
    organizacao |o--o{ auditoria : "organizacao_id"
```

### Pessoas, rede e convites

| Tabela | Para que serve | Colunas | Chaves estrangeiras |
|---|---|---|---|
| `pessoa` | Cadastro por candidatura, com o lugar na rede. Desde a migração 72, a data de nascimento, a rua, o número, o complemento, o bairro, o título, a zona e a seção ficam vazios | 35 | 9 |
| `pessoa_rede` | Redes sociais da pessoa | 6 | 3 |
| `consentimento` | Autorizações, com a versão do texto e as datas | 8 | 3 |
| `contato_feito` | Contatos registrados pela equipe | 7 | 3 |
| `pedido_titular` | Pedidos do titular dos dados | 9 | 3 |
| `link` | Convites. O final do link é único em toda a plataforma, também o antigo. A linha do final antigo aponta para o atual | 14 | 6 |
| `link_dia` | Visitas e cadastros por convite e por dia | 4 | 1 |

```mermaid
erDiagram
    pessoa {
        uuid id PK
        inteiro seq
        uuid campanha_id FK
        texto nome
        texto nome_busca
        texto pais_iso2 FK
        texto celular_e164
        data_hora celular_confirmado_em
        texto email
        bytes cpf_cifrado
        texto cpf_hash
        data nascimento
        texto segmento FK
        texto cep
        texto logradouro
        texto numero
        booleano sem_numero
        texto complemento
        texto bairro
        texto municipio_cod FK
        texto uf FK
        texto titulo_eleitor
        texto zona
        texto secao
        texto papel
        uuid indicado_por FK
        caminho caminho
        inteiro nivel
        uuid fonte_inicial FK
        texto canal FK
        texto link_slug FK
        texto situacao
        data_hora entrada_em
        data_hora removido_em
        texto nome_exibicao
    }
    pessoa_rede {
        uuid id PK
        uuid campanha_id FK
        uuid pessoa_id FK
        texto rede FK
        texto identificador
        data_hora criado_em
    }
    consentimento {
        uuid id PK
        uuid pessoa_id FK
        texto tipo FK
        inteiro termo_versao FK
        data_hora aceito_em
        texto link_slug FK
        texto origem_hash
        data_hora revogado_em
    }
    contato_feito {
        uuid id PK
        uuid campanha_id FK
        uuid pessoa_id FK
        uuid por_membro FK
        texto tipo
        texto resultado
        data_hora quando
    }
    pedido_titular {
        uuid id PK
        uuid campanha_id FK
        uuid pessoa_id FK
        texto tipo
        data_hora pedido_em
        data_hora prazo_em
        data_hora atendido_em
        uuid atendido_por FK
        texto origem_hash
    }
    link {
        texto slug PK
        uuid campanha_id FK
        uuid organizacao_id FK
        uuid dono_pessoa FK
        texto tipo
        texto rotulo
        uuid perfil_id FK
        data_hora validade
        booleano ativo
        uuid criado_por FK
        data_hora criado_em
        texto repetido_nome
        texto repetido_celular_hash
        texto atual FK
    }
    link_dia {
        texto slug PK,FK
        data dia PK
        inteiro visitas
        inteiro cadastros
    }
    campanha ||--o{ pessoa : "campanha_id"
    canal |o--o{ pessoa : "canal"
    pessoa |o--o{ pessoa : "fonte_inicial"
    pessoa |o--o{ pessoa : "indicado_por"
    link |o--o{ pessoa : "link_slug"
    municipio ||--o{ pessoa : "municipio_cod"
    pais ||--o{ pessoa : "pais_iso2"
    segmento |o--o{ pessoa : "segmento"
    uf ||--o{ pessoa : "uf"
    campanha ||--o{ pessoa_rede : "campanha_id"
    pessoa ||--o{ pessoa_rede : "pessoa_id"
    rede_social ||--o{ pessoa_rede : "rede"
    link |o--o{ consentimento : "link_slug"
    pessoa ||--o{ consentimento : "pessoa_id"
    termo ||--o{ consentimento : "tipo e termo_versao"
    campanha ||--o{ contato_feito : "campanha_id"
    pessoa ||--o{ contato_feito : "pessoa_id"
    membro ||--o{ contato_feito : "por_membro"
    membro |o--o{ pedido_titular : "atendido_por"
    campanha ||--o{ pedido_titular : "campanha_id"
    pessoa ||--o{ pedido_titular : "pessoa_id"
    campanha |o--o{ link : "campanha_id"
    membro |o--o{ link : "criado_por"
    pessoa |o--o{ link : "dono_pessoa"
    organizacao |o--o{ link : "organizacao_id"
    perfil |o--o{ link : "perfil_id"
    link ||--o{ link_dia : "slug"
    link |o--o{ link : "atual"
```

### Território e operação

| Tabela | Para que serve | Colunas | Chaves estrangeiras |
|---|---|---|---|
| `regiao` | Regiões da candidatura, em até 3 níveis | 6 | 2 |
| `regiao_municipio` | Municípios de cada região | 3 | 2 |
| `meta` | Metas de pessoas, com o prazo | 9 | 2 |
| `gasto` | Gastos combinados | 11 | 5 |
| `pagamento` | Pagamentos de cada gasto | 8 | 2 |
| `aliado` | Aliados e a força do apoio | 10 | 2 |
| `cenario` | Cenários de votos guardados | 9 | 2 |
| `resumo_dia` | Parada desde a migração 41: ninguém lê nem grava | 5 | 2 |

```mermaid
erDiagram
    regiao {
        uuid id PK
        uuid campanha_id FK
        texto nome
        inteiro nivel
        uuid pai FK
        texto cor
    }
    regiao_municipio {
        uuid regiao_id PK,FK
        texto municipio_cod PK,FK
        booleano excecao
    }
    meta {
        uuid id PK
        uuid campanha_id FK
        texto alvo_tipo
        texto alvo_id
        inteiro pessoas
        data ate
        uuid criado_por FK
        data_hora criado_em
        data_hora removido_em
    }
    gasto {
        uuid id PK
        uuid campanha_id FK
        uuid pessoa_id FK
        texto tipo_gasto FK
        numero valor_combinado
        texto contrato_arquivo
        booleano lancado_spce
        uuid registrado_por FK
        uuid aprovado_por FK
        data_hora aprovado_em
        data_hora criado_em
    }
    pagamento {
        uuid id PK
        uuid gasto_id FK
        data data
        numero valor
        texto forma
        texto comprovante_arquivo
        uuid registrado_por FK
        data_hora criado_em
    }
    aliado {
        uuid id PK
        uuid campanha_id FK
        texto nome
        texto cargo
        texto municipio_cod FK
        inteiro base
        texto forca
        texto relacao
        data_hora criado_em
        data_hora removido_em
    }
    cenario {
        uuid id PK
        uuid campanha_id FK
        texto tipo
        texto nome
        json parametros
        uuid criado_por FK
        data_hora criado_em
        data_hora mudado_em
        data_hora removido_em
    }
    resumo_dia {
        uuid campanha_id PK,FK
        data dia PK
        texto municipio_cod PK,FK
        inteiro entradas
        inteiro confirmados
    }
    campanha ||--o{ regiao : "campanha_id"
    regiao |o--o{ regiao : "pai"
    municipio ||--o{ regiao_municipio : "municipio_cod"
    regiao ||--o{ regiao_municipio : "regiao_id"
    campanha ||--o{ meta : "campanha_id"
    membro |o--o{ meta : "criado_por"
    membro |o--o{ gasto : "aprovado_por"
    campanha ||--o{ gasto : "campanha_id"
    pessoa |o--o{ gasto : "pessoa_id"
    membro ||--o{ gasto : "registrado_por"
    tipo_gasto ||--o{ gasto : "tipo_gasto"
    gasto ||--o{ pagamento : "gasto_id"
    membro |o--o{ pagamento : "registrado_por"
    campanha ||--o{ aliado : "campanha_id"
    municipio |o--o{ aliado : "municipio_cod"
    campanha ||--o{ cenario : "campanha_id"
    membro |o--o{ cenario : "criado_por"
    campanha ||--o{ resumo_dia : "campanha_id"
    municipio ||--o{ resumo_dia : "municipio_cod"
```

### Modelo físico

O modelo físico são os arquivos SQL do repositório:

| Pasta | Conteúdo |
|---|---|
| `banco/migracoes` | 90 migrações, em ordem |
| `banco/voltas` | 90 voltas, 1 por migração |
| `banco/cargas` | 4 cargas de referência |
| `banco/exemplo` | Dados fictícios, só para teste local. Nunca entram na produção |

O contrato entre a tela e o banco está em `banco/LEIA-ME.md`. O contrato pronto é a versão 23, que também está na produção desde 31/12/2026.

## Funções do banco, por área

A tela só chama estas 91 funções. Uma função usada em mais de 1 área aparece na primeira.

| Área | Lê | Registra | Grava |
|---|---|---|---|
| Convite público | `listas_cadastro`, `municipios_buscar` | `convite_abrir` | `convite_cadastrar`, `titular_pedir` |
| Entrada e conta | `conta_minha`, `meus_acessos` | `entrar`, `sair`, `acesso_abrir` | `senha_trocar`, `conta_nome_mudar`, `senha_codigo_pedir`, `senha_codigo_usar` |
| Hoje | `inicio`, `pessoas_listar`, `metricas` | nenhuma | nenhuma |
| Rede | `rede_abrir`, `rede_de_fora`, `mapa_dados`, `populacao_listar`, `liderancas_listar`, `regiao_listar`, `pessoa_abrir` | `titular_listar` | `regiao_criar`, `regiao_mudar`, `regiao_municipio_incluir`, `regiao_municipio_tirar`, `pessoa_acao`, `pessoa_trocar_indicador`, `titular_atender` |
| Convites | `slug_livre`, `link_listar`, `link_dias` | nenhuma | `link_criar`, `link_mudar`, `link_final_mudar`, `link_desativar`, `link_reativar` |
| Gestão da candidatura | `gestao_resumo`, `equipe_listar`, `equipe_pedido_listar`, `perfil_listar`, `meta_listar`, `cenario_listar`, `cenario_calcular`, `aliado_listar`, `gasto_listar`, `planilhas_contar`, `historico_listar`, `campanha_abrir` | `planilha`, `planilha_pagina` | `equipe_incluir`, `equipe_mudar`, `equipe_senha_nova`, `equipe_pedido_aprovar`, `equipe_pedido_recusar`, `perfil_criar`, `perfil_mudar`, `meta_gravar`, `meta_tirar`, `cenario_gravar`, `cenario_tirar`, `aliado_gravar`, `aliado_tirar`, `gasto_incluir`, `gasto_mudar`, `gasto_aprovar`, `pagamento_incluir`, `campanha_ajustar`, `organizacao_campanha_incluir` |
| Organização: Partido e Frente | `organizacao_resumo` | nenhuma | `organizacao_candidatura_criar`, `organizacao_candidatura_ajustar`, `plataforma_candidatura_mudar`, `organizacao_ajustar` |
| Plataforma | `plataforma_resumo`, `plataforma_acessos`, `plataforma_perfis`, `plataforma_historico`, `plataforma_emails` | `plataforma_planilha` | `plataforma_organizacao_criar`, `plataforma_organizacao_mudar`, `plataforma_admin_incluir`, `plataforma_admin_tirar`, `plataforma_senha_nova`, `plataforma_acesso_incluir`, `plataforma_acesso_tirar` |

Soma: 35 leem, 8 leem e registram a chamada, e 48 gravam. São 91 funções. O servidor da web chama mais 1, `acesso_conferir`.

As outras 158 funções são internas: regra de formato, conta de números, permissão, gatilho, envio de e-mail e registro no Histórico. O público não consegue chamá-las.

10 funções funcionam sem login: `convite_abrir`, `convite_cadastrar`, `listas_cadastro`, `municipios_buscar`, `titular_pedir`, `entrar`, `sair`, `senha_codigo_pedir`, `senha_codigo_usar` e `acesso_conferir`, que só responde sim ou não.

## Segurança

### Sessão própria

| Item | Regra |
|---|---|
| Senha | De 10 a 72 caracteres, com 1 letra e 1 número no mínimo. Hash bcrypt |
| Senha inicial | 4 palavras e 2 dígitos, sorteados. Aparece 1 vez. A pessoa troca na primeira entrada |
| Código da sessão | 64 caracteres. O banco guarda só o SHA-256 dele |
| Validade | 12 horas sem uso ou 7 dias, o que vier antes |
| Senha errada | A partir do 5º erro seguido, espera de 1, 2, 4, 8 e até 15 minutos |
| Resposta | A mesma para e-mail que não existe, senha errada e conta desligada |

A espera é do par origem e e-mail, desde a migração 44.

### Senha por código

| Item | Regra |
|---|---|
| Código | 6 números sorteados no banco. Vale 15 minutos, serve 1 vez e aceita 5 tentativas da origem que o pediu. As outras origens têm 3 cada uma e 5 no total, à parte. Contra 1 código são 10 tentativas no máximo. Vale só o último pedido |
| O que o banco guarda | O hash bcrypt do código, nunca o código |
| Resposta ao pedido | A mesma, e no mesmo tempo mínimo de 0,6 segundo, para e-mail com e sem conta, dentro e fora do limite |
| Limite por origem | 2 códigos por hora e 3 por dia, da mesma origem para o mesmo e-mail |
| Limite da pessoa | 3 por hora e 6 por dia, só com pedidos de origem que já entrou na conta. A origem sem uso há 180 dias deixa de valer na próxima entrada |
| Limite das origens novas | Teto de 6 por dia por conta, somadas todas as origens que nunca entraram nela. Não conta no limite da pessoa |
| O que o limite não cobre | Quem pede de um aparelho novo divide o teto das origens novas com quem pede de fora. Pessoas na mesma rede contam como 1 origem. Quem pede o código numa rede e o usa em outra conta como outra origem |
| Senha gravada | Todas as sessões da conta terminam. O Histórico registra o pedido, a falha e o uso |

### Envio de e-mail

| Item | Regra |
|---|---|
| Quem envia | `email_enviar`, a única função que chama o Resend. O pedido sai pelo `pg_net`, depois que a gravação termina |
| Chave | No cofre do banco (Vault). Nenhuma função aberta a devolve, e a web não a conhece |
| Destino | O banco só aceita o endereço do Resend ou o deste computador, para a prova local |
| Limites | 3 por hora e 6 por dia para cada destinatário; 80 por dia no total. O plano grátis aceita 100 por dia |
| Pedidos simultâneos | 1 trava de transação para o total: conta e registro acontecem 1 de cada vez. O total não passa do limite |
| Registro | `email_envio`, só de inclusão, com o hash do destinatário. Não guarda corpo, código nem e-mail |
| Conferência da resposta | A cada 30 minutos, por tarefa do `pg_cron`, e quando o administrador abre "E-mails enviados" |
| Consulta | Gestão da plataforma, "E-mails enviados": só o dono da plataforma, só leitura. O endereço sai com a 1ª letra e o domínio. O texto e o código não existem no registro |
| Conteúdo | Sem senha, sem imagem e sem nome de pessoa. Só o aviso de acesso novo cita o lugar e o perfil. Ele não cita a organização com exibição "Nada" nem o perfil com a permissão financeira |
| Sem a chave | A tela manda pedir a senha nova à equipe, como antes |

### Permissão por perfil, no banco

1. Toda função com login confere a sessão, o acesso e o perfil antes de responder.
2. O perfil marca os destinos e 3 permissões: ver dados pessoais, editar e financeiro. A partir da migração 53, `meus_acessos` devolve as 3 e diz se o perfil é preso à própria rede ou à região. A tela lê a resposta em 1 lugar só, `web/js/permissoes.js`. A partir da migração 68, `financeiro` só vem para quem tem a permissão.
3. Quem não é Acesso total não dá perfil maior que o próprio.
4. O perfil preso à própria rede ou a uma região só recebe a parte dele.
5. Só o Acesso total dá a permissão financeira. Ela não combina com área restrita: o banco recusa. Quem não a tem não recebe campo, contagem, nome de perfil, linha do Histórico nem texto de erro que diga que gastos existem (migrações 68 e 69).
6. O código da tela Gastos fica em `web/js/total/`. Ele não é arquivo do site. O servidor só o entrega a quem o banco confirma, com uma autorização de 60 segundos presa à sessão. Sem ela, ou com o banco fora do ar, a resposta é a de um endereço que não existe. Nenhum arquivo público cita a seção: `montar.mjs` recusa o pacote que citar.
5. A organização abre as candidaturas dela. O administrador da plataforma vê números e histórico, mas não vê ficha de apoiador onde não é membro.

### Chave única por gravação

Cada ação da pessoa leva 1 chave. O banco guarda o hash dela por 24 horas e recusa a repetição. A gravação que falha solta a chave.

### Origem e limite de chamadas

A origem é o endereço que a Cloudflare informa em `cf-connecting-ip`. O banco guarda só o hash.

| Função pública | Limite por origem em 10 minutos |
|---|---:|
| `convite_abrir` | 120 |
| `convite_cadastrar` | 20 |
| `entrar` | 30 |
| `listas_cadastro` | 60 |
| `municipios_buscar` | 300 |
| `titular_pedir` | 10 |
| `senha_codigo_pedir` | 10 |
| `senha_codigo_usar` | 30 |

A coordenação provou em produção, em 26/12/2026, que uma origem inventada não vale:

| Chamada a `convite_abrir` | Resultado |
|---|---|
| 1 sem cabeçalho e 2 com `x-forwarded-for` inventado, cada um com um valor | As 3 caíram na mesma origem: 1 linha em `tentativa`, com 3 chamadas |
| 1 com `cf-connecting-ip` inventado | A Cloudflare recusou com 403 (erro 1000), antes do banco |

### LGPD

| Direito ou dever | Como o sistema atende |
|---|---|
| Autorização por finalidade | 1 caixa por finalidade, nunca já marcada, com a versão do texto e a data |
| Parar as mensagens | Vale na hora, pelo link da própria pessoa. Vale também quando a equipe grava "Pediu para sair" (migração 67) |
| Guardar só o que se usa | Desde a migração 72, o convite não pede nem guarda data de nascimento, rua, número, bairro nem título de eleitor |
| Apagar o cadastro | Pedido com prazo de 48 horas. O banco apaga nome, celular, e-mail, CPF, nascimento, endereço, título e redes |
| Rede preservada | O lugar da pessoa removida continua, sem dado que a identifique |
| Quem vê o cadastro | O convite diz o nome de quem guarda e vê. Com a exibição em "nada", diz "a coordenação da candidatura" |
| Acesso mínimo | Sem a permissão, nenhuma resposta traz nome, celular, e-mail, endereço, rede social ou link pessoal |
| CPF | Cifrado, com a chave no cofre do banco |
| Registro | O Histórico só aceita inclusão |

### Página

| Cabeçalho | Efeito |
|---|---|
| `Content-Security-Policy` | Só scripts da própria origem. Os 2 scripts embutidos entram pelo hash |
| `Strict-Transport-Security` | O navegador só usa conexão cifrada |
| `X-Content-Type-Options` | O navegador não adivinha o tipo do arquivo |
| `Referrer-Policy` | Outro site não recebe o caminho completo |
| `Permissions-Policy` | Câmera, microfone, localização, pagamento e USB desligados |
| `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy` | Outro site não alcança a janela nem os arquivos |
| `X-Robots-Tag` | O buscador não guarda nem mostra a página. Cada página repete a regra em `<meta name="robots">` |

O `robots.txt` não bloqueia nada. O buscador só obedece ao `noindex` se puder ler a página.

## Aplicativo instalável

| Peça | Regra |
|---|---|
| Manifesto | Nome, 16 ícones, 5 telas e 4 atalhos |
| Alcance | Só `/app/`. O convite abre no navegador |
| Service worker | Guarda os arquivos da casca. Nenhuma resposta do banco entra no cache |
| Versão nova | A pessoa vê o aviso e decide quando atualizar |
| Sem internet | Tela própria, sem número guardado |
| Emergência | `web/app/versao.json` desliga o service worker em todos os aparelhos |

## Tecnologias Utilizadas

| Tecnologia | Versão | Para quê |
|---|---|---|
| HTML, CSS e JavaScript em módulos | padrões do navegador | Todas as telas, sem framework |
| qrcode-generator | 2.0.4 | QR do convite |
| Geist | 1.9.2 | Fonte única |
| Postgres | 17 | Banco |
| Extensões `pgcrypto`, `ltree`, `pg_trgm` e `unaccent` | as do Supabase | Hash e cifra, caminho da rede, busca por parte do nome, busca sem acento |
| Cloudflare Workers | plano grátis | Hospedagem e rotas |
| Wrangler | 4.86.0 | Publicação |
| Resend | plano grátis | Envio de e-mail |
| Extensões `pg_net`, `pg_cron` e `supabase_vault` | as do Supabase | Pedido de envio, conferência da resposta e cofre da chave |
| ViaCEP | serviço público | Cidade pelo CEP |

As 2 dependências que vão ao ar, a biblioteca do QR e a fonte, são cópias locais. A página não usa CDN.

## Hospedagem

| Item | Valor |
|---|---|
| Endereço principal | <https://multipliqueai.com.br> |
| Endereço com `www` | 301 para o principal, com o mesmo caminho e a mesma consulta |
| Endereço antigo | <https://multiplica.bruno-ls.workers.dev>. Continua no ar e não redireciona |
| Versão no ar em 28/12/2026 | Commit `50d2783` |
| Versão anterior | `a0e70594-6380-4f21-a6e0-b6b16edc92c6`, commit `f0b5640` |
| Pacote do ramo `fecho-b13` | 186 arquivos, 6.866,1 KB, dos quais 600,3 KB do modo exemplo |
| Limite do servidor de rotas | 100.000 chamadas por dia. Arquivo estático não conta |
| O que gasta chamada | 1 por convite aberto, 1 por endereço curto e 1 por página aberta (entrada e app). CSS, JS, imagem, fonte e dado não gastam |
| Ao passar do limite | O convite, a entrada e o app param até as 21h de Brasília. Não há cobrança |
| Domínio próprio | No ar desde 28/12/2026 |
| O que pertence a cada endereço | Sessão, tema e aplicativo instalado. Quem passa ao endereço novo entra e instala de novo |

Publicação e volta em `publicacao/LEIA-ME.md`.

## Qualidade de Software

A avaliação segue as características da ISO/IEC 25010. Cada linha traz uma medida já feita.

| Característica | Métrica | Meta | Medido | Fonte |
|---|---|---|---|---|
| Adequação funcional | Requisitos funcionais com código pronto | 60 de 60 | 58 de 60 | Documento 07 |
| Adequação funcional | Números da tela iguais à conta feita por outro caminho | 0 diferença | 0 em 509 conferências | `numeros.py`, 26/12/2026 |
| Desempenho | Tempo até a tela Hoje ficar pronta, com rede e CPU reduzidas e dados de exemplo | sem meta fixada | 2.326 ms | `tempo.py`, 24/12/2026 |
| Desempenho | Tempo da função `inicio` com 30.000 pessoas, em Postgres local | teto de 3.000 ms do banco | 149,4 ms, mediana | `banco/LEIA-ME.md`, 11.2 |
| Desempenho | Primeira carga do app, compactada | sem meta fixada | 151.216 bytes | `peso.py`, 24/12/2026 |
| Compatibilidade | Larguras sem rolagem lateral, corte ou sobreposição | 0 problema | 0 em 2.016 telas | `larguras.py`, 24/12/2026 |
| Usabilidade | Contraste do texto e das bordas nos 2 temas | 4,5:1 no texto | 0 de 504 pares abaixo do mínimo | `contraste.py`, 24/12/2026 |
| Usabilidade | Problema de acessibilidade grave ou sério, pelo axe-core | 0 | 0 em 67 telas e janelas, 2 larguras, 2 temas | `navegador.py`, 26/12/2026 |
| Usabilidade | Erros no relatório do PWABuilder | 0 | 0 erro e 0 aviso | Relatório de 24/12/2026 |
| Confiabilidade | Registros depois de 2 envios da mesma gravação | 1 | 1 | Prova real, passo da queda |
| Segurança | Vazamento na sonda de função por perfil | 0 | 0 em 1.769 chamadas | Prova real, 26/12/2026 |
| Segurança | Violação da política de conteúdo da página | 0 | 0 em 2.338 casos | Navegador com a CSP, 27/12/2026 |
| Manutenibilidade | Funções liberadas com requisito ligado | 83 de 83 | 83 de 83 | Matriz do documento 02 |
| Portabilidade | Migrações com volta | 63 de 63 | 63 de 63 | `banco/voltas` |

Sem medida até 26/12/2026: uso em Android e iPhone reais, Safari, Firefox e tempo da produção.

### Tempo com rede grande

Mediana em milissegundos, em Postgres 17 local, com 30.000 pessoas fictícias e perfil Acesso total.

| Função | Migração 41 | Migração 50 |
|---|---:|---:|
| `inicio` | 148,6 | 149,4 |
| `pessoas_listar` | 20,4 | 19,6 |
| `mapa_dados` | 36,2 | 36,9 |
| `rede_abrir` | 133,1 | 130,0 |
| `liderancas_listar` | 187,6 | 185,6 |
| `planilha` de pessoas, inteira | 2.166,4 | 1.496,8 |

Com as migrações 51 a 55, em medição própria de 26/12/2026 e sem pedido aberto, `inicio` leva 140,9 ms, contra 139,7 ms na migração 50. `meus_acessos` leva 3,0 ms, contra 2,7 ms. A conta nova, dos pedidos de acesso, leva de 1,14 a 2,20 ms.

As 8 funções mudadas pelas migrações 56 a 58 levam de 0,8 a 1,2 ms, antes e depois. A maior diferença é de 0,138 ms.

Com as migrações 67 a 73 e 31.500 pessoas, `inicio` leva 114,1 ms, contra 117,2 ms na migração 66. `pessoas_listar` leva 10,7 ms nas 2. A planilha de pessoas inteira leva 1.050,8 ms, contra 1.033,3 ms. A medida é de 28/12/2026, em outra sessão da máquina: compare só os 2 lados entre si.

Com 100.000 pessoas, a planilha inteira leva 5.496,7 ms e passa do teto de 3 segundos. Por isso a tela baixa em páginas de 10.000 linhas. A 1ª página de pessoas leva 696,2 ms.
