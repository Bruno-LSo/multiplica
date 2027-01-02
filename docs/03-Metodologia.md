# Metodologia

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 03. Metodologia | 2.6 | 02/01/2027 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 26/12/2026 | Bruno-LSO | Ramos e ordem entre web e banco em 26/12/2026 |
| 1.2 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi. Domínio próprio no ambiente de produção |
| 1.3 | 28/12/2026 | Bruno-LSO | Ordem do ramo `fecho-b12` entre web e banco e serviço de envio de e-mail na produção |
| 1.4 | 29/12/2026 | Bruno-LSO | Ordem do ramo `fecho-b13` entre web e banco |
| 1.5 | 29/12/2026 | Bruno-LSO | Ordem do ramo `fecho-b14` entre web e banco |
| 1.6 | 30/12/2026 | Bruno-LSO | Ordem do ramo `fecho-b17` entre banco e web |
| 1.7 | 30/12/2026 | Bruno-LSO | Ordem do ramo `fecho-b18`, sem migração |
| 1.8 | 30/12/2026 | Bruno-LSO | Ordem do ramo `fecho-b19`: a migração 84 vai antes da web |
| 1.9 | 30/12/2026 | Bruno-LSO | Ordem do ramo `fecho-b20`: a migração 85 vai antes da web |
| 2.0 | 30/12/2026 | Bruno-LSO | Ramo `fecho-b20` publicado. O ramo `fecho-b21` só tem web |
| 2.1 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b21` publicado. Ordem do ramo `fecho-b22`: as migrações 86 a 88 vão antes da web |
| 2.2 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b22` publicado. Ordem do ramo `fecho-b23`: as migrações 89 e 90 vão antes da web |
| 2.3 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b23` publicado. O ramo `fecho-b24` só tem web |
| 2.4 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b24` publicado. O ramo `fecho-b25` só tem web |
| 2.5 | 31/12/2026 | Bruno-LSO | Ramo `fecho-b25` publicado. O ramo `fecho-b26` só tem web |
| 2.6 | 02/01/2027 | Bruno-LSO | Ramo `fecho-b26` publicado. O ramo `fecho-b27` só tem web |

## Relação de Ambientes de Trabalho

| Ambiente | Para que serve | Onde fica | Dados |
|---|---|---|---|
| Protótipo | Mostrar a ideia | <https://bruno-lso.github.io/multiplica/> | Fictícios, no navegador |
| Modo exemplo | Ver as telas sem banco | Qualquer página da aplicação com `?modo=exemplo` | Fictícios, na aba |
| Banco de teste | Provar as migrações e as funções | PGlite, em `banco/testes` | Fictícios, em memória |
| Prova real local | Web de verdade contra banco de verdade | `integracao/`, só em `127.0.0.1` | Fictícios, apagados no fim |
| Produção | Uso real | <https://multipliqueai.com.br>; <https://multiplica.bruno-ls.workers.dev>, o antigo; projeto Supabase; e serviço de envio de e-mail (Resend) | Reais. Nenhum dado de demonstração entra |

Não há ambiente de homologação separado. A página de homologação está **não iniciada**.

## Controle de Versão

O código fica em <https://github.com/Bruno-LSo/multiplica>, com Git.

| Item | Regra |
|---|---|
| Ramo principal | `main`: sempre pronta para publicar |
| Ramo de trabalho | 1 por frente, com nome curto do assunto, por exemplo `banco-b2` |
| Commit | Mensagem em português, no nome do autor, com o que mudou |
| Pull request | 1 por frente. O texto diz o que mudou, as provas e o que falta |
| Integração | Só a coordenação integra, depois de conferir |
| Segredo | Nunca entra em arquivo. Vai em variável de ambiente ou no cofre do banco |
| Volta | Cada migração tem o arquivo de volta. A web volta com `wrangler rollback` |

Em 26/12/2026, a `main` tem 241 commits, de 19/11 a 26/12/2026, com 22 PRs integrados. O desenho abaixo mostra os 2 últimos ramos da versão 8, em 24/12/2026.

```mermaid
gitGraph
    commit id: "da728b0 PR 19"
    branch web-contrato-8
    checkout web-contrato-8
    commit id: "eab747c PR 20 aberto"
    branch documentacao
    checkout documentacao
    commit id: "docs 01 a 13"
```

## Gerenciamento de Projeto

### Divisão de Papéis

| Papel | Quem | O que faz |
|---|---|---|
| Dono do produto | Bruno-LSO | Pede, aprova custo e escrita na produção, valida o uso |
| Coordenação técnica (o "cérebro da operação") | Bruno-LSO | Desenha, divide em frentes, confere, integra, aplica o banco e publica |
| Execução | Bruno-LSO | Constrói 1 frente por vez, testa e abre o PR |

Todo o código e toda a documentação são assinados por Bruno-LSO.

### Processo

```mermaid
flowchart LR
    A[Pedido] --> B[Desenho e decisão com data]
    B --> C[Tarefa de 1 frente]
    C --> D[Ramo, código e provas]
    D --> E[PR com relatório]
    E --> F{Coordenação confere}
    F -->|falta algo| D
    F -->|aprovado| G[Integra na main]
    G --> H{Muda o banco?}
    H -->|sim| I[Ensaio em transação desfeita]
    I --> J[Aplica 1 migração por vez]
    H -->|não| K[Ensaio e publicação da web]
    J --> K
    K --> L[Confere no ar e registra]
```

