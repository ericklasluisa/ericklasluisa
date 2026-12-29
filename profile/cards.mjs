// One function per card. Each returns { width, height, title, body, loop?, css?, sample? }.
import { createHash } from 'node:crypto';
import { percentages, streaks, towerBlocks } from './data.mjs';
import { icon } from './icons.mjs';
import { pixelText } from './pixelfont.mjs';
import { GRID } from './portrait.mjs';
import { delay, esc, fit, group, heading, num, random, squares, textWidth, wrap } from './svg.mjs';

const FULL = 1280;
const HALF = 630;
const count = (n) => n.toLocaleString('en-US');
const shortDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

// Seven shades of the accent, dark to bright. Light mode starts deeper so hair and eyes stay dark.
const PORTRAIT = {
  dark: ['#0F3D1E', '#114A24', '#145F2D', '#1A8A3D', '#2DB857', '#74E397', '#C4F8D3'],
  light: ['#07401A', '#0A5423', '#10702F', '#1F9142', '#56B873', '#8BD3A0', '#B8E6C4'],
};

export function header({ config, shades, theme, mode }) {
  const next = random(config.username);
  const pitch = 9.2;
  const left = 36;
  const top = 26;
  const at = (i) => [left + (i % GRID) * pitch, top + Math.floor(i / GRID) * pitch];
  const empty = squares(shades.flatMap((s, i) => (s < 0 ? [at(i)] : [])), 7.8);

  // Face squares ripple diagonally with some jitter; each step and shade is one path.
  const face = shades.flatMap((shade, i) =>
    shade < 0 ? [] : [{ shade, i, step: Math.floor(((i % GRID) + Math.floor(i / GRID)) / 3 + next() * 5) }],
  );
  const portrait = [...group(face, (c) => c.step)]
    .sort(([a], [b]) => a - b)
    .map(([step, cells]) => {
      const paths = [...group(cells, (c) => c.shade)].map(
        ([shade, list]) => `<path fill="${PORTRAIT[mode][shade]}" d="${squares(list.map((c) => at(c.i)), 7.8)}"/>`,
      );
      return `<g class="fade" ${delay(step * 0.065)}>${paths.join('')}</g>`;
    })
    .join('');

  const { cells: letters, width } = pixelText(config.name);
  const x0 = 456;
  const space = FULL - 40 - x0;
  const step = Math.min(23.5, space / (width + 2));
  const cols = Math.floor((space + step * 0.12) / step);
  const rows = 11;
  const size = step * 0.86;
  const y0 = 36 + (258 - rows * step) / 2;
  const offset = Math.floor((cols - width) / 2);
  const cell = (x, y) => [x0 + x * step, y0 + y * step];
  const grid = Array.from({ length: cols * rows }, (_, i) => [i % cols, Math.floor(i / cols)]);

  const noise = grid
    .map(([x, y]) => ({ x, y, level: next() < 0.42 ? 0 : 1 + Math.floor(next() * 4) }))
    .filter((c) => c.level);
  const contributions = [...group(noise, (c) => c.x)]
    .map(([x, list]) => {
      const paths = [...group(list, (c) => c.level)].map(
        ([level, same]) => `<path fill="${theme.levels[level]}" d="${squares(same.map((c) => cell(c.x, c.y)), size)}"/>`,
      );
      return `<g class="noise" ${delay(x * 0.025)}>${paths.join('')}</g>`;
    })
    .join('');

  const lit = letters.map(([x, y]) => [x + offset, y + 2]);
  const name = [...group(lit, ([x]) => x)]
    .sort(([a], [b]) => a - b)
    .map(([x, list]) => `<path class="fade" ${delay(1.6 + (x - offset) * 0.045)} fill="${theme.accent}" d="${squares(list.map((c) => cell(...c)), size)}"/>`)
    .join('');

  const textSpace = FULL - 40 - x0;
  const roleSize = Math.min(26, Math.max(20, textSpace / (config.role.length * 0.6)));
  return {
    width: FULL,
    height: 420,
    loop: 14,
    title: `${config.name}: ${config.role}, ${config.location}`,
    css: `
.noise{opacity:0;animation:noise 14s linear infinite backwards}
@keyframes noise{0%{opacity:0}2%,11%{opacity:1}17%,100%{opacity:0}}
.sweep{opacity:0;animation:sweep 14s linear infinite}
@keyframes sweep{0%,28%{opacity:0;transform:translateX(0)}29%{opacity:.75}43%{opacity:.75}44%,100%{opacity:0;transform:translateX(${Math.round(space + 260)}px)}}`,
    body: `<defs><clipPath id="n"><path d="${squares(lit.map((c) => cell(...c)), size)}"/></clipPath><linearGradient id="g"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
<path fill="${theme.levels[0]}" d="${empty}"/>${portrait}
<path fill="${theme.levels[0]}" d="${squares(grid.map((c) => cell(...c)), size)}"/>${contributions}${name}
<g clip-path="url(#n)"><rect class="sweep" x="${x0 - 260}" y="${num(y0)}" width="260" height="${num(rows * step)}" fill="url(#g)"/></g>
<g class="slide" ${delay(2.2)}><text class="b" x="${x0}" y="342" font-size="${num(roleSize)}" fill="${theme.text}">${esc(fit(config.role, roleSize, textSpace))}</text></g>
<g class="slide" ${delay(2.5)}><rect x="${x0}" y="367" width="13" height="13" rx="3" fill="${theme.accent}"/><text x="${x0 + 26}" y="381" font-size="20" fill="${theme.muted}">${esc(config.location)}</text></g>`,
  };
}

