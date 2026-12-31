# web/testes/larguras.py
# Mede em cada tela, de 280 a 5120 px, no celular deitado (844 x 390), no notebook baixo (1365 x 600 e 1370 x 650) e no zoom de 200%
# (683 x 384), nos 2 temas: rolagem lateral, sobreposição com a rolagem no início, no meio e no fim (barra fixa contra
# conteúdo também), palavra quebrada, texto cortado ou fora da janela, linha com mais de 80 letras, botão principal fora da
# vista na janela, alvo de toque menor que 44 px, contraste no pior pixel atrás de cada texto e erro no console.
# Em 1366 px ou mais, mede também o vazio: a maior faixa só de fundo, de lado a lado do miolo (VAZIO, abaixo).
# Com --capturas <pasta>, salva as capturas das larguras de CAPTURAR.
# A medição inteira, mais rápida: py -3.12 web/testes/paralelo.py larguras. Uma parte:
# Uso: py -3.12 web/testes/larguras.py [--capturas <pasta>] [--tema claro|escuro] [--larguras 390,768] [--telas simular,ajustes]
import json
import re
import sys
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
import apoio  # noqa: E402
import navegador as nav  # noqa: E402

LARGURAS = {280: 800, 320: 800, 360: 780, 390: 844, 430: 932, 683: 384, 768: 1024, 844: 390, 1024: 768, 1365: 600, 1366: 768, 1370: 650, 1600: 900, 1864: 1000, 1920: 1080, 2560: 1440, 3840: 2160, 5120: 2160}
CAPTURAR = {280, 390, 1366, 1864, 1920, 3840, 5120}
PASTA = Path(sys.argv[sys.argv.index("--capturas") + 1]) if "--capturas" in sys.argv else None

PAGINAS = apoio.RAIZ.parent / "publicacao" / "paginas"
# cartões prontos: nenhum resumo ainda em carga
GESTAO = ".gestao:not(:has(.resumo[aria-busy]))"
NOVA = [{"#nc-nome": "Pessoa de Larguras", "#nc-urna": "Pessoa Larguras"}, {"#nc-cargo": "depest", "#nc-uf": "SP"}]

MEDIR = r"""(soSobrepostos) => {
  const raiz = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
  // fora da conta: o que está em <details> fechado e o que um ancestral recorta (cabeçalho oculto da tabela, texto só para leitor de tela)
  const recortado = (el) => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.clipPath !== 'none' || (e.tagName === 'DETAILS' && !e.open && !el.closest('summary'))) return true; } return false; };
  const visivel = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0' && !recortado(el); };
  // o que está à vista: a caixa menos o que cada ancestral que rola ou corta esconde, e menos o pé da janela, que é opaco
  const aVista = (el, r) => {
    let v = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    const cortar = (c) => { v = { left: Math.max(v.left, c.left), right: Math.min(v.right, c.right), top: Math.max(v.top, c.top), bottom: Math.min(v.bottom, c.bottom) }; };
    for (let e = el.parentElement; e && e !== document.documentElement; e = e.parentElement) if (getComputedStyle(e).overflow !== 'visible') cortar(e.getBoundingClientRect());
    const pe = el.closest('.pe-janela') ? null : el.closest('.janela-corpo')?.querySelector('.pe-janela');
    if (pe && visivel(pe)) cortar({ left: -1e6, right: 1e6, top: -1e6, bottom: pe.getBoundingClientRect().top });
    return v;
  };
  const temTexto = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const alvos = [...raiz.querySelectorAll('*')].filter((el) => (temTexto(el) || /^(INPUT|SELECT|TEXTAREA|SVG|IMG)$/i.test(el.tagName)) && visivel(el) && !(el.closest('svg') && el.tagName.toLowerCase() !== 'svg'));
  const rets = alvos.map((el) => aVista(el, el.getBoundingClientRect()));
  const sobre = [];
  for (let i = 0; i < alvos.length; i++) for (let j = i + 1; j < alvos.length; j++) {
    const a = alvos[i], b = alvos[j];
    if (rets[i].bottom <= rets[i].top || rets[i].right <= rets[i].left) break;
    if (a.contains(b) || b.contains(a)) continue;
    // o número no meio do anel da meta fica sobre o desenho do anel por desenho
    if (a.matches('.anel > svg') && a.parentElement.contains(b)) continue;
    const r = rets[i], s = rets[j];
    const w = Math.min(r.right, s.right) - Math.max(r.left, s.left), h = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
    if (w > 1 && h > 1) sobre.push(`${a.tagName}.${a.className}:"${(a.textContent || '').trim().slice(0, 20)}" x ${b.tagName}.${b.className}:"${(b.textContent || '').trim().slice(0, 20)}"`);
  }
  if (soSobrepostos) return sobre;
  // fora da janela: texto que passa do limite de um ancestral que esconde a sobra, sem rolagem que o alcance
  const fora = [], longas = [];
  for (const el of alvos) {
    if (el.matches('.pular') && el !== document.activeElement) continue; // o atalho do teclado só aparece com o foco
    const r = el.getBoundingClientRect(); let x = true, y = true;
    for (let e = el.parentElement; e && (x || y); e = e.parentElement) {
      const s = getComputedStyle(e), c = e === document.documentElement ? { left: 0, top: 0, right: innerWidth, bottom: innerHeight } : e.getBoundingClientRect();
      if (x && s.overflowX !== 'visible') { if (/auto|scroll/.test(s.overflowX)) x = false; else if (r.left < c.left - 1.5 || r.right > c.right + 1.5) { fora.push(`${el.tagName}.${el.className}:"${(el.textContent || '').trim().slice(0, 24)}"`); break; } }
      if (y && s.overflowY !== 'visible') { if (/auto|scroll/.test(s.overflowY)) y = false; else if (r.top < c.top - 1.5 || r.bottom > c.bottom + 1.5) { fora.push(`${el.tagName}.${el.className}:"${(el.textContent || '').trim().slice(0, 24)}"`); break; } }
    }
  }
  // linha de até 80 letras: conta as letras da linha mais cheia de cada parágrafo de 2 linhas ou mais
  for (const el of raiz.querySelectorAll('p')) {
    if (!visivel(el) || el.textContent.trim().length < 81) continue;
    const linhas = new Map(), it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), rg = document.createRange();
    for (let n = it.nextNode(); n; n = it.nextNode()) for (let i = 0; i < n.length; i++) { rg.setStart(n, i); rg.setEnd(n, i + 1); const q = rg.getClientRects()[0]; if (q) { const k = Math.round(q.bottom / 8); linhas.set(k, (linhas.get(k) || 0) + 1); } }
    const maior = Math.max(...linhas.values());
    if (maior > 80) longas.push(`P.${el.className}:"${el.textContent.trim().slice(0, 24)}" ${maior} letras`);
  }
  const quebras = [];
  const it = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    const el = n.parentElement;
    if (!el || !visivel(el) || el.closest('script,style')) continue;
    const re = /R\$\s[\d.,]+|[^\s]{2,}/g; let m; // o valor em reais conta como 1 palavra
    while ((m = re.exec(n.textContent))) {
      const rg = document.createRange(); rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
      const tops = new Set([...rg.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top)));
      if (tops.size > 1) quebras.push(m[0]);
    }
  }
  const cortes = [], reticencias = [];
  for (const el of raiz.querySelectorAll('*')) {
    if (!visivel(el) || !el.textContent.trim() || el.closest('.so-leitor') || el.tagName === 'DIALOG') continue;
    const s = getComputedStyle(el);
    // corte = conteúdo maior que a caixa num eixo que esconde o que sobra (rolagem própria não conta)
    const cortaX = /hidden|clip/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1;
    const cortaY = /hidden|clip/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1;
    if (cortaX || cortaY) (s.textOverflow === 'ellipsis' ? reticencias : cortes).push(`${el.tagName}.${el.className}`);
  }
  // select corta a opção escolhida sem avisar: mede o texto com a fonte do campo contra o espaço útil (menos a seta)
  const regua = document.createElement('canvas').getContext('2d');
  for (const el of raiz.querySelectorAll('select')) {
    if (!visivel(el) || el.selectedIndex < 0) continue;
    const s = getComputedStyle(el);
    regua.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const texto = el.options[el.selectedIndex].text;
    const util = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - 20;
    if (regua.measureText(texto).width > util) cortes.push(`SELECT:"${texto}"`);
  }
  // o texto de exemplo do campo vazio também cabe inteiro
  for (const el of raiz.querySelectorAll('input[placeholder]')) {
    if (!visivel(el) || el.value) continue;
    const s = getComputedStyle(el), e = getComputedStyle(el, '::placeholder');
    regua.font = `${e.fontWeight} ${e.fontSize} ${e.fontFamily}`;
    const util = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    if (regua.measureText(el.placeholder).width > util) cortes.push(`EXEMPLO:"${el.placeholder}" ${Math.round(regua.measureText(el.placeholder).width)} em ${Math.round(util)} px`);
  }
  // o botão principal da janela aberta fica inteiro à vista, sem rolar
  const foraDaVista = [];
  if (raiz.tagName === 'DIALOG') for (const b of raiz.querySelectorAll('.bt:not(.sec):not(.link):not(.fantasma):not(.bt-ajuda)')) {
    if (!visivel(b) || !b.closest('.pe-janela')) continue;
    const r = b.getBoundingClientRect(), c = b.closest('.janela-corpo').getBoundingClientRect();
    if (r.top < Math.max(0, c.top) - 1 || r.bottom > Math.min(innerHeight, c.bottom) + 1) foraDaVista.push(b.textContent.trim());
  }
  // janela de formulário sem o pé fixo: o botão de enviar rolaria com o miolo
  if (raiz.tagName === 'DIALOG') for (const b of raiz.querySelectorAll('.janela-corpo button[type=submit]')) {
    if (!visivel(b) || b.closest('.pe-janela')) continue;
    const r = b.getBoundingClientRect(), c = b.closest('.janela-corpo').getBoundingClientRect();
    if (r.bottom > c.bottom + 1) foraDaVista.push(`sem pé: ${b.textContent.trim()}`);
  }
  // alvo de toque: o do campo dentro de um rótulo é o rótulo. O link no meio de uma frase fica fora (WCAG 2.5.8)
  const pequenos = [];
  for (const el of raiz.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=option]')) {
    if (!visivel(el) || el.closest('.so-leitor')) continue;
    if (el.tagName === 'A' && getComputedStyle(el).display === 'inline' && [...el.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const alvo = el.matches('[type=checkbox], [type=radio]') ? el.closest('label') || el : el;
    const r = alvo.getBoundingClientRect();
    if (r.height < 43.5 || r.width < 43.5) pequenos.push(`${alvo.tagName}.${alvo.className}:"${(alvo.textContent || alvo.getAttribute('aria-label') || '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  // contraste do texto sobre as camadas de fundo, somadas. Fundo com imagem ou luz é medido no pixel (contraste_no_pixel)
  const tela = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), cores = new Map();
  const rgba = (c) => { if (!cores.has(c)) { tela.clearRect(0, 0, 1, 1); tela.fillStyle = c; tela.fillRect(0, 0, 1, 1); const d = tela.getImageData(0, 0, 1, 1).data; cores.set(c, [d[0], d[1], d[2], d[3] / 255]); } return cores.get(c); };
  const sobreCor = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
  const luz = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const fracos = new Set();
  for (const el of raiz.querySelectorAll('*')) {
    if (!temTexto(el) || !visivel(el) || el.closest('svg, .so-leitor, :disabled, [aria-disabled=true]')) continue;
    const camadas = []; let foto = false, opaco = 1;
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage !== 'none') { foto = true; break; }
      opaco *= Number(s.opacity);
      const c = rgba(s.backgroundColor);
      if (c[3] > 0) camadas.push(c);
      if (c[3] === 1) break;
    }
    if (foto || opaco < 1) continue;
    let fundo = rgba(getComputedStyle(document.documentElement).backgroundColor);
    fundo = fundo[3] ? fundo.slice(0, 3) : rgba(getComputedStyle(document.body).backgroundColor).slice(0, 3);
    for (const c of camadas.reverse()) fundo = sobreCor(c, fundo);
    const s = getComputedStyle(el), frente = sobreCor(rgba(s.color), fundo), px = parseFloat(s.fontSize);
    const [x, y] = [luz(frente), luz(fundo)].sort((a, b) => b - a), razao = (x + 0.05) / (y + 0.05);
    if (razao < (px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5) - 0.01) fracos.add(`${el.tagName}.${el.className}:"${el.textContent.trim().slice(0, 24)}" ${razao.toFixed(2)}`);
  }
  const doc = document.documentElement;
  const lateral = Math.max(doc.scrollWidth - innerWidth, ...[...document.querySelectorAll('body, .app, body > main, .conteudo, .rede-miolo, dialog[open] .janela-corpo')].map((c) => c.scrollWidth - c.clientWidth));
  return { lateral: Math.max(0, lateral), sobreposicoes: sobre, fora, longas, quebras, cortes, reticencias, foraDaVista, pequenos, contraste: [...fracos], altura: Math.max(...[...document.querySelectorAll('body > main, .conteudo, .rede-miolo')].map((c) => c.scrollHeight - c.clientHeight)) + innerHeight };
}"""

