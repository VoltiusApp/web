// End-to-end tests of social/post.mjs with Buffer. Each test copies the scripts into a temp dir with its own queue and media,
// then runs them in a child process whose global fetch is replaced by post.buffer.mock.mjs: no real network call is possible.
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, test } from 'node:test';

const SRC = import.meta.dirname;
const MOCK = pathToFileURL(join(SRC, 'post.buffer.mock.mjs')).href;
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));


const ENTRY = { id: 55, date: '2026-12-21', text: 'A schema you can read at a glance.', media: 'video', visual: 'ER diagram', youtubeTitle: 'ER diagrams in Voltius' };
const MAIN = Buffer.from('main video v1');
const VERT = Buffer.from('vertical video v1');

function setup({ queue = [ENTRY], media = { '55.mp4': MAIN, '55.vertical.mp4': VERT }, scenario = {}, issues = [] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'social-test-'));
  dirs.push(root);
  const social = join(root, 'social');
  mkdirSync(join(social, 'media'), { recursive: true });
  for (const f of ['post.mjs', 'buffer.mjs']) copyFileSync(join(SRC, f), join(social, f));
  writeFileSync(join(social, 'queue.json'), JSON.stringify(queue));
  for (const [name, bytes] of Object.entries(media)) writeFileSync(join(social, 'media', name), bytes);
  mkdirSync(join(root, 'mock'));
  writeFileSync(join(root, 'mock', 'scenario.json'), JSON.stringify({ ...scenario, issues }));
  return { root, social, mock: join(root, 'mock') };
}

