import { test, expect } from "vitest";
import { visitBeacon, BEACON_SRC } from "./visits";

test("no token, no beacon", () => {
  expect(visitBeacon(undefined)).toBeNull();
  expect(visitBeacon("")).toBeNull();
  expect(visitBeacon("   ")).toBeNull();
});

test("a token yields the cookieless Cloudflare beacon", () => {
  const beacon = visitBeacon("abc123")!;
  expect(beacon.src).toBe(BEACON_SRC);
  expect(BEACON_SRC).toBe("https://static.cloudflareinsights.com/beacon.min.js");
  expect(JSON.parse(beacon["data-cf-beacon"])).toEqual({ token: "abc123" });
});

test("a token that is not a plain hex or alphanumeric string is refused", () => {
  // The token is written into an HTML attribute; never trust the environment blindly.
  expect(visitBeacon('x"><script>')).toBeNull();
  expect(visitBeacon("a b")).toBeNull();
});
