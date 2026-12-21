import { parseThreadURL } from './threads.js';

// v1 stores only public graph fields. Use the same allowlist when writing and
// reading, so neither the analysis form nor extra fields in a link are trusted.
const PREFIX = '#graph=1.';
const MAX_FRAGMENT = 6000;
const MAX_BYTES = 48 * 1024;

function check(ok) {
  if (!ok) throw Error('Invalid graph snapshot');
}
function text(value, max) {
  check(typeof value === 'string' && value.length > 0 && value.length <= max);
  return value;
}
function number(value, min, max, integer = false) {
  check(Number.isFinite(value) && value >= min && value <= max && (!integer || Number.isInteger(value)));
  return value;
}
function choice(value, options) {
  check(options.includes(value));
  return value;
}
function axis(a) {
  return { name: text(a.name, 30), low: text(a.low, 24), high: text(a.high, 24) };
}
function score(s) {
  if (s === null) return null;
  const total = number(s.total, 1, 1000000, true);
  const mutuals = number(s.mutuals, 0, total, true);
  const group = choice(s.group, [null, 'Simcluster', 'Simfriends']);
  // Freeze the denominator as well as the count, even if the directory changes.
  return { mutuals, total, group, percent: Math.round(1000 * mutuals / total) / 10 };
}
function postLink(e) {
  // Evidence URLs in threads.js use an encoded DID. Rebuild the link so a
  // shared graph cannot introduce arbitrary destinations or query strings.
  const match = text(e.url, 1024).match(/^https:\/\/bsky\.app\/profile\/([^/]+)\/post\/([a-zA-Z0-9._~-]+)$/);
  check(match && !['.', '..'].includes(match[2]));
  const did = decodeURIComponent(match[1]);
  check(/^did:[a-z]+:[A-Za-z0-9._:%-]+$/.test(did));
  return { url: `https://bsky.app/profile/${encodeURIComponent(did)}/post/${match[2]}` };
}
function person(p) {
  const centered = p.centeredAxes ?? [];
  check(Array.isArray(centered) && centered.length <= 2);
  check(Array.isArray(p.evidence) && p.evidence.length <= 3);
  return {
    name: text(p.name, 640), handle: text(p.handle, 253),
    count: number(p.count, 1, 500, true),
    potential: number(p.potential, 0, 100), outlook: number(p.outlook, 0, 100),
    confidence: choice(p.confidence, ['low', 'medium', 'high']),
    centeredAxes: centered.map(k => choice(k, ['potential', 'outlook'])),
    simcluster: score(p.simcluster), evidence: p.evidence.map(postLink)
  };
}
function normalize({ axes, people, source, captured, directory, view }) {
  check(Array.isArray(people) && people.length >= 1 && people.length <= 20);
  check(new Date(captured).toISOString() === captured);
  check(/^\d{4}-\d\d-\d\d$/.test(text(directory, 10)));
  return {
    captured, directory,
    source: source === null ? null : {
      url: parseThreadURL(text(source.url, 1024)).url,
      totalPosts: number(source.totalPosts, people.length, 500, true),
      totalAuthors: number(source.totalAuthors, people.length, source.totalPosts, true),
      incomplete: choice(source.incomplete, [true, false]),
      sampled: choice(source.sampled, [true, false])
    },
    axes: { name: text(axes.name, 60), potential: axis(axes.potential), outlook: axis(axes.outlook) },
    people: people.map(person),
    view: {
      heightMode: choice(view.heightMode, ['posts', 'simcluster']),
      selected: number(view.selected, 0, people.length - 1, true),
      yaw: number(view.yaw, -2 * Math.PI, 2 * Math.PI),
      tilt: number(view.tilt, .18, Math.PI / 2),
      zoom: number(view.zoom, .55, 2.5)
    }
  };
}

// Compact tuples keep the copied link short, especially with twenty posters.
function pack({ captured, directory, source, view, axes, people }) {
  const labels = a => [a.name, a.low, a.high];
  return [
    captured, directory,
    source && [source.url, source.totalPosts, source.totalAuthors, source.incomplete, source.sampled],
    [view.heightMode, view.selected, view.yaw, view.tilt, view.zoom],
    [axes.name, labels(axes.potential), labels(axes.outlook)],
    people.map(({ name, handle, count, potential, outlook, confidence, centeredAxes, simcluster: s, evidence }) =>
      [name, handle, count, potential, outlook, confidence, centeredAxes,
        s && [s.mutuals, s.total, s.group], evidence.map(e => e.url)])
  ];
}
function unpack([captured, directory, thread, camera, labels, rows]) {
  check(Array.isArray(rows) && rows.length <= 20);
  const [heightMode, selected, yaw, tilt, zoom] = camera;
  const unpackAxis = ([name, low, high]) => ({ name, low, high });
  const source = thread === null ? null : {
    url: thread[0], totalPosts: thread[1], totalAuthors: thread[2], incomplete: thread[3], sampled: thread[4]
  };
  return normalize({
    captured, directory, source, view: { heightMode, selected, yaw, tilt, zoom },
    axes: { name: labels[0], potential: unpackAxis(labels[1]), outlook: unpackAxis(labels[2]) },
    people: rows.map(([name, handle, count, potential, outlook, confidence, centeredAxes, s, posts]) => ({
      name, handle, count, potential, outlook, confidence, centeredAxes,
      simcluster: s === null ? null : { mutuals: s[0], total: s[1], group: s[2] },
      evidence: posts.map(url => ({ url }))
    }))
  });
}
async function compress(data) {
  const input = new Blob([JSON.stringify(pack(data))]);
  if (input.size > MAX_BYTES) return null;
  const stream = input.stream().pipeThrough(new CompressionStream('deflate'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return PREFIX + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function snapshotLink(graph, page, { preview = false } = {}) {
  const data = normalize(graph);
  let hash = await compress(data);
  // For unusually long names/IDs prefer keeping every plotted person and the
  // source thread to including separate links to their supporting posts.
  if (!hash || hash.length > MAX_FRAGMENT) {
    for (const p of data.people) p.evidence = [];
    hash = await compress(data);
  }
  if (!hash || hash.length > MAX_FRAGMENT) throw Error('Graph too large');
  // Preview crawlers never receive URL fragments. Only put the validated
  // public snapshot in the path, and only when that mode was selected.
  if (preview) return 'https://forum-freud-graphs.jsherman999.chatgpt.site/g/' + hash.slice('#graph='.length);
  const url = new URL(page);
  url.username = url.password = '';
  url.search = '?view';
  url.hash = hash;
  return url.href;
}

export async function readSnapshot(hash) {
  check(hash.length <= MAX_FRAGMENT && hash.startsWith(PREFIX));
  const encoded = hash.slice(PREFIX.length);
  check(/^[a-zA-Z0-9_-]+$/.test(encoded));
  const binary = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  // Bound expanded size before JSON parsing, even for an untrusted short link.
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let json = '', size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      check(size <= MAX_BYTES);
      json += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
  return unpack(JSON.parse(json + decoder.decode()));
}
