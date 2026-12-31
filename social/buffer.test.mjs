import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bufferRequest, getOrgId, listChannels, pickChannels, uploadAsset, youtubeMetadata, publishEntry } from './buffer.mjs';

const KEY = 'test-key-not-real';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

// Scripted fetch: each handler receives (url, init) and returns a Response; calls are recorded.
const fakeFetch = (...handlers) => {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, init });
    const h = handlers[Math.min(calls.length - 1, handlers.length - 1)];
    return h(url, init);
  };
  f.calls = calls;
  return f;
};

const tmpFile = (name = 'a.mp4', size = 10) => {
  const p = join(mkdtempSync(join(tmpdir(), 'buf-')), name);
  writeFileSync(p, Buffer.alloc(size, 1));
  return p;
};

const ok = (id) => () => json({ data: { createPost: { post: { id } } } });
const uploadOk = (id) => () => json({ id, type: 'video', status: 'ready' }, 201);

test('bufferRequest posts the query with a bearer header and returns data', async () => {
  const f = fakeFetch(() => json({ data: { x: 1 } }));
  assert.deepEqual(await bufferRequest('query { x }', KEY, f), { x: 1 });
  assert.equal(f.calls[0].url, 'https://api.buffer.com');
  assert.equal(f.calls[0].init.method, 'POST');
  assert.equal(f.calls[0].init.headers.authorization, `Bearer ${KEY}`);
  assert.equal(JSON.parse(f.calls[0].init.body).query, 'query { x }');
});

test('bufferRequest throws on HTTP errors without leaking the key', async () => {
  const f = fakeFetch(() => new Response('nope', { status: 401 }));
  await assert.rejects(() => bufferRequest('q', KEY, f), (e) => /401/.test(e.message) && !e.message.includes(KEY));
});

test('bufferRequest throws on GraphQL errors', async () => {
  const f = fakeFetch(() => json({ errors: [{ message: 'bad field' }] }));
  await assert.rejects(() => bufferRequest('q', KEY, f), /bad field/);
});

test('bufferRequest throws on a MutationError result', async () => {
  const f = fakeFetch(() => json({ data: { createPost: { message: 'rejected' } } }));
  await assert.rejects(() => bufferRequest('q', KEY, f), /rejected/);
});

test('bufferRequest throws when the key is missing', async () => {
  await assert.rejects(() => bufferRequest('q', '', fakeFetch()), /BUFFER_API_KEY/);
});

test('getOrgId returns the first organization', async () => {
  const f = fakeFetch(() => json({ data: { account: { organizations: [{ id: 'o1' }, { id: 'o2' }] } } }));
  assert.equal(await getOrgId(KEY, f), 'o1');
});

test('getOrgId throws when there is no organization', async () => {
  const f = fakeFetch(() => json({ data: { account: { organizations: [] } } }));
  await assert.rejects(() => getOrgId(KEY, f), /organization/);
});

test('listChannels returns the channels of the organization', async () => {
  const f = fakeFetch(() => json({ data: { channels: [{ id: 'c1', name: 'Voltius', service: 'youtube', type: 'channel' }] } }));
  const out = await listChannels('o1', KEY, f);
  assert.deepEqual(out, [{ id: 'c1', name: 'Voltius', service: 'youtube', type: 'channel' }]);
  assert.match(JSON.parse(f.calls[0].init.body).query, /organizationId: "o1"/);
});

test('pickChannels finds youtube and linkedin', () => {
  const picked = pickChannels([
    { id: 'x', service: 'twitter' },
    { id: 'y', service: 'youtube' },
    { id: 'l', service: 'linkedin' },
  ]);
  assert.deepEqual(picked, { youtube: 'y', linkedin: 'l' });
  assert.deepEqual(pickChannels([{ id: 'x', service: 'twitter' }]), {});
});

test('uploadAsset returns the asset id and sends the tus headers', async () => {
  const file = tmpFile('clip.mp4', 123);
  const f = fakeFetch(uploadOk('asset1'));
  assert.equal(await uploadAsset(file, 'org1', KEY, f), 'asset1');
  const { url, init } = f.calls[0];
  assert.equal(url, 'https://uploads.buffer.com/uploads');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['Tus-Resumable'], '1.0.0');
  assert.equal(init.headers['Upload-Length'], '123');
  assert.equal(init.headers['Content-Type'], 'application/offset+octet-stream');
  assert.equal(init.headers.authorization, `Bearer ${KEY}`);
  assert.equal(init.headers['Upload-Metadata'], `filename ${Buffer.from('clip.mp4').toString('base64')},organizationId ${Buffer.from('org1').toString('base64')}`);
  assert.equal(init.body.length, 123);
});

test('uploadAsset refuses a file over 100 MB without any request', async () => {
  const f = fakeFetch(uploadOk('a'));
  await assert.rejects(() => uploadAsset(tmpFile('big.mp4', 10), 'o', KEY, f, { maxBytes: 5 }), /100 MB|too large/);
  assert.equal(f.calls.length, 0);
});