export function about({ config, theme }) {
  const row = 46;
  const top = 104;
  const last = top + (config.about.length - 1) * row;
  const commits = config.about
    .map(({ message, date }, i) => {
      const hash = createHash('sha1').update(message).digest('hex').slice(0, 7);
      const y = top + i * row;
      const wait = delay(0.2 + i * 0.4);
      const head = i === 0 ? '(HEAD -> main) ' : '';
      const start = 84;
      const messageX = start + textWidth(`${hash} ${head}`, 20);
      const space = FULL - 40 - textWidth(date, 18) - 30 - messageX;
      const node =
        i === 0
          ? `<rect x="42" y="${y - 9}" width="18" height="18" rx="4" fill="${theme.card}" stroke="${theme.accent}" stroke-width="3"/>`
          : `<rect x="42" y="${y - 9}" width="18" height="18" rx="4" fill="${theme.accent}"/>`;
      return `<g class="pop" ${wait}>${node}</g><g class="slide" ${wait}><text x="${start}" y="${y + 7}" font-size="20" fill="${theme.muted}">${hash}</text>${head ? `<text class="b" x="${start + textWidth(`${hash} `, 20)}" y="${y + 7}" font-size="20" fill="${theme.accent}">${esc(head.trim())}</text>` : ''}<text class="b" x="${messageX}" y="${y + 7}" font-size="20" fill="${theme.text}">${esc(fit(message, 20, space))}</text><text x="${FULL - 40}" y="${y + 6}" font-size="18" text-anchor="end" fill="${theme.muted}">${esc(date)}</text></g>`;
    })
    .join('');
  return {
    width: FULL,
    height: last + 46,
    title: `About: ${config.about.map((a) => `${a.message} (${a.date})`).join('; ')}`,
    body: `${heading(theme, 'about', 'git log --graph')}<rect class="draw" ${delay(0.3)} x="49.5" y="${top}" width="3" height="${last - top}" fill="${theme.accent}" opacity=".7"/>${commits}`,
  };
}

