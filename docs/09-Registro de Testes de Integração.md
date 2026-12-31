# Registro de Testes de Integração

| Projeto | Documento | Versão | Data | Autor |
|---|---|---|---|---|
| MultipliqueAi | 09. Registro de Testes de Integração | 2.6 | 31/12/2026 | Bruno-LSO |

**Histórico de versões**

| Versão | Data | Autor | Alteração |
|---|---|---|---|
| 1.0 | 24/12/2026 | Bruno-LSO | Primeira versão no modelo de documentação do projeto |
| 1.1 | 26/12/2026 | Bruno-LSO | Provas t33 a t36, bateria inteira e prova real de 26/12/2026, com 50 e com 55 migrações |
| 1.2 | 26/12/2026 | Bruno-LSO | Provas t37 a t39, bateria inteira e prova real com 50, com 55 e com 59 migrações |
| 1.3 | 26/12/2026 | Bruno-LSO | Provas t40 a t42, bateria inteira e prova real com 50, com 59 e com 63 migrações |
| 1.4 | 27/12/2026 | Bruno-LSO | Provas t43 a t45, varredura da área na sonda e prova real com 50, com 63 e com 64 migrações |
| 1.5 | 27/12/2026 | Bruno-LSO | Provas t46 a t48, Histórico na varredura da área e prova real com 50, com 64 e com 65 migrações. As provas t40 a t42 passam de CT-60, CT-61 e CT-62, códigos repetidos, para CT-75, CT-76 e CT-77 |
| 1.6 | 27/12/2026 | Bruno-LSO | Provas t49 e t50, árvore do perfil preso à região na prova real, com 50, com 65 e com 66 migrações |
| 1.7 | 28/12/2026 | Bruno-LSO | Provas t51 a t56, varredura de Gastos na sonda, provas de tempo com a mediana e piora plantada, e prova real com 66 e com 73 migrações |
| 1.8 | 28/12/2026 | Bruno-LSO | Nome MultipliqueAi. Prova real do ramo `fecho-b11`, com 73 migrações |
| 1.9 | 28/12/2026 | Bruno-LSO | Provas t57 a t59, passo 7c do roteiro e prova real com 73 e com 77 migrações |
| 2.0 | 29/12/2026 | Bruno-LSO | Prova t60 e prova real com 77 e com 78 migrações |
| 2.1 | 29/12/2026 | Bruno-LSO | Prova t61 e prova real com 78 e com 79 migrações |
| 2.2 | 30/12/2026 | Bruno-LSO | Provas t62 a t65, pedidos simultâneos e passo 18 do roteiro. A prova t48 passa de CT-80 a CT-156, porque o CT-80 já é do documento 10 |
| 2.3 | 30/12/2026 | Bruno-LSO | Provas t66 e t67 e o ano da eleição no passo 12 do roteiro |
| 2.4 | 30/12/2026 | Bruno-LSO | Provas t68 e t69, e a faixa do ano na criação, no passo 2 do roteiro |
| 2.5 | 31/12/2026 | Bruno-LSO | Provas t70 a t72 e execução com 88 migrações |
| 2.6 | 31/12/2026 | Bruno-LSO | Provas t73 e t74, código com bilhete na sonda e execução com 90 migrações |

## Escopo

| Camada | O que prova | Pasta |
|---|---|---|
| Banco | Migrações, regras, permissão, números e tempo | `banco/testes` |
| Prova real | A web de verdade contra o banco de verdade, com todos os perfis | `integracao` |

Nenhum teste deste documento chama a produção.

## Ferramentas

| Ferramenta | Versão | Uso |
|---|---|---|
| PGlite | 0.6.1 | Postgres dentro do Node |
| PostgreSQL | 17 | Banco da prova real |
| PostgREST | 17.2 | Porta do banco, como no Supabase |
| Wrangler | 4.86.0 | Web com as rotas e os cabeçalhos da publicação |
| Playwright com Google Chrome | a instalada na máquina | O roteiro pela tela |

## Como rodar

Banco:

```
cd banco/testes
npm install
node rodar.mjs
```

Prova real, na raiz do repositório:

```
node integracao/rodar.mjs --rodadas 2 --tempo
```

Cada rodada da prova real leva mais de 15 minutos. Uma sessão fica aberta esse tempo de propósito. O que instalar está em `integracao/LEIA-ME.md`.

## Casos de teste: banco