# leva cada miolo que rola ao meio (0.5) ou ao fim (1). Devolve se algum rolou
ROLAR = """(p) => { let rolou = false; const raiz = [...document.querySelectorAll('dialog[open]')].at(-1) || document;
  for (const e of raiz.querySelectorAll('body > main, .conteudo, .rede-miolo, .janela-corpo')) { const m = e.scrollHeight - e.clientHeight; if (m > 1) { e.scrollTop = m * p; rolou = true; } } return rolou; }"""

# cada texto à vista: cor, tamanho e os retângulos das linhas. Depois, a folha SEM_TEXTO apaga as letras e a foto mostra só o que há atrás
TEXTOS = r"""() => { const raiz = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body, saida = [];
  const tela = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { tela.clearRect(0, 0, 1, 1); tela.fillStyle = c; tela.fillRect(0, 0, 1, 1); return [...tela.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const it = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent.trim() || !el || el.closest('script, style, svg, .so-leitor, :disabled, [aria-disabled=true], option, [aria-hidden=true]')) continue;
    let opaco = 1, limite = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, fora = false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e); opaco *= Number(s.opacity);
      if (s.visibility === 'hidden' || s.display === 'none' || s.clipPath !== 'none' || (e.tagName === 'DETAILS' && !e.open && !el.closest('summary'))) { fora = true; break; }
      if (s.overflow !== 'visible') { const c = e.getBoundingClientRect(); limite = { left: Math.max(limite.left, c.left), top: Math.max(limite.top, c.top), right: Math.min(limite.right, c.right), bottom: Math.min(limite.bottom, c.bottom) }; }
    }
    if (fora || opaco < 1) continue;
    const pe = el.closest('.pe-janela') ? null : el.closest('.janela-corpo')?.querySelector('.pe-janela');
    if (pe) limite.bottom = Math.min(limite.bottom, pe.getBoundingClientRect().top);
    const rg = document.createRange(); rg.selectNodeContents(n);
    const s = getComputedStyle(el), px = parseFloat(s.fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize) * 16;
    const caixas = [...rg.getClientRects()].map((r) => [Math.max(r.left, limite.left), Math.max(r.top, limite.top), Math.min(r.right, limite.right), Math.min(r.bottom, limite.bottom)]).filter((r) => r[2] - r[0] > 4 && r[3] - r[1] > 4);
    if (caixas.length) saida.push({ nome: `${el.tagName}.${el.className}:"${n.textContent.trim().slice(0, 24)}"`, cor: rgb(s.color), minimo: px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5, caixas });
  }
  return saida; }"""
