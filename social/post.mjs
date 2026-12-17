#!/usr/bin/env node
// Posts the next due tweet from queue.json to X. A video with a social/media/<id>.vertical.mp4 next to it then goes to LinkedIn (main file)
// and YouTube Shorts (vertical file) through Buffer; every other tweet, and any Buffer failure, falls back to an issue to post on LinkedIn by hand.
// Modes: check | dry-run | post | verify | catchup-dry-run | catchup [--retry <id> [--force]].
// catchup publishes the ordered lot in youtube-lot.json to YouTube Shorts only, one per day, from tweets already posted on X (see runCatchup).
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getOrgId, listChannels, pickChannels, publishEntry } from './buffer.mjs';

const DIR = import.meta.dirname;
const MODE = process.argv[2] ?? 'dry-run';
const QUEUE = JSON.parse(readFileSync(join(DIR, 'queue.json'), 'utf8'));
const LEAD_DAYS = 5;
const CHUNK = 4 * 1024 * 1024;
const TYPES = { mp4: 'video/mp4', mov: 'video/quicktime', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const LABEL = { approval: 'social-approval', approved: 'approved', log: 'social-log', linkedin: 'social-linkedin', ytApproval: 'youtube-approval', ytApproved: 'youtube-approved' };
const LOT_FILE = join(DIR, 'youtube-lot.json');
const LOT = existsSync(LOT_FILE) ? JSON.parse(readFileSync(LOT_FILE, 'utf8')) : [];
const CATCHUP_LEAD_MS = 2 * 60 * 1000;
const LINKEDIN_COMPOSER = 'https://www.linkedin.com/company/146696476/admin/page-posts/published/?share=true';
const LINKEDIN_MAX = 3000;
const YOUTUBE_TITLE_MAX = 100;
const BUFFER_DRAFT = ['1', 'true'].includes((process.env.BUFFER_DRAFT ?? '').toLowerCase());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = process.env.SOCIAL_TODAY ?? new Date().toISOString().slice(0, 10);
const daysUntil = (date) => Math.round((Date.parse(date) - Date.parse(today)) / 86400000);

// X counts most non-Latin code points (arrows, emoji, CJK) as 2 and every URL as 23.
const xLength = (text) =>
  [...text.replace(/https?:\/\/\S+/g, 'x'.repeat(23))].reduce((n, ch) => {
    const c = ch.codePointAt(0);
    const light = c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247);
    return n + (light ? 1 : 2);
  }, 0);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

// `vertical` (9:16, for YouTube Shorts) only exists next to a video. The approval hash covers both files, so replacing either one asks again;
// without a vertical file the hash is the main file's alone, as before.
const mediaFile = (id) => {
  for (const ext of Object.keys(TYPES)) {
    const path = join(DIR, 'media', `${id}.${ext}`);
    if (!existsSync(path)) continue;
    const file = { path, rel: `social/media/${id}.${ext}`, type: TYPES[ext], sha: sha256(readFileSync(path)) };
    const vpath = join(DIR, 'media', `${id}.vertical.mp4`);
    if (file.type.startsWith('video/') && existsSync(vpath)) {
      file.vertical = { path: vpath, rel: `social/media/${id}.vertical.mp4` };
      file.sha = sha256(`${file.sha}:${sha256(readFileSync(vpath))}`);
    }
    return file;
  }
  return null;
};

