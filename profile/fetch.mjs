// Reads public GitHub data for the configured user and saves profile/data/github.json.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const here = (p) => new URL(p, import.meta.url);
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set: skipping the fetch. Cards will use sample data unless profile/data/github.json exists.');
  process.exit(0);
}

const { username } = JSON.parse(await readFile(here('config.json'), 'utf8'));

// Retries only what can fix itself: network errors, rate limits and server errors.
async function request(url, options, attempts = 4) {
  for (let attempt = 1; ; attempt++) {
    const last = attempt === attempts;
    try {
      const res = await fetch(url, { ...options, signal: AbortSignal.timeout(20_000) });
      if (last || (res.status < 500 && res.status !== 429)) return res;
    } catch (error) {
      if (last) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
  }
}

async function graphql(query, variables) {
  const res = await request('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub API answered ${res.status} ${res.statusText}`);
  const body = await res.json();
  if (body.errors?.length) throw new Error(body.errors.map((e) => e.message).join('; '));
  return body.data;
}

const { user, prs, issues } = await graphql(
  `query ($login: String!, $prs: String!, $issues: String!) {
    user(login: $login) {
      createdAt
      followers { totalCount }
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
    }
    prs: search(query: $prs, type: ISSUE) { issueCount }
    issues: search(query: $issues, type: ISSUE) { issueCount }
  }`,
  {
    login: username,
    prs: `author:${username} type:pr is:public`,
    issues: `author:${username} type:issue is:public`,
  },
);
if (!user) throw new Error(`GitHub user "${username}" was not found`);

// Public repositories the user owns, without forks.
const repos = [];
for (let after = null; ; ) {
  const { user: page } = await graphql(
    `query ($login: String!, $after: String) {
      user(login: $login) {
        repositories(first: 100, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
          pageInfo { hasNextPage endCursor }
          nodes {
            name
            stargazerCount
            languages(first: 20, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
          }
        }
      }
    }`,
    { login: username, after },
  );
  repos.push(...page.repositories.nodes);
  if (!page.repositories.pageInfo.hasNextPage) break;
  after = page.repositories.pageInfo.endCursor;
}

// The API returns at most one year of contributions per request, so ask year by year.
const firstYear = new Date(user.createdAt).getUTCFullYear();
const years = Array.from({ length: new Date().getUTCFullYear() - firstYear + 1 }, (_, i) => firstYear + i);
const perYear = await Promise.all(
  years.map((year) =>
    graphql(
      `query ($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          contributionsCollection(from: $from, to: $to) {
            commitContributionsByRepository(maxRepositories: 100) {
              repository { isPrivate }
              contributions { totalCount }
            }
          }
        }
      }`,
      { login: username, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` },
    ),
  ),
);
const commits = perYear
  .flatMap((d) => d.user.contributionsCollection.commitContributionsByRepository)
  .filter((r) => !r.repository.isPrivate)
  .reduce((sum, r) => sum + r.contributions.totalCount, 0);

const languages = new Map();
for (const { size, node } of repos.flatMap((r) => r.languages.edges)) {
  const entry = languages.get(node.name) ?? { name: node.name, color: node.color, size: 0 };
  entry.size += size;
  languages.set(node.name, entry);
}

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const calendar = user.contributionsCollection.contributionCalendar;

const data = {
  followers: user.followers.totalCount,
  stats: {
    commits,
    prs: prs.issueCount,
    issues: issues.issueCount,
    stars: repos.reduce((sum, r) => sum + r.stargazerCount, 0),
    repos: repos.length,
  },
  languages: [...languages.values()].sort((a, b) => b.size - a.size),
  calendar: {
    total: calendar.totalContributions,
    weeks: calendar.weeks.map((w) =>
      w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: LEVELS[d.contributionLevel] })),
    ),
  },
};

await mkdir(here('data/'), { recursive: true });
await writeFile(here('data/github.json'), `${JSON.stringify(data, null, 2)}\n`);
console.log(`Saved profile/data/github.json for ${username}: ${calendar.totalContributions} contributions, ${repos.length} repos.`);
