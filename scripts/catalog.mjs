const API = 'https://api.github.com';
export const owner = 'chriscollins500';
export const ownerId = 317676415;
export const origin = 'https://chriscollins500.github.io';
export const namespace = '/portfolio/';
const rootRepo = `${owner}.github.io`;
const siteRepoId = 1474763067;
const listingParams = 'type=owner&sort=created&direction=asc&per_page=100';
const listing = new URL(`/users/${owner}/repos?${listingParams}`, API);

export const categories = [
  ['create', 'Create & edit'],
  ['discover', 'Discover'],
  ['share', 'Share'],
  ['other', 'Other'],
];

export function text(value, limit = 260) {
  return typeof value === 'string'
    ? Array.from(value.normalize('NFC').replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim())
      .slice(0, limit).join('')
    : '';
}

function checkPageUrl(value, expectedPage) {
  const url = new URL(value);
  const allowedPaths = [listing.pathname, `/user/${ownerId}/repos`];
  const keys = [...url.searchParams.keys()];
  const expectedKeys = new URLSearchParams(listingParams);
  if (url.origin !== API || url.username || url.password || url.hash || !allowedPaths.includes(url.pathname)
    || keys.length !== expectedKeys.size + 1
    || [...expectedKeys].some(([key, item]) => url.searchParams.getAll(key).length !== 1 || url.searchParams.get(key) !== item)
    || url.searchParams.getAll('page').length !== 1 || url.searchParams.get('page') !== String(expectedPage)) {
    throw new Error('GitHub returned an unexpected inventory pagination link.');
  }
  return url;
}

async function github(url, fetcher, { allowMissing = false } = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2026-03-10',
    'Cache-Control': 'no-cache',
  };
  const token = process.env.PORTFOLIO_GITHUB_TOKEN;
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetcher(url, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  if (allowMissing && response.status === 404) return null;
  if (!response.ok) {
    const limit = response.headers.get('x-ratelimit-remaining') === '0' ? ', rate limit exhausted' : '';
    throw new Error(`GitHub inventory request failed (HTTP ${response.status}${limit}).`);
  }
  const body = await response.text();
  if (body.length > 3_000_000) throw new Error('GitHub response exceeded the inventory limit.');
  return { json: JSON.parse(body), link: response.headers.get('link') ?? '' };
}

function validateRepo(repo) {
  if (!Number.isSafeInteger(repo?.id) || repo.id < 1 || !/^[a-z0-9_.-]{1,100}$/i.test(repo?.name ?? '')
    || ['.', '..'].includes(repo.name) || !Number.isSafeInteger(repo?.owner?.id)
    || typeof repo.fork !== 'boolean' || typeof repo.private !== 'boolean' || typeof repo.archived !== 'boolean'
    || typeof repo.visibility !== 'string' || typeof repo.has_pages !== 'boolean') {
    throw new Error('GitHub returned a malformed repository record.');
  }
  return repo;
}

export async function discover(fetcher = fetch) {
  const repos = new Map();
  let url = listing;
  for (let page = 1; page <= 20; page += 1) {
    const result = await github(url, fetcher);
    if (!Array.isArray(result.json) || result.json.length > 100) throw new Error('Invalid inventory page.');
    for (const value of result.json) {
      const repo = validateRepo(value);
      if (repo.owner.id !== ownerId) throw new Error('GitHub returned a repository for an unexpected account.');
      if (repos.has(repo.id)) throw new Error('Inventory shifted during pagination. The next run will reconcile it.');
      repos.set(repo.id, repo);
    }
    const nextLinks = [...result.link.matchAll(/<([^>]+)>\s*;\s*rel="next"/g)];
    if (nextLinks.length > 1 || (!nextLinks.length && /rel\s*=\s*"?next\b/i.test(result.link))) {
      throw new Error('GitHub returned malformed pagination.');
    }
    if (!nextLinks.length) return [...repos.values()];
    url = checkPageUrl(nextLinks[0][1], page + 1);
  }
  throw new Error('GitHub inventory exceeded the supported pagination limit.');
}

export function includesRepo(repo) {
  return repo.owner.id === ownerId && repo.id !== siteRepoId && repo.name.toLowerCase() !== rootRepo
    && repo.visibility === 'public' && !repo.private && !repo.fork && !repo.disabled;
}

export async function confirmMissing(previous, repos, fetcher = fetch) {
  const observed = new Set(repos.map((repo) => String(repo.id)));
  const missing = previous.filter((id) => !observed.has(id));
  if (missing.length > 20) throw new Error('Too many repositories missing for one verified update.');
  for (const id of missing) {
    if (!/^\d{1,16}$/.test(id)) throw new Error('Invalid previous repository ID.');
    const result = await github(new URL(`/repositories/${id}`, API), fetcher, { allowMissing: true });
    if (result && String(result.json?.id) !== id) throw new Error('GitHub returned an unexpected repository ID.');
    if (result && includesRepo(validateRepo(result.json))) {
      throw new Error(`Repository ${id} is still public but absent from the scan. Publication skipped.`);
    }
  }
}

function ownedPath(value, repo) {
  if (typeof value !== 'string' || !value.startsWith(`/${repo.name}/`) || /[\\\s]/u.test(value)) {
    throw new Error(`Invalid portfolio link for ${repo.name}.`);
  }
  const target = new URL(value, origin);
  if (target.origin !== origin || !target.pathname.startsWith(`/${repo.name}/`)) {
    throw new Error(`Portfolio link escaped ${repo.name}.`);
  }
  return value;
}

export function makeCatalog(repos, editorial) {
  const projects = [];
  for (const value of repos) {
    const repo = validateRepo(value);
    if (repo.has_pages && repo.name.toLowerCase() === namespace.slice(1, -1)) {
      throw new Error('A GitHub project site conflicts with the portfolio route namespace.');
    }
    if (!includesRepo(repo)) continue;
    const id = String(repo.id);
    const item = Object.hasOwn(editorial, id) ? editorial[id] : null;
    if (item && !categories.some(([key]) => key === item.category)) {
      throw new Error(`Invalid editorial category for ${repo.name}.`);
    }
    const editorialLinks = {};
    if (item && item.website === `/${repo.name}/`) {
      for (const field of ['website', 'docs', 'art']) editorialLinks[field] = ownedPath(item[field], repo);
    }
    const topicList = Array.isArray(repo.topics)
      ? [...new Set(repo.topics.slice(0, 30).map((topic) => text(topic, 45)).filter(Boolean))].sort()
      : [];
    projects.push({
      id,
      slug: repo.name,
      title: item?.title ?? repo.name,
      type: item?.type ?? 'GitHub repository',
      description: item?.description ?? (text(repo.description) || 'Project files and updates on GitHub.'),
      detail: item?.detail ?? '',
      repo: `https://github.com/${owner}/${repo.name}`,
      route: `${namespace}projects/${id}/`,
      category: item?.category ?? 'other',
      action: editorialLinks.website ? item.action : 'View on GitHub',
      ...editorialLinks,
      featured: item?.featured ?? null,
      archived: repo.archived,
      topics: topicList,
      intents: item?.intents ?? [],
      related: item?.related ?? null,
    });
  }
  projects.sort((a, b) => (a.featured ?? Infinity) - (b.featured ?? Infinity)
    || a.slug.toLowerCase().localeCompare(b.slug.toLowerCase(), 'en') || Number(a.id) - Number(b.id));
  return { schema: 1, projects };
}
