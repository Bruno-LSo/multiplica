# Projeto de Interface

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 04. Projeto de Interface | 2.6 | 02/01/2027 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 26/12/2026 | Bruno-LSO | Web da versão 8 no ar |
| 1.2 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi. Todas as capturas refeitas em 28/12/2026 |
| 1.3 | 28/12/2026 | Bruno-LSO | "Esqueci a senha" por código: fluxo e 2 capturas novas |
| 1.4 | 29/12/2026 | Bruno-LSO | Pé fixo da janela e foco ao trocar de passo; capturas das telas mudadas |
| 1.5 | 29/12/2026 | Bruno-LSO | Só o miolo rola; capturas com o vidro novo |
| 1.6 | 30/12/2026 | Bruno-LSO | Convite em passos na tela baixa; capturas das telas mudadas |
| 1.7 | 30/12/2026 | Bruno-LSO | Ano da eleição em Nova candidatura e janela Mudar o final do link; capturas novas |
| 1.8 | 30/12/2026 | Bruno-LSO | Capturas das telas mudadas no ramo `fecho-b18` |
| 1.9 | 30/12/2026 | Bruno-LSO | Janela Mudar dados com o ano da eleição e etiquetas de filtro em 1 linha |
| 2.0 | 30/12/2026 | Bruno-LSO | Hoje em janela baixa, Gastos com filtro e ajuda nova do ano em Mudar dados |
| 2.1 | 30/12/2026 | Bruno-LSO | Hoje em tela larga e baixa |
| 2.2 | 31/12/2026 | Bruno-LSO | Fase de cada cadeira em Cenários e janela E-mails enviados |
| 2.3 | 31/12/2026 | Bruno-LSO | Seta nos títulos que abrem em Cenários e filtros da janela E-mails enviados. 2 capturas novas |
| 2.4 | 31/12/2026 | Bruno-LSO | Data das capturas: parte delas é posterior a 28/12/2026 |
| 2.5 | 31/12/2026 | Bruno-LSO | 2 capturas de Hoje refeitas, com a seta de "Ver os dias" |
| 2.6 | 02/01/2027 | Bruno-LSO | Entrada em 1 cartão no centro e convite em passos quando não cabe. Capturas da entrada, das senhas, do convite, de Sem conexão e da página que não existe refeitas |

## Visão geral

A aplicação tem 4 páginas: convite, entrada, app e tela sem conexão. O app tem no máximo 4 destinos na barra: Hoje, Rede, Convites e Gestão. A busca e a conta ficam no topo.

Todas as capturas usam dados fictícios. Elas foram refeitas em 28/12/2026, no ramo `fecho-b11`, com o modo exemplo. As telas que mudaram muito depois disso têm captura mais nova.

As telas foram desenhadas direto em código, sobre um visual aprovado pelo dono do produto em 23/12/2026. Não há wireframe separado.

## Diagrama de Fluxo

### Convite público

```mermaid
flowchart LR
    L[Link do convite] --> R{Endereço existe?}
    R -->|não é um endereço válido| N[Página não existe]
    R -->|sim| C[Convite]
    C -->|link pausado ou vencido| AV[Aviso na própria página]
    C -->|link de candidatura| AF[Aviso: usar em Gestão, Frente]
    C --> F[Cadastro em 1 tela]
    F --> P[Pronto: link próprio, WhatsApp e QR]
    F -->|link de equipe| PE[Pronto: a equipe confirma o acesso]
    C --> M[Meus dados]
    M --> S1[Parar mensagens]
    M --> S2[Apagar o cadastro]
```

### Entrada

```mermaid
flowchart LR
    E[Entrar] -->|senha errada 5 vezes| W[Espera com contagem]
    W --> E
    E -->|esqueci a senha| Q[Digitar o e-mail]
    Q -->|código de 6 números por e-mail| N[Digitar o código e a senha nova]
    Q -->|servidor sem envio de e-mail| P[Orientação: pedir senha nova à equipe]
    N --> A
    E -->|primeira entrada| T[Trocar a senha inicial]
    T --> A
    E --> A{Mais de 1 acesso?}
    A -->|sim| J[Escolher o acesso]
    A -->|não| D[Primeiro destino do perfil]
    J --> D
```

### Candidatura: 4 destinos