export function stack({ config, theme }) {
  const tile = 132;
  const gap = 19;
  const left = (FULL - 8 * tile - 7 * gap) / 2;
  const top = 76;
  const tiles = config.stack
    .map(({ name, icon: logo }, i) => {
      const x = left + (i % 8) * (tile + gap);
      const y = top + Math.floor(i / 8) * (tile + gap);
      const label = fit(name, 16, tile - 8);
      return `<g class="flip" ${delay(0.1 + i * 0.14)}><rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="14" fill="${theme.levels[0]}" stroke="${theme.border}" stroke-width="2"/>${icon(logo, x + tile / 2 - 26, y + 24, 52, theme, theme.levels[0])}<text class="b" x="${x + tile / 2}" y="${y + 108}" font-size="16" text-anchor="middle" fill="${theme.text}">${esc(label)}</text></g>`;
    })
    .join('');
  const rows = Math.ceil(config.stack.length / 8);
  return {
    width: FULL,
    height: top + rows * tile + (rows - 1) * gap + 36,
    title: `Stack: ${config.stack.map((s) => s.name).join(', ')}`,
    body: heading(theme, 'stack', `ls ~/stack | wc -l  ${config.stack.length}`) + tiles,
  };
}

export function stats({ data, theme }) {
  const { commits, prs, issues, stars, repos } = data.stats;
  const entries = Object.entries({ commits, PRs: prs, issues, stars, repos });
  const max = Math.max(...entries.map(([, v]) => v), 1);
  const width = 88;
  const gap = 24;
  const left = (HALF - 5 * width - 4 * gap) / 2;
  const floor = 326;
  const towers = entries
    .map(([label, value], t) => {
      const x = left + t * (width + gap);
      const blocks = towerBlocks(value, max);
      const stacked = Array.from({ length: blocks }, (_, b) => {
        const shade = theme.levels[Math.min(4, 1 + Math.floor((b / 10) * 4))];
        return `<g class="drop" ${delay(0.1 + t * 0.12 + b * 0.17)}><rect x="${x}" y="${floor - (b + 1) * 21}" width="${width}" height="18" rx="4" fill="${shade}"/></g>`;
      }).join('');
      const topY = floor - blocks * 21 - 12;
      return `<rect x="${x}" y="${floor + 2}" width="${width}" height="4" rx="2" fill="${theme.border}"/>${stacked}<g class="fade" ${delay(0.4 + t * 0.12 + blocks * 0.17)}><text class="b" x="${x + width / 2}" y="${topY}" font-size="24" text-anchor="middle" fill="${theme.text}">${count(value)}</text></g><text x="${x + width / 2}" y="${floor + 32}" font-size="18" text-anchor="middle" fill="${theme.muted}">${label}</text>`;
    })
    .join('');
  return {
    width: HALF,
    height: 400,
    sample: data.sample,
    title: `Stats: ${entries.map(([label, value]) => `${count(value)} ${label}`).join(', ')}`,
    body: heading(theme, 'stats', 'public, all time') + towers,
  };
}

export function languages({ data, theme }) {
  const rows = percentages(data.languages);
  const colour = (l) => l.color ?? theme.muted;
  const pitch = 29;
  const cells = rows.flatMap((l) => Array(l.percent).fill(colour(l)));
  const grid = cells
    .map((fill, i) => `<rect class="pop" ${delay(0.1 + i * 0.024)} x="${36 + (i % 10) * pitch}" y="${76 + Math.floor(i / 10) * pitch}" width="25" height="25" rx="5" fill="${fill}"/>`)
    .join('');
  const base = squares(Array.from({ length: 100 }, (_, i) => [36 + (i % 10) * pitch, 76 + Math.floor(i / 10) * pitch]), 25, 5);
  const x = 354;
  const step = Math.min(38, 290 / Math.max(rows.length, 1));
  const legend = rows
    .map((l, i) => {
      const y = 94 + i * step;
      return `<g class="slide" ${delay(0.2 + i * 0.28)}><rect x="${x}" y="${num(y - 13)}" width="15" height="15" rx="4" fill="${colour(l)}"/><text x="${x + 26}" y="${num(y)}" font-size="18" fill="${theme.text}">${esc(fit(l.name, 18, 150))}</text><text class="b" x="${HALF - 34}" y="${num(y)}" font-size="18" text-anchor="end" fill="${theme.text}">${l.percent}%</text></g>`;
    })
    .join('');
  return {
    width: HALF,
    height: 400,
    sample: data.sample,
    title: `Languages: ${rows.map((l) => `${l.name} ${l.percent}%`).join(', ')}`,
    body: `${heading(theme, 'languages', '1 square = 1%')}<path fill="${theme.levels[0]}" d="${base}"/>${grid}${legend}`,
  };
}

