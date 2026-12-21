import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync, inflateSync } from 'node:zlib';
import { DEFAULT_AXES } from '../lib/axes.js';
import { readSnapshot, snapshotLink } from '../lib/snapshot.js';

const base = 'https://jsherman999.github.io/ai_cagematch/';
const prefix = '#graph=1.';
const graph = () => ({
  captured: '2026-12-20T12:00:00.000Z', directory: '2026-12-19',
  source: { url: 'https://bsky.app/profile/alice.test/post/abc', totalPosts: 67,
    totalAuthors: 25, incomplete: true, sampled: false },
  axes: structuredClone(DEFAULT_AXES),
  view: { selected: 1, heightMode: 'simcluster', tilt: Math.PI / 2, yaw: -.7, zoom: 1.25 },
  people: [
    { name: 'Júlia 🌙', handle: 'julia.test', count: 12, potential: 43.2, outlook: 50,
      confidence: 'low', centeredAxes: ['outlook'],
      simcluster: { mutuals: 30, total: 120, group: 'Simfriends', percent: 25 },
      evidence: [{ url: 'https://bsky.app/profile/did%3Aplc%3Aabc/post/3xx' }] },
    { name: '李', handle: 'li.test', count: 8, potential: 0, outlook: 100, confidence: 'high',
      centeredAxes: [], simcluster: null, evidence: [] }
  ]
});
const unpackRaw = hash => JSON.parse(inflateSync(Buffer.from(hash.slice(prefix.length), 'base64url')));
const packRaw = data => prefix + deflateSync(JSON.stringify(data)).toString('base64url');

test('a portable snapshot freezes custom axes, view, confidence, scores and supporting links', async () => {
  const g = graph();
  g.axes.name = 'Custom map';
  g.axes.outlook.low = 'Skeptical';
  const url = new URL(await snapshotLink(g, base));
  assert.equal(url.origin + url.pathname, base);
  assert.equal(url.search, '?view');
  assert.match(url.hash, /^#graph=1\.[A-Za-z0-9_-]+$/);
  const saved = await readSnapshot(url.hash);
  assert.deepEqual(saved.source, g.source);
  assert.deepEqual(saved.view, g.view);
  assert.deepEqual(saved.people, g.people);
  assert.equal(saved.directory, g.directory);
  assert.equal(saved.captured, g.captured);
  assert.equal(saved.axes.name, 'Custom map');
  assert.equal(saved.axes.outlook.low, 'Skeptical');
  assert.deepEqual(await readSnapshot(new URL(await snapshotLink(saved, url)).hash), saved);
});

test('the actual bytes shared exclude credentials, page parameters, private criteria, quotes and rationale', async () => {
  const g = graph(), secret = 'should-never-be-public';
  g.apiKey = g.source.apiKey = g.view.apiKey = g.people[1].apiKey = secret;
  g.axes.potential.criteria = g.axes.outlook.center = secret;
  g.people[0].rationale = g.people[0].evidence[0].quote = secret;
  g.people[0].simcluster.extra = g.source.model = secret;
  g.source.url += '?key=' + secret;
  const url = new URL(await snapshotLink(g, base + '?key=' + secret + '#' + secret));
  assert.ok(!url.href.includes(secret));
  assert.ok(!JSON.stringify(unpackRaw(url.hash)).includes(secret));
});

test('fictional graphs retain demo status, measured zeros and all 20 people', async () => {
  const g = graph();
  g.source = null;
  g.view.heightMode = 'posts';
  g.people = Array.from({ length: 20 }, (_, i) => ({
    ...g.people[1], name: 'Name ' + i, handle: 'demo' + i,
    simcluster: { mutuals: 0, total: 229, group: null, percent: 0 }
  }));
  const url = new URL(await snapshotLink(g, base));
  const saved = await readSnapshot(url.hash);
  assert.equal(saved.source, null);
  assert.equal(saved.view.heightMode, 'posts');
  assert.deepEqual(saved.people, g.people);
  assert.ok(url.href.length < 2000);
});

test('reject damaged, unknown, oversized and excessively expanding snapshots', async () => {
  const { hash } = new URL(await snapshotLink(graph(), base));
  for (const bad of ['', '#graph=2.abc', '#graph=1.%3C', hash.slice(0, -9),
    prefix + 'a'.repeat(6001), packRaw('a'.repeat(60000)), packRaw([])]) {
    await assert.rejects(readSnapshot(bad));
  }
});

test('untrusted inputs cannot supply arbitrary links, out-of-range coordinates or unsafe data shapes', async () => {
  const { hash } = new URL(await snapshotLink(graph(), base));
  for (const mutate of [
    d => { d[2][0] = 'https://bsky.app.attacker.test/profile/name/post/abc'; },
    d => { d[5][0][8] = ['javascript:alert(1)']; },
    d => { d[5][0][8] = ['https://bsky.app/profile/did%3Aplc%3Aabc/post/..']; },
    d => { d[3][1] = 7; },
    d => { d[3][4] = 1e30; },
    d => { d[4][1][0] = { name: 'invalid' }; },
    d => { d[5][0][3] = 101; },
    d => { d[5][0][7][0] = 500; },
    d => { d[5] = Array(21).fill(d[5][0]); }
  ]) {
    const raw = unpackRaw(hash);
    mutate(raw);
    await assert.rejects(readSnapshot(packRaw(raw)));
  }
});

test('an unfinished score cannot be silently saved as a zero', async () => {
  const g = graph();
  g.people[0].simcluster = undefined;
  await assert.rejects(snapshotLink(g, base));
});

test('very large references can be dropped without losing any people or changing the original', async () => {
  const g = graph();
  const url = 'https://bsky.app/profile/did%3Aweb%3A' + 'a'.repeat(900) + '/post/abc';
  g.people = Array.from({ length: 20 }, (_, i) => ({
    ...g.people[1], name: 'Name ' + i, evidence: [{ url }, { url }, { url }]
  }));
  const saved = await readSnapshot(new URL(await snapshotLink(g, base)).hash);
  assert.equal(saved.people.length, 20);
  assert.equal(saved.source.url, g.source.url);
  assert.ok(saved.people.every(p => p.evidence.length === 0));
  assert.equal(g.people[0].evidence.length, 3);
});

test('the public card and original GitHub Pages links carry identical, credential-free graph data', async () => {
  const g = graph();
  const direct = new URL(await snapshotLink(g, base));
  const card = new URL(await snapshotLink(g, base + '?key=do-not-include', { preview: true }));
  assert.equal(card.origin, 'https://forum-freud-graphs.jsherman999.chatgpt.site');
  assert.equal(card.search + card.hash, '');
  assert.equal(card.pathname, '/g/' + direct.hash.slice('#graph='.length));
  const fromPreview = await readSnapshot('#graph=' + card.pathname.slice(3));
  assert.deepEqual(fromPreview, await readSnapshot(direct.hash));
  g.view.heightMode = 'posts';
  assert.notEqual(await snapshotLink(g, base, { preview: true }), card.href);
});