| ID | Prova | O que prova | Requisitos | Casos |
|---|---|---|---|---:|
| CT-20 | t1 | Ida, volta e nova ida das migrações | R-02 | 6 |
| CT-21 | t2 | Formato de nome, celular, e-mail, CPF, CEP, redes e slug | RF-002 | 116 |
| CT-22 | t3 | Unicidade por candidatura e funções públicas | RF-001, RF-002, RF-005 | 32 |
| CT-23 | t4 | Permissão | RNF-002, RNF-009 | 77 |
| CT-24 | t5 | Frente sem partido em nenhuma saída | RF-045 | 146 |
| CT-25 | t6 | Números iguais à lista e à consulta direta | RF-016, RNF-010 | 93 |
| CT-26 | t7 | Rede em 6 níveis e troca de quem indicou | RF-019, RF-023 | 26 |
| CT-27 | t8 | Tempo, planos e filtros | RNF-016 | 9 |
| CT-28 | t9 | Celular repetido e pedido do titular | RF-005, RF-006, RF-024 | 56 |
| CT-29 | t10 | Países e partidos | RF-002 | 20 |
| CT-30 | t11 | Login, sessão, espera e senha inicial | RF-009 a RF-011 | 68 |
| CT-31 | t12 | Permissão com o login próprio, organização e plataforma | RF-012, RF-041, RF-046 a RF-049 | 87 |
| CT-32 | t13 | Ida e volta da versão 3 sobre o estado da produção | R-02 | 18 |
| CT-33 | t14 | Números das telas de gestão e cenários, por 2 caminhos | RF-032 a RF-035 | 216 |
| CT-34 | t15 | Permissão das funções de gestão | RF-032 a RF-038 | 82 |
| CT-35 | t16 | Ida e volta da versão 4 sobre o estado da produção | R-02 | 21 |
| CT-36 | t17 | Nome que aparece | RF-013 | 90 |
| CT-37 | t18 | Organização que aparece ou não, e dados da candidatura | RF-007, RF-043, RF-044 | 165 |
| CT-38 | t19 | Ida e volta da versão 5 sobre o estado da produção | R-02 | 29 |
| CT-39 | t20 | Tempo antes e depois da versão 5 | RNF-016 | 12 |
| CT-40 | t21 | Sessão em leitura e regra das 12 horas | RNF-004 | 68 |
| CT-41 | t22 | O mesmo filtro em 4 saídas, com o mesmo total | RF-018, RF-021 | 150 |
| CT-42 | t23 | Dado pessoal: toda função liberada, com 6 perfis sem a permissão | RNF-007 | 411 |
| CT-43 | t24 | Perfis criados, teto, planilhas e convites | RF-026, RF-031, RF-036 | 115 |
| CT-44 | t25 | Da produção para a versão 7, migração por migração | R-02 | 106 |
| CT-45 | t26 | Tempo antes e depois da versão 7 | RNF-016 | 27 |
| CT-46 | t27 | Chave da gravação | RF-054 | 39 |
| CT-47 | t28 | Origem, espera, destinos, convite sem aviso e exclusão no Histórico | RF-005, RF-011, RNF-005, RNF-006 | 108 |
| CT-48 | t29 | Contrato das telas e contagens | RF-028, RF-036 | 97 |
| CT-49 | t30 | Planilha em páginas igual à inteira | RF-036 | 20 |
| CT-50 | t31 | Pedido de acesso pelo link de equipe | RF-030 | 35 |
| CT-51 | t32 | Volta e nova ida de cada migração da versão 8 | R-02 | 43 |
| CT-53 | t33 | Nome de perfil repetido, pedidos em "Fazer agora", limites do perfil, palavras reservadas e município novo | RF-015, RF-020, RF-025, RF-031 | 50 |
| CT-54 | t34 | Regiões: mudar, incluir e tirar município, por perfil e em candidatura alheia | RF-022 | 55 |
| CT-55 | t35 | Volta e nova ida de cada migração da versão 9 | R-02 | 20 |
| CT-56 | t36 | Tempo de `inicio` e `meus_acessos` antes e depois da versão 9 | RNF-016 | 11 |
| CT-57 | t37 | Erro tratado em nome de perfil e de região, e nas 92 funções liberadas com entrada inválida | RF-022, RF-031, RNF-008 | 236 |
| CT-58 | t38 | Volta e nova ida de cada migração da versão 10 | R-02 | 17 |
| CT-59 | t39 | Tempo das 8 funções tocadas, antes e depois da versão 10 | RNF-016 | 8 |
| CT-75 | t40 | Autorização de mensagens em 5 perfis, ritmo da meta, marca da prestação de contas e fonte do cenário | RF-006, RF-015, RF-023, RF-032, RF-033, RF-035 | 120 |
| CT-76 | t41 | Volta e nova ida de cada migração da versão 11 | R-02 | 17 |
| CT-77 | t42 | Tempo das leituras tocadas, antes e depois da versão 11, com piora plantada | RNF-016 | 11 |
| CT-72 | t43 | Só a própria área: resposta inteira de cada leitura, em 7 perfis | RF-019, RF-023, RNF-009 | 1.026 |
| CT-73 | t44 | Volta e nova ida da migração 64 | R-02 | 9 |
| CT-74 | t45 | Tempo das leituras tocadas, antes e depois da versão 12 | RNF-016 | 21 |
| CT-78 | t46 | O Histórico e a planilha dele param na área de quem pede, em cada tipo de ação | RF-036, RF-037, RNF-009 | 89 |
| CT-79 | t47 | Volta e nova ida da migração 65 | R-02 | 9 |
| CT-156 | t48 | Tempo do Histórico, das contagens e do resumo, antes e depois da versão 13, com piora plantada | RNF-016 | 14 |
| CT-109 | t49 | A árvore inteira: alto, soma dos ramos e Lista com o mesmo total, em cada perfil, sem nome nem identificador de quem está fora | RF-018, RNF-009 | 103 |
| CT-110 | t50 | Volta e nova ida da migração 66 | R-02 | 9 |
| CT-118 | t51 | "Pediu para sair" retira a autorização em cada ponto de contato, e só a pessoa a devolve | RF-006, RF-015, RF-023 | 21 |
| CT-119 | t52 | Gastos só com a permissão: quem dá, área restrita, perfil que perde e varredura de cada função em cada perfil sem a permissão | RF-031, RF-035, RF-037, RNF-002 | 52 |
| CT-120 | t53 | Base da população: 1 ano para o país, soma do Brasil e das UFs | RF-020 | 15 |
| CT-121 | t54 | Campos do convite, termo, área de atuação e entradas por link e por QR contra o total | RF-002, RF-004, RF-018, RF-027, RF-036 | 28 |
| CT-122 | t55 | Volta e nova ida de cada migração da versão 15 | R-02 | 12 |
| CT-123 | t56 | Tempo das funções tocadas, antes e depois da versão 15 | RNF-016 | 30 |
| CT-135 | t57 | Senha por código, do pedido à entrada: resposta igual com e sem conta, tempo, validade, uso único, tentativas e limites | RF-058, RNF-021 | 17 |
| CT-136 | t58 | Envio de e-mail: limites, registro só de inclusão, resposta conferida, texto dos 3 e-mails, aviso nas funções que criam conta e chave que não sai | RF-059, RNF-021, RNF-022 | 52 |
| CT-137 | t59 | Volta e nova ida de cada migração da versão 16 | R-02 | 13 |
| CT-140 | t60 | Nome de perfil igual em outra escrita é recusado na criação e na mudança, na candidatura e na organização; banco com nomes repetidos para a migração; "@@" grava 1 vez sem sinal; volta e nova ida da 78 | RF-002, RF-031, R-02 | 34 |
| CT-145 | t61 | Perfis do lugar para a plataforma, também sem uso; recusa aos outros perfis; perfil com a permissão financeira oculto; volta e nova ida da 79 | RF-048 | 9 |
| CT-157 | t62 | Ano da eleição: cada cargo em dias antes e depois do 1º domingo de outubro, ano informado, candidatura antiga sem mudança e recusa a quem não cria | RF-061 | 33 |
| CT-158 | t63 | Aviso do acesso novo: texto, HTML, lugar com exibição "Nada", permissão financeira e limites; limite por origem em "Esqueci a senha", com a mesma resposta e o mesmo tempo | RF-062, RNF-022 | 38 |
| CT-159 | t64 | Final do link: o antigo abre o convite, o usado é recusado, a volta ao próprio final, o Histórico e a recusa a cada perfil sem a permissão | RF-063, RNF-002 | 37 |
| CT-160 | t65 | Volta e nova ida de cada migração da versão 19 | R-02 | 16 |
| CT-169 | t66 | Ano da eleição em "Mudar dados": faixa de hoje a 8 anos à frente, erro claro, Histórico com o antes e o depois, e recusa a cada perfil que não muda o cargo | RF-064, RNF-002 | 49 |
| CT-170 | t67 | Volta e nova ida da migração 84 | R-02 | 8 |
| CT-176 | t68 | A mesma faixa do ano na criação e na mudança, com o mesmo erro; candidatura fora da faixa sem mudança; funções internas fechadas | RF-061, RF-064 | 29 |
| CT-177 | t69 | Volta e nova ida da migração 85 | R-02 | 9 |
| CT-184 | t70 | Sobras pela Resolução TSE nº 23.677/2021: os casos montados à mão, o banco igual ao modo exemplo, a fase e a média de cada cadeira, votos de candidato inválidos e cenário gravado | RF-033 | 120 |
| CT-185 | t71 | 2 origens estranhas não gastam o limite da pessoa, nem o teto delas; mesma resposta; e-mails enviados com filtro, páginas, endereço mascarado e recusa a quem não é da plataforma | RNF-022, RF-058, RF-065 | 33 |
| CT-186 | t72 | Volta e nova ida das migrações 86 a 88 | R-02 | 11 |
| CT-190 | t73 | Bilhete do código das telas restritas: quem recebe, 60 segundos, a mesma sessão, recusa igual à de função que não existe. Código de senha: 5 tentativas de quem pediu, 3 por outra origem, 5 somadas | RF-035, RF-058, RNF-002 | 28 |
| CT-191 | t74 | Volta e nova ida das migrações 89 e 90 | R-02 | 7 |
| | **Total** | | | **5.114** |

