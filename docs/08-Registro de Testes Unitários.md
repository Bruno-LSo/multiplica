# Registro de Testes Unitários

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 08. Registro de Testes Unitários | 3.5 | 02/01/2027 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 26/12/2026 | Bruno-LSO | Execução de 26/12/2026: 320 casos |
| 1.2 | 26/12/2026 | Bruno-LSO | Execução com a onda B4: 327 casos |
| 1.3 | 26/12/2026 | Bruno-LSO | Execução com a onda B5: 337 casos |
| 1.4 | 27/12/2026 | Bruno-LSO | Execução com a onda B6: 344 casos |
| 1.5 | 27/12/2026 | Bruno-LSO | Execução com a onda B7: 356 casos |
| 1.6 | 27/12/2026 | Bruno-LSO | Execução com a onda B8: 364 casos |
| 1.7 | 28/12/2026 | Bruno-LSO | Execução com a onda B9: 370 casos |
| 1.8 | 28/12/2026 | Bruno-LSO | Execução com a onda B10: 375 casos |
| 1.9 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi. Execução com a onda B11: 385 casos |
| 2.0 | 28/12/2026 | Bruno-LSO | Execução com a onda B12: 401 casos |
| 2.1 | 29/12/2026 | Bruno-LSO | Execução com a onda B13: 412 casos |
| 2.2 | 29/12/2026 | Bruno-LSO | Execução com a onda B14 |
| 2.3 | 29/12/2026 | Bruno-LSO | Execução com a onda B15: 421 casos. Contagem de 3 arquivos corrigida pela execução |
| 2.4 | 30/12/2026 | Bruno-LSO | Execução com a onda B16: 425 casos |
| 2.5 | 30/12/2026 | Bruno-LSO | Execução com a onda B17: 431 casos |
| 2.6 | 30/12/2026 | Bruno-LSO | Execução com a onda B18: 434 casos |
| 2.7 | 30/12/2026 | Bruno-LSO | Execução com a onda B19: 438 casos |
| 2.8 | 30/12/2026 | Bruno-LSO | Execução com a onda B20: 443 casos |
| 2.9 | 30/12/2026 | Bruno-LSO | Execução com a onda B21: 445 casos |
| 3.0 | 31/12/2026 | Bruno-LSO | Execução com a onda B22: 460 casos |
| 3.1 | 31/12/2026 | Bruno-LSO | Execução com a onda B23: 484 casos |
| 3.2 | 31/12/2026 | Bruno-LSO | Execução com a onda B24: 487 casos |
| 3.3 | 31/12/2026 | Bruno-LSO | Execução com a onda B25: 489 casos |
| 3.4 | 31/12/2026 | Bruno-LSO | Execução com a onda B26: 489 casos |
| 3.5 | 02/01/2027 | Bruno-LSO | Execução com a onda B27: 489 casos. CT-150 com a regra nova dos passos do convite |

## Escopo

Os testes unitários cobrem as regras que rodam sem navegador e sem banco: formato dos campos, permissão da tela, rotas, montagem do pacote, planilha, service worker e contrato com o banco.

## Ferramentas

| Ferramenta | Uso |
|---|---|
| `node --test` | Executa os testes, sem biblioteca extra |
| `node:assert` | Compara o resultado |

## Como rodar

Na raiz do repositório:

```
node --test web/testes/ publicacao/testes/ integracao/testes/
```

O comando monta o pacote de publicação. Pare o `wrangler dev` antes de rodar.

## Casos de teste

