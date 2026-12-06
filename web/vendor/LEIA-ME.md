# Bibliotecas de terceiros

Os arquivos desta pasta e da pasta `fontes/` são cópias locais. A página não chama CDN.

| Arquivo | Biblioteca | Versão | Licença | Origem |
|---|---|---|---|---|
| `vendor/supabase.js` | supabase-js, versão UMD | 2.120.0 | MIT | pacote npm `@supabase/supabase-js`, arquivo `dist/umd/supabase.js` |
| `vendor/qrcode.mjs` | qrcode-generator, de Kazuhiko Arase | 2.0.4 | MIT, aviso no topo do arquivo | pacote npm `qrcode-generator`, arquivo `dist/qrcode.mjs` |
| `fontes/Geist-Variable.woff2` | Geist | 1.9.2, arquivo variável | SIL Open Font License 1.1, em `fontes/LICENCA-Geist-OFL.txt` | pacote npm `geist` |
| `fontes/GeistMono-Variable.woff2` | Geist Mono | 1.9.2, arquivo variável | SIL Open Font License 1.1, em `fontes/LICENCA-Geist-OFL.txt` | pacote npm `geist` |

## Como trocar de versão

1. Baixe o pacote novo do registro npm.
2. Copie só o arquivo da tabela para o mesmo nome.
3. Atualize a versão nesta tabela.
4. Rode `node --test web/testes/` e `py -3.12 web/testes/navegador.py`.

O supabase-js só carrega depois do login, em modo `supabase`. O convite não usa essa biblioteca.
