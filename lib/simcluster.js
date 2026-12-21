import { jsonRequest } from './network.js?v=cards-1';
import { core, friends } from './simcluster-data.js';
export { snapshotDate } from './simcluster-data.js';

const coreIds = Object.keys(core);
export const coreSize = coreIds.length;
const endpoint = 'https://public.api.bsky.app/xrpc/app.bsky.graph.getRelationships';

export function simclusterScore(mutuals, group = null) {
  const total = coreSize - (group === 'Simcluster' ? 1 : 0);
  return { mutuals, total, group, percent: Math.round(1000 * mutuals / total) / 10 };
}

export function snapshotScore(did) {
  if (Object.hasOwn(core, did)) return simclusterScore(core[did], 'Simcluster');
  if (Object.hasOwn(friends, did)) return simclusterScore(friends[did], 'Simfriends');
  return null;
}

// Unlisted posters can have mutuals too. Only accept a complete response for
// every batch. A missing relationship record is different from a known non-follow.
async function liveScore(did, request, signal) {
  let mutuals = 0;
  for (let offset = 0; offset < coreSize; offset += 30) {
    signal.throwIfAborted();
    const batch = coreIds.slice(offset, offset + 30);
    const params = new URLSearchParams({ actor: did });
    for (const other of batch) params.append('others', other);
    const data = await request(`${endpoint}?${params}`, { service: 'Bluesky', signal, timeoutMs: 6000 });
    if (data?.actor !== did || !Array.isArray(data.relationships)) return null;
    const expected = new Set(batch);
    for (const row of data.relationships) {
      if (row?.$type !== 'app.bsky.graph.defs#relationship' || !expected.delete(row.did)) return null;
      for (const value of [row.following, row.followedBy]) {
        if (value !== undefined && (typeof value !== 'string' || !value.startsWith('at://'))) return null;
      }
      if (row.following && row.followedBy) mutuals++;
    }
    if (expected.size) return null;
  }
  return simclusterScore(mutuals);
}

// Separate from opinion analysis. No provider settings, thread text or model calls.
export async function checkUnlisted(dids, { signal, onResult, request = jsonRequest }) {
  const controller = new AbortController();
  const budget = AbortSignal.any([signal, controller.signal, AbortSignal.timeout(25_000)]);
  const queue = [...new Set(dids)].filter(did => !snapshotScore(did));
  async function worker() {
    while (queue.length && !budget.aborted) {
      const did = queue.shift();
      let score = null;
      try {
        score = await liveScore(did, request, budget);
      } catch (error) {
        if (error.status === 429) controller.abort();
      }
      if (!budget.aborted) onResult(did, score);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return { rateLimited: controller.signal.aborted };
}
