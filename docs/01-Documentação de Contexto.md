# Documentação de Contexto

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 01. Documentação de Contexto | 3.4 | 02/01/2027 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 26/12/2026 | Bruno-LSO | Situação de 26/12/2026: banco na migração 50 e web da versão 8 no ar |
| 1.2 | 26/12/2026 | Bruno-LSO | Situação com a onda B4: web da B3 no ar, migrações 51 a 59 à espera |
| 1.3 | 26/12/2026 | Bruno-LSO | Situação com a onda B5: web da B4 no ar, migrações 51 a 63 à espera |
| 1.4 | 27/12/2026 | Bruno-LSO | Situação com a onda B6: web da B5 no ar, migrações 51 a 64 à espera |
| 1.5 | 27/12/2026 | Bruno-LSO | Situação com a onda B7: web da B6 no ar, migrações 51 a 65 à espera |
| 1.6 | 27/12/2026 | Bruno-LSO | Situação com a onda B8: web da B7 no ar, migrações 51 a 66 à espera |
| 1.7 | 28/12/2026 | Bruno-LSO | Situação com a onda B9: web da B8 no ar, banco na migração 66, migrações 67 a 73 à espera |
| 1.8 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi. Situação com a onda B11: web da B10 no ar, banco na migração 73, domínio próprio à espera da publicação |
| 1.9 | 28/12/2026 | Bruno-LSO | Situação com a onda B12: web da B11 no ar no domínio próprio, banco na migração 73, migrações 74 a 77 à espera |
| 2.0 | 29/12/2026 | Bruno-LSO | Situação com a onda B13: web da B12 no ar, banco na migração 77, migração 78 à espera |
| 2.1 | 29/12/2026 | Bruno-LSO | Situação com a onda B14: web e migração 78 da B13 na produção, migração 79 à espera |
| 2.2 | 29/12/2026 | Bruno-LSO | Situação com a onda B15: web da B14 e migração 79 na produção. A B15 não tem migração |
| 2.3 | 30/12/2026 | Bruno-LSO | Situação com a onda B16: web da B15 na produção. A B16 não tem migração |
| 2.4 | 30/12/2026 | Bruno-LSO | Situação com a onda B17: banco de produção na migração 79, migrações 80 a 83 à espera |
| 2.5 | 30/12/2026 | Bruno-LSO | Situação com a onda B18: ramo `fecho-b17` no ar, banco na migração 83 |
| 2.6 | 30/12/2026 | Bruno-LSO | Situação com a onda B19: ramo `fecho-b18` no ar, migração 84 em conferência |
| 2.7 | 30/12/2026 | Bruno-LSO | Situação com a onda B20: ramo `fecho-b19` no ar, migração 85 em conferência |
| 2.8 | 30/12/2026 | Bruno-LSO | Situação com a onda B21: ramo `fecho-b20` no ar, com a migração 85 |
| 2.9 | 31/12/2026 | Bruno-LSO | Situação com a onda B22: ramo `fecho-b21` no ar, migrações 86 a 88 em conferência |
| 3.0 | 31/12/2026 | Bruno-LSO | Situação com a onda B23: ramo `fecho-b22` no ar, migrações 89 e 90 em conferência |
| 3.1 | 31/12/2026 | Bruno-LSO | Situação com a onda B24: ramo `fecho-b23` no ar, com 90 migrações |
| 3.2 | 31/12/2026 | Bruno-LSO | Situação com a onda B25: ramo `fecho-b24` no ar |
| 3.3 | 31/12/2026 | Bruno-LSO | Situação com a onda B26: ramo `fecho-b25` no ar |
| 3.4 | 02/01/2027 | Bruno-LSO | Situação com a onda B27: ramo `fecho-b26` no ar |

## Introdução

A MultipliqueAi é uma plataforma de rede de apoiadores para candidaturas eleitorais. Cada apoiador recebe um link próprio, chama quem conhece, e cada pessoa que entra fica ligada a quem a trouxe. A plataforma serve a qualquer cargo, em qualquer estado e em qualquer partido.

O projeto começou em 19/11/2026, com uma proposta e um protótipo navegável. A aplicação real, com banco de dados e login, começou em 06/12/2026. A primeira publicação foi em 07/12/2026, em <https://multiplica.bruno-ls.workers.dev>. Até 28/12/2026, o nome era Multiplica. O nome antigo continua no repositório, no Worker e no schema do banco, que a pessoa não vê.

Este repositório guarda as 3 partes:

| Parte | Pasta | O que é |
|---|---|---|
| Protótipo e proposta | raiz e `app/` | Demonstração com dados fictícios, sem banco |
| Aplicação | `web/` e `publicacao/` | Site e aplicativo instalável, com o servidor de rotas |
| Banco e prova real | `banco/` e `integracao/` | Migrações, funções, testes e a prova da web contra o banco |

## Problema

Os problemas saíram do desenho da aplicação (06/12/2026) e da comparação com o protótipo.

