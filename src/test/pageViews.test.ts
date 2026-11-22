import { describe, it, expect } from "vitest";
import { collapsePageViews } from "@/lib/pageViews";

const row = (session_id: string, path: string, iso: string, is_heartbeat = false) => ({ session_id, path, created_at: iso, is_heartbeat });

describe("collapsePageViews", () => {
  it("drops rows marked as still-on-page pings", () => {
    const out = collapsePageViews([row("a", "/", "2026-11-01T10:00:00Z"), row("a", "/", "2026-11-01T10:01:00Z", true)]);
    expect(out).toHaveLength(1);
  });

  it("merges older unmarked pings that repeat the same page within 75 seconds", () => {
    const out = collapsePageViews([
      row("a", "/", "2026-11-01T10:00:00Z"),
      row("a", "/", "2026-11-01T10:01:00Z"),
      row("a", "/", "2026-11-01T10:02:00Z"),
    ]);
    expect(out).toHaveLength(1);
  });

  it("counts a return to the same page after a longer gap as a new view", () => {
    const out = collapsePageViews([row("a", "/", "2026-11-01T10:00:00Z"), row("a", "/", "2026-11-01T10:05:00Z")]);
    expect(out).toHaveLength(2);
  });

  it("keeps different pages and different visitors separate", () => {
    const out = collapsePageViews([
      row("a", "/", "2026-11-01T10:00:00Z"),
      row("a", "/deals", "2026-11-01T10:00:30Z"),
      row("b", "/", "2026-11-01T10:00:10Z"),
    ]);
    expect(out).toHaveLength(3);
  });
});
