import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, appendFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discover, makeCatalog, confirmMissing, namespace, origin } from './catalog.mjs';
import { renderHome, renderProject } from './render.mjs';

const repoPath = fileURLToPath(new URL('../', import.meta.url));
const assets = ['site.css', 'search.js', 'favicon.png', 'creative-work-640.webp', 'creative-work-1280.webp'];
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const pathFor = (route) => route.slice(1) + 'index.html';

async function readCurrent() {
  const nonce = encodeURIComponent([process.env.GITHUB_RUN_ID, process.env.GITHUB_RUN_ATTEMPT, Date.now()].join('-'));
  const read = (path) => fetch(`${origin}${namespace}${path}?check=${nonce}`, {
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
    headers: { 'Cache-Control': 'no-cache' },
  });
  const response = await read('deployment.json');
  if (response.status === 404) return { digest: '', projectIds: [] };
  if (!response.ok) throw new Error(`Live version check returned HTTP ${response.status}.`);
  const deployed = await response.json();
  const expected = deployed?.files?.[namespace.slice(1) + 'catalog.json'];
  if (deployed?.schema !== 1 || !/^[a-f0-9]{64}$/.test(deployed.digest) || !/^[a-f0-9]{64}$/.test(expected)) {
    throw new Error('Live version marker is invalid.');
  }
  const catalogResponse = await read('catalog.json');
  if (!catalogResponse.ok) throw new Error('Cannot verify the live catalog.');
  const catalog = Buffer.from(await catalogResponse.arrayBuffer());
  if (sha256(catalog) !== expected) throw new Error('Live catalog does not match its deployment. Retry after propagation.');
  const parsed = JSON.parse(catalog);
  if (parsed.schema !== 1 || !Array.isArray(parsed.projects)
    || parsed.projects.some((project) => !/^\d{1,16}$/.test(project?.id ?? ''))) {
    throw new Error('Live catalog contains an invalid project ID.');
  }
  return { digest: deployed.digest, projectIds: parsed.projects.map((project) => project.id) };
}

async function build() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && !/^--out=.+$/.test(args[0]))) {
    throw new Error('Usage: node scripts/build.mjs [--out=new-directory]');
  }
  const output = args.length ? resolve(args[0].slice(6)) : resolve(repoPath, 'dist');
  const curated = JSON.parse(await readFile(resolve(repoPath, 'content/projects.json'), 'utf8'));
  const [repos, current] = await Promise.all([discover(), readCurrent()]);
  await confirmMissing(current.projectIds, repos);
  const catalog = makeCatalog(repos, curated);
  const files = new Map([
    ['.nojekyll', ''],
    ['index.html', renderHome(catalog)],
    [namespace.slice(1) + 'catalog.json', json(catalog)],
  ]);
  for (const project of catalog.projects) files.set(pathFor(project.route), renderProject(project, catalog));
  for (const name of assets) {
    files.set(namespace.slice(1) + 'assets/' + name, await readFile(resolve(repoPath, 'site/assets', name)));
  }
  const hashes = Object.fromEntries([...files.keys()].sort().map((name) => [name, sha256(files.get(name))]));
  const digest = sha256(json(hashes));
  const changed = digest !== current.digest;
  const deployed = {
    schema: 1,
    digest,
    sourceRevision: process.env.GITHUB_SHA ?? null,
    runId: process.env.GITHUB_RUN_ID ?? null,
    runAttempt: process.env.GITHUB_RUN_ATTEMPT ?? null,
    trigger: process.env.GITHUB_EVENT_NAME ?? 'local',
    files: hashes,
  };
  files.set(namespace.slice(1) + 'deployment.json', json(deployed));

  await mkdir(output);
  for (const [name, bytes] of files) {
    const target = resolve(output, name);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: 'wx' });
  }
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `changed=${changed}\ndigest=${digest}\n`);
  }
  console.log(JSON.stringify({ changed, digest, projects: catalog.projects.map(({ id, slug }) => ({ id, slug })) }));
}

await build();
