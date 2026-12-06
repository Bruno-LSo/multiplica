# Multiplica: base da web

Site estático em módulos ES, sem framework e sem build. Autor: Bruno-LSO.

## Páginas

| Página | Para quê |
|---|---|
| `convite.html` | Link de convite. Em produção, `endereco/<slug>`. Em teste local, `convite.html?c=<slug>`. |
| `entrar.html` | Login com e-mail e senha, "Esqueci a senha" e escolha de acesso. |
| `app.html` | Casca do app com o menu de cada perfil. Só a tela Início está pronta. |

## Pastas

| Pasta | Conteúdo |
|---|---|
| `css/` | `tokens.css` (único lugar com cor, fonte, raio e espaço), `base.css` e `telas.css`. |
| `js/dados.js` | Camada de dados. Uma função por função do PROJETO 3.7. Modo em `js/config.js`: `exemplo` ou `supabase`. |
| `js/regras.js` | Normalização dos campos do PROJETO 3.6. |
| `js/campos/` | Um arquivo por campo de formulário. |
| `js/componentes/` | Janela, Numero, Lista, Estado, Ajuda, Aviso, Navegacao, Tema e QR. |
| `js/telas/` | Telas do app. |
| `exemplo/` | Dados fictícios gerados por `ferramentas/gerar_exemplo.py`. |
| `vendor/` e `fontes/` | Cópias locais das bibliotecas e das fontes. Ver `vendor/LEIA-ME.md`. |
| `testes/` | Testes de regra, de navegador e de largura. |

## Como abrir

Sirva a pasta `web/` por HTTP. Módulo ES não abre por `file://`.

## Como testar

```
node --test web/testes/
py -3.12 web/testes/navegador.py
py -3.12 web/testes/larguras.py
py -3.12 -I web/ferramentas/contraste.py web/css/tokens.css
```

Os testes de navegador usam o Chrome instalado e servem as páginas por interceptação de rota. Nenhum teste chama a internet: o ViaCEP é simulado.

Para gerar de novo os dados de exemplo:

```
py -3.12 -I web/ferramentas/gerar_exemplo.py app/dados web/exemplo
```