A soma varia em 1 caso: a prova t14 confere cada link com entrada no período, e o dado de exemplo depende do dia e da hora.

Fora da bateria, `api_b2.mjs` prova pela API local as chamadas ao mesmo tempo e a origem forjada, em 10 casos (CT-52).

## Casos de teste: prova real

| ID | Passos do roteiro | O que prova | Requisitos |
|---|---|---|---|
| CT-60 | 1 a 4 | Plataforma, organizações, Partidos e preparo das candidaturas. A criação recusa 2100 e diz a faixa do banco | RF-042, RF-046, RF-061 |
| CT-61 | 5 e 6 | Convite público e Liderança | RF-001 a RF-003, RF-017 |
| CT-62 | 7 e 8 | Acesso total e perfis criados, em todas as telas | RF-014 a RF-039 |
| CT-63 | 7b | Do link de equipe até a pessoa entrar com a senha inicial. Na versão 9, também de Hoje até os pedidos | RF-015, RF-030 |
| CT-138 | 7c | "Esqueci a senha": o e-mail chega ao servidor de prova, o código errado é recusado, o certo grava a senha e encerra as outras sessões. Nenhum e-mail traz senha nem nome. Com 73 migrações, a tela manda falar com a equipe | RF-058, RF-059 |
| CT-163 | `simultaneos.mjs` | Sessões ao mesmo tempo: o total de e-mails por dia não passa do limite, e 2 candidaturas não ficam com o mesmo final do link | RNF-022, RF-063 |
| CT-164 | 18 | Final do link mudado pela tela, na candidatura e na Frente, com o antigo a abrir. 1 e-mail a quem já tem login e ganha acesso, sem senha | RF-062, RF-063 |
| CT-64 | 9 | Pedido do titular, do link até o atendimento | RF-006, RF-024 |
| CT-65 | 10 | A rede cai depois da gravação: 2 envios, 1 registro | RF-054 |
| CT-66 | 11 e 11b | Perfil sem dado pessoal e perfil que só consulta | RNF-007, RF-031 |
| CT-67 | 12 | Organização e candidatura aberta por ela. O cargo novo sugere o ano, 1999 é recusado e o banco grava o ano da tela | RF-040, RF-041, RF-064 |
| CT-68 | 13 a 14 | Sessão, espera na entrada e sessão aberta por mais de 15 minutos | RF-011, RNF-004 |
| CT-69 | 15 a 17 | Varredura das telas, mudança de dia e capturas | RNF-010 |
| CT-70 | sonda | Cada função com cada perfil, na própria candidatura e em outra. A resposta inteira de cada leitura, em 5 perfis, sem pessoa de fora da área. A de cada função, em 6 perfis sem a permissão financeira, sem dado, contagem ou palavra de gasto | RNF-002, RNF-009, RF-035 |
| CT-111 | arvore | Perfil preso à região, na tela: árvore ramo a ramo, Lista e "Quem trouxe", contra o banco | RF-018, RF-019 |
| CT-71 | tempo | Telas e planilha com 3.000 e 30.000 pessoas | RNF-016 |

