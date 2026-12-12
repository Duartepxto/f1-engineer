// Gera todos os ficheiros da marca a partir de uma só geometria.
//   node brand/scripts/build.mjs          → SVG em brand/logo e brand/icons
//   npm run brand                         → SVG + PNG/BMP (app, instalador, README, favicon)
//
// O símbolo é um Δ (delta: a diferença para a melhor volta, o número que o engenheiro
// mais diz) pousado sobre os três setores da volta, nas cores da cronometragem.
import opentype from 'opentype.js';
import { mkdirSync, writeFileSync, copyFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const brand = join(here, '..');
const root = join(brand, '..');
const fontDir = (pkg) => join(root, 'node_modules', '@fontsource', pkg, 'files');

// ── Tokens ────────────────────────────────────────────────────────────────
export const C = {
  carbon: '#15151e', panel: '#1f1f2b', pit: '#101017', line: '#2c2c3a',
  white: '#ffffff', text: '#e8e8f0', muted: '#8a8aa0',
  red: '#e10600', purple: '#b14cff', green: '#00d85a', yellow: '#ffe600',
  yellowInk: '#e8b400', // amarelo legível em fundo claro
};

// ── Geometria do símbolo (grelha 100 × 100) ───────────────────────────────
// Δ exterior quase equilátero: A(50,4) B(96,84) C(4,84). O vazio interior é o mesmo
// triângulo encolhido em torno do incentro, por isso o traço tem a mesma espessura
// nos três lados. Por baixo, a barra dos setores: mesma largura do Δ, 3 partes iguais.
const SKEW = Math.tan((12 * Math.PI) / 180); // inclinação de 12°, igual no nome
const OUT = { ax: 50, ay: 4, by: 84, half: 46 };

function triangle(t) {
  const { ax, ay, by, half } = OUT;
  const side = Math.hypot(half, by - ay);
  const r = (0.5 * 2 * half * (by - ay)) / ((2 * half + 2 * side) / 2); // inraio
  const iy = by - r; // incentro
  const k = (r - t) / r;
  const inner = { ay: iy + (ay - iy) * k, by: iy + (by - iy) * k, half: half * k };
  return { r, iy, inner };
}

function markParts({ t = 13, gap = 4.5, bar = 9, segGap = 3.5, solidBar = false } = {}) {
  const { ax, ay, by, half } = OUT;
  const { inner } = triangle(t);
  const delta = `M${ax} ${ay}L${ax + half} ${by}L${ax - half} ${by}Z` +
    `M${ax} ${f(inner.ay)}L${f(ax - inner.half)} ${f(inner.by)}L${f(ax + inner.half)} ${f(inner.by)}Z`;
  const y0 = by + gap, w = 2 * half;
  const segs = solidBar ? [[ax - half, w]] : [0, 1, 2].map((i) => {
    const sw = (w - 2 * segGap) / 3;
    return [ax - half + i * (sw + segGap), sw];
  });
  return { delta, segs: segs.map(([x, sw]) => ({ x, w: sw, y: y0, h: bar })) };
}

const f = (n) => +n.toFixed(2);
const skewAttr = `transform="matrix(1 0 ${f(-SKEW)} 1 ${f(SKEW * 50)} 0)"`; // inclina em torno de y=50

function markSVG({ fg = C.white, s = [C.purple, C.green, C.yellow], opts, size = 100, pad = 0, bg } = {}) {
  const { delta, segs } = markParts(opts);
  const vb = `${-pad} ${-pad} ${100 + 2 * pad} ${100 + 2 * pad}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${size}" height="${size}">` +
    (bg ? `<rect x="${-pad}" y="${-pad}" width="${100 + 2 * pad}" height="${100 + 2 * pad}" fill="${bg}"/>` : '') +
    `<g ${skewAttr}><path d="${delta}" fill="${fg}" fill-rule="evenodd"/>` +
    segs.map((g, i) => `<rect x="${f(g.x)}" y="${f(g.y)}" width="${f(g.w)}" height="${g.h}" fill="${s[i % s.length]}"/>`).join('') +
    `</g></svg>`;
}
function markGroup({ fg = C.white, s = [C.purple, C.green, C.yellow], opts, x = 0, y = 0, scale = 1, fgFill } = {}) {
  const { delta, segs } = markParts(opts);
  return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(scale)})"><g ${skewAttr}>` +
    `<path d="${delta}" fill="${fgFill ?? fg}" fill-rule="evenodd"/>` +
    segs.map((g, i) => `<rect x="${f(g.x)}" y="${f(g.y)}" width="${f(g.w)}" height="${g.h}" fill="${s[i % s.length]}"/>`).join('') +
    `</g></g>`;
}

