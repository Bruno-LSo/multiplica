# Referências

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 13. Referências | 2.5 | 31/12/2026 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 26/12/2026 | Bruno-LSO | Estimativa da população de 2025 e malha de Mato Grosso com 142 municípios |
| 1.2 | 26/12/2026 | Bruno-LSO | Contrato do banco na versão 10 |
| 1.3 | 26/12/2026 | Bruno-LSO | Código Eleitoral e decisão do STF sobre as sobras; contrato do banco na versão 11 |
| 1.4 | 27/12/2026 | Bruno-LSO | Contrato do banco na versão 12 |
| 1.5 | 27/12/2026 | Bruno-LSO | Contrato do banco na versão 13 |
| 1.6 | 27/12/2026 | Bruno-LSO | Contrato do banco na versão 14 |
| 1.7 | 28/12/2026 | Bruno-LSO | Estimativa da população de 2026 em todos os municípios; contrato do banco na versão 15 |
| 1.8 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi. Documentação da Cloudflare sobre domínio próprio |
| 1.9 | 28/12/2026 | Bruno-LSO | Fontes sobre `noindex`, envio de e-mail e `pg_net`; contrato do banco na versão 16 |
| 2.0 | 29/12/2026 | Bruno-LSO | Contrato do banco na versão 17 |
| 2.1 | 29/12/2026 | Bruno-LSO | Referências do material de vidro; contrato do banco na versão 18 |
| 2.2 | 30/12/2026 | Bruno-LSO | Contrato do banco na versão 19; Código Eleitoral lido também no portal da Câmara |
| 2.3 | 30/12/2026 | Bruno-LSO | Contrato do banco na versão 20 |
| 2.4 | 30/12/2026 | Bruno-LSO | Contrato do banco na versão 21 |
| 2.5 | 31/12/2026 | Bruno-LSO | Resoluções TSE nº 23.677/2021 e 23.734/2024, fonte da regra das sobras. Contrato do banco na versão 22 |

Só entram fontes usadas no projeto, no formato da ABNT NBR 6023. A coluna "Onde" diz o documento ou o arquivo que usa a fonte.

## Normas e legislação

| Referência | Onde |
|---|---|
| BRASIL. **Lei nº 13.709, de 14 de agosto de 2018**. Lei Geral de Proteção de Dados Pessoais (LGPD). Brasília, DF: Presidência da República, 2018. Disponível em: <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm>. | 01, 02, 05 |
| BRASIL. **Lei nº 4.737, de 15 de julho de 1965**. Código Eleitoral, art. 106 a 109, com a redação da Lei nº 14.211, de 2021. Brasília, DF: Presidência da República, 1965. Disponível em: <https://www.planalto.gov.br/ccivil_03/leis/l4737compilado.htm>. Acesso em: 26 dez. 2026. | Cenários, quociente e sobras |
| BRASIL. **Lei nº 4.737, de 15 de julho de 1965**: texto atualizado. Brasília, DF: Câmara dos Deputados. Disponível em: <https://www2.camara.leg.br/legin/fed/lei/1960-1969/lei-4737-15-julho-1965-356297-normaatualizada-pl.html>. Acesso em: 30 dez. 2026. | Conferência dos art. 106 a 109 e 111 |
| BRASIL. Supremo Tribunal Federal. **Supremo invalida regra sobre distribuição de sobras eleitorais em eleições proporcionais**: ADIs 7228, 7263 e 7325. Brasília, DF: STF, 28 fev. 2024. Disponível em: <https://portal.stf.jus.br/noticias/verNoticiaDetalhe.asp?idConteudo=528283&ori=1>. Acesso em: 26 dez. 2026. | Cenários, última fase das sobras |
| BRASIL. Tribunal Superior Eleitoral. **Resolução nº 23.677, de 16 de dezembro de 2021**, com a redação da Resolução nº 23.734, de 2024. Sistemas eleitorais. Art. 8º: 10% do quociente eleitoral para o candidato. Art. 11: médias, com 80% para o partido e 20% para o candidato. Art. 12-A: última fase, com todos os partidos. Brasília, DF: TSE, 2021. Disponível em: <https://www.tse.jus.br/legislacao/compilada/res/2021/resolucao-no-23-677-de-16-de-dezembro-de-2021>. Acesso em: 31 dez. 2026. | Cenários, regra das sobras: `banco/migracoes/202701080900_sobras_pelo_texto_oficial.sql`, `banco/LEIA-ME.md`, seção 8.6 |
| BRASIL. Tribunal Superior Eleitoral. **Resolução nº 23.734, de 27 de fevereiro de 2024**. Brasília, DF: TSE, 2024. Disponível em: <https://www.tse.jus.br/legislacao/compilada/res/2024/resolucao-no-23-734-de-27-de-fevereiro-de-2024>. Acesso em: 31 dez. 2026. | Data da redação atual da Resolução nº 23.677 |
| BRASIL. Tribunal Superior Eleitoral. **Resolução nº 23.610, de 18 de dezembro de 2019**. Dispõe sobre propaganda eleitoral. Brasília, DF: TSE, 2019. | 01, 02, `banco/LEIA-ME.md` |
| AUTORIDADE NACIONAL DE PROTEÇÃO DE DADOS; TRIBUNAL SUPERIOR ELEITORAL. **Guia orientativo**: aplicação da Lei Geral de Proteção de Dados Pessoais (LGPD) por agentes de tratamento no contexto eleitoral. Brasília, DF: ANPD; TSE. | Desenho das autorizações |
| INTERNATIONAL ORGANIZATION FOR STANDARDIZATION. **ISO/IEC 25010**: systems and software engineering: systems and software quality requirements and evaluation (SQuaRE): product quality model. Geneva: ISO. | 05 |
| INTERNATIONAL TELECOMMUNICATION UNION. **Recommendation ITU-T E.164**: the international public telecommunication numbering plan. Geneva: ITU. | Regra do celular |
| WORLD WIDE WEB CONSORTIUM. **Web Content Accessibility Guidelines (WCAG)**. Disponível em: <https://www.w3.org/TR/WCAG22/>. | 02, 06 |