```mermaid
flowchart TB
    H[Hoje] -->|toca em um número| RL
    H -->|Fazer agora| RL
    H --> CV
    subgraph Rede
        RL[Lista] <--> RQ[Quem trouxe quem] <--> RM[Mapa]
        RL --> FI[Janela: ficha da pessoa]
        RM --> RG[Janela: regiões]
        RL --> PX[Pedidos de exclusão]
    end
    subgraph Convites
        CV[Convites] --> C1[Janela: criar ou mudar]
        CV --> C2[Janela: por dia]
        CV --> C3[Janela: QR]
    end
    CV -->|pessoas que entraram| RL
    G[Gestão] --> G1[Equipe] & G2[Perfis] & G3[Metas] & G4[Cenários] & G5[Aliados]
    G --> G6[Gastos] & G7[Planilhas] & G8[Histórico] & G9[Ajustes] & G10[Frente]
```

A Liderança tem 3 destinos: Hoje, Rede e Convites. A Rede dela mostra só quem ela trouxe, direta ou indiretamente.

### Organização e plataforma

```mermaid
flowchart LR
    subgraph Organização
        O1[Candidaturas] -->|Abrir candidatura| CA[App da candidatura]
        O1 --> O2[Janela: nova candidatura]
        O1 --> O3[Janela: mudar dados]
        O4[Convites]
        O5[Gestão] --> O6[Acessos] & O7[Perfis] & O8[Marca] & O9[Histórico]
    end
    subgraph Plataforma
        P1[Organizações] --> P2[Janela: criar Frente ou Partido]
        P3[Gestão] --> P4[Administradores] & P5[Acessos] & P6[Histórico]
    end
```

### Regras de navegação

1. Todo detalhe abre em janela no centro. Nada abre de lado.
2. Só 1 janela fica aberta. Abrir outra troca o conteúdo da mesma janela.
3. O filtro vai no endereço. O Voltar do navegador desfaz 1 passo.
4. Tela que o perfil não pode abrir não aparece na barra, na Gestão nem na busca.
5. Em toda tela e em toda janela, só o miolo rola. O topo, a barra, o aviso e o pé da janela têm lugar próprio e não cobrem o conteúdo.
6. No formulário em passos, o passo abre no alto. O foco vai ao 1º campo. Se o passo começa por algo pronto, como o link, o foco vai ao nome do passo.
7. Os endereços antigos (`#/inicio`, `#/pessoas`, `#/minha_rede` e `#/mapa`) levam ao lugar novo.

## Relação das telas

| Tela | Endereço | Requisitos |
|---|---|---|
| Convite | `/<slug>` | RF-001 a RF-007 |
| Convite pronto | `/<slug>`, depois do cadastro | RF-003 |
| Meus dados | `/<slug>`, link "Meus dados" | RF-006 |
| Página não existe e página de erro | qualquer endereço sem página | RF-008 |
| Entrar | `/entrar` | RF-009 a RF-012, RF-051, RF-052, RF-058 |
| Hoje | `#/hoje` | RF-014 a RF-016 |
| Rede: Lista | `#/rede?visao=lista` | RF-017, RF-018, RF-021, RF-024 |
| Rede: Quem trouxe quem | `#/rede?visao=rede` | RF-018, RF-019 |
| Rede: Mapa e Regiões | `#/rede?visao=mapa` | RF-018, RF-020, RF-022 |
| Ficha | janela, a partir de qualquer nome | RF-023 |
| Convites | `#/convites` | RF-025 a RF-027 |
| Gestão | `#/gestao` | RF-028 |
| Equipe | `#/equipe` | RF-029, RF-030 |
| Perfis | `#/perfis` | RF-031 |
| Metas | `#/metas` | RF-032 |
| Cenários | `#/simular` | RF-033 |
| Aliados | `#/aliados` | RF-034 |
| Gastos | `#/gastos` | RF-035 |
| Planilhas | `#/planilhas` | RF-036 |
| Histórico | `#/historico` | RF-037 |
| Ajustes | `#/ajustes` | RF-038, RF-063 |
| Frente | `#/frente` | RF-039 |
| Candidaturas | `#/candidaturas` | RF-040 a RF-043, RF-061 |
| Acessos da organização | `#/acessos` | RF-029 |
| Marca | `#/marca` | RF-044 |
| Organizações | `#/organizacoes` | RF-046 |
| Administradores | `#/plataforma_admins` | RF-047 |
| Acessos da plataforma | `#/plataforma_acessos` | RF-048 |
| Histórico da plataforma | `#/plataforma_historico` | RF-049 |
| Busca | Ctrl K, em qualquer tela | RF-050 |
| Minha conta | botão com o nome | RF-013, RF-051, RF-052 |
| Sem conexão | aplicativo sem internet | RF-053 |