function run(ctx, mode, env = {}) {
  const r = spawnSync(process.execPath, ['--import', MOCK, join(ctx.social, 'post.mjs'), mode], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      MOCK_DIR: ctx.mock,
      SOCIAL_TODAY: '2026-12-21',
      GITHUB_REPOSITORY: 'o/r',
      GITHUB_TOKEN: 'gh-test',
      X_API_KEY: 'k',
      X_API_SECRET: 's',
      X_ACCESS_TOKEN: 't',
      X_ACCESS_SECRET: 'u',
      ...env,
    },
  });
  const calls = existsSync(join(ctx.mock, 'calls.jsonl')) ? readFileSync(join(ctx.mock, 'calls.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const issues = existsSync(join(ctx.mock, 'issues.json')) ? JSON.parse(readFileSync(join(ctx.mock, 'issues.json'), 'utf8')) : [];
  return { status: r.status, out: r.stdout + r.stderr, calls, issues };
}

const KEY = { BUFFER_API_KEY: 'buffer-test-key' };
const tweets = (r) => r.calls.filter((c) => c.host === 'api.x.com' && c.path === '/2/tweets');
const bufferCalls = (r) => r.calls.filter((c) => c.host.endsWith('buffer.com'));
const posts = (r) => bufferCalls(r).filter((c) => c.body?.includes('createPost'));
const logState = (r) => JSON.parse(r.issues.find((i) => i.labels.some((l) => l.name === 'social-log')).body.match(/<!-- state:(.*?) -->/s)[1]);
const linkedinIssues = (r) => r.issues.filter((i) => i.labels.some((l) => l.name === 'social-linkedin'));

test('a successful run posts to X, then LinkedIn and YouTube through Buffer, and records both ids', () => {
  const ctx = setup();
  const r = run(ctx, 'post', KEY);
  assert.equal(r.status, 0, r.out);
  assert.equal(tweets(r).length, 1);
  assert.equal(posts(r).length, 2);
  const { dueAt, ...buffer } = logState(r).posted['55'].buffer;
  assert.deepEqual(buffer, { errors: [], linkedin: 'li-1', youtube: 'yt-1' });
  assert.ok(posts(r).every((c) => JSON.parse(c.body).query.includes(`dueAt: "${dueAt}"`)), 'the dueAt sent to Buffer is recorded');
  assert.equal(linkedinIssues(r).length, 0, 'no manual LinkedIn issue when Buffer posted it');
  assert.ok(posts(r).every((c) => !c.body.includes('saveToDraft')), 'publishes for real by default');
  assert.ok(!r.out.includes('buffer-test-key'));
});

test('every X and Buffer call carries a timeout signal', () => {
  const r = run(setup(), 'post', KEY);
  assert.equal(r.status, 0, r.out);
  const outside = r.calls.filter((c) => c.host === 'api.x.com' || c.host.endsWith('buffer.com'));
  assert.ok(outside.length > 0);
  assert.deepEqual(outside.filter((c) => !c.signal), []);
});

test('a Buffer failure does not stop the X post, is recorded, and opens no issue', () => {
  const ctx = setup({ scenario: { bufferFail: 'down' } });
  const r = run(ctx, 'post', KEY);
  assert.equal(r.status, 0, r.out);
  assert.equal(tweets(r).length, 1, 'X post went out once');
  const buffer = logState(r).posted['55'].buffer;
  assert.ok(buffer.errors.length > 0);
  assert.equal(buffer.linkedin, undefined);
  assert.equal(linkedinIssues(r).length, 0);
  assert.ok(!JSON.stringify(r.issues).includes('buffer-test-key'));
});

test('a YouTube refusal keeps the Buffer LinkedIn post and opens no manual issue', () => {
  const ctx = setup({ scenario: { bufferFail: 'youtube' } });
  const r = run(ctx, 'post', KEY);
  const buffer = logState(r).posted['55'].buffer;
  assert.equal(buffer.linkedin, 'li-1');
  assert.equal(buffer.youtube, undefined);
  assert.match(buffer.errors.join(' '), /youtube/);
  assert.equal(linkedinIssues(r).length, 0);
  assert.equal(tweets(r).length, 1);
});

test('a rerun does not publish to Buffer twice', () => {
  const ctx = setup();
  const first = run(ctx, 'post', KEY);
  assert.equal(tweets(first).length, 1);
  const before = first.calls.length;
  const second = run(ctx, 'post', KEY);
  assert.equal(second.status, 0, second.out);
  const added = second.calls.slice(before);
  assert.equal(added.filter((c) => c.host === 'api.x.com').length, 0, 'no second X call');
  assert.equal(added.filter((c) => c.host.endsWith('buffer.com')).length, 0, 'no second Buffer call');
  assert.equal(linkedinIssues(second).length, 0);
});

test('the X post is recorded before Buffer is called, so a crash during Buffer cannot cause a second post', () => {
  const ctx = setup({ scenario: { bufferFail: 'crash' } });
  const first = run(ctx, 'post', KEY);
  assert.equal(first.status, 3, 'runner died inside the Buffer call');
  assert.equal(tweets(first).length, 1);
  const firstBuffer = first.calls.findIndex((c) => c.host.endsWith('buffer.com'));
  const saved = first.calls.findIndex((c) => c.host === 'api.github.com' && c.body?.includes('tweet-1'));
  assert.ok(saved >= 0 && saved < firstBuffer, 'state saved before the first Buffer call');
  const before = first.calls.length;
  const second = run(ctx, 'post', KEY);
  assert.equal(second.status, 0, second.out);
  const added = second.calls.slice(before);
  assert.equal(added.filter((c) => c.host === 'api.x.com').length, 0, 'no second tweet');
  assert.equal(added.filter((c) => c.host.endsWith('buffer.com')).length, 0, 'no Buffer retry');
  assert.equal(linkedinIssues(second).length, 0);
});

test('open approval issues close by themselves: the posted tweet gets its link, an unposted one is told no approval is needed', () => {
  const later = { ...ENTRY, id: 56, date: '2026-12-30' };
  const issue = (number, body, label = 'social-approval') => ({ number, state: 'open', labels: [{ name: label }], html_url: `https://example.test/issues/${number}`, body });
  const ctx = setup({ queue: [ENTRY, later], issues: [issue(90, '<!-- social:55 sha:abc -->'), issue(91, '<!-- social:56 sha:def -->'), issue(92, '<!-- youtube:56 sha:ghi -->', 'youtube-approval')] });
  const r = run(ctx, 'post', KEY);
  assert.equal(r.status, 0, r.out);
  assert.equal(tweets(r).length, 1);
  assert.deepEqual([90, 91, 92].map((n) => r.issues.find((i) => i.number === n).state), ['closed', 'closed', 'closed']);
  const comment = (n) => r.calls.find((c) => c.method === 'POST' && c.path.endsWith(`/issues/${n}/comments`))?.body ?? '';
  assert.match(comment(90), /x\.com\/i\/status\/tweet-1/);
  assert.match(comment(91), /No approval needed/);
  assert.match(comment(92), /No approval needed/);
});

test('draft mode (BUFFER_DRAFT) saves drafts and keeps the Short private', () => {
  const ctx = setup();
  const r = run(ctx, 'post', { ...KEY, BUFFER_DRAFT: '1' });
  assert.equal(posts(r).length, 2);
  assert.ok(posts(r).every((c) => c.body.includes('saveToDraft: true')));
  assert.match(posts(r).find((c) => c.body.includes('ch-yt')).body, /privacy: private/);
  assert.equal(logState(r).posted['55'].buffer.draft, true);
  assert.match(r.issues.find((i) => i.labels.some((l) => l.name === 'social-log')).body, /\(draft\)/);
});

const logWith = (youtube) => ({ number: 50, state: 'open', labels: [{ name: 'social-log' }], body: `<!-- state:${JSON.stringify({ posted: {}, skipped: {}, needs: [], youtube })} -->` });

test('a catch-up Short sent today keeps the normal path off YouTube but still posts LinkedIn through Buffer', () => {
  const ctx = setup({ issues: [logWith({ 3: { post: 'yt-3', slot: 's', at: '2026-12-21T09:00:00.000Z' } })] });
  const r = run(ctx, 'post', KEY);
  assert.equal(r.status, 0, r.out);
  assert.equal(tweets(r).length, 1);
  assert.equal(posts(r).length, 1);
  assert.match(posts(r)[0].body, /ch-li/);
  const buffer = logState(r).posted['55'].buffer;
  assert.equal(buffer.linkedin, 'li-1');
  assert.equal(buffer.youtube, undefined);
  assert.match(buffer.youtubeSkipped, /already/);
  assert.deepEqual(buffer.errors, []);
  assert.match(r.out, /Short already went out today/);
});

test('a catch-up draft, or a Short from another day, does not keep the normal path off YouTube', () => {
  for (const youtube of [{ 3: { post: 'yt-3', slot: 's', at: '2026-12-21T09:00:00.000Z', draft: true } }, { 3: { post: 'yt-3', slot: 's', at: '2026-12-20T09:00:00.000Z' } }]) {
    const r = run(setup({ issues: [logWith(youtube)] }), 'post', KEY);
    assert.equal(r.status, 0, r.out);
    assert.equal(posts(r).length, 2);
    assert.equal(logState(r).posted['55'].buffer.youtube, 'yt-1');
  }
});

test('without BUFFER_API_KEY nothing goes to Buffer and no LinkedIn issue is opened', () => {
  const r = run(setup(), 'post');
  assert.equal(tweets(r).length, 1);
  assert.equal(bufferCalls(r).length, 0);
  assert.equal(linkedinIssues(r).length, 0);
  assert.equal(logState(r).posted['55'].buffer, undefined);
});

test('a video without a vertical file goes to LinkedIn through Buffer and not to YouTube', () => {
  const r = run(setup({ media: { '55.mp4': MAIN } }), 'post', KEY);
  assert.equal(r.status, 0, r.out);
  assert.equal(tweets(r).length, 1);
  assert.equal(posts(r).length, 1);
  assert.match(posts(r)[0].body, /ch-li/);
  assert.match(posts(r)[0].body, /video: \{ id: \\"asset-1\\" \}/);
  assert.deepEqual(logState(r).posted['55'].buffer.errors, []);
});

test('an image goes to LinkedIn through Buffer as an image asset', () => {
  const r = run(setup({ queue: [{ id: 7, date: '2026-12-21', text: 'A picture.', media: 'image', visual: 'shot' }], media: { '7.png': Buffer.from('png') } }), 'post', KEY);
  assert.equal(r.status, 0, r.out);
  assert.equal(posts(r).length, 1);
  assert.match(posts(r)[0].body, /image: \{ id: \\"asset-1\\" \}/);
  assert.equal(logState(r).posted['7'].buffer.linkedin, 'li-1');
});

test('a text-only entry goes to LinkedIn through Buffer with no asset and no upload', () => {
  const r = run(setup({ queue: [{ id: 7, date: '2026-12-21', text: 'Plain text.' }], media: {} }), 'post', KEY);
  assert.equal(tweets(r).length, 1);
  assert.equal(posts(r).length, 1);
  assert.doesNotMatch(posts(r)[0].body, /assets/);
  assert.equal(bufferCalls(r).filter((c) => c.host === 'uploads.buffer.com').length, 0);
  assert.equal(linkedinIssues(r).length, 0);
});

test('a hand-scheduled LinkedIn issue keeps Buffer off LinkedIn and closes on its date', () => {
  const scheduled = (n, id, due) => ({ number: n, state: 'open', labels: [{ name: 'social-linkedin' }], html_url: `https://example.test/issues/${n}`, body: `<!-- linkedin:${id} -->\n<!-- linkedin-due:${due} -->` });
  const r = run(setup({ issues: [scheduled(80, 55, '2026-12-21'), scheduled(81, 99, '2026-12-22')] }), 'post', KEY);
  assert.equal(r.status, 0, r.out);
  assert.equal(posts(r).length, 1);
  assert.match(posts(r)[0].body, /ch-yt/);
  assert.equal(r.issues.find((i) => i.number === 80).state, 'closed');
  assert.equal(r.issues.find((i) => i.number === 81).state, 'open', 'not due yet');
});

test('linkedin:false keeps a vertical entry off LinkedIn, including Buffer', () => {
  const ctx = setup({ queue: [{ ...ENTRY, linkedin: false }] });
  const r = run(ctx, 'post', KEY);
  assert.equal(posts(r).length, 1);
  assert.ok(posts(r)[0].body.includes('ch-yt'));
  assert.equal(linkedinIssues(r).length, 0);
  assert.deepEqual(logState(r).posted['55'].buffer.errors, []);
});

test('dry-run calls neither X nor Buffer and writes nothing to GitHub', () => {
  const ctx = setup();
  const r = run(ctx, 'dry-run', KEY);
  assert.equal(r.status, 0, r.out);
  assert.equal(r.calls.filter((c) => c.host === 'api.x.com').length, 0);
  assert.equal(bufferCalls(r).length, 0);
  assert.equal(r.calls.filter((c) => c.host === 'api.github.com' && c.method !== 'GET').length, 0);
  assert.match(r.out, /next: #55/);
});

test('check rejects a youtubeTitle over 100 characters', () => {
  const ctx = setup({ queue: [{ ...ENTRY, youtubeTitle: 'x'.repeat(101) }] });
  const r = run(ctx, 'check');
  assert.notEqual(r.status, 0);
  assert.match(r.out, /#55: youtubeTitle 101 > 100 characters/);
});

test('check accepts a 100-character youtubeTitle and rejects a non-string one', () => {
  assert.equal(run(setup({ queue: [{ ...ENTRY, youtubeTitle: 'x'.repeat(100) }] }), 'check').status, 0);
  const bad = run(setup({ queue: [{ ...ENTRY, youtubeTitle: 5 }] }), 'check');
  assert.notEqual(bad.status, 0);
  assert.match(bad.out, /youtubeTitle must be text/);
});