**Regra da operação.** Só a coordenação integra PR, aplica migração e publica. As frentes param no PR aberto.

**Ordem entre web e banco.**

1. A web atende ao banco antigo e ao novo: publique a web antes da migração que muda o contrato.
2. A web depende do banco novo: aplique a migração, integre o PR e publique a web, nessa ordem.
3. A web da versão 8 esteve no caso 2: as migrações 31 a 50 entraram em 25/12/2026, e a web em 26/12/2026.
4. O ramo `fecho-b3` está no caso 1: publique a web e depois aplique as migrações 51 a 55.
5. O ramo `fecho-b12` também está no caso 1: publique a web e, logo depois, aplique as migrações 74 a 77. O e-mail de aviso manda usar "Esqueci a senha", que só a web nova tem.
6. O ramo `fecho-b13` aceita as 2 ordens. A web nova atende o banco com 77 e com 78 migrações, e a web anterior também.
7. O ramo `fecho-b14` também aceita as 2 ordens. Sem a migração 79, "Incluir acesso" na plataforma mostra só os perfis em uso.
8. O ramo `fecho-b17` está no caso 2: aplique as migrações 80 a 83, integre o PR e publique a web, nessa ordem. A web anterior atende o banco novo. A web nova no banco com 79 migrações não mostra o campo do ano, e "Mudar o final do link" avisa que a parte ainda não está ligada.
9. O ramo `fecho-b18` não tem migração: integre o PR e publique a web. O banco fica com as 83 migrações.
10. O ramo `fecho-b19` está no caso 2: aplique a migração 84, integre o PR e publique a web, nessa ordem. A web anterior atende o banco novo. A web nova no banco com 83 migrações mostra o campo do ano, e o banco recusa a troca dele.
11. O ramo `fecho-b20` também está no caso 2: aplique a migração 85, integre o PR e publique a web, nessa ordem. A web anterior atende o banco novo. A web nova no banco com 84 migrações funciona, e a criação ainda aceita o ano de 2024 a 2100. A migração e a web entraram em 30/12/2026.
12. O ramo `fecho-b21` só tem web: integre o PR e publique a web. Entrou em 30/12/2026.
13. O ramo `fecho-b22` está no caso 2: aplique as migrações 86 a 88, integre o PR e publique a web, nessa ordem. A web anterior atende o banco novo: ela não mostra a fase da cadeira nem os e-mails. A web nova no banco com 85 migrações funciona, e o cartão "E-mails enviados" não aparece. Entrou em 31/12/2026.
14. O ramo `fecho-b23` está no caso 2: aplique as migrações 89 e 90, integre o PR e publique a web, nessa ordem. A web anterior atende o banco novo. A web nova no banco com 88 migrações funciona, e Gastos não aparece para ninguém. Quem tem a permissão e está com a web anterior aberta recarrega a página depois da publicação. Para voltar: primeiro a web, depois o banco. Entrou em 31/12/2026.
15. O ramo `fecho-b24` só tem web: integre o PR e publique a web. Entrou em 31/12/2026.
16. O ramo `fecho-b25` só tem web: integre o PR e publique a web. Entrou em 31/12/2026.
17. O ramo `fecho-b26` só tem web: integre o PR e publique a web. Entrou em 31/12/2026.
18. O ramo `fecho-b27` só tem web: integre o PR e publique a web.

**Conferência de cada entrega.**

1. Autoria dos commits e pastas alteradas.
2. Testes repetidos por quem confere, no todo ou em parte.
3. Leitura do código dos pontos de risco.
4. Capturas abertas nas larguras principais, nos 2 temas.
5. Número conferido por 2 caminhos diferentes.

### Manutenção da documentação

O commit que muda o sistema muda também a documentação. Cada documento alterado ganha 1 linha no histórico de versões.

| O que mudou | Documentos a atualizar |
|---|---|
| Requisito novo, mudado ou retirado | 02, 07 e a prova em 08, 09 ou 10 |
| Tela nova ou mudada | 04 (fluxo e captura), 07, 10 e `web/LEIA-ME.md` |
| Migração do banco | 05 (ER e funções), 09 e `banco/LEIA-ME.md` |
| Cor, fonte, medida ou componente | 06 e a captura do 04 |
| Rota, cabeçalho ou limite da hospedagem | 05 e `publicacao/LEIA-ME.md` |
| Execução de bateria de testes | 08, 09 ou 10, com data e resultado |
| Publicação ou aplicação do banco | 01 (situação), 07 e 11 |
| Biblioteca nova | 05 e 13 |
| Lei, norma ou decisão | 02 (origem) e 13 |

### Ferramentas

| Ferramenta | Versão | Uso |
|---|---|---|
| Node | 20.20.2 na máquina de publicação; 22 ou maior na prova real | Testes de regra, montagem e publicação |
| Python | 3.12 | Testes de navegador, medição e geração de dados |
| Playwright com Google Chrome | a instalada na máquina | Testes de tela |
| PGlite | 0.6.1 | Postgres dentro do Node, para as provas do banco |
| PostgreSQL | 17 | Banco da prova real |
| PostgREST | 17.2 | Porta do banco na prova real |
| Wrangler | 4.86.0 | Servidor local e publicação na Cloudflare |
| GitHub | serviço | Código, PR e página do protótipo |
| PWABuilder | serviço | Relatório do aplicativo e pacotes de loja |
| Mermaid | no GitHub | Diagramas destes documentos |

Etapas e datas em [11. Registro de Contribuição](11-Registro%20de%20Contribuição.md).
