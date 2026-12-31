# Prova real local

Roda a web de verdade contra o banco de verdade, no próprio computador. Nada chama a produção.

```
node integracao/rodar.mjs --rodadas 2 --tempo
```

O comando sobe a pilha do zero, faz o roteiro pela tela no Chrome, chama cada função com cada perfil e derruba tudo. Sem opção, o banco recebe todas as migrações do repositório. A produção está com 90, todas as do repositório. Quando houver migração sem aplicar, prove a web nova nos 2 bancos: `--banco 90,91`, com o número de cada um. O código de saída é 1 se 1 conferência falhar.

## Opções

| Opção | O que faz |
|---|---|
| `--banco 73` | Quantas migrações o banco recebe. Sem a opção, todas. `66` é a versão 14, `73` é a versão 15, `77` é a versão 16, `78` é a versão 17, `79` é a versão 18, `83` é a versão 19, `84` é a versão 20, `85` é a versão 21, `88` é a versão 22 e `90` é a versão 23. Com menos de 90, o roteiro para na 1ª tela de Gastos: a web não oferece "Gastos" a um perfil quando o banco é antigo. Com 2 números, `73,77`, roda os 2 e compara. Com 3, roda os 3, sem comparar. |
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
| 8794 | Correio de prova: recebe os e-mails no lugar do Resend (`banco/testes/correio.mjs`). Só com 75 migrações ou mais |

## Arquivos

| Arquivo | O que faz |
|---|---|
| `rodar.mjs` | O comando. |
| `pilha.mjs` | Sobe e derruba a pilha; cria o banco com as migrações e as cargas. |
| `base.sql` | Papéis, limites de tempo e extensões que o Supabase já traz. |
| `porta.mjs` | Entrada das chamadas, com registro e queda simulada. |
| `roteiro.py` | Os passos, pela tela. Aceita o começo do nome de 1 bloco, para desenvolver. |
| `comum.py` e `conferir.py` | Apoio do roteiro e a conferência: número da tela = lista que abre = consulta direta. |
| `sonda.mjs` | Cada função x cada perfil, na própria candidatura e em candidatura alheia. Depois, varre a resposta inteira de cada leitura em 5 perfis: nenhum id, link, celular, e-mail ou nome de pessoa fora da área. Inclui o Histórico e a planilha dele, com 2 ações antigas do perfil preso à região sobre pessoa que saiu da região. Por fim, a varredura de Gastos: cada função com cada perfil sem a permissão financeira, sem dado, contagem, nome de perfil nem palavra do assunto. A mesma varredura com o Acesso total precisa achar: sem isso, 0 não provaria nada. Com 90 migrações, prova também o código com bilhete no Worker e no banco: válido, vencido, de outra sessão, inventado e depois de sair. Lê ainda cada endereço do pacote servido: nenhum cita o assunto. |
| `gerar.sql` | Pessoas fictícias para medir o tempo. |
| `simultaneos.mjs` | Pedidos ao mesmo tempo, com sessões de verdade: total de e-mails por dia e o mesmo final do link para 2 candidaturas. Roda no fim de cada rodada. Com menos de 81 migrações, passar do total conta como `DEFEITO`. |
| `comparar.mjs` | Tabela de diferenças, quando `--banco` recebe 2 números. |
| `testes/` | `node --test integracao/testes/`: o endereço local não entra no pacote. |

## O que o roteiro prova

