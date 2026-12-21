import assert from 'node:assert/strict';
import test from 'node:test';
import { jsonRequest } from '../lib/network.js';
import { analyze } from '../lib/analysis.js';
import { checkUnlisted } from '../lib/simcluster.js';

function limited(code, service = 'OpenAI analysis') {
  return jsonRequest('https://provider.test', {
    service,
    fetchImpl: async () => new Response(JSON.stringify({
      error: { code, message: 'untrusted private details' }
    }), { status: 429, headers: { 'retry-after': '17' } })
  });
}

test('429 diagnostics only show known hints and distinguish temporary throttling, quota and spend caps', async () => {
  for (const [code, expected] of [
    ['rate_limit_exceeded', /request or token rate.*17 seconds/],
    ['slow_down', /17 seconds/],
    ['insufficient_quota', /API quota/],
    ['credit_balance_exhausted', /credit balance/],
    ['organization_spend_limit_exceeded', /organization reached its spending limit/],
    ['project_spend_limit_exceeded', /project reached its spending limit/],
    ['untrusted private details', /rate or quota/]
  ]) {
    await assert.rejects(limited(code), e => {
      assert.equal(e.status, 429);
      assert.match(e.message, /OpenAI analysis returned HTTP 429/);
      assert.match(e.message, expected);
      assert.doesNotMatch(e.message, /untrusted private details/);
      return true;
    });
  }
});

test('429 diagnostics survive empty, malformed and oversized provider responses', async () => {
  for (const data of [null, 'private details', 'x'.repeat(20000)]) {
    await assert.rejects(jsonRequest('https://provider.test', {
      fetchImpl: async () => new Response(data, {status:429})
    }), e => e.status === 429 && /rate or quota/.test(e.message) && !e.message.includes('private'));
  }
});

test('thread retrieval and optional follow throttling are attributed to Bluesky', async () => {
  await assert.rejects(limited('insufficient_quota', 'Bluesky'), /Bluesky limited public requests.*17 seconds/);
  const checks = await checkUnlisted(['did:plc:outside'], {
    signal: new AbortController().signal,
    request: () => limited('slow_down', 'Bluesky'),
    onResult: () => assert.fail('No score should be assigned after a rate limit')
  });
  assert.equal(checks.rateLimited, true);
});

test('a 429 after retrieval names the selected provider and does not silently repeat an assessment', async () => {
  const uri='at://did:plc:abc/app.bsky.feed.post/post1';
  const calls=[];
  const request=async (url,opts) => {
    calls.push(opts.service);
    if (url.includes('getPostThread')) return {thread:{post:{
      uri,author:{did:'did:plc:abc',handle:'example.test'},record:{text:'Test'},replyCount:0
    },replies:[]}};
    return limited('rate_limit_exceeded',opts.service);
  };
  await assert.rejects(analyze({
    url:'https://bsky.app/profile/did:plc:abc/post/post1', provider:'openai', model:'test', apiKey:'sk-proj-test'
  },{request}),/OpenAI analysis returned HTTP 429/);
  assert.deepEqual(calls,['Bluesky','OpenAI analysis']);
});
