// Checks every generated card against what GitHub allows in a README image.
import { readFile, readdir } from 'node:fs/promises';
import sharp from 'sharp';
import { THEMES } from './svg.mjs';
import { percentages, sampleData, streaks, towerBlocks } from './data.mjs';

const here = (p) => new URL(p, import.meta.url);
const problems = [];
const expect = (ok, message) => ok || problems.push(message);

const files = (await readdir(here('cards/'))).filter((f) => f.endsWith('.svg'));
const readme = await readFile(here('../README.md'), 'utf8');
await Promise.all(
  files.map(async (file) => {
    const svg = await readFile(here(`cards/${file}`), 'utf8');
    try {
      await sharp(Buffer.from(svg)).png().toBuffer(); // a real XML parse and draw
    } catch (error) {
      problems.push(`${file}: not a valid SVG (${error.message})`);
    }
    expect(!/<script|<foreignObject|\son\w+=/i.test(svg), `${file}: contains scripting`);
    const outside = [...svg.matchAll(/(?:href="|url\()([^")]+)/g)].map((m) => m[1]).filter((u) => !/^(#|data:)/.test(u));
    expect(!outside.length, `${file}: loads outside files (${outside.join(', ')})`);
    expect(!svg.includes('<text') || svg.includes('data:font/woff2;base64,'), `${file}: font is not embedded`);
    expect(svg.includes('prefers-reduced-motion'), `${file}: ignores reduced motion`);
    expect(!/NaN|undefined|Infinity/.test(svg.replace(/base64,[^)]+/g, "")), `${file}: contains a broken value`);
    expect(readme.includes(`profile/cards/${file}`), `${file}: not used in README.md`);
    const colour = file.endsWith('-dark.svg') ? THEMES.dark.card : THEMES.light.card;
    expect(svg.includes(colour), `${file}: wrong theme`);
  }),
);
for (const [, file] of readme.matchAll(/profile\/cards\/([\w-]+\.svg)/g)) expect(files.includes(file), `README.md: ${file} is missing`);
for (const [tag] of readme.matchAll(/<img [^>]*>/g)) expect(/ alt="[^"]+"/.test(tag), `README.md: image without alt text`);

// Number helpers.
const day = (count, i) => ({ date: `2025-01-${String(i + 1).padStart(2, '0')}`, count });
const run = streaks([[1, 1, 1, 0, 2, 2, 0].map(day)]);
expect(run.longest.length === 3 && run.current.length === 2, 'streaks: an empty today must not break the current streak');
expect(streaks([[1, 0, 0].map(day)]).current.length === 0, 'streaks: two empty days end the streak');
const thirds = percentages([1, 1, 1].map((size, i) => ({ name: String(i), size })));
expect(thirds.reduce((sum, l) => sum + l.percent, 0) === 100, 'percentages: must add up to 100');
expect(towerBlocks(0, 500) === 0 && towerBlocks(1, 500) === 1 && towerBlocks(500, 500) === 10, 'towerBlocks: wrong scale');
expect(sampleData().sample === true, 'sampleData: must be labelled as sample');

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${files.length} cards and README.md are valid.`);
