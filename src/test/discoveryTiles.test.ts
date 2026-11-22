import { describe, expect, it } from "vitest";
import { buildDiscoveryQuery, discoverySearchUrl, isTileVisible } from "@/lib/discoveryTiles";

describe("season and mood tiles", () => {
  it("hides a tile that admin switched off", () => {
    expect(isTileVisible({ is_active: false, starts_on: null, ends_on: null }, "2026-11-20")).toBe(false);
  });

  it("shows a season only inside its date window", () => {
    const tile = { is_active: true, starts_on: "2026-12-01", ends_on: "2027-02-28" };
    expect(isTileVisible(tile, "2026-11-30")).toBe(false);
    expect(isTileVisible(tile, "2026-12-01")).toBe(true);
    expect(isTileVisible(tile, "2027-02-28")).toBe(true);
    expect(isTileVisible(tile, "2027-03-01")).toBe(false);
  });

  it("asks the AI for products by the tile's own title and focus, with no linked products", () => {
    expect(buildDiscoveryQuery({ kind: "season", title: "Cozy Winter", description: null, ai_hint: "warm fashion and home" }))
      .toBe("Build a Cozy Winter seasonal edit grouped into warm fashion and home");
    expect(buildDiscoveryQuery({ kind: "mood", title: "Game Zone", description: "Level up the setup.", ai_hint: null }))
      .toBe("Build a Game Zone mood edit for Level up the setup");
  });

  it("opens AI search labelled with the tile name", () => {
    expect(discoverySearchUrl({ kind: "mood", title: "Pet Essentials", description: null, ai_hint: null }))
      .toBe("/search?q=Build%20a%20Pet%20Essentials%20mood%20edit&label=Pet%20Essentials");
  });
});