A edição do guia da ANPD e da ISO/IEC 25010 consultada está **a confirmar**.

## Fontes de dados

| Referência | Onde |
|---|---|
| INSTITUTO BRASILEIRO DE GEOGRAFIA E ESTATÍSTICA. **Censo Demográfico 2022**: população dos municípios. Rio de Janeiro: IBGE. | `app/dados`, só no protótipo |
| INSTITUTO BRASILEIRO DE GEOGRAFIA E ESTATÍSTICA. **Estimativas da população**: tabela 6579, 2026, com data de referência em 1º de julho. Rio de Janeiro: IBGE, 28 ago. 2026. Disponível em: <https://sidra.ibge.gov.br/tabela/6579>. Acesso em: 27 dez. 2026. | População dos 5.571 municípios: `banco/migracoes/202701010940_populacao_2026.sql` e Mapa |
| INSTITUTO BRASILEIRO DE GEOGRAFIA E ESTATÍSTICA. **Estimativas de população 2026**: planilha por município, revisão de 29 out. 2026. Rio de Janeiro: IBGE. Disponível em: <https://ftp.ibge.gov.br/Estimativas_de_Populacao/Estimativas_2026/>. Acesso em: 27 dez. 2026. | Conferência da tabela 6579 por um segundo caminho |
| INSTITUTO BRASILEIRO DE GEOGRAFIA E ESTATÍSTICA. **Malha municipal**. Rio de Janeiro: IBGE. | `web/dados/geo` |
| INSTITUTO BRASILEIRO DE GEOGRAFIA E ESTATÍSTICA. **API de malhas geográficas**, versão 4: Mato Grosso, com 142 municípios. Disponível em: <https://servicodados.ibge.gov.br/api/docs/malhas?versao=4>. Acesso em: 26 dez. 2026. | `web/dados/geo/MT.json` |
| BRASIL. Tribunal Superior Eleitoral. **Portal de Dados Abertos**: candidatos, 2026. Disponível em: <https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2026.zip>. Acesso em: 6 dez. 2026. | Carga dos partidos |
| VIACEP. **Webservice CEP**. Disponível em: <https://viacep.com.br>. | Campo de CEP |

## Referências de interface

Consultadas em 28/12/2026 para o material de vidro. O projeto não copia marca, desenho nem código delas.