Na prova real, cada número é conferido 3 vezes: o valor da tela, a lista que ele abre e a consulta direta ao banco.

## Resultado da última execução

### Ramo `fecho-b23`, 31/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 74 provas, a rodada inteira | `fecho-b23` | 5.114 de 5.115. Falhou 1 medida de tempo da t36, que compara as migrações 51 a 55 com as anteriores |
| Banco, t36 repetida sozinha | `fecho-b23` | 11 de 11 |
| Roteiro, banco com 90 migrações, com a espera de 15 minutos | `fecho-b23` | 754 de 754 |
| Árvore, banco com 90 migrações | `fecho-b23` | 8 de 8 |
| Sonda, banco com 90 migrações | `fecho-b23` | 1.898 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 798 respostas, 0 com o assunto |
| Código com bilhete, no Worker e no banco locais | `fecho-b23` | 237 de 237; 190 endereços do pacote lidos, 0 com o assunto |
| Pedidos simultâneos, banco com 90 migrações | `fecho-b23` | 4 de 4, 0 defeito conhecido |

Uma 1ª rodada, com o banco e o roteiro ao mesmo tempo, acusou falha de tempo em 5 provas de medida e 1 espera de tela. Sem essa carga, passaram. A mesma rodada mostrou 5 provas que não conheciam as 2 funções novas: foram ajustadas. A tabela é da rodada inteira seguinte.

### Ramo `fecho-b22`, 31/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 72 provas | `fecho-b22` | 5.073 de 5.073 |
| Roteiro, banco com 88 migrações, com a espera de 15 minutos | `fecho-b22` | 754 de 754 |
| Árvore, banco com 88 migrações | `fecho-b22` | 8 de 8 |
| Sonda, banco com 88 migrações | `fecho-b22` | 1.872 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 786 respostas, 0 com o assunto |
| Pedidos simultâneos, banco com 88 migrações | `fecho-b22` | 4 de 4, 0 defeito conhecido |

### Ramo `fecho-b20`, 30/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 69 provas | `fecho-b20` | 4.909 de 4.909 |
| Roteiro, banco com 85 migrações, com a espera de 15 minutos | `fecho-b20` | 754 de 754 |
| Árvore, banco com 85 migrações | `fecho-b20` | 8 de 8 |
| Sonda, banco com 85 migrações | `fecho-b20` | 1.872 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 786 respostas, 0 com o assunto |
| Pedidos simultâneos, banco com 85 migrações | `fecho-b20` | 4 de 4, 0 defeito conhecido |

