// Buffer (GraphQL) client for YouTube Shorts and LinkedIn posts. No dependencies; fetch is injectable for tests.
// The API key is only ever sent in the Authorization header and never put in an error message.
import { readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';

const API = 'https://api.buffer.com';
const UPLOADS = 'https://uploads.buffer.com/uploads';
const MAX_UPLOAD = 100 * 1024 * 1024;
const LEAD_MS = 2 * 60 * 1000;
export const REQUEST_TIMEOUT_MS = 60 * 1000;
export const UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;

const gql = (s) => JSON.stringify(s); // JSON string literals are valid GraphQL string literals

const requireKey = (key) => {
  if (!key) throw new Error('BUFFER_API_KEY is not set');
};

// `ambiguous` marks a failure after the request left with no definitive answer back (network error, timeout, 5xx, unreadable body):
// for a createPost, Buffer may have created the post anyway.
const ambiguousError = (message) => Object.assign(new Error(message), { ambiguous: true });

export async function bufferRequest(query, key, fetchImpl = fetch) {
  requireKey(key);
  let res, body;
  try {
    res = await fetchImpl(API, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'user-agent': 'voltius-social' },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (e) {
    throw ambiguousError(`Buffer request failed: ${e.message}`);
  }
  if (!res.ok) {
    const message = `Buffer HTTP ${res.status}`;
    throw res.status >= 500 ? ambiguousError(message) : new Error(message);
  }
  try {
    body = await res.json();
  } catch (e) {
    throw ambiguousError(`Buffer returned an unreadable answer: ${e.message}`);
  }
  if (body.errors?.length) {
    // Without `data` the query was refused before it ran (validation); with it, it ran and failed partway.
    const message = `Buffer GraphQL error: ${body.errors.map((e) => e.message).join('; ')}`;
    throw body.data == null ? new Error(message) : ambiguousError(message);
  }
  for (const v of Object.values(body.data ?? {})) {
    if (v && typeof v === 'object' && typeof v.message === 'string' && !v.post) throw new Error(`Buffer error: ${v.message}`);
  }
  return body.data;
}

export async function getOrgId(key, fetchImpl = fetch) {
  const data = await bufferRequest('query { account { organizations { id } } }', key, fetchImpl);
  const id = data.account?.organizations?.[0]?.id;
  if (!id) throw new Error('Buffer account has no organization');
  return id;
}

export async function listChannels(orgId, key, fetchImpl = fetch) {
  const data = await bufferRequest(`query { channels(input: { organizationId: ${gql(orgId)} }) { id name service type } }`, key, fetchImpl);
  return (data.channels ?? []).map(({ id, name, service, type }) => ({ id, name, service, type }));
}

export function pickChannels(channels) {
  const out = {};
  for (const service of ['youtube', 'linkedin']) {
    const c = channels.find((ch) => ch.service === service);
    if (c) out[service] = c.id;
  }
  return out;
}

// Buffer's own limits on Shorts (the plan, or the number per day): nothing was created, and the same post can go through another day.
export const refusedForNow = (y) =>
  Boolean(y?.error) && !y.ambiguous && !y.draft && /Automatic publishing to YouTube is not available|maximum number of posts YouTube allows in a day/.test(y.error);

// Single-request tus upload (files up to 100 MB), for images and videos alike. Returns the asset id.
export async function uploadAsset(file, orgId, key, fetchImpl = fetch, { maxBytes = MAX_UPLOAD } = {}) {
  requireKey(key);
  const size = statSync(file).size;
  if (size > maxBytes) throw new Error(`${basename(file)} is too large (${size} bytes, limit 100 MB)`);
  const b64 = (s) => Buffer.from(s).toString('base64');
  const res = await fetchImpl(UPLOADS, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${key}`,
      'Tus-Resumable': '1.0.0',
      'Content-Type': 'application/offset+octet-stream',
      'Upload-Length': String(size),
      'Upload-Metadata': `filename ${b64(basename(file))},organizationId ${b64(orgId)}`,
    },
    body: readFileSync(file),
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Buffer upload HTTP ${res.status}`);
  const asset = await res.json();
  if (!asset?.id) throw new Error('Buffer upload returned no asset id');
  return asset.id;
}

export function youtubeMetadata(entry) {
  const text = (entry.text ?? '').trim();
  const first = text.match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0] ?? text;
  return { title: (entry.youtubeTitle ?? first).trim().slice(0, 100), categoryId: '28', privacy: 'public' };
}

const assetKind = (file) => (/\.(mp4|mov|m4v|webm)$/i.test(file) ? 'video' : 'image');

function createPostMutation({ channelId, text, asset, dueAt, draft, youtube }) {
  const fields = [
    `channelId: ${gql(channelId)}`,
    `text: ${gql(text)}`,
    'schedulingType: automatic',
    'mode: customScheduled',
    `dueAt: ${gql(dueAt)}`,
  ];
  if (asset) fields.push(`assets: [{ ${asset.kind}: { id: ${gql(asset.id)} } }]`);
  if (draft) fields.push('saveToDraft: true');
  if (youtube) {
    fields.push(`metadata: { youtube: { title: ${gql(youtube.title)}, categoryId: ${gql(youtube.categoryId)}, privacy: ${youtube.privacy}, type: short } }`);
  }
  return `mutation { createPost(input: { ${fields.join(', ')} }) { ... on PostActionSuccess { post { id } } ... on MutationError { message } } }`;
}

// Never throws. `done` holds ids already published (for reruns); those platforms are skipped entirely.
// `draft` saves drafts instead of scheduling (YouTube then stays private).
// `platforms` limits what is published: a platform left out is skipped silently (no upload, no error line).
// `dueAt` (ISO string or Date) replaces now + 2 min, but never goes earlier than that so a past slot cannot reach Buffer.
// The result carries `dueAt` as actually sent (only when a createPost went out) and `ambiguous`, the platforms whose createPost
// was sent without a definitive answer: Buffer may hold those posts, so they must not be sent again before a human checks.
export async function publishEntry({ entry, mainFile, verticalFile, channels, orgId, key, now = new Date(), fetchImpl = fetch, draft = false, done = {}, platforms = ['linkedin', 'youtube'], dueAt: wanted }) {
  const out = { errors: [] };
  if (done.linkedin) out.linkedin = done.linkedin;
  if (done.youtube) out.youtube = done.youtube;
  const earliest = now.getTime() + LEAD_MS;
  const asked = wanted ? new Date(wanted).getTime() : 0;
  const dueAt = new Date(Math.max(earliest, Number.isFinite(asked) ? asked : 0)).toISOString();

  const attempt = async (platform, file, build) => {
    let sent = false;
    try {
      const asset = file ? { kind: assetKind(file), id: await uploadAsset(file, orgId, key, fetchImpl) } : null;
      sent = true;
      out.dueAt = dueAt;
      const data = await bufferRequest(build(asset), key, fetchImpl);
      const id = data.createPost?.post?.id;
      if (!id) throw ambiguousError('no post id in response');
      out[platform] = id;
    } catch (e) {
      out.errors.push(`${platform}: ${e.message}`);
      if (sent && e.ambiguous) (out.ambiguous ??= []).push(platform);
    }
  };

  if (!out.linkedin && platforms.includes('linkedin')) {
    if (!channels.linkedin) out.errors.push('linkedin: no linkedin channel');
    else await attempt('linkedin', mainFile, (asset) => createPostMutation({ channelId: channels.linkedin, text: entry.linkedin ?? entry.text, asset, dueAt, draft }));
  }
  if (!out.youtube && platforms.includes('youtube')) {
    if (!verticalFile) out.errors.push('youtube: skipped, no vertical file');
    else if (!channels.youtube) out.errors.push('youtube: no youtube channel');
    else {
      const youtube = { ...youtubeMetadata(entry), ...(draft ? { privacy: 'private' } : {}) };
      await attempt('youtube', verticalFile, (asset) => createPostMutation({ channelId: channels.youtube, text: entry.youtubeText ?? entry.text, asset, dueAt, draft, youtube }));
    }
  }
  return out;
}