| Nº | Tema | Situação sem a MultipliqueAi | Consequência |
|---|---|---|---|
| P-01 | Origem do apoio | A candidatura não sabe quem trouxe cada pessoa | Não há como reconhecer nem apoiar quem mobiliza |
| P-02 | Cadastro | Nome, celular e cidade chegam em texto livre | Cadastro repetido e número que não fecha |
| P-03 | Autorização | A pessoa entra em lista sem registro de quando e como autorizou | Risco com a LGPD e com a Resolução TSE nº 23.610/2019 |
| P-04 | Direito do titular | Não há caminho para parar as mensagens ou apagar o cadastro | Pedido sem resposta e sem prazo |
| P-05 | Números | O mesmo número sai de contas diferentes | Cada tela mostra um valor |
| P-06 | Permissão | Quem tem a planilha vê tudo | Dado pessoal exposto a quem não precisa dele |
| P-07 | Várias candidaturas | Partido e Frente juntam planilhas de cada candidatura | Visão atrasada e trabalho repetido |
| P-08 | Gastos | Combinado, pago e a pagar ficam em lugares diferentes | Saldo desconhecido e gasto sem aprovação |
| P-09 | Uso na rua | Sistema pesado e feito para computador | O apoiador desiste no celular |

## Objetivos

**Objetivo geral.** Organizar a rede de apoiadores de uma candidatura, do convite à gestão, com a origem de cada pessoa registrada e com o dado pessoal protegido.

**Objetivos específicos.**

1. Dar a cada apoiador um link próprio, em endereço curto.
2. Cadastrar com dado normalizado e sem repetição dentro da candidatura.
3. Registrar cada autorização e atender o pedido do titular em até 48 horas.
4. Mostrar o mesmo número em toda tela, e abrir a lista que o compõe.
5. Decidir a permissão no banco, por perfil.
6. Reunir as candidaturas de um Partido ou de uma Frente.
7. Funcionar no celular, no computador e como aplicativo instalado, sem custo mensal de hospedagem.

| Objetivo | Problemas que resolve |
|---|---|
| 1 | P-01, P-09 |
| 2 | P-02 |
| 3 | P-03, P-04 |
| 4 | P-05 |
| 5 | P-06 |
| 6 | P-07 |
| 7 | P-08, P-09 |

## Justificativa

- **Lei.** Opinião política é dado pessoal sensível (LGPD, art. 5º, II). O titular pode pedir acesso, correção e exclusão (art. 18). A propaganda eleitoral segue a Resolução TSE nº 23.610/2019.
- **Separação entre candidaturas.** Uma candidatura não vê nem recebe a base de outra. A regra vem do art. 31 da mesma resolução.
- **Mercado.** A coordenação abriu as páginas de 9 referências em 06/12/2026. Nas páginas abertas, nenhuma juntava 3 coisas: organização acima de candidaturas de vários partidos, rede de vários níveis e link próprio do apoiador.
- **Custo.** A hospedagem usa o plano grátis da Cloudflare, e o banco usa um projeto Supabase que já existia.

A validação do texto de autorização por advogado eleitoral está **a confirmar**.

## Público-Alvo

| Público | O que precisa | Onde usa |
|---|---|---|
| Apoiador | Entrar na rede em 1 minuto e chamar mais gente | Celular, pelo link |
| Liderança | Ver a própria rede e saber quem chamar | Celular |
| Equipe da candidatura | Acompanhar a meta, a equipe, os gastos e os pedidos | Celular e computador |
| Partido e Frente | Ver as candidaturas juntas e abrir cada uma | Computador |
| Administração da plataforma | Criar organizações e cuidar dos acessos | Computador |

### Mapa de partes interessadas

```mermaid
flowchart TB
    subgraph usam["Usam a plataforma"]
        AP[Apoiador]
        LI[Liderança]
        EQ[Equipe da candidatura]
        OR[Partido ou Frente]
        PL[Administração da plataforma]
    end
    subgraph decidem["Decidem e mantêm"]
        BR[Bruno-LSO: dono do produto]
        CO[Coordenação técnica da operação]
    end
    subgraph regulam["Dão a regra"]
        TSE[Tribunal Superior Eleitoral]
        ANPD[Autoridade Nacional de Proteção de Dados]
    end
    subgraph fornecem["Fornecem serviço ou dado"]
        CF[Cloudflare: hospedagem]
        SB[Supabase: banco]
        IB[IBGE: municípios e população]
        VC[ViaCEP: cidade pelo CEP]
    end
    PL --> OR --> EQ --> LI --> AP
    BR --> CO --> PL
    regulam -.-> EQ
    regulam -.-> CO
    fornecem --> CO
```

| Parte | Interesse | Influência no projeto |
|---|---|---|
| Bruno-LSO | Produto no ar, simples e sem custo novo | Decide escopo, custo e escrita na produção |
| Coordenação técnica | Desenho único, prova e publicação | Integra, aplica o banco e publica |
| Candidatura | Rede crescendo e número confiável | Define campos, metas e equipe |
| Partido ou Frente | Visão das candidaturas | Escolhe o que aparece no convite |
| Apoiador | Entrar rápido e sair quando quiser | Autoriza, para as mensagens ou apaga o cadastro |
| TSE e ANPD | Cumprimento da norma | Dão os limites do que se pode guardar |

## Situação em 31/12/2026

| Item | Situação |
|---|---|
| Aplicação | No ar desde 07/12/2026 |
| Banco em produção | Migrações 1 a 90 aplicadas. As 86 a 90 entraram em 31/12/2026 |
| Web no ar | `main` em `8e9da9b`, com o ramo `fecho-b26` |
| Endereço | <https://multipliqueai.com.br>. O endereço antigo, <https://multiplica.bruno-ls.workers.dev>, continua no ar |
| Em conferência | Ramo `fecho-b27`: a entrada fica em 1 cartão no centro exato da tela e não rola; o convite fica no centro e vem em passos quando o cadastro não cabe. Sem migração |

Requisitos em [02. Especificação do Projeto](02-Especificação%20do%20Projeto.md). Situação de cada função em [07. Programação de Funcionalidades](07-Programação%20de%20Funcionalidades.md).