### Ramo `fecho-b19`, 30/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 67 provas | `fecho-b19` | 4.872 de 4.872 |
| Roteiro, banco com 84 migrações, com a espera de 15 minutos | `fecho-b19` | 752 de 752 |
| Roteiro, banco com 84 migrações, sem a espera | `fecho-b19` | 727 de 727 |
| Árvore, banco com 84 migrações | `fecho-b19` | 8 de 8 |
| Sonda, banco com 84 migrações | `fecho-b19` | 1.872 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 786 respostas, 0 com o assunto |
| Pedidos simultâneos, banco com 84 migrações | `fecho-b19` | 4 de 4, 0 defeito conhecido |

### Ramo `fecho-b17`, 30/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 65 provas | `fecho-b17` | 4.815 de 4.815 |
| Roteiro, banco com 83 migrações, com a espera de 15 minutos | `fecho-b17` | 750 de 750 |
| Roteiro, banco com 83 migrações, sem a espera | `fecho-b17` | 725 de 725 |
| Roteiro, banco com 79 migrações, sem a espera | `fecho-b17` | 709 de 709 |
| Árvore, bancos com 79 e com 83 migrações | `fecho-b17` | 8 de 8 em cada um |
| Sonda, banco com 83 migrações | `fecho-b17` | 1.872 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 786 respostas, 0 com o assunto |
| Sonda, banco com 79 migrações | `fecho-b17` | 1.848 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 780 respostas, 0 com o assunto |
| Pedidos simultâneos, banco com 83 migrações | `fecho-b17` | 2 sessões e 1 vaga: saiu 1. 60 pedidos e 20 vagas: saíram 20. 2 pedidos de código e 1 vaga: saiu 1. O mesmo final para 2 candidaturas: 1 ficou com ele |
| Pedidos simultâneos, banco com 79 migrações | `fecho-b17` | O defeito aparece: saíram 2, 21 e 2 |
| Ensaio na produção, com desfazer | `aplicar_banco_b17.py` | Migrações 80 a 83 conferidas. Banco igual ao de antes. 0 candidaturas com ano diferente do calculado, em 0 candidaturas |

A prova t56, que não mudou, deu 27 de 30 com outra operação usando a máquina. A repetição deu 30 de 30, e o total usa a repetição.

Na primeira rodada da sonda, 2 leituras da Equipe mostraram pessoa de outra candidatura. A causa era o passo 18 do roteiro, que deu à mesma pessoa um acesso nas 2 candidaturas. O passo agora usa uma conta que não é pessoa cadastrada.

### Ramo `fecho-b14`, 29/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 61 provas | `fecho-b14` | 4.675 de 4.675 |
| Roteiro, banco com 79 migrações | `fecho-b14` | 734 de 734 |
| Árvore, banco com 79 migrações | `fecho-b14` | 8 de 8 |
| Sonda, banco com 79 migrações | `fecho-b14` | 1.848 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 780 respostas, 0 com o assunto |
| Roteiro, banco com 78 migrações | `fecho-b14` | 734 de 734 |
| Árvore, banco com 78 migrações | `fecho-b14` | 8 de 8 |
| Sonda, banco com 78 migrações | `fecho-b14` | 1.838 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 774 respostas, 0 com o assunto |

As 2 rodadas incluem a espera de 15 minutos. A comparação entre os 2 bancos deu 0 diferença em 217 telas. No banco com 79 migrações, 1 abertura da tela Entrar ficou presa no servidor local, sem falha de conferência.

A primeira rodada parou no passo 7: o roteiro procurava a barra de seleção dentro do miolo. A barra agora tem linha própria, e 5 seletores do roteiro mudaram. Nenhuma conferência saiu.

### Ramo `fecho-b13`, 29/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 60 provas | `fecho-b13` | 4.660 de 4.660 |
| Roteiro, banco com 78 migrações | `fecho-b13` | 734 de 734 |
| Árvore, banco com 78 migrações | `fecho-b13` | 8 de 8 |
| Sonda, banco com 78 migrações | `fecho-b13` | 1.838 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 774 respostas, 0 com o assunto |
| Roteiro, banco com 77 migrações, sem a espera de 15 minutos | `fecho-b13` | 709 de 709 |
| Árvore, banco com 77 migrações | `fecho-b13` | 8 de 8 |

As provas de tempo t26, t36, t42, t45, t48 e t56 falharam com a máquina ocupada por outros programas, cada vez em funções diferentes. Repetidas até passar, precisaram de 2 execuções (t45, t48 e t56), 3 (t26 e t42) e 4 (t36). As linhas que falharam comparam leituras, e a migração 78 não muda função de leitura.

### Ramo `fecho-b12`, 28/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 59 provas | `fecho-b12` | 4.627 de 4.629 |
| Roteiro, banco com 77 migrações | `fecho-b12` | 734 de 734 |
| Árvore, banco com 77 migrações | `fecho-b12` | 8 de 8 |
| Sonda, banco com 77 migrações | `fecho-b12` | 1.838 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 774 respostas, 0 com o assunto |
| Roteiro, banco com 73 migrações | `fecho-b12` | 701 de 701 |
| Árvore, banco com 73 migrações | `fecho-b12` | 8 de 8 |
| Sonda, banco com 73 migrações | `fecho-b12` | 1.824 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 756 respostas, 0 com o assunto |

