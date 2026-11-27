import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmMissing, discover, makeCatalog, ownerId } from '../scripts/catalog.mjs';
import { renderHome, renderProject } from '../scripts/render.mjs';

const row = (name, id, overrides = {}) => ({
  name, id, owner: { id: ownerId }, topics: [], description: '',
  fork: false, private: false, archived: false, visibility: 'public', has_pages: false, ...overrides,
});
const json = (entries, status = 200, link = '') => new Response(JSON.stringify(entries), {
  status, headers: { Link: link },
});
const next = '<https://api.github.com/user/317676415/repos?type=owner&sort=created&direction=asc&per_page=100&page=2>; rel="next"';

test('discovers a new repo on GitHub’s numeric next-page URL', async () => {
  const pages = [json([row('first', 1)], 200, next), json([row('fresh-project', 2)])];
  const seen = [];
  const result = await discover(async (url, options) => {
    seen.push(url.pathname);
    assert.equal(options.redirect, 'error');
    assert.ok(!options.headers.Authorization);
    return pages.shift();
  });
  assert.deepEqual(seen, ['/users/chriscollins500/repos', '/user/317676415/repos']);
  assert.deepEqual(result.map(({ id }) => id), [1, 2]);
});

test('partial, duplicate and unexpected-scope pages fail closed', async () => {
  for (const page2 of [json([], 429), json([row('repeated', 4)]), json([row('foreign', 5, { owner: { id: 99 } })])]) {
    const pages = [json([row('existing', 4)], 200, next), page2];
    await assert.rejects(discover(async () => pages.shift()), /HTTP 429|shifted|unexpected account/);
  }
  const over = next.replace('api.github.com', 'github.example');
  await assert.rejects(discover(async () => json([], 200, over)), /unexpected inventory pagination/);
});

test('source eligibility gates public listings', () => {
  const repos = [
    row('fresh-project', 11),
    row('old-tool', 12, { archived: true }),
    row('invisible', 13, { private: true, visibility: 'private' }),
    row('copied', 14, { fork: true }),
    row('disabled', 15, { disabled: true }),
    row('chriscollins500.github.io', 1474763067),
  ];
  assert.deepEqual(makeCatalog(repos, {}).projects.map(({ id, archived }) => [id, archived]), [
    ['11', false], ['12', true],
  ]);
  assert.throws(
    () => makeCatalog([row('portfolio', 17, { has_pages: true })], {}),
    /route namespace/,
  );
});

test('identity survives a rename and raw description remains inert', () => {
  const data = row('original', 31, { description: '<img onerror="alert(1)"> & notes' });
  const first = makeCatalog([data], {});
  const second = makeCatalog([{ ...data, name: 'renamed' }], {});
  assert.equal(first.projects[0].route, second.projects[0].route);
  const home = renderHome(second);
  const detail = renderProject(second.projects[0], second);
  for (const output of [home, detail]) {
    assert.ok(output.includes('&lt;img onerror=&quot;alert(1)&quot;&gt; &amp; notes'));
    assert.ok(!output.includes('<img onerror="alert(1)">'));
  }
});

test('a missing previous public repo is corroborated before removal', async () => {
  await assert.rejects(confirmMissing(['42'], [], async (url) => {
    assert.equal(url.href, 'https://api.github.com/repositories/42');
    return json(row('still-public', 42));
  }), /still public but absent/);
  await assert.rejects(confirmMissing(['42'], [], async () => json({}, 502)), /502/);
  await confirmMissing(['42'], [], async () => json({}, 404));
});