test('uploadAsset throws on HTTP errors and on a missing id', async () => {
  const file = tmpFile();
  await assert.rejects(() => uploadAsset(file, 'o', KEY, fakeFetch(() => new Response('x', { status: 500 }))), /500/);
  await assert.rejects(() => uploadAsset(file, 'o', KEY, fakeFetch(() => json({}, 201))), /asset id/);
});

test('youtubeMetadata uses youtubeTitle, else the first sentence, capped at 100', () => {
  assert.deepEqual(youtubeMetadata({ text: 'Hi. More.', youtubeTitle: 'Custom' }), { title: 'Custom', categoryId: '28', privacy: 'public' });
  assert.equal(youtubeMetadata({ text: '24 tables. What touches what?' }).title, '24 tables.');
  assert.equal(youtubeMetadata({ text: 'a'.repeat(300) }).title.length, 100);
});

const base = (over = {}) => ({
  entry: { id: 55, text: 'Title here. Body.', linkedin: 'LinkedIn text' },
  mainFile: tmpFile('main.mp4'),
  verticalFile: tmpFile('v.mp4'),
  channels: { youtube: 'cy', linkedin: 'cl' },
  orgId: 'org1',
  key: KEY,
  now: new Date('2026-12-21T10:00:00.000Z'),
  ...over,
});
const bodies = (f) => f.calls.map((c) => (typeof c.init.body === 'string' ? JSON.parse(c.init.body).query : null));

test('publishEntry posts linkedin with the main file and youtube with the vertical file', async () => {
  // order: upload main, linkedin post, upload vertical, youtube post
  const f = fakeFetch(uploadOk('mainAsset'), ok('li1'), uploadOk('vertAsset'), ok('yt1'));
  const out = await publishEntry({ ...base(), fetchImpl: f });
  assert.deepEqual(out, { youtube: 'yt1', linkedin: 'li1', errors: [], dueAt: '2026-12-21T10:02:00.000Z' });
  const [, li, , yt] = bodies(f);
  assert.match(li, /channelId: "cl"/);
  assert.match(li, /video: \{ id: "mainAsset" \}/);
  assert.match(li, /text: "LinkedIn text"/);
  assert.match(li, /mode: customScheduled/);
  assert.match(li, /dueAt: "2026-12-21T10:02:00.000Z"/);
  assert.match(li, /schedulingType: automatic/);
  assert.doesNotMatch(li, /saveToDraft/);
  assert.match(yt, /channelId: "cy"/);
  assert.match(yt, /video: \{ id: "vertAsset" \}/);
  assert.match(yt, /type: short/);
  assert.match(yt, /categoryId: "28"/);
  assert.match(yt, /privacy: public/);
  assert.match(yt, /title: "Title here."/);
});

test('publishEntry falls back to entry.text for LinkedIn', async () => {
  const f = fakeFetch(uploadOk('a'), ok('li1'));
  await publishEntry({ ...base({ entry: { id: 1, text: 'Plain text' }, verticalFile: null }), fetchImpl: f });
  assert.match(bodies(f)[1], /text: "Plain text"/);
});

test('publishEntry posts an image as an image asset and a text-only entry with no asset', async () => {
  const img = fakeFetch(uploadOk('img1'), ok('li1'));
  await publishEntry({ ...base({ mainFile: tmpFile('shot.png'), verticalFile: null }), fetchImpl: img, platforms: ['linkedin'] });
  assert.match(bodies(img)[1], /image: \{ id: "img1" \}/);
  const text = fakeFetch(ok('li2'));
  const out = await publishEntry({ ...base({ mainFile: undefined, verticalFile: null }), fetchImpl: text, platforms: ['linkedin'] });
  assert.equal(out.linkedin, 'li2');
  assert.equal(text.calls.length, 1, 'no upload');
  assert.doesNotMatch(bodies(text)[0], /assets/);
});

test('publishEntry escapes quotes and newlines in text', async () => {
  const f = fakeFetch(uploadOk('a'), ok('li1'));
  await publishEntry({ ...base({ entry: { id: 1, text: 'say "hi"\nnext', linkedin: 'say "hi"\nnext' }, verticalFile: null }), fetchImpl: f });
  assert.match(bodies(f)[1], /text: "say \\"hi\\"\\nnext"/);
});

test('publishEntry skips youtube and reports it when verticalFile is missing', async () => {
  const f = fakeFetch(uploadOk('a'), ok('li1'));
  const out = await publishEntry({ ...base({ verticalFile: null }), fetchImpl: f });
  assert.equal(out.linkedin, 'li1');
  assert.equal(out.youtube, undefined);
  assert.ok(out.errors.some((e) => /no vertical file/.test(e)));
  assert.equal(f.calls.length, 2);
});

test('publishEntry returns errors instead of throwing when Buffer rejects the Short', async () => {
  const f = fakeFetch(uploadOk('a'), ok('li1'), uploadOk('b'), () => json({ data: { createPost: { message: 'Video too long' } } }));
  const out = await publishEntry({ ...base(), fetchImpl: f });
  assert.equal(out.linkedin, 'li1');
  assert.equal(out.youtube, undefined);
  assert.equal(out.errors.length, 1);
  assert.match(out.errors[0], /youtube.*Video too long/i);
});