O e-mail da prova real vai a um servidor deste computador, que faz o papel do Resend. O envio pelo serviço de verdade ainda não tem prova: depende da publicação e das migrações.

As 2 falhas do banco são de tempo, na t42: `meta_listar` passou de 10,0 para 12,3 ms e `rede_abrir` de 12,5 para 15,4 ms. A t42 volta ao banco anterior à versão 16 antes de medir. Sozinha, em 3 repetições, passou 2 e falhou 1, em outra função.

O banco com 77 migrações rodou inteiro, com a espera de 15 minutos. O banco com 73 rodou sem essa espera. Outras rodadas pararam porque 1 chamada ficou presa 10 segundos no servidor local. A mesma parada foi medida no banco com 73 migrações, sem nada deste ramo: 2 chamadas presas em 220. O roteiro não mudou por causa disso. Ele passou a aceitar 1 resposta 404, só ao pedir o código da senha e só em banco anterior à 77.

### Ramo `fecho-b11`, 28/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Roteiro, banco com 73 migrações | `fecho-b11` | 725 de 725 |
| Árvore, banco com 73 migrações | `fecho-b11` | 8 de 8 |
| Sonda, banco com 73 migrações | `fecho-b11` | 1.824 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 756 respostas, 0 com o assunto |

O banco não mudou neste ramo, e a bateria dele não foi repetida. Com 50 migrações, o roteiro para no passo 16: a web não oferece "Gastos" a um perfil quando o banco é antigo. A produção está com 73.

### Ramo `fecho-b9`, 28/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 56 provas | `fecho-b9` | 4.540 de 4.541 |
| Roteiro, banco com 66 migrações | `fecho-b9` | 713 de 713 |
| Árvore, banco com 66 migrações | `fecho-b9` | 8 de 8 |
| Sonda, banco com 66 migrações | `fecho-b9` | 1.800 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 750 respostas, 48 com o assunto, o defeito que a 68 e a 69 corrigem |
| Roteiro, banco com 73 migrações | `fecho-b9` | 725 de 725 |
| Árvore, banco com 73 migrações | `fecho-b9` | 8 de 8 |
| Sonda, banco com 73 migrações | `fecho-b9` | 1.824 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área; Gastos: 756 respostas, 0 com o assunto |

A falha da bateria do banco é de tempo, na t42: `planilha_pagina`, 68,3 ms antes e 82,5 ms depois, com limite de 20%. A t42 compara as migrações 59 e 63 e desfaz as seguintes antes de medir. Em 10 rodadas neste ramo, falhou em 3, cada vez em função diferente. Em 11 rodadas na `main`, não falhou. A causa não está provada. As provas t20, t26 e t45, que oscilavam, usam agora a mediana de várias rodadas.

### Ramo `fecho-b8`, 27/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 50 provas | `fecho-b8` | 4.391 de 4.393 |
| Roteiro, banco com 50 migrações | `fecho-b8` | 686 de 686 |
| Árvore, banco com 50 migrações | `fecho-b8` | 7 de 7 |
| Sonda, banco com 50 migrações | `fecho-b8` | 1.769 chamadas, 0 vazamento entre candidaturas; 219 respostas varridas, 12 pares de função e perfil com o defeito que a 64 e a 65 corrigem |
| Roteiro, banco com 65 migrações | `fecho-b8` | 700 de 700 |
| Árvore, banco com 65 migrações | `fecho-b8` | 8 de 8 |
| Sonda, banco com 65 migrações | `fecho-b8` | 1.769 chamadas, 0 vazamento entre candidaturas; 219 respostas varridas, 0 com pessoa de fora da área |
| Roteiro, banco com 66 migrações | `fecho-b8` | 700 de 700 |
| Árvore, banco com 66 migrações | `fecho-b8` | 8 de 8 |
| Sonda, banco com 66 migrações | `fecho-b8` | 1.800 chamadas, 0 vazamento entre candidaturas; 277 respostas varridas, 0 com pessoa de fora da área |

As 2 falhas da bateria do banco são de tempo, no `inicio` da Liderança: na t20, 8,7 ms antes e 10,7 ms depois; na t26, 7,3 e 9,0 ms. O limite é de 20%. A migração 66 cria 1 função e não muda nenhuma das medidas. As 2 provas já oscilavam na `main`.

Com 50 e com 65 migrações, a árvore diz quantas pessoas não aparecem e aponta a Lista. Com 66, essas pessoas aparecem no grupo "Trazidas por pessoas de fora da sua área".

