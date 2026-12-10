// Preload for post.buffer.test.mjs: replaces global fetch so no real network call can happen.
// Reads MOCK_DIR/scenario.json, keeps the fake GitHub issues in MOCK_DIR/issues.json and logs every call to MOCK_DIR/calls.jsonl.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env.MOCK_DIR;
const scenario = JSON.parse(readFileSync(join(dir, 'scenario.json'), 'utf8'));
const issuesFile = join(dir, 'issues.json');
const issues = existsSync(issuesFile) ? JSON.parse(readFileSync(issuesFile, 'utf8')) : scenario.issues ?? [];
const save = () => writeFileSync(issuesFile, JSON.stringify(issues));
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const CHANNELS = [
  { id: 'ch-yt', name: 'Voltius', service: 'youtube', type: 'channel' },
  { id: 'ch-li', name: 'Voltius', service: 'linkedin', type: 'page' },
];

function buffer(url, init) {
  if (url.startsWith('https://uploads.buffer.com')) return scenario.bufferFail === 'upload' ? reply({}, 500) : reply({ id: 'asset-1' });
  if (scenario.bufferFail === 'crash') process.exit(3); // simulates the runner dying while Buffer is being called
  if (scenario.bufferFail === 'down')return reply({ error: 'down' }, 503);
  const { query } = JSON.parse(init.body);
  if (query.includes('organizations')) return reply({ data: { account: { organizations: [{ id: 'org-1' }] } } });
  if (query.includes('channels(')) return reply({ data: { channels: CHANNELS } });
  const youtube = query.includes('ch-yt');
  // createPost503: Buffer answers 503 to the YouTube createPost, so whether the post exists is unknown.
  if (youtube && scenario.bufferFail === 'createPost503' && query.includes('createPost')) return reply({ error: 'unavailable' }, 503);
  if (youtube && scenario.bufferFail === 'youtube') return reply({ data: { createPost: { message: 'YouTube refused the video' } } });
  return reply({ data: { createPost: { post: { id: youtube ? 'yt-1' : 'li-1' } } } });
}

let logReads = 0;
function github(method, path, init) {
  const [route, qs = ''] = path.split('?');
  const body = init.body ? JSON.parse(init.body) : {};
  if (method === 'GET' && route === '/labels') return reply([]);
  if (method === 'POST' && route === '/labels') return reply({});
  if (method === 'GET' && route === '/issues') {
    const label = new URLSearchParams(qs).get('labels');
    const page = Number(new URLSearchParams(qs).get('page') ?? 1);
    // scenario.staleYoutube: from the second read of the log on, another run has saved these YouTube entries.
    if (label === 'social-log' && scenario.staleYoutube && ++logReads >= 2) {
      const log = issues.find((i) => i.labels.some((l) => l.name === label));
      const state = JSON.parse(log.body.match(/<!-- state:(.*?) -->/s)[1]);
      log.body = `<!-- state:${JSON.stringify({ ...state, youtube: { ...state.youtube, ...scenario.staleYoutube } })} -->`;
    }
    return reply(page > 1 ? [] : issues.filter((i) => i.labels.some((l) => l.name === label)));
  }
  if (method === 'POST' && route === '/issues') {
    const issue = { number: issues.length + 1, state: 'open', html_url: `https://example.test/issues/${issues.length + 1}`, ...body, labels: (body.labels ?? []).map((name) => ({ name })) };
    issues.push(issue);
    save();
    return reply(issue);
  }
  const m = route.match(/^\/issues\/(\d+)$/);
  if (method === 'PATCH' && m) {
    Object.assign(issues.find((i) => i.number === Number(m[1])), body);
    save();
    return reply({});
  }
  const lbl = route.match(/^\/issues\/(\d+)\/labels\/(.+)$/);
  if (method === 'DELETE' && lbl) {
    const issue = issues.find((i) => i.number === Number(lbl[1]));
    issue.labels = issue.labels.filter((l) => l.name !== lbl[2]);
    save();
    return reply({});
  }
  if (method === 'POST' && /\/comments$/.test(route)) return reply({});
  return reply({ message: `unmocked GitHub ${method} ${route}` }, 404);
}

globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  const method = init.method ?? 'GET';
  const host = new URL(url).host;
  appendFileSync(join(dir, 'calls.jsonl'), `${JSON.stringify({ host, method, path: url.slice(url.indexOf(host) + host.length), body: typeof init.body === 'string' ? init.body : undefined, signal: init.signal instanceof AbortSignal })}\n`);
  if (host === 'api.x.com') {
    if (url.endsWith('/2/media/upload/initialize')) return reply({ data: { id: 'media-1' } });
    if (url.endsWith('/2/tweets')) return reply({ data: { id: 'tweet-1' } });
    return reply({ data: {} });
  }
  if (host.endsWith('buffer.com')) return buffer(url, init);
  if (host === 'api.github.com') return github(method, url.replace(/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+/, ''), init);
  throw new Error(`unmocked host ${host}`);
};