SEM_TEXTO = "*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important; caret-color: transparent !important; } svg { visibility: hidden !important; }"


# Vazio da tela larga: junta na vertical tudo o que tem desenho no miolo (superfície, borda, imagem ou texto) e acha a
# maior faixa onde só há o fundo, de um lado ao outro. Limite: 25% da altura do miolo. Bloco único centrado (2 margens
# iguais, com diferença de até 4% do miolo): as 2 somadas, até 50%. Com janela aberta não mede: a tela de trás tem a
# própria medição.
VAZIO = r"""() => {
  if (innerWidth < 1366 || document.querySelector('dialog[open]')) return [];
  const m = document.querySelector('.conteudo, body > main'); if (!m) return [];
  const q = m.getBoundingClientRect(), H = q.height, faixas = [];
  const cor = (c) => c !== 'transparent' && !/^rgba\(.*, 0\)$/.test(c);
  for (const el of m.querySelectorAll('*')) {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || s.visibility === 'hidden' || s.opacity === '0' || s.clipPath !== 'none' || el.closest('svg svg, .so-leitor')) continue;
    const texto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const pinta = cor(s.backgroundColor) || s.backgroundImage !== 'none' || (s.borderTopStyle !== 'none' && parseFloat(s.borderTopWidth) > 0) || /^(svg|IMG|INPUT|SELECT|TEXTAREA)$/i.test(el.tagName);
    if (!texto && !pinta) continue;
    let a = [[r.top, r.bottom]];
    if (texto && !pinta) { const g = document.createRange(); g.selectNodeContents(el); a = [...g.getClientRects()].map((x) => [x.top, x.bottom]); }
    for (const [x, y] of a) if (y > q.top && x < q.bottom) faixas.push([Math.max(x, q.top), Math.min(y, q.bottom)]);
  }
  if (!faixas.length) return ['tela sem nada'];
  faixas.sort((x, y) => x[0] - y[0]);
  const vaos = []; let fim = q.top;
  for (const [x, y] of faixas) { if (x > fim) vaos.push([fim, x]); fim = Math.max(fim, y); }
  if (q.bottom > fim) vaos.push([fim, q.bottom]);
  const partes = vaos.map(([x, y]) => (y - x) / H), maior = Math.max(0, ...partes);
  if (maior <= 0.25) return [];
  const grandes = partes.filter((v) => v > 0.1), soma = grandes.reduce((t, v) => t + v, 0);
  if (grandes.length === 2 && Math.abs(grandes[0] - grandes[1]) <= 0.04 && soma <= 0.5) return [];
  return [`${Math.round(maior * 100)}% da altura do miolo só com o fundo${grandes.length === 2 ? `, ${Math.round(soma * 100)}% nas 2 margens` : ''}`];
}"""


