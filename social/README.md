# Social posting

`queue.json` holds every planned tweet with its date. The `social` workflow runs on weekdays at 15:17 UTC and posts **one** tweet: the oldest due one that is ready. It runs again at 18:17 and 21:17 in case GitHub runs the schedule late or skips it; those runs post nothing if a tweet already went out that day. Nothing is ever posted twice; state lives in the "Social posting log" issue.

- **Text-only tweets** post on their date.
- **Tweets with a visual** wait for the file at `social/media/<id>.mp4` (or `.png`, `.jpg`, `.gif`, `.webp`, `.mov`) and post as soon as it is there and the date has come. Nothing needs approving.
- A tweet whose date passed while it waited posts on the next run, before that day's own tweet.
- `hold` in `queue.json` keeps a tweet back until the field is removed; that is also how to drop one.

**LinkedIn and YouTube Shorts go out through Buffer.** With the `BUFFER_API_KEY` secret set, each tweet posted on X is then sent to LinkedIn through Buffer (text alone, or with its image or video), and a video with `social/media/<id>.vertical.mp4` (1080x1920) next to it also goes to YouTube Shorts (published about two minutes later). An optional `youtubeTitle` field in `queue.json` (up to 100 characters) sets the Short title; otherwise the first sentence of the tweet is used. The outcome is stored in the log issue under `posted.<id>.buffer` and shown in its Buffer column.

- A `linkedin` field in `queue.json` replaces the tweet text on LinkedIn (up to 3,000 characters); `"linkedin": false` keeps a tweet off LinkedIn.
- Buffer is attempted once per tweet, in the same run as the X post, and never again: a rerun does not publish it a second time, even if Buffer failed or the run died halfway. A Buffer failure never blocks or repeats the X post; it shows in the log's Buffer column.
- Set the repository variable `BUFFER_DRAFT` to `1` to save drafts in Buffer instead of publishing (the Short stays private). The X post is real either way. The outcome is stored with `draft: true` and the Buffer column says "draft".
- If a catch-up Short (below) already went out today, the normal path sends LinkedIn only and records `youtubeSkipped`; a lot entry can still get its Short later through the catch-up.
- Buffer calls time out after 60 seconds (5 minutes for uploads). A failure after the post was sent with no definitive answer (5xx, timeout, network error, unreadable reply) is recorded under `ambiguous`: Buffer may hold the post, so check it there.

**Issues close by themselves.** Approval issues from the old approval step (`social-approval`, `youtube-approval`) are closed by the next run, with the tweet link or the Short's slot when it went out. A `social-linkedin` issue for a post scheduled by hand on LinkedIn carries `<!-- linkedin:<id> -->` and `<!-- linkedin-due:YYYY-MM-DD -->`: that tweet skips LinkedIn in Buffer, and the issue closes on its date.

Run it by hand from Actions → social → Run workflow: `verify` checks the X keys, `dry-run` reports what would happen, `post` posts now. Locally: `node social/post.mjs check` validates the queue.

Secrets (repository settings → Secrets and variables → Actions): `X_API_KEY`, `X_API_SECRET` (the app's consumer keys) and `X_ACCESS_TOKEN`, `X_ACCESS_SECRET` (your account's access token, generated after setting the app to "Read and write"). `BUFFER_API_KEY` (optional, a Buffer API key) enables the Buffer path above.

## YouTube catch-up

`youtube-lot.json` is an ordered list of tweet ids whose vertical file (`media/<id>.vertical.mp4`) is published to YouTube Shorts **only**, one per day, after the tweet has really gone out on X. It never touches X, LinkedIn or `state.posted`. Each lot entry needs `youtubeTitle` (up to 100 characters) in `queue.json`; `youtubeText` (optional) is the Short's description, so it can carry the voltius.app link while the tweet stays link-free.

- `node social/post.mjs catchup-dry-run` prints the plan; `catchup` sends the first eligible entry in lot order: posted on X, vertical file present, not already in `state.youtube` (a Short waiting for Buffer's limits still counts as open), and not already sent (or started) to YouTube by the normal path. To drop a Short, take its id out of `youtube-lot.json`. The workflow runs daily at 16:17 UTC and sends at most one Short a day.
- At most one Short per day across both paths: a non-draft Short the normal path sent today, or a catch-up attempt of any outcome today, blocks the catch-up; a catch-up attempt today keeps the normal path to LinkedIn only. Drafts never count. `CATCHUP_DUE_AT` sets an explicit slot, otherwise it goes out about two minutes after the run; a slot in the past is moved to two minutes from now, and the slot recorded is the one actually sent.
- `state.youtube[id]` is saved with `started` BEFORE Buffer is called, then replaced by `{ post }` or `{ error }`. An entry is not retried automatically, and a run prints `needs a human: #id`. The exception is a refusal for Buffer's plan or its daily limit on Shorts: nothing was created then, so a run prints `waiting: #id` and the Short is tried again in lot order on a later day.
- `catchup --retry <id>` clears an `error` entry when the failure is definitive (Buffer refused the post, or the upload failed before the post was sent). An error marked `ambiguous` means the post was sent and no definitive answer came back (5xx, timeout, network error, unreadable reply): Buffer may have created it, so `--retry` refuses it. Check Buffer and YouTube first, then run `catchup --retry <id> --force` only if no post exists. A `started` entry means the runner died inside Buffer: check Buffer and YouTube first, then edit the log by hand.
- With `BUFFER_DRAFT` set, entries are stored with `draft: true` (log: "draft saved"). They do not count toward the daily cap, and `catchup --retry <id>` clears them without `--force` so the real Short can go out.