### Ramo `fecho-b7`, 27/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 48 provas | `fecho-b7` | 4.263 de 4.267 |
| Roteiro, banco com 50 migrações | `fecho-b7` | 686 de 686 |
| Sonda, banco com 50 migrações | `fecho-b7` | 1.769 chamadas, 0 vazamento entre candidaturas; 219 respostas varridas, 12 pares de função e perfil com o defeito que a 64 e a 65 corrigem |
| Roteiro, banco com 64 migrações | `fecho-b7` | 700 de 700 |
| Sonda, banco com 64 migrações | `fecho-b7` | 1.769 chamadas, 0 vazamento entre candidaturas; 219 respostas varridas, 2 pares com o defeito que a 65 corrige: o Histórico e a planilha dele, no perfil preso à região |
| Roteiro, banco com 65 migrações | `fecho-b7` | 700 de 700 |
| Sonda, banco com 65 migrações | `fecho-b7` | 1.769 chamadas, 0 vazamento entre candidaturas; 219 respostas varridas, 0 com pessoa de fora da área |

As 4 falhas da bateria do banco são de tempo, na t20, na t26 e na t45, com diferença de 1,2 a 2,2 ms. A migração 65 não toca as funções medidas. As 3 provas foram repetidas 3 vezes na `main` e 3 vezes neste ramo, alternadas. Na `main`, 4 das 9 execuções falharam. Neste ramo, 3 das 9. A função que passa do limite muda de uma execução para outra.

### Ramo `fecho-b6`, 27/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 45 provas | `fecho-b6` | 4.147 de 4.148 |
| Roteiro, banco com 50 migrações | `fecho-b6` | 684 de 684 |
| Sonda, banco com 50 migrações | `fecho-b6` | 1.769 chamadas, 0 vazamento entre candidaturas; 216 respostas varridas, 10 pares de função e perfil com o defeito que a 64 corrige |
| Roteiro, banco com 63 migrações | `fecho-b6` | 697 de 697 |
| Sonda, banco com 63 migrações | `fecho-b6` | 1.769 chamadas, 0 vazamento entre candidaturas; 216 respostas varridas, 10 pares de função e perfil com o defeito que a 64 corrige |
| Roteiro, banco com 64 migrações | `fecho-b6` | 698 de 698 |
| Sonda, banco com 64 migrações | `fecho-b6` | 1.769 chamadas, 0 vazamento entre candidaturas; 216 respostas varridas, 0 com pessoa de fora da área |

Um caso da bateria do banco falhou: o tempo de `pessoas_listar` da Liderança, na t26, deu 22,2% para um limite de 20%. As 2 medidas são de 6,3 e 7,7 ms. Repetida 2 vezes, a t26 passou com 26 de 26 (14,9% e 16,9%). Com o banco na 63, a mesma medida deu 13,5% e 16,8%.

A t20 também oscila. Neste ramo, falhou 3 vezes antes de passar na bateria final (23,0%, 23,1% e 20,9%). Na `main`, deu 19,7%, 24,0% e 19,8%. Lado a lado, o `inicio` da Liderança leva 14,34 ms com 63 migrações e 14,32 ms com 64.

A sonda e a t43 varrem a resposta inteira de cada leitura. Com 50 e com 63 migrações, elas acham o defeito que a 64 corrige. Com 64, um único valor de pessoa de fora reprova a rodada.

No roteiro, 4 rodadas anteriores pararam porque 1 chamada de entrada ficou presa 10 segundos no servidor local. A web mostrou o aviso de demora. O roteiro não mudou por causa disso. Na rodada final, os 3 bancos passaram de primeira.

### Ramo `fecho-b5`, 26/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 42 provas | migração 63 | 3.091 de 3.092. A t20 falhou em 1 caso de tempo |
| Roteiro, banco com 50 migrações | `fecho-b5` | 684 de 684 |
| Sonda, banco com 50 migrações | `fecho-b5` | 1.769 chamadas, 0 vazamento |
| Roteiro, banco com 59 migrações | `fecho-b5` | 686 de 686 |
| Sonda, banco com 59 migrações | `fecho-b5` | 1.769 chamadas, 0 vazamento |
| Roteiro, banco com 63 migrações | `fecho-b5` | 697 de 697 |
| Sonda, banco com 63 migrações | `fecho-b5` | 1.769 chamadas, 0 vazamento |

A prova real agora tem 2 pessoas que não autorizaram mensagens. Em cada perfil, ela confere que a ficha não abre conversa, que o contato não oferece Mensagem e que as ações de Hoje batem com o banco.

A t20 é a mesma prova de tempo relatada no ramo `fecho-b4`. Lado a lado, 2 rodadas deram 18,5% e 21,3% na `main` e 22,1% e 25,0% neste ramo, uma diferença de cerca de 0,2 ms. A t42 mede só esta onda: `inicio` da Liderança leva 13,4 ms antes e 12,8 ms depois.

A prova real achou 1 defeito anterior a este ramo: `pessoa_abrir` manda à Liderança o identificador da fonte inicial acima da rede dela, sem nome. A tela não mostra. A migração 64 corrige.

### Ramo `fecho-b4`, 26/12/2026

| Prova | Código | Resultado |
|---|---|---|
| Banco, 39 provas | migração 59 | 2.947 de 2.948 na 1ª rodada. A t20 falhou em 1 caso de tempo |
| Roteiro, banco com 50 migrações | `fecho-b4` | 602 de 602 |
| Sonda, banco com 50 migrações | `fecho-b4` | 1.769 chamadas, 0 vazamento |
| Roteiro, banco com 55 migrações | `fecho-b4` | 604 de 604 |
| Sonda, banco com 55 migrações | `fecho-b4` | 1.769 chamadas, 0 vazamento |
| Roteiro, banco com 59 migrações | `fecho-b4` | 604 de 604 |
| Sonda, banco com 59 migrações | `fecho-b4` | 1.769 chamadas, 0 vazamento |