O requisito RF-054 vale em toda tela que grava. O requisito RF-045 vale em toda tela vista pela Frente.

## Telas

### Convite e páginas públicas

| Convite | Convite de equipe | Meus dados | Página não existe |
|---|---|---|---|
| ![Convite em 390 px, com o formulário em 1 tela](img/convite-390.jpg) | ![Convite de equipe, que pede também o e-mail e vem em passos](img/convite-equipe-390.jpg) | ![Meus dados, com as 2 opções do titular](img/meus-dados-390.jpg) | ![Página não existe](img/pagina-404-390.jpg) |

O convite fica no centro da tela. Quando o cadastro não cabe inteiro, e sempre em tela com até 560 px de altura, ele vem em passos. Cada etapa de Entrar cabe inteira:

| Convite, passo 1 | Convite, passo 2 | Esqueci a senha, código |
|---|---|---|
| ![Convite em 280 x 480 px, passo 1, com quem chamou](img/convite-passo-1-280.jpg) | ![Convite em 280 x 480 px, passo 2, com nome e celular](img/convite-passo-2-280.jpg) | ![Esqueci a senha em 280 x 480 px, com o código e a senha nova](img/senha-codigo-280.jpg) |

![Convite pronto, com o link próprio, WhatsApp, copiar e QR](img/convite-pronto-1366.jpg)

*Convite pronto, em 1366 px.*

### Entrada e aplicativo

![Entrar, em 1 cartão no centro da tela](img/entrar-1366.jpg)

*Entrar, em 1366 px. "Perfis para testar" só existe no modo exemplo: abre a lista no mesmo cartão.*

| Entrar no celular | Entrar no celular, tema escuro |
|---|---|
| ![Entrar em 390 px, tema claro](img/entrar-390.jpg) | ![Entrar em 390 px, tema escuro](img/entrar-390-escuro.jpg) |

| Instalar no iPhone | Sem conexão | Hoje, tema escuro | Hoje da Liderança |
|---|---|---|---|
| ![Passo a passo para instalar no iPhone](img/instalar-iphone-390.jpg) | ![Tela sem conexão](img/sem-conexao-390.jpg) | ![Hoje no celular, tema escuro](img/hoje-390-escuro.jpg) | ![Hoje da Liderança, com o link no alto](img/hoje-lideranca-390.jpg) |
| Esqueci a senha: o e-mail | Esqueci a senha: o código e a senha nova |
|---|---|
| ![Esqueci a senha, com o campo do e-mail](img/senha-email-390.jpg) | ![Esqueci a senha, com o código e a senha nova](img/senha-codigo-390.jpg) |

### Hoje e busca

![Hoje, com a rede, a meta, Fazer agora e os números](img/hoje-1366-claro.jpg)

*Hoje, em 1366 px, tema claro.*

![Busca aberta no centro, com telas, pessoas e ações](img/busca-1366.jpg)

*Busca (Ctrl K).*

### Rede

![Rede, Lista](img/rede-lista-1366.jpg)

*Lista, com a contagem, a busca, os filtros e a planilha no mesmo cabeçalho.*

![Rede em 390 px, com 3 filtros: 1 etiqueta e o botão +2](img/rede-filtros-390.jpg)

*Rede no celular, com 3 filtros ligados. "+2" abre a janela Filtros.*

![Rede, Quem trouxe quem](img/rede-quem-trouxe-1366.jpg)

*Quem trouxe quem. Cada linha mostra as diretas e a rede inteira.*

![Rede, Mapa](img/rede-mapa-1366.jpg)

*Mapa por município, com a lista ao lado.*

![Rede, filtro Lideranças](img/rede-liderancas-1366.jpg)

*Lideranças, da mais ativa para a menos ativa.*

![Janela Regiões](img/rede-regioes-1366.jpg)

*Regiões, em janela.*

![Ficha da pessoa](img/ficha-1366.jpg)

*Ficha, com o caminho até a fonte inicial, as autorizações e os contatos.*

### Convites

![Convites](img/convites-1366.jpg)

*Convites, com as visitas ao link e as pessoas que entraram.*

![Janela Mudar convite](img/convite-mudar-1366.jpg)

*Mudar convite.*

![Janela Convite por dia](img/convite-por-dia-1366.jpg)

*Convite por dia, com período.*

### Gestão