export function streak({ data, theme }) {
  const { weeks, total } = data.calendar;
  const { longest, current } = streaks(weeks);
  const pitch = 17.2;
  const size = 14.4;
  const left = 36;
  const top = 116;
  const place = new Map();
  weeks.forEach((week, w) =>
    week.forEach((d) => place.set(d.date, [left + w * pitch, top + new Date(`${d.date}T00:00:00Z`).getUTCDay() * pitch])),
  );
  const year = weeks
    .map((week, w) => {
      const paths = [...group(week, (d) => d.level)].map(
        ([level, days]) => `<path fill="${theme.levels[level]}" d="${squares(days.map((d) => place.get(d.date)), size)}"/>`,
      );
      return `<g class="fade" ${delay(w * 0.022)}>${paths.join('')}</g>`;
    })
    .join('');
  const each = Math.min(0.14, 2 / Math.max(longest.length, 1));
  const lit = longest
    .map((d, i) => {
      const [x, y] = place.get(d.date);
      return `<rect class="pop" ${delay(1.5 + i * each)} x="${num(x)}" y="${num(y)}" width="${size}" height="${size}" rx="3" fill="${theme.accent}" stroke="${theme.text}" stroke-width="2.2"/>`;
    })
    .join('');

  // Month names above the first week of each month, skipping any that would touch the previous one.
  let lastX = -100;
  const months = weeks
    .flatMap((week, w) => {
      const first = week.find((d) => d.date.endsWith('-01'));
      const x = left + w * pitch;
      if (!first || x - lastX < 50 || w > weeks.length - 3) return [];
      lastX = x;
      const name = new Date(`${first.date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
      return [`<text x="${num(x)}" y="102" font-size="16" fill="${theme.muted}">${name}</text>`];
    })
    .join('');

  const range = (days) => {
    if (!days.length) return 'none right now';
    const [from, to] = [days[0], days.at(-1)].map((d) => shortDate(d.date).replace(/, \d+$/, ''));
    return from === to ? from : `${from} - ${to}`;
  };
  const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
  const facts = [
    [count(total), 'contributions', 'in the last year'],
    [days(current.length), 'current streak', range(current)],
    [days(longest.length), 'longest streak', range(longest)],
  ];
  const x = 990;
  const panel = facts
    .map(([value, label, detail], i) => {
      const y = 70 + i * 90;
      return `<g class="slide" ${delay(0.5 + i * 0.5)}><text class="b" x="${x}" y="${y}" font-size="28" fill="${i === 2 ? theme.accent : theme.text}">${value}</text><text x="${x}" y="${y + 23}" font-size="17" fill="${theme.muted}">${label}</text><text x="${x}" y="${y + 43}" font-size="17" fill="${theme.muted}">${esc(detail)}</text></g>`;
    })
    .join('');
  const legendX = left + 53 * pitch - 5 * 20 - 50;
  const legend = `<text x="${num(legendX - 10)}" y="272" font-size="16" text-anchor="end" fill="${theme.muted}">Less</text>${theme.levels
    .map((fill, i) => `<rect x="${num(legendX + i * 20)}" y="259" width="${size}" height="${size}" rx="3" fill="${fill}"/>`)
    .join('')}<text x="${num(legendX + 104)}" y="272" font-size="16" fill="${theme.muted}">More</text>`;
  return {
    width: FULL,
    height: 322,
    loop: 13,
    sample: data.sample,
    title: `Streak: ${count(total)} contributions in the last year, current streak ${days(current.length)}, longest streak ${days(longest.length)} (${range(longest)})`,
    body: `${heading(theme, 'streak', 'the last year, longest run lit up')}${months}${year}${lit}${legend}${panel}`,
  };
}

export function projectsHeading({ config, theme }) {
  const n = config.projects.length;
  const trail = Array.from({ length: 12 }, (_, i) =>
    `<rect class="pop" ${delay(0.1 + i * 0.09)} x="${FULL - 36 - (12 - i) * 20}" y="32" width="16" height="16" rx="4" fill="${theme.levels[1 + Math.floor(i / 3)]}"/>`,
  ).join('');
  return { width: FULL, height: 80, title: `Projects: ${n} selected repositories`, body: heading(theme, 'projects', 'git remote -v') + trail };
}

export const project = (index) => ({ config, theme }) => {
  const p = config.projects[index];
  const lines = wrap(p.description, 19, HALF - 72, 2);
  const start = 0.1 + index * 0.15;
  let x = 36;
  const chips = p.tags
    .map((tag, i) => {
      const w = textWidth(tag, 16) + 24;
      const chip = `<g class="pop" ${delay(start + 1 + i * 0.18)}><rect x="${num(x)}" y="144" width="${num(w)}" height="32" rx="7" fill="${theme.levels[0]}"/><text x="${num(x + 12)}" y="165" font-size="16" fill="${theme.text}">${esc(tag)}</text></g>`;
      x += w + 10;
      return chip;
    })
    .join('');
  return {
    width: HALF,
    height: 232,
    title: `${p.name}: ${p.description} ${p.language}. ${p.tags.join(', ')}`,
    body: `<g class="slide" ${delay(start)}><rect x="36" y="33" width="16" height="16" rx="4" fill="${theme.accent}"/><text class="b" x="64" y="49" font-size="22" fill="${theme.text}">${esc(fit(p.name, 22, HALF - 100))}</text></g>
<g class="slide" ${delay(start + 0.4)}>${lines.map((line, i) => `<text x="36" y="${86 + i * 27}" font-size="19" fill="${theme.muted}">${esc(line)}</text>`).join('')}</g>${chips}
<g class="fade" ${delay(start + 1.6)}><circle cx="44" cy="201" r="7" fill="${p.color}"/><text x="60" y="207" font-size="17" fill="${theme.muted}">${esc(p.language)}</text></g>`,
  };
};

export const link = (index) => ({ config, theme }) => {
  const l = config.links[index];
  const size = 24;
  const w = 34 + 16 + textWidth(l.label, size);
  const x = (300 - w) / 2;
  const start = 0.1 + index * 0.2;
  return {
    width: 300,
    height: 84,
    title: l.label,
    body: `<g class="pop" ${delay(start)}>${icon(l.icon, num(x), 25, 34, theme, theme.card)}</g><g class="slide" ${delay(start + 0.25)}><text class="b" x="${num(x + 50)}" y="50" font-size="${size}" fill="${theme.text}">${esc(l.label)}</text></g>`,
  };
};

export function footer({ theme }) {
  const n = 52;
  const pitch = (FULL - 72) / n;
  const size = pitch - 4;
  const at = (i) => [36 + i * pitch, 72];
  const bar = Array.from({ length: n }, (_, i) =>
    `<path class="fade" ${delay(0.6 + i * 0.04)} fill="${theme.levels[1 + Math.floor((i / n) * 4)]}" d="${squares([at(i)], size)}"/>`,
  ).join('');
  return {
    width: FULL,
    height: 154,
    title: 'git push origin main: Everything up-to-date',
    body: `<g class="slide" ${delay(0.1)}><text x="36" y="48" font-size="22" fill="${theme.accent}">$</text><text class="b" x="62" y="48" font-size="22" fill="${theme.text}">git push origin main</text></g><path fill="${theme.levels[0]}" d="${squares(Array.from({ length: n }, (_, i) => at(i)), size)}"/>${bar}<g class="slide" ${delay(2.8)}><text x="36" y="126" font-size="20" fill="${theme.muted}">Everything up-to-date</text></g>`,
  };
}