| ID | Arquivo | O que prova | Requisitos | Casos |
|---|---|---|---|---:|
| CT-01 | `web/testes/regras.test.mjs` | Formato de nome, celular, e-mail, CPF, CEP, número, rede social e slug | RF-002 | 92 |
| CT-02 | `web/testes/dados.test.mjs` | Chamada ao banco, nova tentativa, chave da gravação, mensagens de erro e contrato com as migrações | RF-054 | 39 |
| CT-03 | `web/testes/exemplo.test.mjs` | O servidor de exemplo devolve o mesmo que o banco | RF-029 a RF-041 | 25 |
| CT-04 | `web/testes/casca.test.mjs` | Destinos por perfil, permissões, busca, meta e regras do visual | RF-014, RF-031, RF-050 | 17 |
| CT-05 | `web/testes/telas.test.mjs` | Mapa, cartão, senha nova, contato, rótulos, ajuda e município novo | RF-010, RF-016, RF-020 | 16 |
| CT-06 | `web/testes/onda-d.test.mjs` | Listas de referência, planilha CSV, reais e Histórico | RF-035 a RF-037 | 15 |
| CT-07 | `web/testes/nome-exibicao.test.mjs` | Nome que aparece, organização em "nada" e Mudar dados | RF-007, RF-013, RF-043, RF-044 | 11 |
| CT-08 | `web/testes/formato.test.mjs` | Número, percentual, data e moeda, em 1 lugar só | RNF-019 | 7 |
| CT-09 | `web/testes/rede.test.mjs` | Estado da Rede no endereço, grupos e planilha de pessoas | RF-018, RF-036 | 7 |
| CT-10 | `publicacao/testes/rotas.test.mjs` | Rotas, domínio próprio, `www`, palavras reservadas, cabeçalhos e pacote | RF-001, RF-008, RF-056, RNF-011 | 70 |
| CT-11 | `publicacao/testes/aplicativo.test.mjs` | Manifesto, ícones, alcance e service worker | RF-052, RF-053 | 14 |
| CT-12 | `integracao/testes/pacote.test.mjs` | Nenhum endereço local entra no pacote | RNF-011 | 1 |
| CT-13 | `web/testes/regra-unica.test.mjs` | 1 regra só de nome igual à do banco, 1 quadro só para os 4 estados, valor em reais sem quebra | RF-022, RF-031, RNF-019 | 7 |
| CT-14 | `web/testes/onda-b5.test.mjs` | Autorização de mensagens num lugar só, ritmo da meta até o prazo, marca do gasto e fontes de Cenários | RF-015, RF-017, RF-023, RF-032, RF-033, RF-035 | 10 |
| CT-15 | `web/testes/onda-b6.test.mjs` | Frase da meta em cada borda, período legível, cada dado de exemplo dentro da regra do cadastro, ficha sem rótulo vazio e Liderança só com a rede dela | RF-014, RF-017, RF-019, RF-023, RF-032 | 7 |
| CT-16 | `web/testes/onda-b7.test.mjs` | Modo exemplo com o perfil preso à região em todas as leituras, Histórico sem quem está fora da área e planilha de cenários | RF-018, RF-033, RF-036, RF-037 | 12 |
| CT-108 | `web/testes/onda-b8.test.mjs` | Modo exemplo: a árvore inteira de 3 perfis fecha com a Lista e com a conta refeita, com 2 filtros; Quem trouxe em 1 regra; faixa de filtros em 1 componente | RF-018, RF-019, RF-036 | 8 |
| CT-117 | `web/testes/onda-b9.test.mjs` | Decisões de 27/12/2026 na web e no modo exemplo: gastos sem sinal em cada perfil sem a permissão, "Pediu para sair", base da população, campos do convite, área de atuação, entradas por link e por QR, texto único | RF-002, RF-018, RF-020, RF-023, RF-027, RF-031, RF-035 | 18 |
| CT-129 | `web/testes/onda-b10.test.mjs` | O link pronto segue o nome e a edição, o erro abre o campo com o foco, e nenhuma tela diz "endereço do convite" | RF-038, RF-039, RF-042, RF-046 | 5 |
| CT-131 | `web/testes/onda-b11.test.mjs` | 1 nome só: nenhuma tela com o nome antigo ou com outra grafia, página e manifesto iguais a `NOME_PRODUTO`; logo com o nome certo e sem fonte externa; link de convite sempre no domínio próprio | RF-025, RF-052, RF-056 | 6 |
| CT-133 | `publicacao/testes/buscadores.test.mjs` | `noindex` em toda rota, nos 3 endereços, em toda página e na resposta de erro; `robots.txt`; prévia igual em todo convite; figura de 1200 por 630 px até 100 KB | RF-060, RNF-020 | 9 |
| CT-134 | `web/testes/onda-b12.test.mjs` | Código no modo exemplo, aviso na janela da senha, banco antigo, textos do final do link e nenhum sinal do serviço de envio na web | RF-058, RF-059, RNF-021 | 7 |
| CT-139 | `web/testes/onda-b13.test.mjs` | Título sem tipo repetido, rede social com 1 sinal, casas da legenda, 1 unidade na frase do ritmo, termo da prestação de contas, nome de perfil, texto do perfil que o acesso não vê, dados do exemplo e pé da janela em toda janela que grava | RF-002, RF-020, RF-027, RF-031, RF-032, RF-035, RNF-023 | 10 |
| CT-144 | `web/testes/onda-b14.test.mjs` | Vidro só no bloco "material", 3 alturas, letra base decidida em 1 linha, medida em `rem`, efeitos de 120 a 320 ms e nenhuma faixa que rola de lado | RNF-012, RNF-018, RNF-024, RNF-025 | 5 |
| CT-147 | `web/testes/onda-b15.test.mjs` | A faixa decide sozinha quando vira janela, em 1 lugar; os números e o anel usam o mesmo relógio; o aumento da tela larga só carrega em 1366 px ou mais e para em 1,6 vez | RNF-026, RNF-027 | 3 |
| CT-150 | `web/testes/onda-b16.test.mjs` | O link da campanha do exemplo tem entradas em 30 dias, e a soma dos dias é o total; a célula de data não quebra; os passos do convite só são baixados quando o cadastro não cabe | RF-027, RNF-026, RNF-028, RNF-030 | 3 |
| CT-161 | `web/testes/onda-b17.test.mjs` | Ano da eleição por cargo no exemplo, igual ao do banco; ano informado vale; o final antigo abre o convite e ninguém mais o usa; mensagem igual à do banco; aviso do acesso novo na janela | RF-061 a RF-063 | 6 |
| CT-174 | `web/testes/onda-b18.test.mjs` | Prévia do convite com a mesma frase em Marca e em Ajustes; nenhuma tela com regra própria de filtro; o erro do final do link some ao digitar | RF-038, RF-063, RNF-026 | 4 |
| CT-171 | `web/testes/onda-b19.test.mjs` | Troca do ano no exemplo, com a mesma faixa do banco; trocar só o cargo não troca o ano; recusa a quem não muda o cargo; frase do Histórico e mensagem do erro | RF-064 | 4 |
| CT-175 | `web/testes/onda-b20.test.mjs` | A faixa do ano chega à tela, e todo ano sugerido cabe nela; a criação e "Mudar dados" recusam o mesmo ano com a mesma resposta; a faixa fica em 1 lugar só; a lista devolve todas as linhas do filtro, de todas as páginas; Gastos tem 1 soma só | RF-035, RF-061, RF-064 | 5 |
| CT-182 | `web/testes/onda-b21.test.mjs` | Só 1 função escolhe o desenho da Hoje, e o CSS dos 3 desenhos não olha a altura da janela; a largura da etiqueta de filtro não depende da animação | RNF-026, RNF-029 | 2 |
| CT-183 | `web/testes/onda-b22.test.mjs` | Sobras com casos montados à mão, com a conta escrita: exigências de 80% e 20%, fase final, listas sem candidato com 10%, empate e vaga única; a fase de cada cadeira e a ajuda com a fonte; e-mails enviados por página e filtro, mascarados, só para a plataforma | RF-033, RF-065 | 15 |
| CT-189 | `publicacao/testes/parte.test.mjs` | Código das telas restritas: bilhete válido entrega sem cache; 15 recusas, com o banco fora do ar entre elas, iguais a um endereço que não existe em corpo, código e cabeçalhos; nenhum arquivo público cita a seção; 202 respostas do exemplo publicado lidas | RF-035, RNF-002 | 24 |
| CT-193 | `web/testes/onda-b24.test.mjs` | As 64 datas de "E-mails enviados" no exemplo partem do relógio do exemplo e não mudam com o do aparelho; a janela usa o cabeçalho de filtros das listas | RF-065 | 3 |
| CT-194 | `web/testes/onda-b25.test.mjs` | O título que abre e fecha é montado em 1 lugar só, e as 3 telas o usam; a lista em janela diz "Filtros (N)" | RF-016, RF-033 | 2 |
| | **Total** | | | **489** |

