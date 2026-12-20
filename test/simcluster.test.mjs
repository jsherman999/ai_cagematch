import test from 'node:test';
import assert from 'node:assert/strict';
import { core, friends } from '../lib/simcluster-data.js';
import { checkUnlisted, coreSize, snapshotDate, snapshotScore, simclusterScore } from '../lib/simcluster.js';
import { heightScale } from '../lib/height.js';

const coreIds = Object.keys(core), friendIds = Object.keys(friends);
const actor = 'did:plc:example';
const follow = 'at://did:plc:example/app.bsky.graph.follow/abc';
const check = async (request, dids = [actor], signal = new AbortController().signal) => {
  const results = new Map();
  await checkUnlisted(dids, { request, signal, onResult: (id, score) => results.set(id, score) });
  return results;
};
function response(url) {
  const params = new URL(url).searchParams;
  return {
    actor: params.get('actor'),
    relationships: params.getAll('others').map(did => ({ did, $type: 'app.bsky.graph.defs#relationship' }))
  };
}

test('snapshot matches stable DIDs only, excludes self and keeps labels separate from scores', () => {
  assert.match(snapshotDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(coreSize > 1 && friendIds.length > 0);
  for (const did of [...coreIds, ...friendIds]) {
    const { group, total, mutuals, percent } = snapshotScore(did);
    assert.equal(group, Object.hasOwn(core, did) ? 'Simcluster' : 'Simfriends');
    assert.equal(total, Object.hasOwn(core, did) ? coreSize - 1 : coreSize);
    assert.ok(Number.isInteger(mutuals) && mutuals >= 0 && mutuals <= total);
    assert.equal(percent, Math.round(mutuals / total * 1000) / 10);
  }
  assert.equal(snapshotScore('someone.bsky.social'), null);
  assert.equal(snapshotScore('toString'), null);
  assert.equal(snapshotScore(actor), null);
  assert.equal(simclusterScore(0).percent, 0);
  assert.equal(simclusterScore(coreSize - 1, 'Simcluster').percent, 100);
});

test('unlisted checks query each core DID once, count only mutuals and send no provider data', async () => {
  const calls = [];
  const scores = await check(async (url, options) => {
    calls.push({ url: new URL(url), options });
    const data = response(url);
    for (const row of data.relationships) {
      if (coreIds.slice(0, 5).includes(row.did)) row.following = follow;
      if (coreIds.slice(2, 9).includes(row.did)) row.followedBy = follow;
    }
    data.relationships.reverse();
    return data;
  }, [coreIds[0], actor, friendIds[0], actor]);
  assert.deepEqual([...scores], [[actor, simclusterScore(3)]]);
  assert.equal(calls.length, Math.ceil(coreSize / 30));
  assert.deepEqual(calls.flatMap(c => c.url.searchParams.getAll('others')), coreIds);
  for (const { url, options } of calls) {
    assert.equal(url.origin + url.pathname, 'https://public.api.bsky.app/xrpc/app.bsky.graph.getRelationships');
    assert.equal(url.searchParams.get('actor'), actor);
    assert.ok(url.searchParams.getAll('others').length <= 30);
    assert.equal(options.headers, undefined);
    assert.equal(options.body, undefined);
    assert.equal(options.service, 'Bluesky');
    assert.ok(options.signal instanceof AbortSignal);
  }
});

test('a complete zero is distinct from partial, failed, duplicate or mismatched results', async () => {
  assert.deepEqual((await check(response)).get(actor), simclusterScore(0));
  for (const corrupt of [
    data => data.relationships.pop(),
    data => { data.actor = 'did:plc:someoneelse'; },
    data => { data.relationships[1] = data.relationships[0]; },
    data => { data.relationships[0].$type = 'app.bsky.graph.defs#notFoundActor'; },
    data => { data.relationships[0].following = true; },
    () => { throw new Error('offline'); }
  ]) {
    let calls = 0;
    const scores = await check(url => {
      const data = response(url);
      if (++calls === 2) corrupt(data);
      return data;
    });
    assert.equal(scores.get(actor), null);
    assert.equal(calls, 2);
  }
});

test('live checks limit concurrency and stop after cancellation or rate limiting', async () => {
  const dids = Array.from({ length: 8 }, (_, i) => actor + i);
  for (const reason of ['cancel', 'rate-limit']) {
    const controller = new AbortController();
    let calls = 0;
    const results = await check(async url => {
      calls++;
      await new Promise(resolve => setImmediate(resolve));
      if (reason === 'cancel') controller.abort();
      else throw Object.assign(new Error('rate limit'), { status: 429 });
      return response(url);
    }, dids, controller.signal);
    assert.equal(calls, 3);
    assert.equal(results.size, 0);
  }
});

test('height toggles between count and a fixed percent scale without reranking or changing either opinion', () => {
  const people = [
    { count: 9, potential: 31, outlook: 92, simcluster: { percent: 25 } },
    { count: 2, potential: 89, outlook: 5, simcluster: { percent: 100 } },
    { count: 1, potential: 50, outlook: 50, simcluster: null }
  ];
  const before = structuredClone(people);
  const posts = heightScale(people, 'posts'), sim = heightScale(people, 'simcluster');
  assert.deepEqual(posts.ticks.map(t => t.value), [0, 5, 9]);
  assert.deepEqual(sim.ticks.map(t => t.value), [0, 25, 50, 75, 100]);
  assert.equal(posts.point(people[0]), 1.6);
  assert.equal(sim.point(people[0]), sim.ticks[1].height);
  assert.equal(sim.point(people[1]), 1.6);
  assert.equal(sim.point(people[2]), 0);
  assert.equal(heightScale([people[0]], 'simcluster').point(people[0]), 0.4);
  assert.deepEqual(heightScale([], 'posts').ticks.map(t => t.value), [0, 1]);
  assert.deepEqual(people, before);
});