| Referência | O que serviu |
|---|---|
| COMEAU, Josh. **Next-level frosted glass with backdrop-filter**. Disponível em: <https://www.joshwcomeau.com/css/backdrop-filter/>. | Aresta com luz e queda para superfície opaca |
| GOOGLE. **Create OS-style backgrounds with backdrop-filter**. Disponível em: <https://web.dev/articles/backdrop-filter>. | Custo do desfoque e teste de suporte |
| MICROSOFT. **Acrylic material**: Windows apps. Disponível em: <https://learn.microsoft.com/en-us/windows/apps/design/style/acrylic>. | Camadas do material e uso só em superfície pequena |
| LINEAR. **A Linear spin on Liquid Glass**. Disponível em: <https://linear.app/now/linear-liquid-glass>. | Brilho e sombra no lugar da refração |

## Documentação técnica

| Referência | Onde |
|---|---|
| CLOUDFLARE. **Workers**: limits. Disponível em: <https://developers.cloudflare.com/workers/platform/limits/>. Acesso em: 7 dez. 2026. | 02, 05 |
| CLOUDFLARE. **Workers**: custom domains. Disponível em: <https://developers.cloudflare.com/workers/configuration/routing/custom-domains/>. Acesso em: 28 dez. 2026. | 05, `publicacao/LEIA-ME.md` |
| CLOUDFLARE. **Static assets**: billing and limitations. Disponível em: <https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/>. Acesso em: 7 dez. 2026. | 05 |
| BING. **Webmaster Tools**: robots meta tags and attributes that Bing supports. Disponível em: <https://www.bing.com/webmasters/help/robots-meta-tags-and-attributes-that-bing-supports-5198d240>. Acesso em: 28 dez. 2026. | 05, `publicacao/LEIA-ME.md` |
| GOOGLE. **Search Central**: block search indexing with noindex. Disponível em: <https://developers.google.com/search/docs/crawling-indexing/block-indexing>. Acesso em: 28 dez. 2026. | 05, `publicacao/LEIA-ME.md` |
| RESEND. **Account quotas and limits**. Disponível em: <https://resend.com/docs/knowledge-base/account-quotas-and-limits>. Acesso em: 28 dez. 2026. | 05, `banco/LEIA-ME.md` |
| RESEND. **API reference**: introduction. Disponível em: <https://resend.com/docs/api-reference/introduction>. Acesso em: 28 dez. 2026. | `banco/LEIA-ME.md` |
| SUPABASE. **pg_net**: async networking. Disponível em: <https://supabase.com/docs/guides/database/extensions/pg_net>. Acesso em: 28 dez. 2026. | 05, `banco/LEIA-ME.md` |
| SUPABASE. **PostgREST**: release v17.2. Disponível em: <https://github.com/supabase/postgrest/releases/tag/v17.2>. | `integracao/LEIA-ME.md` |
| MICROSOFT. **PWABuilder**. Disponível em: <https://www.pwabuilder.com>. Acesso em: 24 dez. 2026. | 05, 10 |
| GOOGLE. **Play Console Help**: get started. Disponível em: <https://support.google.com/googleplay/android-developer/answer/6112435>. Acesso em: 23 dez. 2026. | 07, custo da loja |
| GOOGLE. **Play Console Help**: app testing requirements. Disponível em: <https://support.google.com/googleplay/android-developer/answer/14151465>. Acesso em: 23 dez. 2026. | `web/LEIA-ME.md` |
| MICROSOFT. **Partner Center**: developer account. Disponível em: <https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/partner-center-developer-account>. Acesso em: 23 dez. 2026. | 07, custo da loja |
| APPLE. **Apple Developer Program**. Disponível em: <https://developer.apple.com/programs/>. Acesso em: 23 dez. 2026. | 07, custo da loja |

## Bibliotecas

| Referência | Licença |
|---|---|
| ARASE, Kazuhiko. **qrcode-generator**. Versão 2.0.4. | MIT |
| VERCEL. **Geist**. Versão 1.9.2. Fonte tipográfica. | SIL Open Font License 1.1 |
| ELECTRICSQL. **PGlite**. Versão 0.6.1. Só nos testes. | a confirmar |

## Modelo da documentação

PONTIFÍCIA UNIVERSIDADE CATÓLICA DE MINAS GERAIS. **Modelo de documentação da disciplina de Projeto de Aplicação Distribuída**. Belo Horizonte: PUC Minas.

## Documentos do projeto

| Documento | Conteúdo |
|---|---|
| `web/LEIA-ME.md` | Telas, módulos, testes e aplicativo instalável |
| `banco/LEIA-ME.md` | Contrato do banco, versão 18 |
| `publicacao/LEIA-ME.md` | Rotas, cabeçalhos, limites, publicação e volta |
| `integracao/LEIA-ME.md` | Prova real local |
