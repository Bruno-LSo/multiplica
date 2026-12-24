# Prova real local

Roda a web de verdade contra o banco de verdade, no próprio computador. Nada chama a produção.

```
node integracao/rodar.mjs --rodadas 2 --tempo
```

O comando sobe a pilha do zero, faz o roteiro pela tela no Chrome, chama cada função com cada perfil e derruba tudo. Ele repete com 2 bancos: até a migração 30 e até a migração 41. No fim, compara os 2 bancos. O código de saída é 1 se 1 conferência falhar.

## Opções

| Opção | O que faz |
|---|---|
| `--banco 30,41` | Quantas migrações cada banco recebe. |
| `--rodadas 2` | Quantas vezes repete cada banco, sempre do zero. |
| `--tempo` | Na última rodada, mede as telas com 3.000 e com 30.000 pessoas fictícias. |
| `--sem-longa` | Pula a espera de 15 minutos. Use só para desenvolver. |
| `--manter` | Só sobe a pilha. Para derrubar, crie o arquivo `parar` na pasta de trabalho. |

Cada rodada leva mais de 15 minutos, porque 1 sessão fica aberta esse tempo de propósito.

## O que precisa estar instalado

- Node 22 ou maior e as dependências de `publicacao` (`npm ci` nessa pasta).
- Python 3.12 com `playwright`, e o Google Chrome.
- PostgreSQL 17. Outro caminho: variável `MULTIPLICA_PG` com a pasta `bin`.
- PostgREST 17.2, na pasta `bin` da pasta de trabalho.

A pasta de trabalho é `%LOCALAPPDATA%\multiplica-integracao`. Outro caminho: variável `MULTIPLICA_INTEGRACAO`.

## Como obter o PostgREST

A versão 17.2 é a que o repositório `supabase/postgres` fixava em 24/12/2026.

1. Baixe `postgrest-v17.2-windows-x86-64.zip` em https://github.com/supabase/postgrest/releases/tag/v17.2.
2. Confira a soma SHA-256 do arquivo com a da página de versões: `16353c31aa42531242d410ef22bfd3f34c3fa29aa2e0d39194a0602e7cbb7441`.
3. Ponha `postgrest.exe` em `bin`, na pasta de trabalho.
4. Baixe do MSYS2 os pacotes `libbotan`, `libc++`, `bzip2`, `sqlite3`, `xz` e `zlib`, em https://repo.msys2.org/mingw/clang64/.
5. Confira a soma de cada pacote com a do índice `clang64.db`.
6. Copie para `bin` as DLL `libbotan-3`, `libc++`, `libbz2-1`, `libsqlite3-0`, `liblzma-5` e `libz-1`. A `LIBPQ.dll` vem do PostgreSQL.

O antivírus pode segurar a primeira execução para análise. Espere. Não desligue o antivírus.

## Portas

Tudo escuta só em `127.0.0.1`. Se uma porta já tem dono, o comando para e não encerra nada.

| Porta | Serviço |
|---|---|
| 5479 | PostgreSQL |
| 8793 | PostgREST |
| 8791 | Porta de entrada: faz o papel do Supabase, registra cada chamada e simula queda da rede |
| 8790 | Web, no `wrangler dev`, com as rotas e os cabeçalhos da publicação |

## Arquivos

| Arquivo | O que faz |
|---|---|
| `rodar.mjs` | O comando. |
| `pilha.mjs` | Sobe e derruba a pilha; cria o banco com as migrações e as cargas. |
| `base.sql` | Papéis, limites de tempo e extensões que o Supabase já traz. |
| `porta.mjs` | Entrada das chamadas, com registro e queda simulada. |
| `roteiro.py` | Os passos, pela tela. Aceita o começo do nome de 1 bloco, para desenvolver. |
| `comum.py` e `conferir.py` | Apoio do roteiro e a conferência: número da tela = lista que abre = consulta direta. |
| `sonda.mjs` | Cada função x cada perfil, na própria candidatura e em candidatura alheia. |
| `gerar.sql` | Pessoas fictícias para medir o tempo. |
| `comparar.mjs` | Tabela de diferenças entre os 2 bancos. |
| `testes/` | `node --test integracao/testes/`: o endereço local não entra no pacote. |

## Defeitos conhecidos do banco

O roteiro mostra estes casos com `DEFEITO` no log e não reprova a rodada por eles. Quando o banco for corrigido, o caso passa a contar como certo. Qualquer outra diferença é `FALHA` e reprova.

| Código | Banco | O que acontece |
|---|---|---|
| B1 | 30 e 41 | A rede cai depois da gravação e o Chrome reenvia a chamada sozinho. O banco grava 2 vezes. |
| B2 | 30 | O perfil sem dados pessoais recebe o link pessoal e, em Gastos, o nome. |
| B3 | 30 e 41 | O convite da candidatura da Frente mostra partido e número. |
| T1 | 30 | Com 30.000 pessoas, "Quem trouxe quem" passa do teto de 3 segundos. |
| T2 | 30 e 41 | Com 30.000 pessoas, a planilha da Rede fica na beira do teto de 3 segundos e pode ser cortada. |

## O que sai

Em `saida/<banco>-<rodada>/`, na pasta de trabalho: `casos.json`, `telas.json`, `planilhas.json`, `enderecos.json` (cada endereço que o navegador chamou), `chamadas.jsonl` (cada chamada, com senha e token mascarados), `sonda.json`, `permissoes.md`, `capturas/` e `tempo/`. O arquivo `diferencas.md` fica na pasta do segundo banco.

## Por que o endereço local não vai para o ar

A troca do endereço acontece numa cópia, na pasta de trabalho. O arquivo `web/js/config.js` do repositório não muda. O teste `testes/pacote.test.mjs` monta o pacote de publicação e a cópia: o pacote não tem nenhum endereço local, e a cópia só muda em `config.js`, `_headers`, `sw.js` e `versao.json`. O publicador leva só `publicacao/pacote`, e a pasta `integracao` não está na lista do que entra.

## Limites

- O Supabase tem a extensão `safeupdate`, que recusa `update` e `delete` sem `where`. O Postgres local não tem.
- O Supabase real passa por Cloudflare e Kong. A porta local só imita o que a web usa.
- O serviço de CEP e o WhatsApp são simulados no navegador. Nenhum pedido das páginas sai do computador. O `wrangler` e o Chrome podem procurar versão nova por conta própria.
- O bloco do relógio muda a data de entrada de 3 pessoas e cria 1 pessoa com papel de candidatura direto no banco local. As telas não têm caminho para isso.
- O tempo medido é o deste computador, com 1 pessoa usando. Não é o tempo da produção.
