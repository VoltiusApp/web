import { test, expect } from "vitest";
import { existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { planById } from "@shared/plans";
import DatabasePage from "./database/page";
import TeamsPage from "./teams/page";
import PrivacyPage from "./privacy/page";
import AlternativePage from "./alternatives/[slug]/page";
import { ALTERNATIVES, CHECKED, alternativePath } from "./lib/alternatives";
import sitemap from "./sitemap";

const text = (el: React.ReactElement) =>
  renderToStaticMarkup(el)
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/\s+/g, " ");

// A price is a currency sign next to a digit, or a per-period rate.
const PRICE = /[$€£]\s?\d|\d\s?(USD|EUR)\b|\/\s?(user\s*\/\s*)?month/i;

test("database page names PostgreSQL, MySQL, MariaDB, SQL Server and SQLite and says free", () => {
  const page = text(<DatabasePage />);
  for (const engine of ["PostgreSQL", "MySQL", "MariaDB", "SQL Server", "SQLite"]) {
    expect(page).toContain(engine);
  }
  expect(page).toMatch(/\bfree\b/i);
  expect(page).toContain("ER diagram");
});

test("database page shows the ER diagram, a real frame of the shop demo database", () => {
  const html = renderToStaticMarkup(<DatabasePage />);
  expect(html).toContain("er-diagram-shop-schema.webp");
  expect(html).toMatch(/alt="[^"]*ER diagram[^"]*"/);
  expect(existsSync(new URL("../public/er/er-diagram-shop-schema.webp", import.meta.url))).toBe(true);
});

test("database page shows no price and never puts sync behind the client", () => {
  const page = text(<DatabasePage />);
  expect(page).not.toMatch(PRICE);
  // Sync is Voltius Cloud (Pro); the client and the ER diagram are free.
  expect(page).toContain("Voltius Cloud (Pro)");
});

test("teams page names Teams and Business and shows no price", () => {
  const page = text(<TeamsPage />);
  expect(page).toContain(planById("teams")!.name);
  expect(page).toContain(planById("business")!.name);
  expect(page).not.toMatch(PRICE);
});

test("teams page sends visitors to the home page for the offers", () => {
  const html = renderToStaticMarkup(<TeamsPage />);
  expect(html).toContain('href="/#pricing"');
  expect(html).not.toContain('href="#pricing"');
});

test("teams page takes its plan text from shared/plans", () => {
  const page = text(<TeamsPage />);
  for (const id of ["teams", "business"] as const) {
    for (const feature of planById(id)!.features.filter((f) => !f.startsWith("Everything in"))) {
      expect(page).toContain(feature);
    }
  }
});

test.each(ALTERNATIVES)("$slug comparison says when and where its facts were read, and when to stay", async ({ slug, name, rows, keep, sources }) => {
  const el = await AlternativePage({ params: Promise.resolve({ slug }) });
  const page = text(el);
  for (const row of rows) expect(page).toContain(row.label);
  for (const reason of keep) expect(page).toContain(reason);
  expect(page).toContain(`${name} facts checked on ${CHECKED}`);
  const html = renderToStaticMarkup(el);
  for (const source of sources) expect(html).toContain(`href="${source}"`);
  expect(sitemap().some(({ url }) => url.endsWith(alternativePath(slug)))).toBe(true);
});

test("privacy page describes the visit count", () => {
  const page = text(<PrivacyPage />);
  expect(page).toMatch(/visits? (are|is) counted/i);
  expect(page).toMatch(/no cookie/i);
  expect(page).toMatch(/not (store|keep|collect)[^.]*IP address/i);
  // The account portal cookie sentence stays; the count must not contradict it.
  expect(page).toContain("session cookies strictly necessary for authentication");
});