function check() {
  const errors = [];
  const ids = new Set();
  for (const e of QUEUE) {
    if (ids.has(e.id)) errors.push(`#${e.id}: duplicate id`);
    ids.add(e.id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || Number.isNaN(Date.parse(e.date))) errors.push(`#${e.id}: bad date ${e.date}`);
    if (xLength(e.text) > 280) errors.push(`#${e.id}: ${xLength(e.text)} > 280 characters`);
    if (e.media && !['video', 'image'].includes(e.media)) errors.push(`#${e.id}: media must be video or image`);
    if (e.linkedin !== undefined && e.linkedin !== false && typeof e.linkedin !== 'string') errors.push(`#${e.id}: linkedin must be text or false`);
    if (typeof e.linkedin === 'string' && e.linkedin.length > LINKEDIN_MAX) errors.push(`#${e.id}: linkedin text ${e.linkedin.length} > ${LINKEDIN_MAX} characters`);
    if (e.youtubeTitle !== undefined && typeof e.youtubeTitle !== 'string') errors.push(`#${e.id}: youtubeTitle must be text`);
    else if (e.youtubeTitle !== undefined && e.youtubeTitle.length > YOUTUBE_TITLE_MAX) errors.push(`#${e.id}: youtubeTitle ${e.youtubeTitle.length} > ${YOUTUBE_TITLE_MAX} characters`);
    if (e.youtubeText !== undefined && typeof e.youtubeText !== 'string') errors.push(`#${e.id}: youtubeText must be text`);
  }
  for (const id of LOT) {
    const e = QUEUE.find((q) => q.id === id);
    if (!e) errors.push(`#${id}: lot id is not in the queue`);
    else {
      if (e.media !== 'video') errors.push(`#${id}: lot id is not a video`);
      if (typeof e.youtubeTitle !== 'string' || !e.youtubeTitle.trim()) errors.push(`#${id}: lot id needs a youtubeTitle`);
    }
  }
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(`queue ok: ${QUEUE.length} tweets, longest ${Math.max(...QUEUE.map((e) => xLength(e.text)))} characters`);
}

const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

function oauth(method, url) {
  const env = (k) => process.env[k] ?? (() => { throw new Error(`${k} is not set`); })();
  const params = {
    oauth_consumer_key: env('X_API_KEY'),
    oauth_nonce: randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_token: env('X_ACCESS_TOKEN'),
    oauth_version: '1.0',
  };
  const u = new URL(url);
  const pairs = [...Object.entries(params), ...u.searchParams.entries()].map(([k, v]) => `${enc(k)}=${enc(v)}`).sort();
  const base = [method, enc(u.origin + u.pathname), enc(pairs.join('&'))].join('&');
  const signature = createHmac('sha1', `${enc(env('X_API_SECRET'))}&${enc(env('X_ACCESS_SECRET'))}`).update(base).digest('base64');
  return `OAuth ${Object.entries({ ...params, oauth_signature: signature }).map(([k, v]) => `${enc(k)}="${enc(v)}"`).join(', ')}`;
}

