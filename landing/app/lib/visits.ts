/**
 * Visit counting for voltius.app.
 *
 * Cloudflare Web Analytics counts page views without cookies, local storage or
 * any identifier kept on the visitor's device, and reports aggregates only.
 * The beacon is injected only when CF_BEACON_TOKEN is set at build time, so
 * nothing is measured until the token is deliberately configured.
 */
export const BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";

export interface VisitBeacon {
  src: string;
  "data-cf-beacon": string;
}

/** The token goes into an HTML attribute: accept plain alphanumerics only. */
export function visitBeacon(token: string | undefined): VisitBeacon | null {
  const value = token?.trim();
  if (!value || !/^[A-Za-z0-9]{1,64}$/.test(value)) return null;
  return { src: BEACON_SRC, "data-cf-beacon": JSON.stringify({ token: value }) };
}