// ── Tipo: o nome em contornos (Titillium Web 900, inclinado 12°) ───────────
const load = (p) => { const b = readFileSync(p); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const titillium = load(join(fontDir('titillium-web'), 'titillium-web-latin-900-normal.woff'));
const titilliumReg = load(join(fontDir('titillium-web'), 'titillium-web-latin-600-normal.woff'));
const mono = load(join(fontDir('roboto-mono'), 'roboto-mono-latin-500-normal.woff'));

// Texto em caminho: baseline em y=0, altura de maiúsculas = cap, inclinação opcional.
function textPath(font, str, { cap, tracking = 0, skew = 0 } = {}) {
  const capUnits = font.tables.os2.sCapHeight || font.unitsPerEm * 0.7;
  const size = (cap / capUnits) * font.unitsPerEm;
  let x = 0; const parts = [];
  const glyphs = font.stringToGlyphs(str);
  glyphs.forEach((g, i) => {
    const p = g.getPath(x, 0, size);
    parts.push(p);
    x += (g.advanceWidth / font.unitsPerEm) * size + tracking * size;
    if (i < glyphs.length - 1) x += (font.getKerningValue(g, glyphs[i + 1]) / font.unitsPerEm) * size;
  });
  x -= tracking * size;
  let minX = Infinity, maxX = -Infinity;
  const tx = (px, py) => [px - py * skew, py];
  const d = parts.map((p) => p.commands.map((c) => {
    const pt = (X, Y) => { const [a, b] = tx(X, Y); minX = Math.min(minX, a); maxX = Math.max(maxX, a); return `${f(a)} ${f(b)}`; };
    if (c.type === 'M') return `M${pt(c.x, c.y)}`;
    if (c.type === 'L') return `L${pt(c.x, c.y)}`;
    if (c.type === 'Q') return `Q${pt(c.x1, c.y1)} ${pt(c.x, c.y)}`;
    if (c.type === 'C') return `C${pt(c.x1, c.y1)} ${pt(c.x2, c.y2)} ${pt(c.x, c.y)}`;
    return 'Z';
  }).join('')).join('');
  return { d, minX, maxX, width: maxX - minX, advance: x };
}

const NAME = 'F1 ENGINEER';
const TAG = 'RACE ENGINEER · F1 25';

// Lockup horizontal: símbolo 100 de altura; o nome alinha a base com a base do Δ (y=84)
// e a assinatura em mono fica na linha da barra dos setores.
function lockupSVG({ ink = false, tagline = true, h = 100 } = {}) {
  const fg = ink ? C.carbon : C.white;
  const sub = ink ? '#5a5a70' : C.muted;
  const s = [C.purple, C.green, ink ? C.yellowInk : C.yellow];
  const word = textPath(titillium, NAME, { cap: 46, tracking: 0.01, skew: SKEW });
  const tag = textPath(mono, TAG, { cap: 8.6, tracking: 0.16 });
  const gx = 116; // início do nome
  const W = Math.ceil(gx + word.maxX - word.minX + 8);
  const base = 84;
  const tagX = gx - 2 - (base + 9) * 0; // mono sem inclinação
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 100" width="${Math.round((W * h) / 100)}" height="${h}">` +
    markGroup({ fg, s }) +
    `<path transform="translate(${f(gx - word.minX + base * SKEW * 0)} ${base})" d="${word.d}" fill="${fg}"/>` +
    (tagline ? `<path transform="translate(${f(tagX - tag.minX + 4)} ${base + 4.5 + 9})" d="${tag.d}" fill="${sub}"/>` : '') +
    `</svg>`;
}

function wordmarkSVG({ ink = false } = {}) {
  const word = textPath(titillium, NAME, { cap: 46, tracking: 0.01, skew: SKEW });
  const W = Math.ceil(word.maxX - word.minX + 4);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -48 ${W} 52" width="${W * 4}" height="208">` +
    `<path transform="translate(${f(2 - word.minX)} 0)" d="${word.d}" fill="${ink ? C.carbon : C.white}"/></svg>`;
}

// ── Ícone da app: placa de carbono, luz vermelha por baixo, Δ metálico ────
function iconSVG({ size = 1024, flat = false } = {}) {
  const S = 1024, R = 224;
  const m = markParts();
  const sc = 5.6, ox = (S - 100 * sc) / 2, oy = (S - 100 * sc) / 2 + 10;
  const segs = m.segs.map((g, i) => `<rect x="${f(g.x)}" y="${f(g.y)}" width="${f(g.w)}" height="${g.h}" fill="${[C.purple, C.green, C.yellow][i]}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${size}" height="${size}">
<defs>
  <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2b3a"/><stop offset=".55" stop-color="#17171f"/><stop offset="1" stop-color="#0c0c12"/></linearGradient>
  <radialGradient id="glow" cx=".5" cy="1.02" r=".62"><stop offset="0" stop-color="${C.red}" stop-opacity=".62"/><stop offset=".55" stop-color="${C.red}" stop-opacity=".12"/><stop offset="1" stop-color="${C.red}" stop-opacity="0"/></radialGradient>
  <linearGradient id="metal" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".48" stop-color="#e4e4ee"/><stop offset=".52" stop-color="#c3c3d2"/><stop offset="1" stop-color="#f4f4fa"/></linearGradient>
  <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".4" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity=".1"/></linearGradient>
  <pattern id="weave" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#fff" opacity=".022"/><rect x="8" y="8" width="8" height="8" fill="#fff" opacity=".022"/></pattern>
  <filter id="drop" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#000" flood-opacity=".55"/></filter>
</defs>
<rect width="${S}" height="${S}" rx="${R}" fill="url(#tile)"/>
${flat ? '' : `<rect width="${S}" height="${S}" rx="${R}" fill="url(#weave)"/>`}
<rect width="${S}" height="${S}" rx="${R}" fill="url(#glow)"/>
<rect x="3" y="3" width="${S - 6}" height="${S - 6}" rx="${R - 3}" fill="none" stroke="url(#rim)" stroke-width="6"/>
<g transform="translate(${f(ox)} ${f(oy)}) scale(${sc})" filter="url(#drop)"><g ${skewAttr}>
  <path d="${m.delta}" fill="url(#metal)" fill-rule="evenodd"/>${segs}
</g></g>
</svg>`;
}

// Favicon e tamanhos pequenos (≤ 32 px): traço mais grosso, barra contínua.
function smallSVG({ bg = true } = {}) {
  const m = markParts({ t: 19, gap: 6, bar: 13, segGap: 0 });
  const segs = m.segs.map((g, i) => `<rect x="${f(g.x)}" y="${f(g.y)}" width="${f(g.w + (i < 2 ? 0.6 : 0))}" height="${g.h}" fill="${[C.purple, C.green, C.yellow][i]}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 112 112" width="32" height="32">` +
    (bg ? `<rect x="-6" y="-6" width="112" height="112" rx="22" fill="${C.carbon}"/>` : '') +
    `<g transform="translate(4 2) scale(.92)"><g ${skewAttr}><path d="${m.delta}" fill="#fff" fill-rule="evenodd"/>${segs}</g></g></svg>`;
}

// Construção: grelha, incírculo e as medidas que definem o símbolo.
function constructionSVG() {
  const { r, iy } = triangle(13);
  const g = [];
  for (let i = 0; i <= 100; i += 10) g.push(`<path d="M${i} -10V110M-10 ${i}H110" stroke="#2c2c3a" stroke-width=".3"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -14 128 128" width="1024" height="1024">
<rect x="-14" y="-14" width="128" height="128" fill="${C.carbon}"/>${g.join('')}
<g ${skewAttr}>
  <path d="${markParts().delta}" fill="#fff" fill-opacity=".1" stroke="#fff" stroke-width=".35" fill-rule="evenodd"/>
  ${markParts().segs.map((s, i) => `<rect x="${f(s.x)}" y="${f(s.y)}" width="${f(s.w)}" height="${s.h}" fill="${[C.purple, C.green, C.yellow][i]}" fill-opacity=".85"/>`).join('')}
  <circle cx="50" cy="${f(iy)}" r="${f(r)}" fill="none" stroke="${C.red}" stroke-width=".35" stroke-dasharray="1.2 1"/>
  <circle cx="50" cy="${f(iy)}" r=".9" fill="${C.red}"/>
</g>
<g font-family="Roboto Mono, monospace" font-size="3.2" fill="${C.muted}">
  <text x="-12" y="-9">GRELHA 100 · INCLINAÇÃO 12° · TRAÇO 13 · BARRA 9 · FOLGA 4,5</text>
  <text x="-12" y="112">Δ 92 × 80 · VAZIO = Δ ENCOLHIDO NO INCENTRO · 3 SETORES IGUAIS</text>
</g></svg>`;
}

// Imagem lateral do instalador NSIS (164 × 314) e cabeçalho (150 × 57).
function installerSideSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 164 314" width="164" height="314">
<defs><radialGradient id="g" cx=".5" cy="1.05" r=".9"><stop offset="0" stop-color="${C.red}" stop-opacity=".55"/><stop offset="1" stop-color="${C.red}" stop-opacity="0"/></radialGradient></defs>
<rect width="164" height="314" fill="${C.carbon}"/><rect width="164" height="314" fill="url(#g)"/>
${markGroup({ x: 34, y: 92, scale: 0.96 })}
<path transform="translate(${f(82 - textPath(titillium, 'F1 ENGINEER', { cap: 11, skew: SKEW }).width / 2)} 226)" d="${textPath(titillium, 'F1 ENGINEER', { cap: 11, skew: SKEW }).d}" fill="#fff"/>
<path transform="translate(${f(82 - textPath(mono, TAG, { cap: 4.6, tracking: 0.14 }).width / 2)} 244)" d="${textPath(mono, TAG, { cap: 4.6, tracking: 0.14 }).d}" fill="${C.muted}"/>
<rect x="0" y="310" width="54.6" height="4" fill="${C.purple}"/><rect x="54.6" y="310" width="54.8" height="4" fill="${C.green}"/><rect x="109.4" y="310" width="54.6" height="4" fill="${C.yellow}"/>
</svg>`;
}
function installerHeaderSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 57" width="150" height="57"><rect width="150" height="57" fill="#fff"/>
${markGroup({ x: 104, y: 9, scale: 0.39, fg: C.carbon, s: [C.purple, C.green, C.yellowInk] })}</svg>`;
}

// Cartão social do GitHub (1280 × 640).
function socialSVG() {
  const word = textPath(titillium, NAME, { cap: 92, tracking: 0.01, skew: SKEW });
  const line = textPath(titilliumReg, 'O teu engenheiro de corrida, no segundo monitor.', { cap: 22 });
  const tag = textPath(mono, 'TELEMETRIA UDP · DELTA · ESTRATÉGIA · SETUP', { cap: 13, tracking: 0.16 });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 640" width="1280" height="640">
<defs><radialGradient id="g" cx=".18" cy="1.1" r=".9"><stop offset="0" stop-color="${C.red}" stop-opacity=".45"/><stop offset="1" stop-color="${C.red}" stop-opacity="0"/></radialGradient>
<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#fff" stroke-opacity=".035"/></pattern></defs>
<rect width="1280" height="640" fill="${C.carbon}"/><rect width="1280" height="640" fill="url(#grid)"/><rect width="1280" height="640" fill="url(#g)"/>
${markGroup({ x: 96, y: 150, scale: 2.2 })}
<path transform="translate(${f(400 - word.minX)} 335)" d="${word.d}" fill="#fff"/>
<path transform="translate(${f(404 - line.minX)} 392)" d="${line.d}" fill="${C.text}"/>
<path transform="translate(${f(404 - tag.minX)} 436)" d="${tag.d}" fill="${C.muted}"/>
<rect x="0" y="628" width="426" height="12" fill="${C.purple}"/><rect x="426" y="628" width="428" height="12" fill="${C.green}"/><rect x="854" y="628" width="426" height="12" fill="${C.yellow}"/>
</svg>`;
}

// ── Escrever ───────────────────────────────────────────────────────────────
const out = (p, s) => { const full = join(brand, p); mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, s.trim() + '\n'); };
const ink = [C.purple, C.green, C.yellowInk];
out('logo/f1e-mark.svg', markSVG({ size: 512 }));
out('logo/f1e-mark-ink.svg', markSVG({ size: 512, fg: C.carbon, s: ink }));
out('logo/f1e-mark-mono.svg', markSVG({ size: 512, s: [C.white] }));
out('logo/f1e-mark-mono-ink.svg', markSVG({ size: 512, fg: C.carbon, s: [C.carbon] }));
out('logo/f1e-mark-red.svg', markSVG({ size: 512, s: [C.red] }));
out('logo/f1e-wordmark.svg', wordmarkSVG());
out('logo/f1e-wordmark-ink.svg', wordmarkSVG({ ink: true }));
out('logo/f1e-lockup.svg', lockupSVG({ h: 160 }));
out('logo/f1e-lockup-ink.svg', lockupSVG({ ink: true, h: 160 }));
out('logo/f1e-lockup-plain.svg', lockupSVG({ tagline: false, h: 160 }));
out('logo/f1e-construction.svg', constructionSVG());
out('icons/f1e-icon.svg', iconSVG());
out('icons/f1e-icon-flat.svg', iconSVG({ flat: true }));
out('icons/favicon.svg', smallSVG());
out('icons/f1e-small.svg', smallSVG({ bg: false }));
out('icons/installer-sidebar.svg', installerSideSVG());
out('icons/installer-header.svg', installerHeaderSVG());
out('icons/social-preview.svg', socialSVG());

// Tipos de letra para o livro de marca (só latim; licenças junto).
mkdirSync(join(brand, 'fonts'), { recursive: true });
for (const [pkg, file] of [['titillium-web', 'titillium-web-latin-900-normal.woff2'], ['titillium-web', 'titillium-web-latin-700-normal.woff2'], ['titillium-web', 'titillium-web-latin-400-normal.woff2'], ['roboto-mono', 'roboto-mono-latin-500-normal.woff2'], ['roboto-mono', 'roboto-mono-latin-400-normal.woff2'], ['roboto-mono', 'roboto-mono-latin-700-normal.woff2']])
  copyFileSync(join(fontDir(pkg), file), join(brand, 'fonts', file));
copyFileSync(join(root, 'node_modules/@fontsource/titillium-web/LICENSE'), join(brand, 'fonts/LICENSE-TitilliumWeb.txt'));
copyFileSync(join(root, 'node_modules/@fontsource/roboto-mono/LICENSE'), join(brand, 'fonts/LICENSE-RobotoMono.txt'));

// Trabalhos de rasterização para render.cjs (corre a seguir no Electron).
const jobs = [];
const png = (inp, o, w, h) => jobs.push({ in: join(brand, inp), out: join(root, o), w, h });
for (const s of [16, 24, 32, 48, 64, 128, 256, 512, 1024]) png(s <= 32 ? 'icons/favicon.svg' : 'icons/f1e-icon.svg', `brand/icons/png/f1e-${s}.png`, s, s);
png('icons/f1e-icon.svg', 'build/icon.png', 1024, 1024);
png('icons/installer-sidebar.svg', 'build/installerSidebar.bmp', 164, 314);
png('icons/installer-sidebar.svg', 'build/uninstallerSidebar.bmp', 164, 314);
png('icons/installer-header.svg', 'build/installerHeader.bmp', 150, 57);
png('icons/f1e-icon.svg', 'src/ui/public/icon-192.png', 192, 192);
png('icons/social-preview.svg', 'brand/social-preview.png', 1280, 640);
png('logo/f1e-lockup.svg', 'brand/logo/f1e-lockup@2x.png', 0, 320);
png('logo/f1e-lockup-ink.svg', 'brand/logo/f1e-lockup-ink@2x.png', 0, 320);
png('logo/f1e-construction.svg', 'brand/logo/f1e-construction.png', 1024, 1024);
for (const j of jobs) if (!j.w) { const svg = readFileSync(j.in, 'utf8'); const [, , vw, vh] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number); j.w = Math.round((vw / vh) * j.h); }
mkdirSync(join(root, 'src/ui/public'), { recursive: true });
copyFileSync(join(brand, 'icons/favicon.svg'), join(root, 'src/ui/public/favicon.svg'));
mkdirSync(join(root, 'src/ui/public/brand'), { recursive: true });
for (const n of ['f1e-mark.svg', 'f1e-wordmark.svg']) copyFileSync(join(brand, 'logo', n), join(root, 'src/ui/public/brand', n));
writeFileSync(join(brand, 'scripts', '.jobs.json'), JSON.stringify(jobs, null, 1));
console.log(`SVG prontos · ${jobs.length} imagens para rasterizar`);