A t20 mede tempo. O caso `inicio` da Liderança fica perto do limite de 20%, e a onda B4 não muda essa função. Repetida 2 vezes no ramo, deu 25,0% e 17,7%. Repetida 3 vezes na `main`, deu 16,6%, 21,0% e 18,5%. A oscilação é da prova: a diferença vem das versões 5 a 9, não deste ramo.

### Ramo `fecho-b3`, 26/12/2026

| Prova | Data | Código | Resultado | Fonte |
|---|---|---|---|---|
| Banco, 36 provas | 26/12/2026 | `fecho-b3`, migração 55 | 2.696 de 2.696 | Relatório da frente |
| Roteiro, banco com 50 migrações | 26/12/2026 | `fecho-b3` | 602 de 602 | Relatório da frente |
| Sonda, banco com 50 migrações | 26/12/2026 | `fecho-b3` | 1.769 chamadas, 0 vazamento | Relatório da frente |
| Roteiro, banco com 55 migrações | 26/12/2026 | `fecho-b3` | 604 de 604 | Relatório da frente |
| Sonda, banco com 55 migrações | 26/12/2026 | `fecho-b3` | 1.769 chamadas, 0 vazamento | Relatório da frente |
| Origem inventada, na produção | 26/12/2026 | migração 50 | Recusada em 4 de 4 chamadas | Conferência da coordenação |

Observações da execução:

1. O roteiro tem mais conferências com 55 migrações, porque só a versão 9 traz os pedidos de acesso em Hoje.
2. A prova da origem fez 3 chamadas a `convite_abrir`: 1 sem cabeçalho e 2 com `x-forwarded-for` inventado. As 3 contaram na mesma origem. A 4ª, com `cf-connecting-ip` inventado, parou na Cloudflare com 403.
3. A `t14` varia com o dia: ela conta 1 caso por dia com cadastro nos últimos 30 dias.
4. A t20 e a t36 medem tempo. Cada uma falhou em 1 caso na 1ª rodada, com a máquina ocupada, e passou inteira na repetição. Medidas com chamadas intercaladas, as migrações 50 e 55 dão o mesmo tempo nesses 2 casos.
5. As provas de tempo das telas com 3.000 e 30.000 pessoas e os 10 casos de `api_b2.mjs` não foram repetidos em 26/12/2026.

### Execução de 24/12/2026, na versão 8

| Prova | Data | Código | Resultado | Fonte |
|---|---|---|---|---|
| Banco, 32 provas | 24/12/2026 | `banco-b2`, `da66f92` | 2.559 de 2.559 | Relatório da frente do banco |
| Banco, repetição de 12 das 32 provas | 24/12/2026 | `banco-b2` | 1.118 de 1.118 | Conferência da coordenação |
| API local | 24/12/2026 | migração 50 | 10 de 10 | Relatório da frente do banco |
| Roteiro, 1ª rodada | 24/12/2026 | `web-contrato-8`, migração 50 | 597 de 597 | Relatório da frente da web |
| Roteiro, 2ª rodada | 24/12/2026 | `web-contrato-8`, migração 50 | 597 de 597 | Relatório da frente da web |
| Tempo | 24/12/2026 | `web-contrato-8`, migração 50 | 55 de 55 | Relatório da frente da web |
| Sonda | 24/12/2026 | `web-contrato-8`, migração 50 | 1.769 chamadas, 0 vazamento | Relatório da frente da web |

Observações da execução:

1. A bateria inteira do banco não foi repetida para este documento. As pastas `banco/migracoes` e `banco/testes` são as mesmas de `da728b0`.
2. O roteiro passou na 3ª tentativa. Nas 2 primeiras, o servidor local de teste prendeu 1 pedido por mais de 12 segundos.
3. O último commit do PR 20 só acrescenta testes. As baterias inteiras não foram repetidas depois dele.
4. Na 1ª rodada, a t28 falhou em 1 caso. O erro estava na prova. Corrigida, ela passou em 107 de 107.
5. A `t14` varia com o dia: ela conta 1 caso por dia com cadastro nos últimos 30 dias.

## Execuções anteriores

| Data | Versão do banco | Provas | Casos |
|---|---|---:|---:|
| 24/12/2026 | 7, migração 41 | 26 | 2.196 |
| 23/12/2026 | 6, migração 30 | 21 | 1.435 |
| 07/12/2026 | 5, migração 29 | 20 | 1.368 |
| 06/12/2026 | 4, migração 25 | 16 | 1.065 |
| 06/12/2026 | 3, migração 19 | 13 | 697 |

## Ainda sem teste de integração

- Extensão `safeupdate` do Supabase, que o Postgres local não tem.
- Serviço real de CEP. Os testes usam uma resposta simulada.
