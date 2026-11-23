// Rules for which "View Deal" clicks count as real shopper clicks.
// Pure functions only (no Deno APIs) so the web app's tests can import them.

/** Crawlers, scripts and headless browsers. In-app browsers (Instagram, WhatsApp) still count. */
export const BOT_UA_PATTERN =
  /bot|crawl|spider|slurp|facebookexternalhit|lighthouse|pagespeed|headless|phantom|puppeteer|playwright|selenium|python-requests|curl\/|wget|httpclient|okhttp|axios|node-fetch|go-http|java\//i;

/** Same list for Postgres (case-insensitive ~* match). Keep in step with BOT_UA_PATTERN. */
export const BOT_UA_SQL =
  "bot|crawl|spider|slurp|facebookexternalhit|lighthouse|pagespeed|headless|phantom|puppeteer|playwright|selenium|python-requests|curl/|wget|httpclient|okhttp|axios|node-fetch|go-http|java/";

export function isLikelyBot(userAgent: string | null | undefined): boolean {
  const ua = (userAgent || "").trim();
  if (!ua) return true; // real browsers always send one
  return BOT_UA_PATTERN.test(ua);
}

export type ClickContext = {
  userAgent: string | null | undefined;
  /** Signed-in user, or null for a signed-out shopper. */
  userId: string | null;
  isAdmin: boolean;
  /** owner_id of the clicked product (the shop that listed it). */
  productOwnerId: string | null;
};

export type ClickDecision = { count: true } | { count: false; reason: "bot" | "admin" | "own_product" };

export function decideClick(c: ClickContext): ClickDecision {
  if (isLikelyBot(c.userAgent)) return { count: false, reason: "bot" };
  if (c.isAdmin) return { count: false, reason: "admin" };
  if (c.userId && c.productOwnerId && c.userId === c.productOwnerId) return { count: false, reason: "own_product" };
  return { count: true };
}

/**
 * Reads the "role" claim of a Supabase JWT without verifying it. Only used to
 * skip the auth lookup for signed-out visitors (anon key); signed-in tokens
 * are still verified with auth.getUser before we trust them.
 */
export function jwtRole(token: string): string | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const payload = JSON.parse(atob(b64));
    return typeof payload?.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}
