import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const pages = ["privacy", "terms", "delete-account"].map((p) =>
  readFileSync(join(__dirname, p, "page.tsx"), "utf8").replace(/\s+/g, " "),
);

test("legal pages name Stripe, not Lemon Squeezy", () => {
  for (const src of pages) {
    expect(src).toContain("Stripe");
    expect(src).not.toMatch(/Lemon\s*Squeezy/i);
  }
});

test("shared plan catalogue does not mention LemonSqueezy", () => {
  expect(readFileSync(join(__dirname, "../../shared/plans.ts"), "utf8")).not.toMatch(/Lemon\s*Squeezy/i);
});
