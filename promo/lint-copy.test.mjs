import { test } from "node:test";
import assert from "node:assert/strict";
import { lintCopy, lintAudio } from "./lint-copy.mjs";

const plans = [
  { id: "free", name: "Free", features: ["Local audit logs", "Port forwarding", "Snippets & command palette"] },
  { id: "pro", name: "Pro", features: ["Real-time cloud sync (CRDTs), even when your devices are never online together"] },
  { id: "teams", name: "Teams", features: ["Team vaults & invites", "Team audit logs"] },
  { id: "business", name: "Business", features: ["Priority support"] },
];

const er = [
  "24 tables. What touches what?",
  "Open the ER diagram.",
  "Find any table.",
  "Cut the noise: keys only.",
  "Voltius",
  "A free database client with ER diagrams.",
  "PostgreSQL · MySQL · MariaDB · SQL Server · SQLite",
  "voltius.app",
];

test("accepts the validated ER copy", () => {
  assert.deepEqual(lintCopy({ 55: er }, plans), []);
});

test("rejects a price", () => {
  for (const t of ["From $15 per seat", "Only 9€", "Pro is 9 per month", "9 /month", "Pro at 7/mo", "Cost: 12 USD"]) {
    assert.ok(lintCopy({ 56: [t] }, plans).length > 0, t);
  }
});

test("rejects a link in a tweet text but allows voltius.app", () => {
  assert.ok(lintCopy({ 56: ["See https://voltius.app/pricing"] }, plans).length > 0);
  assert.ok(lintCopy({ 56: ["Visit www.voltius.app"] }, plans).length > 0);
  assert.deepEqual(lintCopy({ 56: ["voltius.app"] }, plans), []);
});

test("rejects a free feature labelled paid", () => {
  assert.ok(lintCopy({ 56: ["Teams: local audit logs"] }, plans).length > 0);
  assert.ok(lintCopy({ 56: ["Pro: port forwarding"] }, plans).length > 0);
});

test("rejects the free database client and ER diagram labelled paid", () => {
  assert.ok(lintCopy({ 56: ["Pro: the ER diagram"] }, plans).length > 0);
  assert.ok(lintCopy({ 56: ["Business database client"] }, plans).length > 0);
});

test("accepts a paid feature with its own plan name", () => {
  assert.deepEqual(lintCopy({ 56: ["Teams: team audit logs"] }, plans), []);
  assert.deepEqual(lintCopy({ 56: ["Voltius Cloud (Pro): sync everywhere"] }, plans), []);
});

test("rejects missing or empty text", () => {
  assert.ok(lintCopy({ 56: [] }, plans).length > 0);
  assert.ok(lintCopy({ 56: ["ok", "  "] }, plans).length > 0);
  assert.ok(lintCopy({ 56: ["ok", 3] }, plans).length > 0);
  assert.ok(lintCopy({}, plans).length > 0);
});

test("a team video must name Teams or Business", () => {
  assert.ok(lintCopy({ 57: ["Shared vaults."] }, plans, { teamVideos: ["57"] }).length > 0);
  assert.deepEqual(lintCopy({ 57: ["Shared vaults.", "Voltius Teams"] }, plans, { teamVideos: ["57"] }), []);
  assert.deepEqual(lintCopy({ 57: ["Business roles."] }, plans, { teamVideos: ["57"] }), []);
});

test("errors name the video id", () => {
  assert.match(lintCopy({ 56: ["9€"] }, plans)[0], /56/);
});

const sheet = "| file | x |\n|---|---|\n| catwalk-371.mp3 | music |\n| sfx-1113.mp3 | click |\n";

test("accepts an audio file that has a licence row", () => {
  assert.deepEqual(lintAudio(["audio/catwalk-371.mp3", "audio/sfx-1113.mp3"], sheet), []);
});

test("rejects an audio file without a licence row", () => {
  const errs = lintAudio(["audio/catwalk-371.mp3", "audio/mystery.mp3"], sheet);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /mystery\.mp3/);
});

test("a name only mentioned in prose is not a licence row", () => {
  assert.equal(lintAudio(["audio/mystery.mp3"], sheet + "\nmystery.mp3 is mentioned here\n").length, 1);
});
