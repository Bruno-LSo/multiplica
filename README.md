# MultipliqueAi

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | README | 1.4 | 28/12/2026 | Bruno-LSO |
| 1.5 | 29/12/2026 | Bruno-LSO | Banco de produção na migração 77 e ramo `fecho-b13` em conferência |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 26/12/2026 | Bruno-LSO | Versão 8 no ar e ramo `fecho-b3` em conferência |
| 1.2 | 28/12/2026 | Bruno-LSO | Banco de produção na migração 66 e ramo `fecho-b9` em conferência |
| 1.3 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi, domínio próprio, banco de produção na migração 73 e ramo `fecho-b11` em conferência |
| 1.4 | 28/12/2026 | Bruno-LSO | Domínio próprio no ar e ramo `fecho-b12` em conferência |

Plataforma de rede de apoiadores para candidaturas eleitorais. Cada apoiador recebe um link próprio, chama quem conhece, e cada pessoa que entra fica ligada a quem a trouxe. A plataforma serve a qualquer cargo, estado e partido.

- Aplicação no ar: <https://multipliqueai.com.br>
- Aplicação com dados fictícios: <https://multipliqueai.com.br/app/entrar.html?modo=exemplo>
- Protótipo e proposta: <https://bruno-lso.github.io/multiplica/>

![Tela Hoje, com a rede, a meta, o que fazer agora e os números](docs/img/hoje-1366-claro.jpg)

*Tela Hoje, com dados fictícios. Ramo `fecho-b11`, 28/12/2026.*

## Integrantes

- Bruno-LSO

O nome antigo, Multiplica, continua no repositório, no Worker e no schema do banco.

## O que tem aqui

| Pasta | Conteúdo | Detalhe |
|---|---|---|
| `web/` | A aplicação: convite, entrada, app e aplicativo instalável | [web/LEIA-ME.md](web/LEIA-ME.md) |
| `banco/` | Banco no Postgres do Supabase: 88 migrações, voltas, cargas e provas | [banco/LEIA-ME.md](banco/LEIA-ME.md) |
| `publicacao/` | Servidor de rotas, cabeçalhos e publicação na Cloudflare | [publicacao/LEIA-ME.md](publicacao/LEIA-ME.md) |
| `integracao/` | Prova real: a web contra o banco, no próprio computador | [integracao/LEIA-ME.md](integracao/LEIA-ME.md) |
| `index.html` e `app/` | Proposta e protótipo navegável, versão 9 | seção "Protótipo" |
| `docs/` | Documentação do projeto | seção "Documentação" |

## Situação em 30/12/2026

| Parte | Situação |
|---|---|
| Aplicação no ar | Commit `5138264`, com o ramo `fecho-b21` |
| Banco de produção | Migrações 1 a 85 aplicadas |
| Ramo `fecho-b22` | sobras pelo texto oficial, com a fase de cada cadeira; Hoje em janela de 490 a 599 px de altura; Cenários em 280 px; limite de "Esqueci a senha" por origem nova; janela "E-mails enviados" na Plataforma. Migrações 86 a 88. Em conferência |

O que falta está em [07. Programação de Funcionalidades](docs/07-Programação%20de%20Funcionalidades.md), seção "Pendências conhecidas".

## Como rodar

A web é estática, sem framework e sem etapa de build. Ela precisa de um servidor HTTP, porque o navegador não abre módulos direto do disco.

```
cd web
python -m http.server 8000
```

Abra <http://127.0.0.1:8000/app/entrar.html?modo=exemplo>. O modo exemplo traz 7 perfis de teste, com dados fictícios, e não chama o banco.

Para rodar com as rotas e os cabeçalhos da publicação:

```
cd publicacao
npm install
node montar.mjs
npx wrangler dev --port 8787 --ip 127.0.0.1
```

## Como testar

