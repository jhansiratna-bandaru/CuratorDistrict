import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BOT_UA_SQL, decideClick, isLikelyBot, jwtRole } from "../../supabase/functions/_shared/click-filter";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const IG_APP = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0";
const base = { userAgent: CHROME, userId: null, isAdmin: false, productOwnerId: "shop-1" };

describe("shopper click rules", () => {
  it("counts a signed-out shopper", () => {
    expect(decideClick(base)).toEqual({ count: true });
  });
  it("counts a signed-in shopper on someone else's product", () => {
    expect(decideClick({ ...base, userId: "shopper-9" })).toEqual({ count: true });
  });
  it("counts shoppers in the Instagram in-app browser", () => {
    expect(decideClick({ ...base, userAgent: IG_APP })).toEqual({ count: true });
  });
  it("skips admins", () => {
    expect(decideClick({ ...base, userId: "admin-1", isAdmin: true })).toEqual({ count: false, reason: "admin" });
  });
  it("skips a shop clicking its own product", () => {
    expect(decideClick({ ...base, userId: "shop-1" })).toEqual({ count: false, reason: "own_product" });
  });
  it("skips bots, scripts and missing user agents", () => {
    for (const ua of ["Googlebot/2.1", "Mozilla/5.0 HeadlessChrome/120.0", "curl/8.4.0", "python-requests/2.31", "", null]) {
      expect(isLikelyBot(ua)).toBe(true);
    }
    expect(decideClick({ ...base, userAgent: "bingbot/2.0" })).toEqual({ count: false, reason: "bot" });
  });
  it("uses the same bot list in the database report", () => {
    const sql = readFileSync(resolve(__dirname, "../../drizzle/migrations/0020_admin_product_click_counts.sql"), "utf8");
    expect(sql).toContain(`!~* '${BOT_UA_SQL}'`);
  });
});

describe("jwtRole", () => {
  const token = (payload: object) => `x.${btoa(JSON.stringify(payload)).replace(/=+$/, "")}.y`;
  it("reads the role claim", () => {
    expect(jwtRole(token({ role: "anon" }))).toBe("anon");
    expect(jwtRole(token({ role: "authenticated", sub: "u" }))).toBe("authenticated");
  });
  it("returns null for junk", () => {
    expect(jwtRole("not-a-jwt")).toBeNull();
  });
});
