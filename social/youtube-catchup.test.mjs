// End-to-end tests of the YouTube catch-up mode of social/post.mjs (catchup-dry-run | catchup | catchup --retry <id>).
// Same harness as post.buffer.test.mjs: scripts copied to a temp dir, run in a child process whose fetch is post.buffer.mock.mjs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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

const sha = (b) => createHash('sha256').update(b).digest('hex');
const TODAY = '2026-12-21';
const entry = (id, extra = {}) => ({ id, date: '2026-10-01', text: `Tweet ${id}.`, media: 'video', visual: `V${id}`, youtubeTitle: `Title ${id}`, ...extra });
const vertical = (id) => Buffer.from(`vertical ${id}`);
const postedAt = (iso = '2026-10-01T15:00:00.000Z') => ({ tweet: 't1', at: iso });
const logIssue = (state) => ({ number: 50, state: 'open', labels: [{ name: 'social-log' }], body: `<!-- state:${JSON.stringify(state)} -->` });
const approval = (id, { ok = true, bytes = vertical(id), number = 60 + id } = {}) => ({
  number, state: 'open', html_url: `https://example.test/issues/${number}`,
  labels: [{ name: 'youtube-approval' }, ...(ok ? [{ name: 'youtube-approved' }] : [])],
  body: `<!-- youtube:${id} sha:${sha(bytes)} -->`,
});

// ids: queue ids that are posted on X, have a vertical file and an approval. Everything is overridable.
function setup({ lot = [1, 2, 3], queue, posted, media, issues, youtube, scenario = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'yt-catchup-'));
  dirs.push(root);
  const social = join(root, 'social');
  mkdirSync(join(social, 'media'), { recursive: true });
  for (const f of ['post.mjs', 'buffer.mjs']) copyFileSync(join(SRC, f), join(social, f));
  const all = queue ?? lot.map((id) => entry(id));
  writeFileSync(join(social, 'queue.json'), JSON.stringify(all));
  writeFileSync(join(social, 'youtube-lot.json'), JSON.stringify(lot));
  const state = { posted: Object.fromEntries((posted ?? lot).map((id) => [String(id), postedAt()])), skipped: {}, needs: [], ...(youtube ? { youtube } : {}) };
  for (const id of media ?? lot) writeFileSync(join(social, 'media', `${id}.vertical.mp4`), vertical(id));
  mkdirSync(join(root, 'mock'));
  const all_issues = issues ?? [logIssue(state), ...lot.map((id) => approval(id))];
  writeFileSync(join(root, 'mock', 'scenario.json'), JSON.stringify({ ...scenario, issues: all_issues }));
  return { root, social, mock: join(root, 'mock'), state };
}