| O que | Comando, na raiz |
|---|---|
| Regras, rotas e pacote | `node --test web/testes/ publicacao/testes/ integracao/testes/` |
| Banco | `cd banco/testes`, `npm install` e `node rodar.mjs` |
| Telas no Chrome | `py -3.12 web/testes/paralelo.py navegador` |
| Larguras de 280 a 2560 px | `py -3.12 web/testes/paralelo.py larguras` |
| Aplicativo instalável | `py -3.12 publicacao/testes/aplicativo.py` |
| Prova real, com todos os perfis | `node integracao/rodar.mjs` |

Nenhum destes comandos chama a produção. Resultados nos documentos 08, 09 e 10.

## Como publicar

Só a coordenação técnica integra na `main`, aplica migração e publica. As outras frentes param no pull request.

Ensaiar, sem nada ir ao ar:

```
node publicacao/publicar.mjs
```

Publicar, na `main` limpa, com o token nas variáveis `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`:

```
node publicacao/publicar.mjs --publicar
```

Voltar à versão anterior, na pasta `publicacao`:

```
npx wrangler rollback -m "volta à versão anterior" -y
```

A web não atende banco com menos de 50 migrações. Para as migrações 67 a 73, publique a web antes e aplique o banco depois. A migração 78 aceita as 2 ordens.

## Documentação

| Documento | Conteúdo |
|---|---|
| [01. Documentação de Contexto](docs/01-Documentação%20de%20Contexto.md) | Problema, objetivos, público e partes interessadas |
| [02. Especificação do Projeto](docs/02-Especificação%20do%20Projeto.md) | Personas, requisitos, casos de uso, processos e matriz |
| [03. Metodologia](docs/03-Metodologia.md) | Ambientes, versões, papéis e regra da operação |
| [04. Projeto de Interface](docs/04-Projeto%20de%20Interface.md) | Fluxo de telas e capturas |
| [05. Arquitetura da Solução](docs/05-Arquitetura%20da%20Solução.md) | Componentes, banco, segurança, hospedagem e qualidade |
| [06. Template Padrão da Aplicação](docs/06-Template%20Padrão%20da%20Aplicação.md) | Cores, fonte, medidas e componentes |
| [07. Programação de Funcionalidades](docs/07-Programação%20de%20Funcionalidades.md) | Situação de cada requisito e pendências |
| [08. Registro de Testes Unitários](docs/08-Registro%20de%20Testes%20Unitários.md) | Regras, em Node |
| [09. Registro de Testes de Integração](docs/09-Registro%20de%20Testes%20de%20Integração.md) | Banco e prova real |
| [10. Registro de Testes de Sistema](docs/10-Registro%20de%20Testes%20de%20Sistema.md) | Telas, larguras, aplicativo e tempo |
| [11. Registro de Contribuição](docs/11-Registro%20de%20Contribuição.md) | Etapas e datas |
| [12. Apresentação do Projeto](docs/12-Apresentação%20do%20Projeto.md) | Roteiro da apresentação |
| [13. Referências](docs/13-Referências.md) | Leis, dados e documentação técnica |

Outras pastas do modelo: [src](src/README.md), [presentation](presentation/README.md) e [videos](videos/README.md).

## Protótipo

O protótipo mostra a ideia sem banco: entrada por perfil de exemplo, visão do Partido, equipe e acessos, início, pessoas, mapa e regiões, gastos, simulação de votos, avisos, planilhas, histórico, ajustes e convite do apoiador. As mudanças ficam só no navegador de quem usa.

Para abrir no próprio computador, rode `python -m http.server` na raiz.

## Dados

Estados, municípios, códigos, malhas e população vêm do IBGE. Na aplicação, a população é a estimativa anual mais recente do IBGE, hoje a de 2026, em todos os municípios. O banco guarda o ano, e a tela o mostra. O protótipo usa o Censo 2022. Os partidos vêm do TSE. Pessoas, telefones, contas, valores e candidaturas do protótipo e do modo exemplo são fictícios.

## Autor

Bruno-LSO. Para citar, use [citation.cff](citation.cff).