def contraste_no_pixel(pg):
    """O contraste de cada texto com o pior pixel que está atrás dele, sem somar camada na conta: vale o que o navegador pinta."""
    textos = pg.evaluate(TEXTOS)
    folha = pg.add_style_tag(content=SEM_TEXTO)
    im = Image.open(BytesIO(pg.screenshot(type="jpeg", quality=100)))
    folha.evaluate("(e) => e.remove()")
    a = np.asarray(im.convert("RGB")).astype(np.float32) / 255
    fracos = {}

    def claridade(v):
        v = np.where(v <= 0.03928, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
        return v @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    for t in textos:
        frente = float(claridade(np.array(t["cor"], dtype=np.float32) / 255))
        for x0, y0, x1, y1 in t["caixas"]:
            faixa = a[int(y0) + 1:int(y1), int(x0) + 1:int(x1)]
            if not faixa.size:
                continue
            fundo = claridade(faixa.reshape(-1, 3))
            # 0,5% dos pixels fica fora: é a ponta de uma borda vizinha, não o fundo da letra
            escuro, claro = np.quantile(fundo, 0.005), np.quantile(fundo, 0.995)
            razao = min((max(frente, f) + 0.05) / (min(frente, f) + 0.05) for f in (escuro, claro))
            if razao < t["minimo"] - 0.02:
                fracos[t["nome"]] = min(razao, fracos.get(t["nome"], 99))
    return [f"{n} {r:.2f} no pixel" for n, r in fracos.items()]


PROBLEMAS = ("lateral", "sobreposicoes", "fora", "longas", "quebras", "cortes", "foraDaVista", "pequenos", "contraste", "vazio", "console")
TEMAS = [sys.argv[sys.argv.index("--tema") + 1]] if "--tema" in sys.argv else ["claro", "escuro"]
SO_LARGURAS = [int(x) for x in sys.argv[sys.argv.index("--larguras") + 1].split(",")] if "--larguras" in sys.argv else list(LARGURAS)
# --telas a,b: mede e captura só essas telas (as outras abrem, mas não entram na conta)
SO_TELAS = set(sys.argv[sys.argv.index("--telas") + 1].split(",")) if "--telas" in sys.argv else None


def nova_pagina(ctx, console):
    """Página que anota cada erro no console. A falha que o próprio teste pede (apoio.falhar) não conta."""
    pg = ctx.new_page()
    # as páginas 404 e de erro respondem 404 por desenho, e o navegador anota isso
    pg.on("console", lambda m: console.append(m.text[:200]) if m.type == "error" and "/nao/" not in pg.url else None)
    pg.on("pageerror", lambda e: console.append(str(e)[:200]))
    return pg


def servir_pagina(corpo, status=404, tipo="text/html; charset=utf-8"):
    return lambda r: r.fulfill(status=status, body=corpo, content_type=tipo)


def dados_do_passo(pg):
    """tela baixa: o convite vem em passos. Preenche o que o passo aberto pede"""
    if pg.get_by_label("Nome completo").is_visible():
        pg.get_by_label("Nome completo").fill("Maria da Silva")
        pg.get_by_label("Celular com WhatsApp").press_sequentially("19991234567")
    if pg.get_by_label("Cidade", exact=True).is_visible():
        pg.get_by_label("Cidade", exact=True).press_sequentially("campinas")
        pg.locator("[role=option]", has_text=re.compile("^Campinas")).first.click()
    if pg.get_by_label("E-mail").is_visible():
        pg.get_by_label("E-mail").fill("joana.larguras@exemplo.com.br")


def fora_do_app(pg, registrar):
    """o que abre sem login: o texto da autorização, a senha por código e a página sem conexão"""
    pg.goto(apoio.BASE + "paula-souza")
    pg.wait_for_selector("h1.chamou")
    while pg.locator("[data-continuar]").is_visible():
        dados_do_passo(pg)
        pg.locator("[data-continuar]").click()
    pg.get_by_role("button", name="Ler o texto").first.click()
    pg.locator("dialog.janela[open]").wait_for()
    registrar("convite-texto-da-autorizacao")
    pg.keyboard.press("Escape")
    pg.goto(apoio.BASE + "app/entrar.html")
    pg.get_by_role("button", name="Esqueci a senha").click()
    pg.locator("[data-senha-codigo]").wait_for()
    registrar("senha-codigo-email")
    pg.get_by_label("E-mail").fill("lideranca@exemplo.com.br")
    pg.get_by_role("button", name="Enviar código").click()
    pg.get_by_label("Código de 6 números").wait_for()
    registrar("senha-codigo")
    pg.get_by_label("Código de 6 números").fill("123456")
    pg.locator("#senha-nova").fill("senha-nova-77")
    pg.locator("[type=submit]").click()
    pg.wait_for_function("document.querySelector('.form-entrar [role=alert]').textContent")
    registrar("senha-codigo-erro")
    pg.goto(apoio.BASE + "app/sem-conexao.html")
    pg.wait_for_selector("h1")
    registrar("sem-conexao")


def encerrar(medidas):
    # rodada parcial (--tema, --larguras) grava num arquivo próprio, para juntar depois
    sufixo = ("-" + "-".join(TEMAS) + "-" + "-".join(map(str, SO_LARGURAS))) if ("--tema" in sys.argv or "--larguras" in sys.argv or SO_TELAS) else ""
    saida = Path(__file__).parent / f"larguras-resultado{sufixo}.json"
    if PASTA:
        saida = PASTA.parent / f"larguras-resultado{sufixo}.json"
    saida.write_text(json.dumps(medidas, ensure_ascii=False, indent=1), encoding="utf-8")
    ruins = [m for m in medidas if any(m[k] for k in PROBLEMAS)]
    print(f"\nTelas medidas: {len(medidas)}. Com problema: {len(ruins)}.")
    print("rolagem lateral:", sum(1 for m in medidas if m["lateral"]), "| sobreposições:", sum(len(m["sobreposicoes"]) for m in medidas),
          "| palavras quebradas:", sum(len(m["quebras"]) for m in medidas), "| cortes:", sum(len(m["cortes"]) for m in medidas),
          "| botão fora da vista:", sum(len(m["foraDaVista"]) for m in medidas), "| toque menor que 44 px:", sum(len(m["pequenos"]) for m in medidas),
          "| contraste baixo:", sum(len(m["contraste"]) for m in medidas), "| vazio grande:", sum(len(m["vazio"]) for m in medidas), "| erro no console:", sum(len(m["console"]) for m in medidas))
    sys.exit(1 if ruins else 0)


def main():
    medidas = []

    with sync_playwright() as p:
        b = apoio.abrir(p)
        for tema in TEMAS:
            for largura in SO_LARGURAS:
                altura = LARGURAS[largura]
                ctx = apoio.novo_contexto(b, largura, altura, tema)
                apoio.preparar(ctx)
                console = []
                pg = nova_pagina(ctx, console)

                def registrar(tela, longa=False):
                    if SO_TELAS and tela not in SO_TELAS:
                        return
                    pg.wait_for_timeout(250)
                    # com a máquina cheia, o quadro atrasa: a medida espera o tamanho da tela larga (encher.js) assentar
                    pg.evaluate("() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")
                    m = pg.evaluate(MEDIR)
                    m["vazio"] = pg.evaluate(VAZIO)
                    m["contraste"] += contraste_no_pixel(pg)
                    for ponto in (0.5, 1):
                        if pg.evaluate(ROLAR, ponto):
                            m["sobreposicoes"] += [f"rolagem {ponto}: {x}" for x in pg.evaluate(MEDIR, True)]
                    pg.evaluate(ROLAR, 0)
                    m.update(tela=tela, largura=largura, tema=tema, console=console[:])
                    console.clear()
                    medidas.append(m)
                    ruim = any(m[k] for k in PROBLEMAS)
                    print(f"{tema:6} {largura:5} {tela:22} lateral {m['lateral']:3}  sobre {len(m['sobreposicoes']):2}  fora {len(m['fora'])}  longas {len(m['longas'])}  quebras {len(m['quebras']):2}  cortes {len(m['cortes']):2}  botão {len(m['foraDaVista'])}  toque {len(m['pequenos']):2}  contraste {len(m['contraste']):2}  vazio {len(m['vazio'])}  console {len(m['console'])}  reticências {len(m['reticencias'])}" + ("  <<" if ruim else ""))
                    if ruim:
                        print("        ", json.dumps({k: m[k][:4] for k in PROBLEMAS[1:] if m[k]}, ensure_ascii=False)[:600])
                    if PASTA and largura in CAPTURAR:
                        PASTA.mkdir(parents=True, exist_ok=True)
                        pg.screenshot(path=str(PASTA / f"{tela}-{largura}-{tema}.png"))
                        if longa and m["altura"] > altura + 4:
                            pg.add_style_tag(content=".pagina-inteira{} body, .app, body > main, .conteudo, .tela, .rede, .rede-miolo { display: block !important; height: auto !important; overflow: visible !important }")
                            pg.screenshot(path=str(PASTA / f"{tela}-{largura}-{tema}-pagina.png"), full_page=True)
                            pg.evaluate("document.querySelectorAll('style').forEach(s => s.textContent.includes('.pagina-inteira') && s.remove())")
                    # rodada de poucas telas, 1 tema e 1 largura: acaba quando mediu todas
                    if SO_TELAS and len(TEMAS) == len(SO_LARGURAS) == 1 and SO_TELAS <= {x["tela"] for x in medidas}:
                        b.close()
                        encerrar(medidas)

                def tela_app(rota, seletor, nome, longa=True):
                    pg.goto(apoio.BASE + "app/app.html#/" + rota)
                    pg.wait_for_selector(seletor)
                    pg.wait_for_function("!document.querySelector('.conteudo [data-estado=carregando]')")
                    pg.wait_for_timeout(500)
                    registrar(nome, longa)

                def fechar():
                    pg.locator("dialog.janela[open]").last.get_by_role("button", name="Fechar").click()

                def ver_pedidos():
                    # Equipe no celular: os pedidos de acesso começam recolhidos
                    b = pg.locator("[data-ver-pedidos-acesso]")
                    if b.is_visible():
                        b.click()
                        registrar("equipe-pedidos-abertos")

                def convite_em_passos(nome, preencher):
                    # tela baixa: mede cada passo vazio, com erro e preenchido, até o último
                    passo, continuar = 1, pg.locator("[data-continuar]")
                    while continuar.is_visible():
                        continuar.click()
                        if f"Passo {passo + 1} de" not in pg.locator(".passos-topo").inner_text():
                            registrar(f"{nome}-passo-{passo}-erro")
                            preencher()
                            continuar.click()
                        passo += 1
                        registrar(f"{nome}-passo-{passo}")

                def janela(botao, nome, passos=None, campo=None):
                    # abre a janela, mede cada passo e fecha. passos: o que preencher antes de cada Continuar.
                    (botao if not isinstance(botao, str) else pg.get_by_role("button", name=botao).first).click()
                    d = pg.locator("dialog.janela[open]")
                    d.locator(campo or "input, select, button").first.wait_for()
                    registrar(nome)
                    for i, preencher in enumerate(passos or [], 2):
                        for alvo, valor in preencher.items():
                            c = d.locator(alvo).first
                            c.check() if valor is True else c.select_option(valor) if c.evaluate("e => e.tagName") == "SELECT" else c.fill(valor)
                        if "#nc-cargo" in preencher:
                            d.locator("#nc-ano").wait_for()  # o ano da eleição aparece com o cargo
                            registrar(f"{nome}-ano")
                        d.locator("[data-continuar]").click()
                        pg.wait_for_timeout(200)
                        registrar(f"{nome}-passo-{i}")
                    fechar()

                def entrar(perfil, escolher=0, email=None):
                    pg.goto(apoio.BASE + "paula-souza")  # fora do app: ele voltaria sozinho para a entrada ao perder a sessão
                    pg.evaluate("localStorage.removeItem('multiplica.sessao'); sessionStorage.clear()")
                    apoio.falhar(pg)
                    pg.goto(apoio.BASE + "app/entrar.html")
                    email = email or nav.FORA_DA_LISTA.get(perfil)
                    if email:
                        pg.get_by_label("E-mail").fill(email); pg.locator("#senha").fill("exemplo-2026")
                    else:
                        pg.locator(".perfil-teste").filter(has=pg.locator("b", has_text=re.compile(f"^{perfil}$"))).click()
                    pg.locator("#entrar-ok").click()
                    pg.wait_for_selector(".cartao-acesso, .conteudo h1, .form-entrar h1:text('Crie a sua senha')")
                    if escolher is not None and pg.locator(".cartao-acesso").count():
                        pg.locator(".cartao-acesso").nth(escolher).click()

                # convite
                pg.goto(apoio.BASE + "paula-souza")
                pg.wait_for_selector("h1.chamou")
                registrar("convite", longa=True)
                em_passos = altura <= 560

                if em_passos:
                    convite_em_passos("convite", lambda: dados_do_passo(pg))
                pg.locator("form button[type=submit]").click()
                registrar("convite-erro", longa=True)
                if not em_passos:
                    pg.locator("details.completar summary").click()
                    pg.get_by_label("Como quer aparecer").fill("N")
                    pg.get_by_label("Como quer aparecer").blur()
                    registrar("convite-mais", longa=True)
                    pg.get_by_label("Como quer aparecer").fill("Mari")
                    pg.get_by_label("Nome completo").fill("Maria da Silva")
                    pg.get_by_label("Celular com WhatsApp").press_sequentially("19991234567")
                    pg.get_by_label("CEP da sua casa").press_sequentially("13010111")
                    pg.wait_for_function("document.querySelector('.form-convite').innerText.includes('Campinas - SP')")
                nav.aceitar(pg)
                pg.locator("form button[type=submit]").click()
                pg.wait_for_selector(".qr svg")
                registrar("convite-pronto", longa=True)
                pg.goto(apoio.BASE + "paula-souza")
                pg.get_by_role("button", name="Meus dados").click()
                pg.wait_for_selector("h1:text('Meus dados')")
                registrar("meus-dados")
                pg.goto(apoio.BASE + "joao-mendes")
                pg.wait_for_selector("h1.chamou")
                registrar("convite-frente")
                pg.goto(apoio.BASE + "equipe-renata")
                pg.wait_for_selector("form.form-convite")
                registrar("convite-equipe", longa=True)
                if em_passos:
                    convite_em_passos("convite-equipe", lambda: dados_do_passo(pg))
                else:
                    pg.get_by_label("Nome completo").fill("Joana Larguras")
                    pg.get_by_label("Celular com WhatsApp").press_sequentially("19987654321")
                    pg.get_by_label("E-mail").fill("joana.larguras@exemplo.com.br")
                    pg.get_by_label("Cidade", exact=True).press_sequentially("campinas")
                    pg.locator("[role=option]", has_text=re.compile("^Campinas")).first.click()
                nav.aceitar(pg)
                pg.locator("form button[type=submit]").click()
                pg.locator("[data-espera]").wait_for()
                registrar("convite-equipe-pronto", longa=True)
                pg.goto(apoio.BASE + "nao-existe-este")
                pg.wait_for_selector("[data-estado=vazio]")
                registrar("convite-inexistente")
                pg.goto(apoio.BASE + "frente-cidade-viva")
                pg.wait_for_selector("[data-estado=vazio]")
                registrar("convite-de-candidatura")

                # entrada
                pg.goto(apoio.BASE + "app/entrar.html?sessao=terminou")
                pg.wait_for_selector(".perfil-teste")
                registrar("entrar")
                pg.locator(".perfil-teste").first.click()
                pg.locator("#entrar-ok").click()
                pg.wait_for_selector(".cartao-acesso")
                registrar("entrar-escolha")
                entrar("Primeiro acesso")
                pg.wait_for_selector(".form-entrar h1:text('Crie a sua senha')")
                pg.locator("#senha-nova").fill("curta1")
                registrar("trocar-senha")
                fora_do_app(pg, registrar)

                # a contagem do alto chega junto com a visão
                topo = ".rede-topo [data-total]"

                # Acesso total
                entrar("Acesso total")
                tela_app("hoje", ".conteudo h2", "hoje-total")
                pg.locator(".conteudo button.numero", has_text="Celular confirmado").click()
                pg.locator("dialog[open] [data-total]").wait_for()
                registrar("janela-lista")
                pg.locator("dialog[open] tbody input[type=checkbox]").nth(0).check()
                registrar("janela-lista-selecao")
                pg.locator("dialog[open] tbody .linha-abrir").first.click()
                pg.locator("dialog[open] .ficha-dados").wait_for()
                registrar("ficha")
                pg.keyboard.press("Escape")
                pg.keyboard.press("Escape")
                # a conta no canto e a busca
                pg.locator("#topo [data-conta]").click()
                pg.locator("dialog[open] .conta-acoes").wait_for()
                registrar("conta")
                pg.locator("dialog[open]").get_by_role("button", name="Minha conta").click()
                pg.locator("dialog[open] .form-conta").wait_for()
                registrar("minha-conta")
                pg.locator("dialog[open]").get_by_role("button", name="Trocar a senha").click()
                pg.locator("dialog[open] #senha-nova").fill("curta1")
                registrar("minha-conta-senha")
                pg.keyboard.press("Escape")
                pg.keyboard.press("Escape")
                pg.keyboard.press("Escape")
                pg.locator("[data-buscar]").click()
                pg.locator("#busca-tudo").wait_for()
                registrar("busca")
                pg.locator("#busca-tudo").press_sequentially("paula")
                pg.locator(".busca-grupo[aria-label=Pessoas]").wait_for()
                registrar("busca-pessoa")
                pg.locator("#busca-tudo").fill("xyzxyz")
                pg.wait_for_function("document.querySelector('.busca .retorno').textContent.startsWith('Nada')")
                registrar("busca-nada")
                pg.keyboard.press("Escape")
                tela_app("gestao", GESTAO, "gestao")
                tela_app("rede", topo, "rede-lista")
                tela_app("rede?visao=lista&busca=Lisa", topo, "rede-busca-apelido")
                pg.locator(".conteudo .linha-abrir", has_text="Lisa").first.click()
                pg.locator("dialog[open] .ficha-dados").wait_for()
                registrar("ficha-nome-completo")
                pg.keyboard.press("Escape")
                tela_app("rede?visao=lista&cidade=3509502", topo, "rede-lista-cidade")
                pg.locator(".conteudo tbody input[type=checkbox]").nth(0).check()
                pg.locator(".conteudo tbody input[type=checkbox]").nth(1).check()
                registrar("rede-selecao")
                tela_app("rede?visao=lista&cidade=3509502&regiao=r-campinas&papel=apoiador&rede=instagram&celular=pendente", topo, "rede-muitos-filtros")
                tela_app("rede?visao=lista&cidade=3509502&regiao=r-litoral", ".conteudo [data-estado=vazio]", "rede-lista-vazia")
                # abaixo de 600 px, Cidade está dentro da janela "Filtros"
                filtros = pg.locator("[data-filtros]:visible, [data-mais-ligados]:visible").first  # com 2 filtros ou mais, o "+N" abre a janela
                celular = filtros.is_visible()
                if celular:
                    filtros.click()
                    pg.locator("dialog[open] [data-lugar=municipio]").click()
                else:
                    pg.locator("[data-abre-escolha=municipio]").click()
                pg.locator("dialog[open] [role=option]").first.wait_for()
                registrar("rede-escolher-cidade")
                if celular:
                    pg.locator("dialog.janela[open]").last.get_by_role("button", name="Voltar").click()
                fechar()
                (filtros if celular else pg.locator("[data-mais]")).click()
                pg.locator("dialog[open] #mf-papel").wait_for()
                registrar("rede-mais-filtros")
                fechar()
                for v in ("lista", "rede", "mapa"):
                    tela_app(f"rede?visao={v}&cidade=3509502&celular=pendente", topo, f"rede-2-filtros-{v}")
                tela_app("rede?visao=lista&regiao=r-campinas&celular=pendente&mensagens=sem_mensagens", topo, "rede-3-filtros")
                tela_app("gastos?situacao=a_aprovar&tipo=coordenacao", topo, "gastos-2-filtros")
                # autorização de mensagens: o filtro, a ficha sem o botão, o contato sem Mensagem e a lista de quem chamar
                tela_app("rede?visao=lista&mensagens=sem_mensagens", ".conteudo .sem-mensagem", "rede-nao-autorizou")
                pg.locator(".conteudo tbody .linha-abrir").first.click()
                pg.locator("dialog[open] [data-sem-mensagem]").wait_for()
                registrar("ficha-sem-mensagem")
                pg.locator("dialog[open]").get_by_role("button", name="Registrar contato feito").click()
                registrar("contato-sem-mensagem")
                pg.keyboard.press("Escape")
                fechar()
                for i in (0, 1):
                    pg.locator(".conteudo tbody input[type=checkbox]").nth(i).check()
                pg.locator(".barra-acao").get_by_role("button", name="Registrar contato feito").click()
                registrar("contato-em-volume")
                fechar()
                tela_app("hoje", ".fazer li", "hoje-chamar", longa=False)
                pg.locator(".fazer li", has_text="Chame").locator("button").click()
                pg.locator("dialog[open] tbody tr").first.wait_for()
                registrar("hoje-lista-de-chamar")
                fechar()
                tela_app("rede?visao=rede", ".arvore .arvore", "rede-quem-trouxe")
                pg.locator(".arvore .arvore .abrir-ramo").first.click()
                pg.wait_for_timeout(400)
                registrar("rede-quem-trouxe-aberta", longa=True)
                tela_app("rede?visao=rede&grupo=novos_7d", ".arvore .arvore", "rede-quem-trouxe-filtro")
                tela_app("rede?visao=rede&rede_de=c-renata-1", ".no-aberto", "rede-quem-trouxe-pessoa")
                tela_app("rede?visao=liderancas", ".conteudo [data-lider]", "rede-liderancas")
                tela_app("rede?visao=pedidos", ".conteudo .fazer li", "rede-pedidos")
                pg.locator(".fazer li").first.get_by_role("button", name="Atender").click()
                registrar("pedido-confirmar")
                fechar()
                tela_app("rede?visao=mapa", ".mapa-svg path", "rede-mapa")
                pg.locator(".mapa-svg path[data-cod='3509502']").click()
                pg.locator(".foco-nome").wait_for()
                registrar("rede-mapa-municipio", longa=True)
                tela_app("rede?visao=mapa&grupo=liderancas", ".mapa-svg path", "rede-mapa-liderancas")
                tela_app("rede?visao=mapa&papel=apoiador&grupo=novos_7d", ".mapa-svg path", "rede-mapa-filtro")
                pg.goto(apoio.BASE + "app/app.html#/rede?visao=regioes")
                pg.locator("dialog[open] .regiao").first.wait_for()
                registrar("rede-regioes")
                pg.locator("[data-acao=criar-regiao]").click()
                registrar("regiao-criar")
                pg.locator("dialog[open] #rg-nome").fill("A")
                pg.locator("dialog[open] [type=submit]:visible").click()
                registrar("regiao-nome-curto")
                pg.locator("dialog[open]").get_by_role("button", name="Voltar").click()
                pg.locator(".regiao").first.get_by_role("button", name="Mudar municípios").click()
                pg.locator("dialog[open] .rg-atuais li").first.wait_for()
                pg.get_by_label("Incluir município").press_sequentially("sao j")
                pg.locator("dialog[open] .rg-achados li").first.wait_for()
                registrar("regiao-municipios")
                pg.locator("dialog[open]").get_by_role("button", name="Voltar").last.click()
                fechar()
                # falha de rede: na lista de lideranças e na visão inteira
                apoio.falhar(pg, liderancas_listar="rede")
                pg.goto(apoio.BASE + "app/app.html?f=1#/rede?visao=lista&grupo=liderancas")
                pg.wait_for_selector(".visao-area [data-estado=erro]")
                registrar("rede-liderancas-falha")
                apoio.falhar(pg, pessoas_listar="servidor")
                pg.goto(apoio.BASE + "app/app.html?f=2#/rede")
                pg.wait_for_selector(".visao-area [data-estado=erro]")
                registrar("rede-erro")
                apoio.falhar(pg, pessoas_listar="segurar")
                pg.reload()
                pg.wait_for_selector(".visao-area [data-estado=carregando]")
                registrar("rede-carregando")
                apoio.falhar(pg)
                pg.goto(apoio.BASE + "app/app.html#/hoje")
                pg.locator("[data-buscar]").click()
                pg.locator("#busca-tudo").press_sequentially("camp")
                pg.locator(".busca-grupo[aria-label=Cidades]").wait_for()
                registrar("busca-cidade")
                pg.keyboard.press("Escape")
                tela_app("convites", ".link-cartao", "convites")
                if pg.locator("[data-filtros]").is_visible():
                    janela(pg.locator("[data-filtros]"), "convites-filtros")
                pg.get_by_role("button", name="Criar convite").click()
                pg.get_by_label("Nome do convite").press_sequentially("Festa do Bairro Jardim das Flores")
                pg.wait_for_function("document.querySelector('#lk-slug-r').textContent.includes('Livre')")
                registrar("criar-convite")
                fechar()
                janela(pg.locator(".link-cartao").first.get_by_role("button", name="Mostrar QR"), "convite-qr", campo=".qr svg")
                janela(pg.get_by_role("button", name="Mudar convite").first, "convite-mudar")
                janela(pg.get_by_role("button", name="Ver por dia").first, "convite-por-dia", campo="[data-dias] p")
                tela_app("convites?busca=xyzxyz", ".conteudo [data-estado=vazio]", "convites-vazio")

                # Gestão, 1 tela por assunto
                tela_app("equipe", topo, "equipe")
                ver_pedidos()
                janela(pg.locator("[data-pedido]").get_by_role("button", name="Aprovar"), "equipe-aprovar", campo="#pa-email")
                pg.get_by_role("button", name="Incluir pessoa").click()
                pg.locator("dialog[open] #eq-nome").fill("Pessoa de Teste Larguras")
                pg.locator("dialog[open] #eq-email").fill("larguras@exemplo.com.br")
                registrar("equipe-incluir")
                pg.locator("dialog[open]").get_by_role("button", name="Incluir", exact=True).click()
                pg.locator("dialog[open] .senha-caixa").wait_for()
                registrar("senha-inicial")
                pg.locator("dialog[open]").get_by_role("button", name="Concluir").click()
                pg.wait_for_function("!document.querySelector('dialog[open]')")
                # quem já tem login: sem senha, com o aviso do acesso novo
                pg.get_by_role("button", name="Incluir pessoa").click()
                pg.locator("dialog[open] #eq-nome").fill("Pessoa Que Já Entra")
                pg.locator("dialog[open] #eq-email").fill("partido@exemplo.com.br")
                pg.locator("dialog[open]").get_by_role("button", name="Incluir", exact=True).click()
                pg.locator("dialog[open] [data-aviso]").wait_for()
                registrar("acesso-ja-tem-login")
                pg.locator("dialog[open]").get_by_role("button", name="Concluir").click()
                pg.wait_for_function("!document.querySelector('dialog[open]')")
                janela(pg.locator(".conteudo .linha-abrir").first, "equipe-acesso", campo=".form-acesso")
                # a resposta com a senha se perdeu
                pg.get_by_role("button", name="Incluir pessoa").click()
                pg.locator("dialog[open] #eq-nome").fill("Senha Perdida")
                pg.locator("dialog[open] #eq-email").fill("senha.perdida@exemplo.com.br")
                apoio.falhar(pg, equipe_incluir="gravou:rede")
                pg.locator("dialog[open] [type=submit]").click()
                pg.wait_for_function("document.querySelector('dialog[open] [role=alert]').textContent.trim()")
                registrar("equipe-incluir-sem-resposta")
                apoio.falhar(pg)
                pg.locator("dialog[open] [type=submit]").click()
                pg.locator("dialog[open] [data-gerar]").wait_for()
                registrar("senha-perdida")
                pg.locator("dialog[open]").get_by_role("button", name="Concluir").click()
                pg.wait_for_function("!document.querySelector('dialog[open]')")
                tela_app("perfis", ".perfil-cartao", "perfis")
                janela("Criar perfil", "perfil-criar", [{"input[type=text], input:not([type])": "Comunicação", "input[type=checkbox]": True}])
                # nome repetido: a mensagem no campo do nome
                pg.get_by_role("button", name="Criar perfil").first.click()
                pg.locator("dialog[open] #pf-nome").fill("AB")
                pg.locator("dialog[open] [data-continuar]").click()
                registrar("perfil-nome-curto")
                pg.locator("dialog[open] #pf-nome").fill("Financeiro")
                pg.locator("dialog[open] [name=destino]").first.check()
                pg.locator("dialog[open] [data-continuar]").click()
                pg.locator("dialog[open] [type=submit]").click()
                pg.wait_for_function("document.querySelector('#pf-nome-e').textContent")
                registrar("perfil-repetido")
                fechar()
                tela_app("metas", ".meta-item", "metas")
                janela("Incluir meta", "meta-incluir", campo=".form-meta")
                tela_app("simular", ".lado-a-lado .resultado", "simular")
                # cada cenário com as tabelas abertas: nada passa da borda do cartão
                pg.locator(".conteudo .resultado details:not([open]) > summary").evaluate_all("(l) => l.forEach((s) => s.click())")
                registrar("simular-tabelas")
                fora = pg.locator(".conteudo .resultado").evaluate_all("(l) => l.flatMap((c) => { const d = c.getBoundingClientRect().right; return [...c.querySelectorAll('td, dl > div')].filter((e) => e.getBoundingClientRect().right > d).map((e) => e.textContent.trim().slice(0, 40)); })")
                assert not fora, f"cenário em {largura} px: passa da borda do cartão: {fora[:4]}"
                janela("Novo cenário", "cenario-novo", [{"#cn-nome": "Cenário de larguras"}], campo="#cn-nome")
                pg.locator(".resultado dt .bt-ajuda").first.click()
                registrar("ajuda-sobras")
                fechar()
                pg.locator(".cenario-item", has_text="Quociente: cenário base").get_by_role("button", name="Mudar cenário").click()
                pg.locator("dialog[open] [data-passo='1']").click()
                pg.locator("#cn-fonte").fill("TSE, resultado de 2022, votos válidos para Deputado Estadual em SP")
                pg.locator("#cn-fonte").scroll_into_view_if_needed()
                registrar("cenario-fonte")
                fechar()
                pg.locator(".cenario-item", has_text="Alianças").get_by_role("button", name="Mudar cenário").click()
                pg.locator("dialog[open] [data-passo='1']").click()
                registrar("cenario-aliancas")
                pg.locator("dialog[open] .rotulo-ajuda .bt-ajuda").first.click()
                registrar("ajuda-valor-de-partida")
                pg.keyboard.press("Escape")
                fechar()
                pg.locator(".cenario-item", has_text="Meta de 60").get_by_role("button", name="Mudar cenário").click()
                pg.locator("dialog[open] [data-passo='1']").click()
                registrar("cenario-meta")
                fechar()
                tela_app("aliados", topo, "aliados")
                janela("Incluir aliado", "aliado-incluir")
                tela_app("gastos", ".conteudo .numeros button.numero", "gastos")
                janela(pg.locator(".conteudo .numeros button.numero").first, "gastos-total", campo="[data-soma]")
                janela(pg.locator(".conteudo .linha-abrir").first, "gastos-gasto")
                janela(pg.locator(".conteudo tr", has_text="Paula Souza").locator(".linha-abrir").first, "gastos-pagamentos", campo=".parcelas")
                janela("Incluir gasto", "gastos-incluir", campo="#gs-tipo")
                if pg.locator("[data-ver=pessoa]").is_visible():
                    pg.locator("[data-ver=pessoa]").click()
                else:  # celular: a visão está na janela "Filtros"
                    pg.locator("[data-filtros]").click()
                    registrar("gastos-filtros")
                    pg.locator("dialog[open] #mf-visao").select_option("pessoa")
                    pg.get_by_role("button", name="Aplicar os filtros").click()
                pg.locator("[data-sem-pessoa]").wait_for()
                registrar("gastos-por-pessoa", longa=True)
                tela_app("planilhas", "[data-planilha]", "planilhas")
                tela_app("historico", topo, "historico")
                tela_app("ajustes", ".previa-convite", "ajustes")
                janela("Mudar o final do link", "ajustes-mudar-link", campo="#ml-slug")
                for nome in ("Texto", "Campos"):
                    pg.locator(".passos-topo .visao", has_text=nome).click()
                    registrar(f"ajustes-{nome.lower()}", longa=True)
                tela_app("frente", ".form-vinculo", "frente")

                apoio.falhar(pg, inicio="segurar")
                pg.goto(apoio.BASE + "app/app.html#/hoje")
                pg.reload()
                pg.wait_for_selector("[data-estado=carregando]")
                registrar("estado-carregando")
                apoio.falhar(pg, inicio="servidor")
                pg.reload()
                pg.wait_for_selector("[data-estado=erro]")
                registrar("estado-erro")
                apoio.falhar(pg)

                # a mesma falta de permissão em telas diferentes, e Gestão sem os números
                for nome, funcao, codigo, rota, alvo in (("rede-sem-permissao", "pessoas_listar", "sem_permissao", "rede", ".visao-area [data-estado=sem-permissao]"),
                                                         ("mapa-sem-permissao", "mapa_dados", "sem_permissao", "rede?visao=mapa", ".visao-area [data-estado=sem-permissao]"),
                                                         ("regioes-sem-permissao", "regiao_listar", "sem_permissao", "rede?visao=regioes", "dialog[open] [data-estado=sem-permissao]"),
                                                         ("historico-sem-permissao", "historico_listar", "sem_permissao", "historico", "[data-estado=sem-permissao]"),
                                                         ("gestao-sem-permissao", "gestao_resumo", "sem_permissao", "gestao", "[data-estado=sem-permissao]"),
                                                         ("gestao-erro", "gestao_resumo", "servidor", "gestao", "[data-estado=erro]")):
                    apoio.falhar(pg, **{funcao: codigo})
                    pg.goto(apoio.BASE + f"app/app.html?e={nome}#/{rota}")
                    pg.wait_for_selector(alvo)
                    registrar(nome)
                apoio.falhar(pg)

                # planilha em páginas: a 2ª página fica sem resposta e o progresso fica à vista
                pg.evaluate("sessionStorage.setItem('multiplica.exemplo.por_pagina', '50')")
                tela_app("rede", topo, "rede-antes-de-baixar", longa=False)
                pg.evaluate("() => new MutationObserver((_, o) => { if (document.querySelector('.baixando')) { o.disconnect(); sessionStorage.setItem('multiplica.exemplo.falhar', '{\"planilha_pagina\":\"segurar\"}'); } }).observe(document.body, { childList: true, subtree: true })")
                pg.locator(".rede-topo [data-baixar]").click()
                pg.locator("dialog[open] .baixando").wait_for()
                registrar("planilha-em-paginas")
                pg.locator("dialog[open]").get_by_role("button", name="Cancelar").click()
                apoio.falhar(pg)

                # Liderança
                entrar("Liderança")
                tela_app("hoje", ".conteudo h2", "hoje-lideranca")
                tela_app("rede", topo, "rede-lista-lideranca")
                tela_app("rede?visao=rede", ".no-aberto", "rede-lideranca")
                tela_app("convites", ".link-cartao", "convites-lideranca")
                pg.goto(apoio.BASE + "app/app.html#/equipe")
                pg.wait_for_selector("[data-estado=sem-permissao]")
                registrar("estado-sem-permissao")

                tela_app("planilhas", "[data-planilha]", "planilhas-lideranca")

                # estado vazio: candidatura nova, sem gasto
                entrar(None, email="solo@exemplo.com.br")
                tela_app("gastos", "[data-estado=vazio]", "estado-vazio", longa=False)
                tela_app("aliados", "[data-estado=vazio]", "aliados-vazio", longa=False)
                tela_app("frente", ".form-vinculo", "frente-sem-ligacao", longa=False)

                entrar("Financeiro")
                tela_app("hoje", ".cartao-rede", "hoje-financeiro")
                tela_app("gestao", GESTAO, "gestao-financeiro")

                # perfis criados: sem dado pessoal e só leitura
                entrar(None, email="semnomes@exemplo.com.br")
                tela_app("rede", topo, "rede-sem-nomes")
                tela_app("equipe", topo, "equipe-sem-nomes")
                tela_app("historico", topo, "historico-sem-nomes")
                entrar(None, email="consulta@exemplo.com.br")
                tela_app("convites", ".link-cartao", "convites-so-leitura")
                tela_app("ajustes", ".previa-convite", "ajustes-so-leitura")

                # Organizações
                entrar("Partido")
                tela_app("gestao", GESTAO, "gestao-partido")
                tela_app("candidaturas", ".candidatura-linha", "candidaturas-partido")
                janela("Nova candidatura", "nova-candidatura-partido", [NOVA[0], {**NOVA[1], "#nc-numero": "99777"}], campo="#nc-nome")
                pg.get_by_role("button", name="Mudar dados de Renata Lobo").click()
                pg.locator("dialog[open] #md-cargo").wait_for()
                registrar("mudar-dados-partido")
                fechar()
                tela_app("marca", ".previa-convite", "marca-partido")
                tela_app("convites", ".conteudo h1", "convites-organizacao")
                janela("Mudar o final do link", "convites-organizacao-mudar-link", campo="#ml-slug")
                tela_app("acessos", topo, "acessos-organizacao")
                tela_app("perfis", ".perfil-cartao", "perfis-organizacao")
                tela_app("historico", topo, "historico-organizacao")
                tela_app("historico?acao=organizacao_ajustar&alvo_tipo=organizacao&periodo=30", topo, "historico-organizacao-3-filtros")
                tela_app("candidaturas", ".candidatura-linha", "candidaturas-partido")
                pg.get_by_role("button", name=re.compile("^Abrir candidatura")).first.click()
                pg.wait_for_selector(".faixa-via")
                pg.wait_for_selector(".conteudo h2")
                pg.wait_for_timeout(500)
                registrar("hoje-pela-organizacao", longa=True)
                entrar("Frente")
                tela_app("candidaturas", ".candidatura-linha", "candidaturas-frente")
                pg.locator(".conteudo button.numero").first.click()
                pg.locator("dialog[open] [data-total]").wait_for()
                registrar("janela-municipios")
                fechar()
                janela("Nova candidatura", "nova-candidatura-frente", NOVA, campo="#nc-nome")
                pg.get_by_role("button", name="Mudar dados de Caio Prado").click()
                pg.locator("dialog[open] #md-cargo").wait_for()
                registrar("mudar-dados-frente")
                fechar()
                tela_app("marca", ".previa-convite", "marca")

                # Plataforma
                entrar("Plataforma", escolher=None)
                pg.locator("dialog[open] .cartao-acesso").first.wait_for()
                registrar("entrar-escolha-janela")
                pg.locator("dialog[open] .cartao-acesso", has_text="Plataforma MultipliqueAi").click()
                tela_app("organizacoes", "[data-organizacao]", "organizacoes")
                pg.locator("[data-organizacao=o-frente] summary").click()
                registrar("organizacoes-candidaturas", longa=True)
                pg.get_by_role("button", name="Mudar dados de Caio Prado").click()
                pg.locator("dialog[open] #md-partido").wait_for()
                registrar("mudar-dados-plataforma")
                fechar()
                janela("Criar Frente", "criar-frente", [{"#og-nome": "Frente de Larguras"}, {}], campo="#og-nome")
                pg.get_by_role("button", name="Criar Partido").click()
                pg.locator("dialog[open] #og-partido").press_sequentially("PS")
                pg.locator("dialog[open] [role=option]").first.wait_for()
                # a lista aberta do combo é uma camada sobre os campos, por desenho: mede depois da escolha
                pg.locator("dialog[open] [role=option]").first.click()
                registrar("criar-partido")
                fechar()
                tela_app("gestao", GESTAO, "gestao-plataforma")
                janela(pg.locator("[data-cartao=emails]"), "emails-enviados", campo="tbody tr")
                tela_app("plataforma_admins", topo, "plataforma-admins")
                janela("Incluir administrador", "plataforma-admin-incluir")
                tela_app("plataforma_acessos", topo, "plataforma-lugares")
                tela_app("plataforma_acessos?alvo=o-partido", ".lugar-atual", "plataforma-acessos")
                tela_app("plataforma_historico", topo, "plataforma-historico")
                pg.locator("#topo [data-conta]").click()
                pg.locator("dialog[open]").get_by_role("button", name="Trocar de acesso").click()
                pg.locator("dialog[open] .cartao-acesso").first.wait_for()
                registrar("trocar-de-acesso")

                # páginas 404 e de erro, no endereço de um arquivo que não existe
                for arquivo in ("404", "erro"):
                    corpo = (PAGINAS / f"{arquivo}.html").read_text(encoding="utf-8")
                    ctx.route(apoio.BASE + f"nao/{arquivo}", servir_pagina(corpo))
                    pg.goto(apoio.BASE + f"nao/{arquivo}")
                    pg.wait_for_selector("h1")
                    registrar(f"pagina-{arquivo}")
                ctx.close()

                # perfil criado com assuntos que o banco recusa: Gestão diz o motivo
                g = json.loads((apoio.RAIZ / "exemplo" / "gestao.json").read_text(encoding="utf-8"))
                next(x for x in g["perfis"] if x["id"] == "pf-renata-fin")["destinos"] = ["inicio", "gastos", "simular", "planilhas", "equipe", "historico", "ajustes"]
                ctx = apoio.novo_contexto(b, largura, altura, tema)
                apoio.preparar(ctx)
                ctx.route(apoio.BASE + "exemplo/gestao.json", servir_pagina(json.dumps(g), 200, "application/json"))
                pg = nova_pagina(ctx, console)
                pg.goto(apoio.BASE + "app/entrar.html")
                entrar("Financeiro")
                tela_app("gestao", "[data-negadas]", "gestao-perfil-criado")
                ctx.close()

                # 2 pedidos de acesso, com nome longo, e pessoas num município instalado em 2025
                g = json.loads((apoio.RAIZ / "exemplo" / "gestao.json").read_text(encoding="utf-8"))
                g["pedidos_acesso"].append({**g["pedidos_acesso"][0], "id": "pa-2", "pessoa_id": "c-renata-10"})
                base = json.loads((apoio.RAIZ / "exemplo" / "base.json").read_text(encoding="utf-8"))
                next(x for x in base["pessoas"] if x["id"] == "c-renata-10")["nome"] = "Maria Aparecida dos Santos Albuquerque de Vasconcellos"
                for x in [x for x in base["pessoas"] if x["campanha_id"] == "c-renata"][20:40]:
                    x.update(municipio_cod="5101837", uf="MT")
                ctx = apoio.novo_contexto(b, largura, altura, tema)
                apoio.preparar(ctx)
                ctx.route(apoio.BASE + "exemplo/gestao.json", servir_pagina(json.dumps(g), 200, "application/json"))
                ctx.route(apoio.BASE + "exemplo/base.json", servir_pagina(json.dumps(base), 200, "application/json"))
                pg = nova_pagina(ctx, console)
                pg.goto(apoio.BASE + "app/entrar.html")
                entrar("Acesso total")
                tela_app("hoje", ".fazer li", "hoje-pedidos-acesso")
                pg.get_by_role("button", name="Abrir os pedidos").click()
                pg.locator("[data-pedido]").first.wait_for()  # veio de Hoje: no celular, a lista de pedidos já vem aberta
                pg.wait_for_timeout(400)
                registrar("equipe-pedidos", longa=True)
                tela_app("rede?visao=mapa&cidade=5101837", ".foco-nome", "rede-mapa-municipio-novo")
                # no celular, a medida do mapa é 1 campo de escolha
                if pg.locator(".mapa-medida select").is_visible():
                    pg.locator(".mapa-medida select").select_option(label="Por 1.000 habitantes")
                else:
                    pg.get_by_role("button", name="Pessoas por 1.000 habitantes").click()
                pg.wait_for_timeout(400)
                registrar("rede-mapa-municipio-novo-taxa", longa=True)
                ctx.close()
        b.close()
    encerrar(medidas)


if __name__ == "__main__":
    main()