async function request(base, auth, method, path, body) {
  const url = base + path;
  const headers = { authorization: auth(method, url), 'user-agent': 'voltius-social' };
  let payload = body;
  if (body && !(body instanceof FormData)) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  // Media uploads send up to 4 MB per request and get a generous timeout; every other call gets a minute.
  const timeout = path.startsWith('/2/media/upload') ? 5 * 60 * 1000 : 60 * 1000;
  const res = await fetch(url, { method, headers, body: payload, signal: AbortSignal.timeout(timeout) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
  return text ? JSON.parse(text) : {};
}

const x = (method, path, body) => request('https://api.x.com', oauth, method, path, body);
const REPO = process.env.GITHUB_REPOSITORY ?? 'VoltiusApp/web';
const gh = (method, path, body) => request(`https://api.github.com/repos/${REPO}`, () => `Bearer ${process.env.GITHUB_TOKEN}`, method, path, body);

async function upload(file) {
  const bytes = readFileSync(file.path);
  const category = file.type.startsWith('video/') ? 'tweet_video' : file.type === 'image/gif' ? 'tweet_gif' : 'tweet_image';
  const { data } = await x('POST', '/2/media/upload/initialize', { media_type: file.type, total_bytes: bytes.length, media_category: category });
  for (let i = 0; i * CHUNK < bytes.length; i++) {
    const form = new FormData();
    form.append('segment_index', String(i));
    form.append('media', new Blob([bytes.subarray(i * CHUNK, (i + 1) * CHUNK)]));
    await x('POST', `/2/media/upload/${data.id}/append`, form);
  }
  let info = (await x('POST', `/2/media/upload/${data.id}/finalize`)).data?.processing_info;
  while (info && ['pending', 'in_progress'].includes(info.state)) {
    await sleep((info.check_after_secs ?? 5) * 1000);
    info = (await x('GET', `/2/media/upload?command=STATUS&media_id=${data.id}`)).data?.processing_info;
  }
  if (info?.state === 'failed') throw new Error(`X rejected ${file.rel}: ${JSON.stringify(info.error)}`);
  return data.id;
}

async function ensureLabels() {
  const have = new Set((await gh('GET', '/labels?per_page=100')).map((l) => l.name));
  const want = { [LABEL.approval]: 'a855f7', [LABEL.approved]: '22c55e', [LABEL.log]: '64748b', [LABEL.linkedin]: '0a66c2', [LABEL.ytApproval]: 'ff0000', [LABEL.ytApproved]: '22c55e' };
  for (const [name, color] of Object.entries(want)) if (!have.has(name)) await gh('POST', '/labels', { name, color });
}

const STATE_RE = /<!-- state:(.*?) -->/s;
const MARK_RE = /<!-- social:(\d+) sha:(\w+) -->/;
const LINKEDIN_RE = /<!-- linkedin:(\d+) -->/;
const YT_MARK_RE = /<!-- youtube:(\d+) sha:(\w+) -->/;

async function loadGitHub({ youtube = false } = {}) {
  const issues = async (label) => {
    const all = [];
    for (let page = 1; ; page++) {
      const batch = await gh('GET', `/issues?labels=${label}&state=all&per_page=100&page=${page}`);
      all.push(...batch);
      if (batch.length < 100) return all;
    }
  };
  const log = (await issues(LABEL.log)).find((i) => i.state === 'open');
  const state = log ? JSON.parse(log.body.match(STATE_RE)?.[1] ?? '{}') : {};
  const approvals = new Map();
  for (const issue of await issues(LABEL.approval)) {
    const m = issue.body?.match(MARK_RE);
    if (m) approvals.set(Number(m[1]), { issue, sha: m[2], approved: issue.labels.some((l) => l.name === LABEL.approved) });
  }
  const linkedin = new Map();
  for (const issue of await issues(LABEL.linkedin)) {
    const m = issue.body?.match(LINKEDIN_RE);
    if (m) linkedin.set(Number(m[1]), issue);
  }
  const ytApprovals = new Map();
  if (youtube) {
    for (const issue of await issues(LABEL.ytApproval)) {
      const m = issue.body?.match(YT_MARK_RE);
      if (m) ytApprovals.set(Number(m[1]), { issue, sha: m[2], approved: issue.labels.some((l) => l.name === LABEL.ytApproved) });
    }
  }
  return { log, state: { posted: {}, skipped: {}, needs: [], ...state }, approvals, linkedin, ytApprovals };
}

const linkedinBody = (e, file) => `Posted on X: https://x.com/i/status/${e.tweet}

1. Open the [Voltius page composer](${LINKEDIN_COMPOSER}).
2. Paste the text below${file ? ` and attach [${file.rel}](https://github.com/${REPO}/raw/main/${file.rel})` : ''}.
3. Post, then close this issue.

\`\`\`text
${e.linkedin ?? e.text}
\`\`\`

To skip it on LinkedIn, close it as not planned.

<!-- linkedin:${e.id} -->`;

const approvalBody = (e, file) => `**${e.date}** · ${e.visual}

> ${e.text.replace(/\n/g, '\n> ')}

Media: [${file.rel}](https://github.com/${REPO}/blob/main/${file.rel})${file.vertical ? `\nVertical (YouTube Short): [${file.vertical.rel}](https://github.com/${REPO}/blob/main/${file.vertical.rel})` : ''}

Add the \`${LABEL.approved}\` label to let it post. Close the issue without the label to drop the tweet. Replacing a file asks for approval again.

<!-- social:${e.id} sha:${file.sha} -->`;

function statusOf(e, file, approval, state) {
  if (state.posted[e.id]) return 'posted';
  if (state.skipped[e.id]) return 'dropped';
  if (e.hold) return `on hold: ${e.hold}`;
  if (e.media && !file) return `needs ${e.media} (${e.visual})`;
  if (file?.type.startsWith('video/')) {
    if (!approval) return 'awaiting approval issue';
    if (approval.sha !== file.sha) return 'video changed, needs approval';
    if (approval.issue.state === 'closed' && !approval.approved) return 'dropped';
    if (!approval.approved) return 'awaiting approval';
  }
  return daysUntil(e.date) > 0 ? 'scheduled' : 'ready';
}

function linkedinStatus(issue) {
  if (!issue) return '';
  if (issue.state === 'open') return `[to post](${issue.html_url})`;
  return `[${issue.state_reason === 'not_planned' ? 'skipped' : 'posted'}](${issue.html_url})`;
}

function bufferStatus(buffer) {
  if (!buffer) return '';
  if (buffer.started) return 'in progress or interrupted';
  const sent = [buffer.youtube && 'YouTube', buffer.linkedin && 'LinkedIn'].filter(Boolean).join(' + ');
  const n = buffer.errors?.length ?? 0;
  const notes = [
    buffer.draft && 'draft',
    n && `${n} error${n > 1 ? 's' : ''}, see run log`,
    buffer.ambiguous?.length && `${buffer.ambiguous.join(' + ')} unknown, check Buffer`,
    buffer.youtubeSkipped && 'Short skipped, one already went out that day',
  ].filter(Boolean);
  return `${sent ? `${sent} sent` : 'nothing sent'}${notes.length ? ` (${notes.join('; ')})` : ''}`;
}

function youtubeStatus(y) {
  if (!y) return '';
  if (y.draft) return `draft saved (slot ${y.slot}), clear with --retry`;
  if (y.post) return `sent (slot ${y.slot})`;
  if (y.started) return 'in progress or interrupted';
  return `${y.ambiguous ? 'unknown, check Buffer and YouTube: ' : 'error: '}${String(y.error).slice(0, 60).replace(/\|/g, '/')}`;
}

function logBody(rows, state, linkedin) {
  const table = rows.map(({ e, status }) => {
    const done = state.posted[e.id];
    return `| ${e.date} | #${e.id} | ${done ? `[posted](https://x.com/i/status/${done.tweet})` : status} | ${linkedinStatus(linkedin.get(e.id))} | ${bufferStatus(done?.buffer)} | ${youtubeStatus(state.youtube?.[e.id])} | ${e.text.slice(0, 60).replace(/\|/g, '/')}… |`;
  });
  return `Updated by the \`social\` workflow at each run. One tweet posts per weekday from 15:17 UTC: the oldest due one that is ready. Media goes in \`social/media/<id>.mp4\` (or .png/.jpg/.gif); videos need the \`${LABEL.approved}\` label on their approval issue. A video with a \`<id>.vertical.mp4\` next to it also goes to LinkedIn and YouTube Shorts through Buffer.

| Date | Tweet | Status | LinkedIn | Buffer | YouTube | Text |
| --- | --- | --- | --- | --- | --- | --- |
${table.join('\n')}

<!-- state:${JSON.stringify(state)} -->`;
}

async function closeWithComment(number, body) {
  await gh('POST', `/issues/${number}/comments`, { body });
  await gh('PATCH', `/issues/${number}`, { state: 'closed', state_reason: 'completed' });
}

let logIssue;
async function saveLog(rows, state, linkedin) {
  const body = logBody(rows, state, linkedin);
  if (logIssue) await gh('PATCH', `/issues/${logIssue.number}`, { body });
  else logIssue = await gh('POST', '/issues', { title: 'Social posting log', body, labels: [LABEL.log] });
}

// Never throws: returns what Buffer accepted plus the errors, and the caller falls back to the manual LinkedIn issue.
async function publishToBuffer(e, file, platforms) {
  const key = process.env.BUFFER_API_KEY;
  try {
    const orgId = await getOrgId(key);
    const channels = pickChannels(await listChannels(orgId, key));
    if (e.linkedin === false) delete channels.linkedin;
    const result = await publishEntry({ entry: e, mainFile: file.path, verticalFile: file.vertical.path, channels, orgId, key, draft: BUFFER_DRAFT, platforms });
    if (e.linkedin === false) result.errors = result.errors.filter((m) => !m.startsWith('linkedin:'));
    return result;
  } catch (err) {
    return { errors: [`buffer: ${err.message}`] };
  }
}

async function run(write) {
  if (write) await ensureLabels();
  const { log, state, approvals, linkedin } = await loadGitHub();
  logIssue = log;
  // Only tweets posted from here on get a LinkedIn issue, so switching this on does not backfill the past.
  state.linkedinSince ??= new Date().toISOString();
  const rows = [];
  for (const e of [...QUEUE].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)) {
    const file = mediaFile(e.id);
    let approval = approvals.get(e.id);
    const isVideo = file?.type.startsWith('video/');
    if (write && isVideo && !state.posted[e.id] && !e.hold && daysUntil(e.date) <= LEAD_DAYS) {
      if (!approval) {
        const issue = await gh('POST', '/issues', { title: `Approve tweet #${e.id} for ${e.date} (${e.visual})`, body: approvalBody(e, file), labels: [LABEL.approval] });
        approval = { issue, sha: file.sha, approved: false };
      } else if (approval.sha !== file.sha) {
        await gh('PATCH', `/issues/${approval.issue.number}`, { body: approvalBody(e, file), state: 'open' });
        if (approval.approved) await gh('DELETE', `/issues/${approval.issue.number}/labels/${LABEL.approved}`);
        await gh('POST', `/issues/${approval.issue.number}/comments`, { body: 'The video changed since it was approved. Add the label again to approve the new one.' });
        approval = { ...approval, sha: file.sha, approved: false };
      }
    }
    const status = statusOf(e, file, approval, state);
    if (status === 'dropped' && !state.skipped[e.id]) state.skipped[e.id] = today;
    rows.push({ e, file, approval, status });
  }

  // The schedule fires several times a day because GitHub delays or drops cron runs; only the first one that finds a tweet posts.
  // A manual `post` run always posts.
  const postedToday = Object.values(state.posted).some((p) => p.at.slice(0, 10) === today);
  const scheduled = process.env.GITHUB_EVENT_NAME === 'schedule';
  const next = scheduled && postedToday ? undefined : rows.find((r) => r.status === 'ready');
  if (scheduled && postedToday) console.log('already posted today');
  console.log(rows.filter((r) => r.status !== 'posted' && daysUntil(r.e.date) <= LEAD_DAYS).map((r) => `#${r.e.id} ${r.e.date} ${r.status}`).join('\n') || 'nothing due');
  console.log(next ? `next: #${next.e.id} "${next.e.text.slice(0, 70)}…"${next.file ? ` + ${next.file.rel}` : ''}` : 'nothing to post');

  if (write && next) {
    const mediaId = next.file ? await upload(next.file) : null;
    const { data } = await x('POST', '/2/tweets', { text: next.e.text, ...(mediaId && { media: { media_ids: [mediaId] } }) });
    state.posted[next.e.id] = { tweet: data.id, at: new Date().toISOString() };
    next.status = 'posted';
    console.log(`posted #${next.e.id}: https://x.com/i/status/${data.id}`);
    // Recorded right away: whatever happens next (Buffer, GitHub, a killed runner), a later run must not post this tweet again.
    await saveLog(rows, state, linkedin);
    if (next.file?.vertical) {
      if (!process.env.BUFFER_API_KEY) console.log('BUFFER_API_KEY is not set: LinkedIn stays manual and no Short is published');
      else {
        // Marked before the call: if the runner dies inside Buffer, this entry is never sent again (LinkedIn falls back to the manual issue).
        state.posted[next.e.id].buffer = { started: true, errors: [] };
        await saveLog(rows, state, linkedin);
        // One Short per day across both paths: a catch-up Short already sent today keeps this one off YouTube (LinkedIn still goes).
        const capped = catchupShortToday(state);
        if (capped) console.log(`a catch-up Short already went out today (#${capped}): no Short for #${next.e.id}, LinkedIn only`);
        const result = await publishToBuffer(next.e, next.file, capped ? ['linkedin'] : ['linkedin', 'youtube']);
        if (capped) result.youtubeSkipped = `a catch-up Short (#${capped}) already went out that day`;
        if (BUFFER_DRAFT) result.draft = true;
        state.posted[next.e.id].buffer = result;
        console.log(`buffer #${next.e.id}${BUFFER_DRAFT ? ' (draft)' : ''}: ${bufferStatus(result)}${result.errors.map((m) => `\n  ${m}`).join('')}`);
        await saveLog(rows, state, linkedin);
      }
    }
    if (next.approval) await closeWithComment(next.approval.issue.number, `Posted: https://x.com/i/status/${data.id}`);
  }

  // LinkedIn has no posting API without partner approval, so each posted tweet becomes an issue to post by hand.
  const toLinkedin = rows.filter((r) => state.posted[r.e.id]?.at >= state.linkedinSince && r.e.linkedin !== false && !state.posted[r.e.id].buffer?.linkedin && !linkedin.has(r.e.id));
  if (toLinkedin.length) console.log(`linkedin issue for ${toLinkedin.map((r) => `#${r.e.id}`).join(', ')}`);
  if (write) {
    for (const r of toLinkedin) {
      const body = linkedinBody({ ...r.e, tweet: state.posted[r.e.id].tweet }, r.file);
      linkedin.set(r.e.id, await gh('POST', '/issues', { title: `Post to LinkedIn: #${r.e.id} (${r.e.date})`, body, labels: [LABEL.linkedin] }));
    }
  }

  if (!write) return;
  const needs = rows.filter((r) => r.status.startsWith('needs') && daysUntil(r.e.date) <= LEAD_DAYS).map((r) => r.e.id);
  const fresh = needs.filter((id) => !state.needs.includes(id));
  state.needs = needs;
  await saveLog(rows, state, linkedin);
  if (fresh.length) {
    const lines = rows.filter((r) => fresh.includes(r.e.id)).map((r) => `- #${r.e.id} on ${r.e.date}: add \`social/media/${r.e.id}.${r.e.media === 'video' ? 'mp4' : 'png'}\` (${r.e.visual})`);
    await gh('POST', `/issues/${logIssue.number}/comments`, { body: `Media needed in the next ${LEAD_DAYS} days:\n\n${lines.join('\n')}` });
  }
}


// ---- YouTube catch-up: the lot in youtube-lot.json goes to YouTube Shorts only, one per day, from tweets already posted on X. ----
// Never calls X, never touches state.posted, never opens a LinkedIn issue. Everything it records lives in state.youtube[id]:
//   { started, slot, at }  written and saved BEFORE Buffer is called (a runner killed inside Buffer leaves this, and the entry is never sent again)
//   { post, slot, at }     Buffer accepted it; `slot` is the dueAt actually sent, after clamping
//   { error, slot, at }    Buffer refused it, definitively (never retried automatically; `--retry` clears it)
//   { error, ambiguous }   the createPost went out with no definitive answer (5xx, timeout, network): Buffer may hold the post,
//                          so `--retry` refuses it unless `--force` is given after checking Buffer and YouTube
//   any of these + draft   BUFFER_DRAFT was set: does not count toward the daily cap, and `--retry` clears it
const verticalPath = (id) => join(DIR, 'media', `${id}.vertical.mp4`);
const verticalSha = (id) => (existsSync(verticalPath(id)) ? sha256(readFileSync(verticalPath(id))) : null);

const youtubeApprovalBody = (e, sha) => `**Short for #${e.id}** · ${e.visual}

Title: ${e.youtubeTitle}

Vertical: [social/media/${e.id}.vertical.mp4](https://github.com/${REPO}/blob/main/social/media/${e.id}.vertical.mp4)

Add the \`${LABEL.ytApproved}\` label to let it go out (one Short per day, in lot order). Replacing the file asks again.

<!-- youtube:${e.id} sha:${sha} -->`;

// Any non-draft entry in state.youtube dated today counts, whatever its outcome. Returns its id.
const catchupShortToday = (state) => Object.entries(state.youtube ?? {}).find(([, y]) => !y.draft && y.at?.slice(0, 10) === today)?.[0];

// The catch-up cap also counts a non-draft Short the normal path sent today.
const shortSentToday = (state) =>
  Boolean(catchupShortToday(state)) ||
  Object.values(state.posted).some((p) => p.buffer?.youtube && !p.buffer.draft && p.at?.slice(0, 10) === today);

// The normal path already sent this tweet to YouTube, may have (started, ambiguous), so the catch-up leaves it alone.
const normalPathShort = (state, id) => {
  const b = state.posted[id]?.buffer;
  return Boolean(b && (b.youtube || b.started || b.ambiguous?.includes('youtube')));
};

// An approval issue closed without the label drops that Short.
const droppedShort = (a) => a?.issue.state === 'closed' && !a.approved;

const eligible = (id, state, ytApprovals) => {
  const e = QUEUE.find((q) => q.id === id);
  const sha = verticalSha(id);
  const a = ytApprovals.get(id);
  if (!e || !e.youtubeTitle || !state.posted[id] || state.youtube?.[id] || normalPathShort(state, id) || !sha) return null;
  if (!a?.approved || a.sha !== sha) return null;
  return { e, file: verticalPath(id) };
};

const rowsOf = (state, approvals) =>
  [...QUEUE].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id).map((e) => {
    const file = mediaFile(e.id);
    return { e, file, status: statusOf(e, file, approvals.get(e.id), state) };
  });

const stuck = (state) => {
  for (const id of LOT) {
    const y = state.youtube?.[id];
    if (y?.draft) console.log(`draft: #${id} was saved as a Buffer draft only; \`catchup --retry ${id}\` lets it go out for real`);
    else if (y && !y.post) {
      const why = y.started ? 'started' : y.ambiguous ? `unknown outcome: ${y.error}` : `error: ${y.error}`;
      console.log(`needs a human: #${id} (${why}${y.started || y.ambiguous ? ', check Buffer and YouTube before touching it' : ''})`);
    }
  }
};

async function ensureYoutubeApprovals(state, ytApprovals, write) {
  const ahead = LOT.filter((id) => state.posted[id] && !state.youtube?.[id] && !normalPathShort(state, id) && !droppedShort(ytApprovals.get(id)) && verticalSha(id));
  for (const id of ahead) {
    const e = QUEUE.find((q) => q.id === id);
    const sha = verticalSha(id);
    const a = ytApprovals.get(id);
    if (a?.sha === sha) continue;
    console.log(`${write ? '' : 'would open '}${a ? 'update' : 'open'} the YouTube approval issue for #${id}`);
    if (!write) continue;
    if (!a) {
      const issue = await gh('POST', '/issues', { title: `Approve Short for #${id} (${e.visual})`, body: youtubeApprovalBody(e, sha), labels: [LABEL.ytApproval] });
      ytApprovals.set(id, { issue, sha, approved: false });
    } else {
      await gh('PATCH', `/issues/${a.issue.number}`, { body: youtubeApprovalBody(e, sha), state: 'open' });
      if (a.approved) await gh('DELETE', `/issues/${a.issue.number}/labels/${LABEL.ytApproved}`);
      await gh('POST', `/issues/${a.issue.number}/comments`, { body: 'The video changed since it was approved. Add the label again to approve the new one.' });
      ytApprovals.set(id, { ...a, sha, approved: false });
    }
  }
}

// Also closes approvals of Shorts sent before this existed, so it runs on every catch-up, not only after a send.
async function closeSentShortApprovals(state, ytApprovals) {
  for (const [id, a] of ytApprovals) {
    const y = state.youtube?.[id];
    if (a.issue.state !== 'open' || !y?.post || y.draft) continue;
    await closeWithComment(a.issue.number, `Sent to YouTube Shorts through Buffer (slot ${y.slot}).`);
    a.issue.state = 'closed';
  }
}

async function runCatchup(write) {
  if (write) await ensureLabels();
  const first = await loadGitHub({ youtube: true });
  stuck(first.state);
  await ensureYoutubeApprovals(first.state, first.ytApprovals, write);
  if (write) await closeSentShortApprovals(first.state, first.ytApprovals);
  if (shortSentToday(first.state)) return console.log('a Short was already sent today');
  const pick = LOT.map((id) => eligible(id, first.state, first.ytApprovals)).find(Boolean);
  if (!pick) return console.log('nothing to send: no lot entry is posted on X, has its vertical file and a YouTube approval');
  if (!write) return console.log(`next Short: #${pick.e.id} "${pick.e.youtubeTitle}"`);
  const key = process.env.BUFFER_API_KEY;
  if (!key) return console.log('BUFFER_API_KEY is not set: nothing sent');

  // Fresh read right before writing: another run may have saved something since the first one.
  const fresh = await loadGitHub({ youtube: true });
  logIssue = fresh.log;
  fresh.state.youtube ??= {};
  if (shortSentToday(fresh.state)) return console.log('a Short was already sent today');
  const next = LOT.map((id) => eligible(id, fresh.state, fresh.ytApprovals)).find(Boolean);
  if (!next) return console.log('nothing to send after reloading the state');
  const { e, file } = next;
  const slot = process.env.CATCHUP_DUE_AT ?? new Date(Date.now() + CATCHUP_LEAD_MS).toISOString();
  const at = `${today}T${new Date().toISOString().slice(11)}`; // dated by the same clock as the daily cap (SOCIAL_TODAY in tests)

  // Recorded and saved first: whatever happens inside Buffer, a later run must not send this entry again.
  const draft = BUFFER_DRAFT ? { draft: true } : {};
  fresh.state.youtube[e.id] = { started: true, slot, at, ...draft };
  await saveLog(rowsOf(fresh.state, fresh.approvals), fresh.state, fresh.linkedin);

  let result;
  try {
    const orgId = await getOrgId(key);
    const channels = pickChannels(await listChannels(orgId, key));
    result = await publishEntry({ entry: e, verticalFile: file, channels: { youtube: channels.youtube }, orgId, key, draft: BUFFER_DRAFT, platforms: ['youtube'], dueAt: slot });
  } catch (err) {
    // getOrgId and listChannels only read: nothing can have been created, so this failure is definitive.
    result = { errors: [`buffer: ${err.message}`] };
  }
  const sent = result.dueAt ?? slot;
  const ambiguous = result.ambiguous?.includes('youtube') ? { ambiguous: true } : {};
  fresh.state.youtube[e.id] = result.youtube
    ? { post: result.youtube, slot: sent, at, ...draft }
    : { error: result.errors.join('; ') || 'no post id', slot: sent, at, ...ambiguous, ...draft };
  const outcome = result.youtube
    ? `sent, slot ${sent}`
    : `failed${ambiguous.ambiguous ? ' with no definitive answer, the post may exist: check Buffer and YouTube before any --retry' : ''}: ${fresh.state.youtube[e.id].error}`;
  console.log(`youtube #${e.id}${BUFFER_DRAFT ? ' (draft)' : ''}: ${outcome}`);
  await saveLog(rowsOf(fresh.state, fresh.approvals), fresh.state, fresh.linkedin);
  await closeSentShortApprovals(fresh.state, fresh.ytApprovals);
}

// Clears an entry so the next run may try that Short again. A draft entry is always cleared (only a Buffer draft exists).
// A definitive error is cleared. An ambiguous error is cleared only with --force, once Buffer and YouTube were checked by hand.
// A started entry is never cleared: Killian checks Buffer and YouTube first, then edits the log by hand.
async function retryCatchup(idArg, force) {
  const id = Number(idArg);
  if (!Number.isInteger(id)) throw new Error('usage: catchup --retry <id> [--force]');
  const { log, state, approvals, linkedin } = await loadGitHub({ youtube: true });
  logIssue = log;
  const y = state.youtube?.[id];
  if (!y) return console.log(`#${id} has no YouTube entry, nothing to clear`);
  if (!y.draft) {
    if (y.post) throw new Error(`#${id} was sent (${y.post}), nothing to retry`);
    if (y.started) throw new Error(`#${id} is started: check Buffer and YouTube first, then edit the log by hand`);
    if (y.ambiguous && !force) {
      throw new Error(`#${id} failed with no definitive answer (${y.error}): Buffer may have created the post, so check Buffer and YouTube first; if no post exists there, run \`catchup --retry ${id} --force\``);
    }
  }
  delete state.youtube[id];
  await saveLog(rowsOf(state, approvals), state, linkedin);
  console.log(`#${id}: ${y.draft ? 'draft' : 'error'} cleared, the next catchup run may send it`);
}

if (MODE === 'check') check();
else if (MODE === 'verify') console.log('X account:', (await x('GET', '/2/users/me')).data);
else if (MODE === 'dry-run') (check(), await run(false));
else if (MODE === 'post') (check(), await run(true));
else if (MODE === 'catchup-dry-run') (check(), await runCatchup(false));
else if (MODE === 'catchup') (check(), process.argv[3] === '--retry' ? await retryCatchup(process.argv[4], process.argv.slice(5).includes('--force')) : await runCatchup(true));
else throw new Error(`unknown mode ${MODE}`);