function run(ctx, args = ['catchup'], env = {}) {
  const r = spawnSync(process.execPath, ['--import', MOCK, join(ctx.social, 'post.mjs'), ...args], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, MOCK_DIR: ctx.mock, SOCIAL_TODAY: TODAY, GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 'gh-test', BUFFER_API_KEY: 'buffer-test-key', ...env },
  });
  const calls = existsSync(join(ctx.mock, 'calls.jsonl')) ? readFileSync(join(ctx.mock, 'calls.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const issuesFile = existsSync(join(ctx.mock, 'issues.json')) ? 'issues.json' : 'scenario.json';
  const read = JSON.parse(readFileSync(join(ctx.mock, issuesFile), 'utf8'));
  const issues = issuesFile === 'issues.json' ? read : read.issues;
  return { status: r.status, out: r.stdout + r.stderr, calls, issues };
}

const posts = (r) => r.calls.filter((c) => c.host.endsWith('buffer.com') && c.body?.includes('createPost'));
const bufferCalls = (r) => r.calls.filter((c) => c.host.endsWith('buffer.com'));
const logState = (r) => JSON.parse(r.issues.find((i) => i.labels.some((l) => l.name === 'social-log')).body.match(/<!-- state:(.*?) -->/s)[1]);

test('picks the first eligible entry in lot order, not date order, and sends only a YouTube post', () => {
  const ctx = setup({ lot: [3, 1, 2], queue: [entry(1, { date: '2026-10-01' }), entry(2, { date: '2026-10-02' }), entry(3, { date: '2026-11-30' })] });
  const r = run(ctx);
  assert.equal(r.status, 0, r.out);
  assert.equal(posts(r).length, 1);
  assert.match(posts(r)[0].body, /ch-yt/);
  assert.match(posts(r)[0].body, /Title 3/);
  assert.ok(!posts(r)[0].body.includes('ch-li'), 'no LinkedIn post');
  const y = logState(r).youtube['3'];
  assert.equal(y.post, 'yt-1');
  assert.ok(y.slot && y.at);
  assert.equal(r.out.includes('buffer-test-key'), false);
});

test('skips entries that are not posted, have no vertical file, no approval, a stale approval, or are outside the lot', () => {
  const lot = [1, 2, 3, 4, 5];
  const ctx = setup({
    lot,
    posted: [2, 3, 4, 5], // 1 not posted on X
    media: [1, 3, 4, 5], // 2 has no vertical file
    issues: [
      logIssue({ posted: Object.fromEntries([2, 3, 4, 5, 6].map((id) => [String(id), postedAt()])), skipped: {}, needs: [] }),
      approval(1), approval(2),
      // 3: no approval at all
      approval(4, { bytes: Buffer.from('another file') }), // stale sha
      approval(5, { ok: false }), // not granted
      approval(6), // 6 is outside the lot
    ],
    queue: [1, 2, 3, 4, 5, 6].map((id) => entry(id)),
  });
  const r = run(ctx);
  assert.equal(r.status, 0, r.out);
  assert.equal(posts(r).length, 0, r.out);
  assert.deepEqual(logState(r).youtube ?? {}, {});
});

test('skips entries already in state.youtube whatever their outcome, and says so', () => {
  const ctx = setup({ lot: [1, 2, 3, 4], youtube: { 1: { post: 'p', slot: 's', at: '2026-12-01T10:00:00.000Z' }, 2: { started: true, slot: 's', at: '2026-12-02T10:00:00.000Z' }, 3: { error: 'boom', slot: 's', at: '2026-12-03T10:00:00.000Z' } } });
  const r = run(ctx);
  assert.equal(posts(r).length, 1);
  assert.match(posts(r)[0].body, /Title 4/);
  assert.match(r.out, /needs a human: #2/);
  assert.match(r.out, /needs a human: #3/);
});

test('one Short per day: a second run the same day does nothing, the next day sends the next entry', () => {
  const ctx = setup();
  const first = run(ctx);
  assert.equal(posts(first).length, 1);
  const before = first.calls.length;
  const second = run(ctx);
  assert.equal(second.status, 0, second.out);
  assert.equal(second.calls.slice(before).filter((c) => c.host.endsWith('buffer.com')).length, 0);
  assert.match(second.out, /already sent today/);
  const third = run(ctx, ['catchup'], { SOCIAL_TODAY: '2026-12-22' });
  assert.equal(posts(third).length - posts(first).length, 1);
  assert.match(posts(third).at(-1).body, /Title 2/);
});

test('a Short the normal path sent today blocks the catch-up', () => {
  const ctx = setup({ issues: [logIssue({ posted: { 1: postedAt(), 2: postedAt(), 3: postedAt(), 9: { tweet: 't9', at: `${TODAY}T15:17:00.000Z`, buffer: { youtube: 'yt-9', errors: [] } } }, skipped: {}, needs: [] }), approval(1), approval(2), approval(3)] });
  const r = run(ctx);
  assert.equal(r.status, 0, r.out);
  assert.equal(posts(r).length, 0);
  assert.match(r.out, /already sent today/);
});

test('started is saved before the first Buffer call', () => {
  const ctx = setup();
  const r = run(ctx);
  const firstBuffer = r.calls.findIndex((c) => c.host.endsWith('buffer.com'));
  const startedSave = r.calls.findIndex((c) => c.method === 'PATCH' && c.path.includes('/issues/50') && c.body.includes('started'));
  assert.ok(startedSave >= 0, 'a log save carries the started marker');
  assert.ok(firstBuffer >= 0);
  assert.ok(startedSave < firstBuffer, `started save (${startedSave}) must precede the first Buffer call (${firstBuffer})`);
});

test('a runner killed inside Buffer leaves started; the next run sends nothing for it and asks for a human', () => {
  const ctx = setup({ lot: [1], scenario: { bufferFail: 'crash' } });
  const first = run(ctx);
  assert.equal(first.status, 3, 'runner died inside the Buffer call');
  assert.equal(logState(first).youtube['1'].started, true);
  const before = first.calls.length;
  const second = run(ctx, ['catchup'], { SOCIAL_TODAY: '2026-12-22' });
  assert.equal(second.status, 0, second.out);
  assert.equal(second.calls.slice(before).filter((c) => c.host.endsWith('buffer.com')).length, 0);
  assert.match(second.out, /needs a human: #1/);
});

test('a Buffer error is recorded as error and never retried; --retry clears an error but refuses started', () => {
  const ctx = setup({ lot: [1], scenario: { bufferFail: 'youtube' } });
  const first = run(ctx);
  assert.equal(first.status, 0, first.out);
  assert.match(logState(first).youtube['1'].error, /refused/);
  assert.equal(logState(first).youtube['1'].ambiguous, undefined, 'a MutationError is definitive');
  const second = run(ctx, ['catchup'], { SOCIAL_TODAY: '2026-12-22' });
  assert.equal(posts(second).length, posts(first).length, 'no retry');
  assert.match(second.out, /needs a human: #1/);
  const retry = run(ctx, ['catchup', '--retry', '1']);
  assert.equal(retry.status, 0, retry.out);
  assert.equal(logState(retry).youtube?.['1'], undefined);

  const stuck = setup({ lot: [1], youtube: { 1: { started: true, slot: 's', at: '2026-12-01T10:00:00.000Z' } } });
  const refused = run(stuck, ['catchup', '--retry', '1']);
  assert.notEqual(refused.status, 0);
  assert.match(refused.out, /started/);
  assert.equal(logState(refused).youtube['1'].started, true);
});

test('isolation: no X call, no LinkedIn issue, state.posted untouched, normal-path approval issues untouched', () => {
  const normal = { number: 99, state: 'open', labels: [{ name: 'social-approval' }], body: '<!-- social:1 sha:abc -->' };
  const ctx = setup();
  const issues = JSON.parse(readFileSync(join(ctx.mock, 'scenario.json'), 'utf8')).issues.concat(normal);
  writeFileSync(join(ctx.mock, 'scenario.json'), JSON.stringify({ issues }));
  const r = run(ctx);
  assert.equal(r.status, 0, r.out);
  assert.equal(r.calls.filter((c) => c.host === 'api.x.com').length, 0);
  assert.equal(r.issues.filter((i) => i.labels.some((l) => l.name === 'social-linkedin')).length, 0);
  assert.deepEqual(logState(r).posted, ctx.state.posted);
  assert.deepEqual(r.issues.find((i) => i.number === 99), normal);
});

test('stale state: an entry another run saved after our first read is skipped', () => {
  const ctx = setup({ lot: [1], scenario: { staleYoutube: { 1: { post: 'p', slot: 's', at: '2026-12-01T10:00:00.000Z' } } } });
  const r = run(ctx);
  assert.equal(r.status, 0, r.out);
  assert.equal(posts(r).length, 0);
});

test('catchup-dry-run prints the plan and writes nothing, calls no Buffer', () => {
  const ctx = setup();
  const r = run(ctx, ['catchup-dry-run']);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /next Short: #1/);
  assert.equal(bufferCalls(r).length, 0);
  assert.equal(r.calls.filter((c) => c.method !== 'GET').length, 0, 'no write of any kind');
});

test('opens a YouTube approval issue per vertical for every remaining lot entry that has none, with the file hash', () => {
  const ctx = setup({ lot: [1, 2, 3, 4, 5], issues: [logIssue({ posted: Object.fromEntries([1, 2, 3, 4, 5].map((id) => [String(id), postedAt()])), skipped: {}, needs: [] })], scenario: {} });
  const r = run(ctx);
  const opened = r.issues.filter((i) => i.labels.some((l) => l.name === 'youtube-approval'));
  assert.deepEqual(opened.map((i) => Number(i.body.match(/youtube:(\d+)/)[1])), [1, 2, 3, 4, 5]);
  assert.match(opened[0].body, new RegExp(`sha:${sha(vertical(1))}`));
  assert.equal(posts(r).length, 0, 'nothing is approved yet, so nothing is sent');
});

test('BUFFER_DRAFT saves a private draft; CATCHUP_DUE_AT sets the slot; youtubeText is the description', () => {
  const ctx = setup({ lot: [1], queue: [entry(1, { youtubeText: 'Tweet 1.\n\nhttps://voltius.app' })] });
  const r = run(ctx, ['catchup'], { BUFFER_DRAFT: '1', CATCHUP_DUE_AT: '2030-01-01T09:00:00.000Z' });
  const body = posts(r)[0].body;
  assert.match(body, /saveToDraft: true/);
  assert.match(body, /privacy: private/);
  assert.match(body, /2030-01-01T09:00:00\.000Z/);
  assert.match(body, /voltius\.app/);
  assert.equal(logState(r).youtube['1'].slot, '2030-01-01T09:00:00.000Z');
});

test('a 503 on createPost is ambiguous: --retry refuses it without --force and clears it with --force', () => {
  const ctx = setup({ lot: [1], scenario: { bufferFail: 'createPost503' } });
  const first = run(ctx);
  assert.equal(first.status, 0, first.out);
  const y = logState(first).youtube['1'];
  assert.equal(y.ambiguous, true);
  assert.match(y.error, /503/);
  assert.match(first.out, /check Buffer and YouTube/);
  const refused = run(ctx, ['catchup', '--retry', '1']);
  assert.notEqual(refused.status, 0);
  assert.match(refused.out, /check Buffer and YouTube/);
  assert.match(refused.out, /--force/);
  assert.equal(logState(refused).youtube['1'].ambiguous, true);
  const forced = run(ctx, ['catchup', '--retry', '1', '--force']);
  assert.equal(forced.status, 0, forced.out);
  assert.equal(logState(forced).youtube?.['1'], undefined);
});

test('a failed upload is definitive: no createPost was sent, so --retry clears it without --force', () => {
  const ctx = setup({ lot: [1], scenario: { bufferFail: 'upload' } });
  const first = run(ctx);
  assert.equal(posts(first).length, 0);
  assert.equal(logState(first).youtube['1'].ambiguous, undefined);
  const retry = run(ctx, ['catchup', '--retry', '1']);
  assert.equal(retry.status, 0, retry.out);
  assert.equal(logState(retry).youtube?.['1'], undefined);
});

test('BUFFER_DRAFT entries are marked draft, shown in the log, do not count toward the daily cap, and --retry clears them', () => {
  const ctx = setup({ lot: [1, 2] });
  const draft = run(ctx, ['catchup'], { BUFFER_DRAFT: '1' });
  assert.equal(draft.status, 0, draft.out);
  const y = logState(draft).youtube['1'];
  assert.equal(y.draft, true);
  assert.equal(y.post, 'yt-1');
  const log = draft.issues.find((i) => i.labels.some((l) => l.name === 'social-log')).body;
  assert.match(log, /\| draft saved/);
  const real = run(ctx);
  assert.equal(real.status, 0, real.out);
  assert.equal(posts(real).length, 2, 'the draft did not use up the day');
  assert.match(posts(real).at(-1).body, /Title 2/);
  assert.doesNotMatch(posts(real).at(-1).body, /saveToDraft/);
  assert.match(real.out, /draft: #1/);
  const retry = run(ctx, ['catchup', '--retry', '1'], { SOCIAL_TODAY: '2026-12-22' });
  assert.equal(retry.status, 0, retry.out);
  assert.equal(logState(retry).youtube['1'], undefined);
  assert.equal(logState(retry).youtube['2'].post, 'yt-1');
});

test('a draft Short from the normal path does not block the catch-up', () => {
  const ctx = setup({ issues: [logIssue({ posted: { 1: postedAt(), 2: postedAt(), 3: postedAt(), 9: { tweet: 't9', at: `${TODAY}T15:17:00.000Z`, buffer: { youtube: 'yt-9', draft: true, errors: [] } } }, skipped: {}, needs: [] }), approval(1), approval(2), approval(3)] });
  const r = run(ctx);
  assert.equal(r.status, 0, r.out);
  assert.equal(posts(r).length, 1);
});

test('skips lot ids the normal path already sent to YouTube or left started, for sending and for approvals', () => {
  const state = { posted: { 1: { ...postedAt(), buffer: { youtube: 'yt-0', errors: [] } }, 2: { ...postedAt(), buffer: { started: true, errors: [] } }, 3: postedAt() }, skipped: {}, needs: [] };
  const sent = run(setup({ issues: [logIssue(state), approval(1), approval(2), approval(3)] }));
  assert.equal(sent.status, 0, sent.out);
  assert.equal(posts(sent).length, 1);
  assert.match(posts(sent)[0].body, /Title 3/);
  assert.deepEqual(Object.keys(logState(sent).youtube), ['3']);
  const ahead = run(setup({ issues: [logIssue(state)] }));
  const opened = ahead.issues.filter((i) => i.labels.some((l) => l.name === 'youtube-approval'));
  assert.deepEqual(opened.map((i) => Number(i.body.match(/youtube:(\d+)/)[1])), [3]);
});

test('a YouTube approval closed without the label is dropped and does not hold back the next ones', () => {
  const dropped = { ...approval(1, { ok: false }), state: 'closed' };
  const ctx = setup({ lot: [1, 2, 3, 4, 5], issues: [logIssue({ posted: Object.fromEntries([1, 2, 3, 4, 5].map((id) => [String(id), postedAt()])), skipped: {}, needs: [] }), dropped] });
  const r = run(ctx);
  assert.equal(r.status, 0, r.out);
  const opened = r.issues.filter((i) => i.labels.some((l) => l.name === 'youtube-approval') && i.number !== dropped.number);
  assert.deepEqual(opened.map((i) => Number(i.body.match(/youtube:(\d+)/)[1])), [2, 3, 4, 5]);
  assert.deepEqual(r.issues.find((i) => i.number === dropped.number), dropped, 'the dropped issue is left closed');
});

test('the slot recorded is the dueAt sent to Buffer, after clamping a past CATCHUP_DUE_AT', () => {
  const ctx = setup({ lot: [1] });
  const before = Date.now();
  const r = run(ctx, ['catchup'], { CATCHUP_DUE_AT: '2020-01-01T09:00:00.000Z' });
  assert.equal(r.status, 0, r.out);
  const slot = logState(r).youtube['1'].slot;
  assert.notEqual(slot, '2020-01-01T09:00:00.000Z');
  assert.ok(Date.parse(slot) >= before + 2 * 60 * 1000 - 1000, slot);
  assert.ok(JSON.parse(posts(r)[0].body).query.includes(`dueAt: "${slot}"`), 'the recorded slot is the dueAt in the createPost');
});

test('check refuses a lot id that is not in the queue, not a video, or has no youtubeTitle', () => {
  for (const [queue, what] of [
    [[entry(1, { youtubeTitle: undefined })], /youtubeTitle/],
    [[entry(1, { media: 'image' })], /video/],
    [[], /not in the queue/],
  ]) {
    const ctx = setup({ lot: [1], queue });
    const r = run(ctx, ['check']);
    assert.notEqual(r.status, 0);
    assert.match(r.out, what);
  }
});

test('closes the approval of the Short it sends and of Shorts sent earlier, never of a draft, an error or an unsent one', () => {
  const youtube = {
    1: { post: 'p1', slot: '2026-12-01T10:00:00.000Z', at: '2026-12-01T10:00:00.000Z' },
    2: { post: 'p2', slot: 's', at: '2026-12-02T10:00:00.000Z', draft: true },
    3: { error: 'boom', slot: 's', at: '2026-12-03T10:00:00.000Z' },
  };
  const ctx = setup({ lot: [1, 2, 3, 4, 5], youtube, issues: [logIssue({ posted: Object.fromEntries([1, 2, 3, 4, 5].map((id) => [String(id), postedAt()])), skipped: {}, needs: [], youtube }), ...[1, 2, 3, 4, 5].map((id) => approval(id))] });
  const r = run(ctx);
  assert.equal(r.status, 0, r.out);
  const state = (id) => r.issues.find((i) => i.number === 60 + id).state;
  assert.deepEqual([1, 2, 3, 4, 5].map(state), ['closed', 'open', 'open', 'closed', 'open']);
  assert.ok(r.calls.some((c) => c.method === 'POST' && c.path.includes('/issues/61/comments') && c.body.includes('2026-12-01T10:00:00.000Z')));
});

test('catchup-dry-run closes nothing', () => {
  const youtube = { 1: { post: 'p1', slot: 's', at: '2026-12-01T10:00:00.000Z' } };
  const ctx = setup({ youtube, issues: [logIssue({ posted: { 1: postedAt(), 2: postedAt(), 3: postedAt() }, skipped: {}, needs: [], youtube }), approval(1), approval(2), approval(3)] });
  const r = run(ctx, ['catchup-dry-run']);
  assert.equal(r.status, 0, r.out);
  assert.ok(!r.calls.some((c) => c.method === 'PATCH' || c.method === 'POST' && c.path?.includes('/issues')), 'no GitHub writes');
});