| Bloco | Prova |
|---|---|
| `passo10_queda` | A rede cai depois da gravação e o Chrome reenvia sozinho: 2 chegadas, 1 registro. Vale em gasto, convite público e conta nova, com "Gerar senha nova". |
| `passo7b_pedidos` | Do link de equipe até a pessoa entrar com a senha inicial e trocar. Com a versão 9, a tarefa de Hoje leva aos pedidos. |
| `passo7c_senha_por_codigo` | "Esqueci a senha": o código chega ao correio de prova, o errado é recusado, o certo grava e encerra as outras sessões. Nenhum e-mail traz senha nem nome. Com 73 migrações, a tela manda falar com a equipe. |
| `passo11_semnomes` e `passo11b_consulta` | O perfil sem dado pessoal não vê nome. O perfil que não edita não vê botão de gravar. |
| `passo13b_espera` | A espera da entrada, com contagem. |
| `passo12_organizacao` | A organização abre a candidatura, volta e muda os dados dela. Com 84 migrações, o cargo novo sugere o ano, 1999 é recusado e o banco grava o ano da tela. |
| `passo2_organizacoes` | Cria as candidaturas. Desde a migração 85, a criação recusa 2100 com a faixa do banco. |
| `passo18_final_do_link` | Ajustes muda o final do link: o antigo e o novo abrem o convite, o cadastro entra na mesma candidatura e o Histórico mostra os 2. |
| `arvore` | Depois da sonda, com o perfil preso à região: o alto, a soma dos ramos, as pessoas na árvore, a Lista e o banco dão o mesmo total. Com menos de 66 migrações, a tela diz quantas pessoas não aparecem. |
| `tempo` | A planilha em páginas com 30.000 pessoas: linhas do arquivo = banco. Traz também "Cancelar". |

## Defeitos conhecidos do banco

Com 81 migrações ou mais, nenhum. Até a 80, passar do total de e-mails por dia conta como `DEFEITO`, em `simultaneos.mjs`. Até a 68, os achados da varredura de Gastos contam como `DEFEITO`: a tela não mostra a seção, mas a resposta do banco ainda traz o assunto. Com 65 migrações ou mais, a varredura de área não acha nada. Com 64, o Histórico e a planilha dele ainda trazem ao perfil restrito o identificador de pessoa que saiu da área. Até a 63, a Liderança e o perfil preso à região recebem identificador de pessoa de fora da área. O roteiro e a sonda contam isso à parte, à vista, como `DEFEITO`. Com a 64, o mesmo caso é `FALHA` e reprova a rodada; no Histórico, com a 65. Os casos B1, B2, B3, T1 e T2 foram corrigidos até a migração 50.

## O que sai

Em `saida/<banco>-<rodada>/`, na pasta de trabalho: `casos.json`, `telas.json`, `planilhas.json`, `enderecos.json` (cada endereço que o navegador chamou), `chamadas.jsonl` (cada chamada, com senha e token mascarados), `sonda.json`, `permissoes.md`, `area.md` e `gastos.md` (o que cada varredura achou, por função e perfil), `capturas/` e `tempo/`. Com 2 bancos, `diferencas.md` fica na pasta do segundo.

## Por que o endereço local não vai para o ar

A troca do endereço acontece numa cópia, na pasta de trabalho. O arquivo `web/js/config.js` do repositório não muda. O teste `testes/pacote.test.mjs` monta o pacote de publicação e a cópia: o pacote não tem nenhum endereço local, e a cópia só muda em `config.js`, `_headers`, `sw.js` e `versao.json`. O publicador leva só `publicacao/pacote`, e a pasta `integracao` não está na lista do que entra.

## Limites

- O Supabase tem a extensão `safeupdate`, que recusa `update` e `delete` sem `where`. O Postgres local não tem.
- O Supabase real passa por Cloudflare e Kong. A porta local só imita o que a web usa.
- O correio de prova faz o papel do `pg_net` e do Resend. O envio pelo serviço de verdade só tem prova na produção.
- O serviço de CEP e o WhatsApp são simulados no navegador. Nenhum pedido das páginas sai do computador. O `wrangler` e o Chrome podem procurar versão nova por conta própria.
- O bloco do relógio muda a data de entrada de 3 pessoas e cria 1 pessoa com papel de candidatura direto no banco local. As telas não têm caminho para isso.
- O tempo medido é o deste computador, com 1 pessoa usando. Não é o tempo da produção.
- O `wrangler dev` 4.86.0 às vezes prende pedidos por mais de 30 s, até de arquivo estático, depois de uns 5 s parado. O roteiro abre a página de novo 1 vez, avisa e soma quantas foram. Se a 2ª abertura também prender, a rodada reprova.