test('publishEntry survives upload failure and network errors on one platform', async () => {
  const f = fakeFetch(() => { throw new Error('socket hang up'); }, uploadOk('b'), ok('yt1'));
  const out = await publishEntry({ ...base(), fetchImpl: f });
  assert.equal(out.youtube, 'yt1');
  assert.equal(out.linkedin, undefined);
  assert.match(out.errors[0], /linkedin.*socket hang up/i);
});

test('publishEntry reports a missing channel and does not call Buffer for it', async () => {
  const f = fakeFetch(uploadOk('b'), ok('yt1'));
  const out = await publishEntry({ ...base({ channels: { youtube: 'cy' } }), fetchImpl: f });
  assert.equal(out.youtube, 'yt1');
  assert.ok(out.errors.some((e) => /no linkedin channel/.test(e)));
});

test('publishEntry in draft mode saves drafts and keeps YouTube private', async () => {
  const f = fakeFetch(uploadOk('a'), ok('li1'), uploadOk('b'), ok('yt1'));
  const out = await publishEntry({ ...base({ draft: true }), fetchImpl: f });
  assert.equal(out.errors.length, 0);
  const [, li, , yt] = bodies(f);
  assert.match(li, /saveToDraft: true/);
  assert.match(yt, /saveToDraft: true/);
  assert.match(yt, /privacy: private/);
});

test('publishEntry is idempotent: platforms already done are not posted or uploaded again', async () => {
  const f = fakeFetch(uploadOk('b'), ok('yt1'));
  const out = await publishEntry({ ...base({ done: { linkedin: 'li0' } }), fetchImpl: f });
  assert.deepEqual(out, { linkedin: 'li0', youtube: 'yt1', errors: [], dueAt: '2026-12-21T10:02:00.000Z' });
  assert.equal(f.calls.length, 2);
  const none = fakeFetch(uploadOk('x'));
  const again = await publishEntry({ ...base({ done: { linkedin: 'li0', youtube: 'yt0' } }), fetchImpl: none });
  assert.deepEqual(again, { linkedin: 'li0', youtube: 'yt0', errors: [] });
  assert.equal(none.calls.length, 0);
});

test('every Buffer request carries a timeout signal: 60 s for GraphQL, 5 min for uploads', async () => {
  const seen = [];
  const orig = AbortSignal.timeout;
  AbortSignal.timeout = (ms) => { seen.push(ms); return orig.call(AbortSignal, ms); };
  try {
    const f = fakeFetch(uploadOk('a'), ok('li1'));
    await publishEntry({ ...base({ verticalFile: null }), fetchImpl: f, platforms: ['linkedin'] });
    assert.ok(f.calls.every((c) => c.init.signal instanceof AbortSignal));
    assert.deepEqual(seen, [5 * 60 * 1000, 60 * 1000]);
  } finally {
    AbortSignal.timeout = orig;
  }
});

// Ambiguous: the createPost request was sent and no definitive answer came back, so Buffer may hold the post.
const timeout = () => { throw new DOMException('The operation was aborted due to timeout', 'TimeoutError'); };
for (const [name, reply, ambiguous] of [
  ['a 503 on createPost', () => new Response('busy', { status: 503 }), true],
  ['a timeout on createPost', timeout, true],
  ['fetch failed on createPost', () => { throw new TypeError('fetch failed'); }, true],
  ['a bad JSON answer to createPost', () => new Response('<html>', { status: 200 }), true],
  ['a 200 without a post id', () => json({ data: { createPost: null } }), true],
  ['a GraphQL execution error with data', () => json({ errors: [{ message: 'internal' }], data: { createPost: null } }), true],
  ['a MutationError', () => json({ data: { createPost: { message: 'Video too long' } } }), false],
  ['a GraphQL validation error without data', () => json({ errors: [{ message: 'bad field' }] }), false],
  ['a 400 on createPost', () => new Response('bad', { status: 400 }), false],
]) {
  test(`publishEntry: ${name} is ${ambiguous ? 'ambiguous' : 'definitive'}`, async () => {
    const out = await publishEntry({ ...base({ verticalFile: null }), fetchImpl: fakeFetch(uploadOk('a'), reply), platforms: ['linkedin'] });
    assert.equal(out.linkedin, undefined);
    assert.equal(out.errors.length, 1);
    assert.deepEqual(out.ambiguous, ambiguous ? ['linkedin'] : undefined);
  });
}

test('publishEntry: a failed upload is definitive (createPost never sent)', async () => {
  const out = await publishEntry({ ...base({ verticalFile: null }), fetchImpl: fakeFetch(timeout), platforms: ['linkedin'] });
  assert.equal(out.errors.length, 1);
  assert.equal(out.ambiguous, undefined);
  assert.equal(out.dueAt, undefined);
});

test('publishEntry never throws when the key is missing', async () => {
  const out = await publishEntry({ ...base({ key: '' }), fetchImpl: fakeFetch(uploadOk('a')) });
  assert.equal(out.linkedin, undefined);
  assert.equal(out.youtube, undefined);
  assert.ok(out.errors.length >= 1);
});
