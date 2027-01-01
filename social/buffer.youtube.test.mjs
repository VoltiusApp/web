// publishEntry options used by the YouTube catch-up: platforms, dueAt and youtubeText.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publishEntry, refusedForNow } from './buffer.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const tmpFile = (name = 'a.mp4') => {
  const p = join(mkdtempSync(join(tmpdir(), 'bufy-')), name);
  writeFileSync(p, Buffer.alloc(10, 1));
  return p;
};
// Every upload succeeds, every createPost returns its channel's post id; calls are recorded.
const recorder = () => {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, body: typeof init.body === 'string' ? init.body : undefined });
    if (String(url).includes('uploads')) return json({ id: 'asset-1' }, 201);
    const query = JSON.parse(init.body).query;
    return json({ data: { createPost: { post: { id: query.includes('ch-yt') ? 'yt-1' : 'li-1' } } } });
  };
  f.calls = calls;
  return f;
};
const base = () => ({
  entry: { id: 1, text: 'The text.', youtubeTitle: 'The title' },
  mainFile: tmpFile('main.mp4'),
  verticalFile: tmpFile('v.mp4'),
  channels: { youtube: 'ch-yt', linkedin: 'ch-li' },
  orgId: 'org-1',
  key: 'k',
  now: new Date('2026-12-21T10:00:00.000Z'),
});
const posts = (f) => f.calls.filter((c) => c.body?.includes('createPost'));

test("only a refusal for Buffer's plan or daily limit is tried again another day", () => {
  const plan = 'youtube: Buffer error: Automatic publishing to YouTube is not available on the Free plan right now. Use notification scheduling (Notify Me) instead, or upgrade your plan.';
  const day = 'youtube: Buffer error: You have already scheduled the maximum number of posts YouTube allows in a day (1). Please consider scheduling this post for another day.';
  assert.equal(refusedForNow({ error: plan }), true);
  assert.equal(refusedForNow({ error: day }), true);
  assert.equal(refusedForNow({ error: plan, ambiguous: true }), false);
  assert.equal(refusedForNow({ error: plan, draft: true }), false);
  assert.equal(refusedForNow({ error: 'youtube: Buffer error: The video is too long' }), false);
  assert.equal(refusedForNow({ post: 'yt-1' }), false);
  assert.equal(refusedForNow({ started: true }), false);
  assert.equal(refusedForNow(undefined), false);
});

test('platforms: only YouTube means no LinkedIn upload, no LinkedIn post and no LinkedIn error line', async () => {
  const f = recorder();
  const out = await publishEntry({ ...base(), fetchImpl: f, platforms: ['youtube'] });
  assert.deepEqual(out, { errors: [], youtube: 'yt-1', dueAt: '2026-12-21T10:02:00.000Z' });
  assert.equal(posts(f).length, 1);
  assert.equal(f.calls.filter((c) => String(c.url).includes('uploads')).length, 1);
  assert.ok(!posts(f)[0].body.includes('ch-li'));
});

test('platforms: a platform left out stays silent even when its channel or file is missing', async () => {
  const f = recorder();
  const out = await publishEntry({ ...base(), mainFile: undefined, channels: { youtube: 'ch-yt' }, fetchImpl: f, platforms: ['youtube'] });
  assert.deepEqual(out.errors, []);
});

test('platforms: default is both, as before', async () => {
  const f = recorder();
  const out = await publishEntry({ ...base(), fetchImpl: f });
  assert.equal(out.linkedin, 'li-1');
  assert.equal(out.youtube, 'yt-1');
});

test('dueAt in the future is sent as is', async () => {
  const f = recorder();
  await publishEntry({ ...base(), fetchImpl: f, platforms: ['youtube'], dueAt: '2026-12-25T09:00:00.000Z' });
  assert.match(posts(f)[0].body, /2026-12-25T09:00:00\.000Z/);
});

test('dueAt in the past is clamped to now + 2 minutes, and the clamped value is returned', async () => {
  const f = recorder();
  const out = await publishEntry({ ...base(), fetchImpl: f, platforms: ['youtube'], dueAt: new Date('2026-12-20T09:00:00.000Z') });
  assert.match(posts(f)[0].body, /2026-12-21T10:02:00\.000Z/);
  assert.equal(out.dueAt, '2026-12-21T10:02:00.000Z');
});

test('no dueAt is returned when nothing was sent', async () => {
  const out = await publishEntry({ ...base(), fetchImpl: recorder(), platforms: ['youtube'], done: { youtube: 'yt-0' } });
  assert.equal(out.dueAt, undefined);
});

test('no dueAt keeps now + 2 minutes', async () => {
  const f = recorder();
  await publishEntry({ ...base(), fetchImpl: f, platforms: ['youtube'] });
  assert.match(posts(f)[0].body, /2026-12-21T10:02:00\.000Z/);
});

test('the YouTube description is youtubeText when present, text otherwise; LinkedIn keeps text', async () => {
  const f = recorder();
  await publishEntry({ ...base(), entry: { id: 1, text: 'Plain tweet.', youtubeText: 'Plain tweet.\n\nhttps://voltius.app', youtubeTitle: 't' }, fetchImpl: f });
  const yt = posts(f).find((c) => c.body.includes('ch-yt')).body;
  const li = posts(f).find((c) => c.body.includes('ch-li')).body;
  assert.match(yt, /voltius\.app/);
  assert.ok(!li.includes('voltius.app'));
  const g = recorder();
  await publishEntry({ ...base(), fetchImpl: g, platforms: ['youtube'] });
  assert.match(posts(g)[0].body, /The text\./);
});
