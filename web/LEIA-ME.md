# Multiplica: base da web

Site estático em módulos ES, sem framework e sem build. Autor: Bruno-LSO.

## Páginas

| Página | Para quê |
|---|---|
| `convite.html` | Link de convite em 3 passos e a tela Meus dados (pedido do titular). Em produção, `endereco/<slug>`. Em teste local, `convite.html?c=<slug>`. |
| `entrar.html` | Login próprio: e-mail e senha, "Manter neste aparelho", troca obrigatória da senha inicial, "Esqueci a senha" e escolha de acesso. |
| `app.html` | Casca do app com o menu de cada perfil. Prontas: Início, Candidaturas (organização), Pessoas (Lista, Quem trouxe quem, Lideranças, Pedidos), Minha rede, Mapa (Mapa e Regiões) e Convites. As outras mostram o estado vazio. |

## Modo dos dados

O padrão é `supabase`: a tela chama as funções do schema `multiplica` por `fetch` (`js/rpc.js`). Abra qualquer página com `?modo=exemplo` para usar os dados fictícios; a escolha fica na aba até `?modo=supabase`. Detalhe em `js/config.js`.

As funções do login próprio (`entrar`, `sair`, `conta_minha`, `senha_trocar`) seguem a seção 8 do desenho. Enquanto o banco não as tiver, a entrada no modo `supabase` mostra "Esta parte ainda não está ligada no servidor."

## Pastas

| Pasta | Conteúdo |
|---|---|
| `css/` | `tokens.css` (único lugar com cor, fonte, raio e espaço), `base.css` e `telas.css`. |
| `js/dados.js` e `js/rpc.js` | Camada de dados: uma função por função do banco, com os mesmos parâmetros. Sessão no cabeçalho `x-multiplica-sessao`. |
| `js/regras.js` | Normalização dos campos e regra da senha nova, iguais às do banco. |
| `js/campos/` | Um arquivo por campo de formulário. |
| `js/componentes/` | Janela, Numero, Lista, Estado, Ajuda, Aviso, Navegacao, Tema, Icones e QR. |
| `js/telas/` | Telas do app. `geo.js` projeta o mapa; `ajudas.js` guarda os textos do "?". |
| `dados/geo/` | Malha dos municípios, 1 arquivo por UF, com nome e população. Carrega só ao abrir o Mapa. Gerada por `ferramentas/copiar_geo.py`. |
| `exemplo/` | Dados fictícios gerados por `ferramentas/gerar_exemplo.py`. |
| `vendor/` e `fontes/` | Cópias locais das bibliotecas e das fontes. Ver `vendor/LEIA-ME.md`. |
| `testes/` | Testes de regra, de navegador e de largura. |

## Como abrir

Sirva a pasta `web/` por HTTP. Módulo ES não abre por `file://`.

## Como testar

```
node --test web/testes/
py -3.12 web/testes/navegador.py [nome_do_grupo ...]
py -3.12 web/testes/larguras.py [--tema claro|escuro] [--larguras 390,768] [--capturas <pasta>]
py -3.12 -I web/ferramentas/contraste.py web/css/tokens.css
```

Os testes de navegador usam o Chrome instalado, o modo exemplo e servem as páginas por interceptação de rota. Nenhum teste chama a internet: o ViaCEP é simulado. `larguras.py` mede rolagem lateral, sobreposição, palavra quebrada e texto cortado, inclusive dentro de `select`.

Para gerar de novo os dados de exemplo e a malha do mapa:

```
py -3.12 -I web/ferramentas/gerar_exemplo.py app/dados web/exemplo
py -3.12 web/ferramentas/copiar_geo.py
```
