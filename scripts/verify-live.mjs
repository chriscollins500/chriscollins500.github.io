import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { namespace, origin } from './catalog.mjs';

const site = process.env.PORTFOLIO_TEST_ORIGIN ?? origin;
const run = Date.now();
const read = async (path) => {
  const response = await fetch(`${site}${path}${path.includes('?') ? '&' : '?'}verify=${run}`, {
    signal: AbortSignal.timeout(20_000),
    redirect: 'error',
  });
  assert.equal(response.status, 200, path);
  return Buffer.from(await response.arrayBuffer());
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const expectedSlug = process.argv[2];
const release = JSON.parse(await read(namespace + 'deployment.json'));
const catalog = JSON.parse(await read(namespace + 'catalog.json'));
assert.match(release.digest, /^[a-f0-9]{64}$/);
assert.equal(release.digest, sha256(JSON.stringify(release.files, null, 2) + '\n'));
const paths = Object.entries(release.files).filter(([path]) => path !== '.nojekyll');
for (const [path, hash] of paths) {
  const route = path.endsWith('/index.html') || path === 'index.html' ? path.slice(0, -'index.html'.length) : path;
  assert.equal(sha256(await read('/' + route)), hash, 'Served file hash for ' + path);
}

if (expectedSlug) {
  const entry = catalog.projects.find(({ slug }) => slug === expectedSlug);
  assert.ok(entry, 'Expected a public catalog entry for ' + expectedSlug);
  assert.ok((await read('/')).toString('utf8').includes(entry.route), 'Expected a static homepage card');
  assert.equal(release.trigger, 'schedule', 'Fixture must appear from a scheduled run');
}
console.log(JSON.stringify({
  digest: release.digest, run: release.runId, trigger: release.trigger,
  revision: release.sourceRevision, projects: catalog.projects.length, verifiedFiles: paths.length,
}));