O CT-01 soma 91 casos de formato e 1 caso que confere a contagem. Os 12 casos a menos eram da data de nascimento e do título de eleitor, que saíram do convite.

### Regras permanentes

Estes testes falham quando alguém quebra uma regra do projeto:

- Cor fora de `tokens.css` ou animação fora de `efeitos.js`.
- Número, data ou moeda formatados fora de `formato.js`.
- Rótulo de número escrito na tela, em vez de vir do banco.
- Função do banco sem mensagem de erro na tela.
- Função da tela com parâmetro diferente do que está nas migrações.
- Nome do produto com outra grafia, ou diferente do que está em `config.js`.
- Página que chama fonte, script ou imagem de fora.
- Página ou resposta sem `noindex`.

## Resultado da última execução

| Item | Valor |
|---|---|
| Data | 02/01/2027 |
| Código | ramo `fecho-b27` |
| Node | 20.20.2 |
| Resultado | 489 de 489, 0 falha |
| Fonte | Execução feita para este documento |

## Execuções anteriores

| Data | Código | Resultado | Fonte |
|---|---|---|---|
| 07/12/2026 | `main` em `647fcd3` | 241 de 241 | Registro da operação |
| 23/12/2026 | `main` em `910ba14` | 254 de 254 | Registro da operação |
| 23/12/2026 | `main` em `fabb06f` | 261 de 261 | Registro da operação |
| 24/12/2026 | `main` em `cfe3e14` | 303 de 303 | Registro da operação |
| 24/12/2026 | `web-contrato-8` em `eab747c` | 318 de 318 | Relatório da frente e conferência da coordenação |
| 24/12/2026 | ramo `documentacao`, sobre `eab747c` | 318 de 318 | Execução feita para a versão 1.0 deste documento |
| 27/12/2026 | ramo `fecho-b8` | 364 de 364 | Execução feita para a versão 1.6 deste documento |
| 28/12/2026 | ramo `fecho-b9` | 370 de 370 | Execução feita para a versão 1.7 deste documento |
| 28/12/2026 | ramo `fecho-b10` | 375 de 375 | Execução feita para a versão 1.8 deste documento |
| 28/12/2026 | ramo `fecho-b11` | 385 de 385 | Execução feita para a versão 1.9 deste documento |
| 28/12/2026 | ramo `fecho-b12` | 401 de 401 | Execução feita para a versão 2.0 deste documento |
| 29/12/2026 | ramo `fecho-b13` | 412 de 412 | Execução feita para a versão 2.1 deste documento |
| 29/12/2026 | ramo `fecho-b15` | 421 de 421 | Execução feita para a versão 2.3 deste documento |
| 29/12/2026 | ramo `fecho-b14` | 417 de 417 | Execução feita para a versão 2.2 deste documento |
| 30/12/2026 | ramo `fecho-b16` | 425 de 425 | Execução feita para a versão 2.4 deste documento |
| 30/12/2026 | ramo `fecho-b17` | 431 de 431 | Execução feita para a versão 2.5 deste documento |
| 30/12/2026 | ramo `fecho-b18` | 434 de 434 | Execução feita para a versão 2.6 deste documento |
| 30/12/2026 | ramo `fecho-b19` | 438 de 438 | Execução feita para a versão 2.7 deste documento |
| 30/12/2026 | ramo `fecho-b20` | 443 de 443 | Execução feita para a versão 2.8 deste documento |
| 30/12/2026 | ramo `fecho-b21` | 445 de 445 | Execução feita para a versão 2.9 deste documento |
| 31/12/2026 | ramo `fecho-b22` | 460 de 460 | Execução feita para a versão 3.0 deste documento |
| 31/12/2026 | ramo `fecho-b23` | 484 de 484 | Execução feita para a versão 3.1 deste documento |
| 31/12/2026 | ramo `fecho-b24` | 487 de 487 | Execução feita para a versão 3.2 deste documento |
| 31/12/2026 | ramo `fecho-b26` | 489 de 489 | Execução feita para a versão 3.4 deste documento |
| 31/12/2026 | ramo `fecho-b25` | 489 de 489 | Execução feita para a versão 3.3 deste documento |
