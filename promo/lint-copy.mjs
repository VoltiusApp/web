// Copy lint for the campaign videos: no prices, no links, no free feature sold as paid,
// no missing text, no audio file without a licence row. Run: npm run lint:copy
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PRICE = [
  [/[$€£]/, "currency symbol"],
  [/\b(usd|eur|gbp|dollars?|euros?)\b/i, "currency word"],
  [/\/\s*(mo|month|yr|year|user|seat)\b/i, "per-period price"],
  [/\bper\s+(month|year|seat|user)\b/i, "per-period price"],
  [/\b(monthly|annual|yearly)\s+(price|billing|plan)\b/i, "billing wording"],
  [/\bpric(e|es|ing)\b/i, "price wording"],
];

const LINK = [
  [/https?:\/\//i, "link"],
  [/\bwww\./i, "link"],
  [/\b(?!voltius\.app\b)[a-z0-9-]+\.(com|io|dev|net|org|co|ai|me)\b/i, "domain other than voltius.app"],
];

// Free in the product but not listed in shared/plans.ts.
const FREE_EXTRAS = [/database client/i, /\bsql client\b/i, /\ber diagrams?\b/i];

const STOP = new Set(["with", "your", "that", "from", "even", "when", "each", "every", "never", "together", "account", "free"]);

function keywords(feature) {
  const head = feature.split(/[:(—]/)[0];
  if (/^(everything|all)\b/i.test(head.trim())) return [];
  const words = head.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  return words.filter((w) => !STOP.has(w));
}

function words(text) {
  return new Set(text.toLowerCase().match(/[a-z]+/g) ?? []);
}

function mentionsPlan(text, name) {
  return new RegExp(`\\b${name}\\b`).test(text);
}

/** @returns {string[]} errors, empty when the copy is fine */
export function lintCopy(copy, plans, { teamVideos = [] } = {}) {
  const errors = [];
  const ids = Object.keys(copy);
  if (ids.length === 0) errors.push("copy: no video has any text");

  const paid = plans.filter((p) => p.id !== "free").map((p) => p.name);
  const free = plans
    .filter((p) => p.id === "free")
    .flatMap((p) => p.features)
    .map((f) => ({ feature: f, kw: keywords(f) }))
    .filter((f) => f.kw.length >= 2);

  for (const id of ids) {
    const texts = copy[id];
    if (!Array.isArray(texts) || texts.length === 0) {
      errors.push(`${id}: no text`);
      continue;
    }
    texts.forEach((t, i) => {
      const where = `${id} line ${i + 1}`;
      if (typeof t !== "string" || t.trim() === "") {
        errors.push(`${where}: missing text`);
        return;
      }
      for (const [re, what] of [...PRICE, ...LINK]) {
        if (re.test(t)) errors.push(`${where}: ${what} in "${t}"`);
      }
      const named = paid.filter((n) => mentionsPlan(t, n));
      if (named.length > 0) {
        const w = words(t);
        for (const f of free) {
          if (f.kw.every((k) => w.has(k))) {
            errors.push(`${where}: free feature "${f.feature}" labelled ${named.join("/")} in "${t}"`);
          }
        }
        if (FREE_EXTRAS.some((re) => re.test(t))) {
          errors.push(`${where}: free database client / ER diagram labelled ${named.join("/")} in "${t}"`);
        }
      }
    });
  }

  for (const id of teamVideos) {
    const texts = (copy[id] ?? []).filter((t) => typeof t === "string");
    if (!texts.some((t) => ["Teams", "Business"].some((n) => mentionsPlan(t, n)))) {
      errors.push(`${id}: team video never names Teams or Business`);
    }
  }
  return errors;
}

/** Every referenced audio file needs a table row in the licence sheet whose first cell is its name. */
export function lintAudio(refs, licensesMd) {
  const rows = new Set(
    licensesMd
      .split("\n")
      .filter((l) => l.trim().startsWith("|"))
      .map((l) => l.split("|")[1]?.trim()),
  );
  return [...new Set(refs.map((r) => basename(r)))]
    .filter((f) => !rows.has(f))
    .map((f) => `audio: ${f} has no row in promo/audio/LICENSES.md`);
}

function audioRefs(value, out = []) {
  if (typeof value === "string") {
    if (/\.(mp3|wav)$/i.test(value)) out.push(value);
  } else if (value && typeof value === "object") {
    for (const v of Object.values(value)) audioRefs(v, out);
  }
  return out;
}

async function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const copy = JSON.parse(readFileSync(join(here, "src/campaign/copy.json"), "utf8"));
  const social = JSON.parse(readFileSync(join(here, "social.json"), "utf8"));
  const { PLANS } = await import(pathToFileURL(join(here, "../shared/plans.ts")).href);
  const teamVideos = Object.keys(social).filter((id) => social[id]?.track === "teams");

  const refs = audioRefs(social);
  const audioDir = join(here, "public/audio");
  if (existsSync(audioDir)) refs.push(...readdirSync(audioDir).filter((f) => /\.(mp3|wav)$/i.test(f)));

  const errors = [
    ...lintCopy(copy, PLANS, { teamVideos }),
    ...lintAudio(refs, readFileSync(join(here, "audio/LICENSES.md"), "utf8")),
  ];
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    console.error(`lint:copy failed (${errors.length})`);
    process.exit(1);
  }
  console.log(`lint:copy ok (${Object.keys(copy).length} video text sets, ${new Set(refs.map((r) => basename(r))).size} audio files licensed)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
