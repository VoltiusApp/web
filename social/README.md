# Social posting

`queue.json` holds every planned tweet with its date. The `social` workflow runs on weekdays at 15:17 UTC and posts **one** tweet: the oldest due one that is ready. It runs again at 18:17 and 21:17 in case GitHub runs the schedule late or skips it; those runs post nothing if a tweet already went out that day. Nothing is ever posted twice; state lives in the "Social posting log" issue.

- **Text-only tweets** post on their date.
- **Tweets with a visual** wait for the file at `social/media/<id>.mp4` (or `.png`, `.jpg`, `.gif`, `.webp`, `.mov`). Images post as soon as they are there and the date has come.
- **Videos need approval.** Five days before the date (or as soon as the file lands, if later) the workflow opens an issue "Approve tweet #N …" linking the video. Add the `approved` label to let it post; close the issue without the label to drop the tweet. Replacing the video removes the approval. The approval covers both files when a vertical one exists (see below).
- A tweet whose date passed while it waited posts on the next run, before that day's own tweet.
- `hold` in `queue.json` keeps a tweet back until the field is removed.

**Videos with a vertical file go out through Buffer.** When `social/media/<id>.vertical.mp4` (1080x1920) sits next to `<id>.mp4` and the `BUFFER_API_KEY` secret is set, the workflow posts to X first, then sends the 16:9 file to LinkedIn and the vertical one to YouTube Shorts through Buffer (published about two minutes later). The approval hash covers both files, so replacing either one asks for approval again. An optional `youtubeTitle` field in `queue.json` (up to 100 characters) sets the Short title; otherwise the first sentence of the tweet is used. The outcome is stored in the log issue under `posted.<id>.buffer` and shown in its Buffer column.

- Buffer is attempted once per tweet, in the same run as the X post, and never again: a rerun does not publish it a second time, even if Buffer failed or the run died halfway. A Buffer failure never blocks or repeats the X post.
- If Buffer did not publish to LinkedIn (no key, error, no channel) the manual LinkedIn issue below is opened as usual. A refused Short is not retried: publish it by hand in YouTube Studio.
- Videos without a vertical file, images and text-only tweets do not touch Buffer.
- Set the repository variable `BUFFER_DRAFT` to `1` to save drafts in Buffer instead of publishing (the Short stays private). The X post is real either way. The outcome is stored with `draft: true` and the Buffer column says "draft".
- If a catch-up Short (below) already went out today, the normal path sends LinkedIn only and records `youtubeSkipped`; a lot entry can still get its Short later through the catch-up.
- Buffer calls time out after 60 seconds (5 minutes for uploads). A failure after the post was sent with no definitive answer (5xx, timeout, network error, unreadable reply) is recorded under `ambiguous`: Buffer may hold the post, so check it there.

**LinkedIn is posted by hand** (unless Buffer did it, see above). LinkedIn only lets approved partners post through its API, so each time a tweet goes out the workflow opens an issue "Post to LinkedIn: #N" with the text ready to copy, a download link for the media and a link to the [Voltius page](https://www.linkedin.com/company/voltiusapp) composer. Post it, then close the issue; close it as not planned to skip it. The log issue shows each tweet's LinkedIn status.

- A `linkedin` field in `queue.json` replaces the tweet text on LinkedIn (up to 3,000 characters), so a post can say more than 280 characters allow.
- `"linkedin": false` keeps a tweet off LinkedIn.

Run it by hand from Actions → social → Run workflow: `verify` checks the X keys, `dry-run` reports what would happen, `post` posts now. Locally: `node social/post.mjs check` validates the queue.

Secrets (repository settings → Secrets and variables → Actions): `X_API_KEY`, `X_API_SECRET` (the app's consumer keys) and `X_ACCESS_TOKEN`, `X_ACCESS_SECRET` (your account's access token, generated after setting the app to "Read and write"). `BUFFER_API_KEY` (optional, a Buffer API key) enables the Buffer path above.

## YouTube catch-up

`youtube-lot.json` is an ordered list of tweet ids whose vertical file (`media/<id>.vertical.mp4`) is published to YouTube Shorts **only**, one per day, after the tweet has really gone out on X. It never touches X, LinkedIn or `state.posted`. Each lot entry needs `youtubeTitle` (up to 100 characters) in `queue.json`; `youtubeText` (optional) is the Short's description, so it can carry the voltius.app link while the tweet stays link-free.

- `node social/post.mjs catchup-dry-run` prints the plan; `catchup` sends the first eligible entry in lot order: posted on X, vertical file present, a YouTube approval granted (issue with the `youtube-approval` label, grant it with `youtube-approved`; the issue records the file's hash, so a replaced file asks again), not already in `state.youtube`, and not already sent (or started) to YouTube by the normal path. Every remaining such entry gets its approval issue opened ahead of time; closing one without the label drops that Short. The workflow runs daily at 16:17 UTC and sends at most one Short a day.
- At most one Short per day across both paths: a non-draft Short the normal path sent today, or a catch-up attempt of any outcome today, blocks the catch-up; a catch-up attempt today keeps the normal path to LinkedIn only. Drafts never count. `CATCHUP_DUE_AT` sets an explicit slot, otherwise it goes out about two minutes after the run; a slot in the past is moved to two minutes from now, and the slot recorded is the one actually sent.
- `state.youtube[id]` is saved with `started` BEFORE Buffer is called, then replaced by `{ post }` or `{ error }`. Nothing with an entry is ever retried automatically: a run prints `needs a human: #id`.
- `catchup --retry <id>` clears an `error` entry when the failure is definitive (Buffer refused the post, or the upload failed before the post was sent). An error marked `ambiguous` means the post was sent and no definitive answer came back (5xx, timeout, network error, unreadable reply): Buffer may have created it, so `--retry` refuses it. Check Buffer and YouTube first, then run `catchup --retry <id> --force` only if no post exists. A `started` entry means the runner died inside Buffer: check Buffer and YouTube first, then edit the log by hand.
- With `BUFFER_DRAFT` set, entries are stored with `draft: true` (log: "draft saved"). They do not count toward the daily cap, and `catchup --retry <id>` clears them without `--force` so the real Short can go out.
- The `youtube-catchup` workflow is manual-only (no schedule) until it is switched on on purpose.