![Gestão, com 10 cartões](img/gestao-1366.jpg)

*Gestão da candidatura, com 10 cartões.*

![Equipe, com 1 pedido de acesso](img/equipe-1366.jpg)

*Equipe. O pedido de acesso fica acima da lista.*

![Janela Aprovar o acesso](img/equipe-aprovar-1366.jpg)

*Aprovar o acesso, com e-mail, perfil e região.*

![Perfis](img/perfis-1366.jpg)

*Perfis, com o que cada um abre e pode fazer.*

![Metas](img/metas-1366.jpg)

*Metas.*

![Cenários](img/cenarios-1366.jpg)

*Cenários de votos.*

![Cenário de quociente, com os 2 títulos abertos](img/cenarios-fases-1366.jpg)

*Cada cadeira com a fase que a deu: quociente partidário, sobras com exigências ou sobras na fase final. A seta mostra que o título abre e fecha.*

![Aliados](img/aliados-1366.jpg)

*Aliados.*

![Gastos](img/gastos-1366.jpg)

*Gastos, com o combinado, o pago e o que falta pagar.*

| Gastos no celular | Equipe no celular |
|---|---|
| ![Gastos em 390 px, com 1 botão Filtros e os totais em 1 linha](img/gastos-390.jpg) | ![Equipe em 390 px, com os pedidos de acesso recolhidos](img/equipe-390.jpg) |

![Planilhas](img/planilhas-1366.jpg)

*Planilhas, com a contagem de linhas de cada uma.*

![Histórico](img/historico-1366.jpg)

*Histórico.*

![Ajustes, em 3 passos, com a prévia do convite](img/ajustes-1366.jpg)

*Ajustes. Partido e número só aparecem aqui quando há Frente.*

![Janela Mudar o final do link, com o link pronto e a nota do link antigo](img/mudar-link-1366.jpg)

*Mudar o final do link. O link antigo e o QR já enviados continuam a abrir o convite.*

![Frente](img/frente-1366.jpg)

*Frente.*

### Organização

![Candidaturas da Frente](img/candidaturas-frente-1366.jpg)

*Candidaturas de uma Frente.*

![Nova candidatura, com o ano da eleição preenchido pelo cargo](img/nova-candidatura-ano-1366.jpg)

*Nova candidatura. O ano segue o cargo e pode ser trocado.*

![Mudar dados, aberto com o ano gravado](img/mudar-dados-ano-1366.jpg)

*Mudar dados. O campo abre com o ano gravado. Trocar o cargo sugere o ano dele. A pessoa decide.*

![Hoje em 1366 por 650 px, com o botão que diz o que há mais abaixo](img/hoje-baixa-1366.jpg)

*Hoje em janela baixa. O botão rola até os cartões de baixo.*

![Hoje em 1366 por 490 px, a menor altura com cartões inteiros](img/hoje-1366x490.jpg)

*Hoje na menor altura que funciona, com o botão "Mais abaixo".*

![Hoje em 1920 por 950 px, inteira, em 3 faixas](img/hoje-larga-baixa-1920.jpg)

*Hoje em tela larga e baixa. A tela inteira cabe, sem rolar.*

![Gastos com o filtro A aprovar: os 3 totais somam só a lista](img/gastos-filtro-1366.jpg)

*Gastos com filtro. Os 3 totais somam os gastos à vista.*

![Marca](img/marca-1366.jpg)

*Marca, com a prévia do convite.*

### Plataforma

![Organizações](img/organizacoes-1366.jpg)

*Organizações. Cada candidatura conta 1 vez na soma.*

![Gestão da plataforma](img/gestao-plataforma-1366.jpg)

![Janela E-mails enviados](img/emails-enviados-1366.jpg)

*Janela E-mails enviados, com 1 filtro ligado. Só leitura, com o endereço mascarado.*

*Gestão da plataforma.*

![Acessos da plataforma](img/plataforma-lugares-1366.jpg)

*Acessos.*

![Histórico da plataforma](img/plataforma-historico-1366.jpg)

*Histórico da plataforma.*

## Sem captura neste documento

Estas telas existem e são cobertas pelos testes, mas não têm captura aqui:

- Administradores da plataforma.
- Minha conta e escolha do acesso.
- Troca da senha inicial.
- Página de erro do servidor.
- Janelas de nova candidatura, de mudar dados e de criar organização.

Cores, fontes e componentes em [06. Template Padrão da Aplicação](06-Template%20Padrão%20da%20Aplicação.md).
