// Loads the fetched numbers, or builds clearly labelled sample data when there are none.
import { readFile } from 'node:fs/promises';
import { random } from './svg.mjs';

export async function loadData() {
  try {
    return { ...JSON.parse(await readFile(new URL('data/github.json', import.meta.url), 'utf8')), sample: false };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return sampleData();
  }
}

export function sampleData() {
  const next = random('sample');
  const weeks = [];
  const day = new Date('2024-12-29T00:00:00Z');
  for (let w = 0; w < 53; w++) {
    weeks.push(
      Array.from({ length: 7 }, () => {
        const count = next() < 0.35 ? 0 : Math.ceil(next() * 9);
        const entry = { date: day.toISOString().slice(0, 10), count, level: Math.ceil(count / 2.5) };
        day.setUTCDate(day.getUTCDate() + 1);
        return entry;
      }),
    );
  }
  return {
    sample: true,
    stats: { commits: 420, prs: 36, issues: 12, stars: 24, repos: 18 },
    languages: [
      { name: 'TypeScript', color: '#3178c6', size: 48 },
      { name: 'JavaScript', color: '#f1e05a', size: 27 },
      { name: 'Python', color: '#3572A5', size: 15 },
      { name: 'CSS', color: '#663399', size: 10 },
    ],
    calendar: { total: weeks.flat().reduce((sum, d) => sum + d.count, 0), weeks },
  };
}

export function streaks(weeks) {
  const days = weeks.flat();
  let run = [];
  let longest = [];
  for (const d of days) {
    run = d.count ? [...run, d] : [];
    if (run.length > longest.length) longest = run;
  }
  // Today still has time to get a contribution, so an empty today does not break the streak.
  const end = days.at(-1)?.count === 0 ? days.length - 1 : days.length;
  let start = end;
  while (start > 0 && days[start - 1].count) start--;
  return { longest, current: days.slice(start, end) };
}

// Whole percentages that always add up to 100 (largest remainder method).
export function percentages(languages, max = 7) {
  const total = languages.reduce((sum, l) => sum + l.size, 0);
  if (!total) return [];
  const top = languages.slice(0, max);
  const rest = languages.slice(max).reduce((sum, l) => sum + l.size, 0);
  if (rest) top.push({ name: 'Other', color: null, size: rest });
  const rows = top.map((l) => ({ ...l, exact: (100 * l.size) / total, percent: Math.floor((100 * l.size) / total) }));
  let missing = 100 - rows.reduce((sum, l) => sum + l.percent, 0);
  for (const row of [...rows].sort((a, b) => b.exact - b.percent - (a.exact - a.percent))) {
    if (missing-- <= 0) break;
    row.percent++;
  }
  return rows.filter((l) => l.percent > 0);
}

// Tower heights on a log scale, so 3 and 3000 can share a chart.
export function towerBlocks(value, max, tallest = 10) {
  if (!value) return 0;
  return Math.max(1, Math.round((tallest * Math.log1p(value)) / Math.log1p(max)));
}
