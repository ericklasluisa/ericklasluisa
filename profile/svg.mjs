// Shared drawing helpers: palettes, embedded fonts, animation timing and square paths.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);

export const THEMES = {
  light: {
    card: '#F1F8F2', border: '#CDE2D2', text: '#0B1E10', muted: '#526B59', accent: '#15803A',
    levels: ['#DFECE2', '#A9E0B5', '#5CC274', '#1F9A40', '#0B5A23'],
  },
  dark: {
    card: '#0A140D', border: '#1A2E20', text: '#ECFBF0', muted: '#8BA993', accent: '#22B14C',
    levels: ['#102416', '#0D4420', '#127A33', '#22B14C', '#5AF08A'],
  },
};

const fontFiles = Object.fromEntries(
  await Promise.all(
    [400, 700].map(async (weight) => [
      weight,
      await readFile(require.resolve(`@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${weight}-normal.woff2`)),
    ]),
  ),
);

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const num = (n) => Number(n.toFixed(2));

// JetBrains Mono is monospaced: every glyph is 0.6em wide.
export const textWidth = (text, size) => [...String(text)].length * size * 0.6;

export function fit(text, size, maxWidth) {
  const max = Math.floor(maxWidth / (size * 0.6));
  const chars = [...String(text)];
  return chars.length <= max ? String(text) : `${chars.slice(0, max - 3).join('').trimEnd()}...`;
}

export function wrap(text, size, maxWidth, maxLines) {
  const lines = [''];
  for (const word of text.split(/\s+/)) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (textWidth(next, size) <= maxWidth || !lines.at(-1)) lines[lines.length - 1] = next;
    else lines.push(word);
  }
  if (lines.length > maxLines) lines.splice(maxLines - 1, Infinity, lines.slice(maxLines - 1).join(' '));
  return lines.map((line) => fit(line, size, maxWidth));
}

// One path for many same-coloured rounded squares keeps the files small and the animation cheap.
export function squares(cells, size, r = size * 0.18) {
  const s = num(size - 2 * r);
  const a = num(r);
  return cells
    .map(([x, y]) => `M${num(x + r)} ${num(y)}h${s}a${a} ${a} 0 0 1 ${a} ${a}v${s}a${a} ${a} 0 0 1-${a} ${a}h-${s}a${a} ${a} 0 0 1-${a}-${a}v-${s}a${a} ${a} 0 0 1 ${a}-${a}z`)
    .join('');
}

export const group = (items, key) => {
  const map = new Map();
  for (const item of items) {
    const k = key(item);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(item);
  }
  return map;
};

// Small deterministic random generator, so renders only change when the data does.
export function random(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const delay = (seconds) => `style="animation-delay:${num(seconds)}s"`;

// Every animated class shares one loop: build, hold, clear. The styles outside the
// keyframes are the finished card, which is what reduced-motion readers get.
const motion = (loop) => `
.fade,.pop,.drop,.flip,.slide,.draw,.fill{animation:${loop}s linear infinite backwards;transform-box:fill-box;transform-origin:center}
.fade{animation-name:fade}.pop{animation-name:pop}.drop{animation-name:drop}.flip{animation-name:flip}.slide{animation-name:slide}
.draw{animation-name:draw;transform-origin:top}.fill{animation-name:fillx;transform-origin:left}
@keyframes fade{0%{opacity:0}2.5%,94%{opacity:1}97%,100%{opacity:0}}
@keyframes pop{0%{opacity:0;transform:scale(0)}2%{opacity:1;transform:scale(1.18)}3.5%,94%{opacity:1;transform:none}97%,100%{opacity:0;transform:scale(0)}}
@keyframes drop{0%{opacity:0;transform:translateY(-70px);animation-timing-function:cubic-bezier(.5,0,.9,.6)}3%{opacity:1;transform:none}4%{transform:translateY(-5px)}5%,94%{opacity:1;transform:none}97%,100%{opacity:0;transform:none}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}4%{opacity:1;transform:scaleX(1.06)}5.5%,94%{opacity:1;transform:none}97%,100%{opacity:0;transform:scaleX(0)}}
@keyframes slide{0%{opacity:0;transform:translateX(-18px)}3%,94%{opacity:1;transform:none}97%,100%{opacity:0;transform:none}}
@keyframes draw{0%{opacity:1;transform:scaleY(0)}14%,94%{opacity:1;transform:none}97%,100%{opacity:0;transform:none}}`;

async function fontFaces(body) {
  const used = { 400: new Set(), 700: new Set() };
  for (const [, attrs, content] of body.matchAll(/<text([^>]*)>([\s\S]*?)<\/text>/g)) {
    const plain = content.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);
    for (const c of plain) used[/class="[^"]*\bb\b/.test(attrs) ? 700 : 400].add(c);
  }
  const faces = await Promise.all(
    Object.entries(used)
      .filter(([, chars]) => chars.size)
      .map(async ([weight, chars]) => {
        const font = await subsetFont(fontFiles[weight], [...chars].sort().join(''), { targetFormat: 'woff2' });
        return `@font-face{font-family:"JBM";font-weight:${weight};src:url(data:font/woff2;base64,${font.toString('base64')}) format("woff2")}`;
      }),
  );
  return faces.join('');
}

export async function card({ width, height, theme, title, body, loop = 12, css = '', sample = false }) {
  const label = sample
    ? `<text x="${width - 28}" y="${height - 16}" font-size="16" text-anchor="end" fill="${theme.muted}">Sample data</text>`
    : '';
  const content = body + label;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><style>${await fontFaces(content)}
text{font-family:"JBM",ui-monospace,Menlo,Consolas,monospace;font-variant-ligatures:none;white-space:pre}.b{font-weight:700}${motion(loop)}${css}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style><rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="18" fill="${theme.card}" stroke="${theme.border}" stroke-width="2"/>${content}</svg>\n`;
}

export const heading = (theme, name, command) =>
  `<rect x="36" y="33" width="14" height="14" rx="3" fill="${theme.accent}"/><text class="b" x="62" y="48" font-size="22" fill="${theme.text}">${esc(name)}</text><text x="${62 + textWidth(name, 22) + 18}" y="48" font-size="18" fill="${theme.muted}">${esc(command)}</text>`;
