import { describe, expect, it } from "vitest";
import { buildDigest, MAX_EVENTS, parsePrefs, selectEvents, type AlertEvent } from "../../supabase/functions/admin-alerts/digest";

const ev = (kind: AlertEvent["kind"], i: number): AlertEvent => ({ key: `${kind}:${i}`, kind, at: new Date(2026, 10, 1, 0, i).toISOString(), line: `${kind} ${i}` });

describe("automatic admin alerts", () => {
  it("does not send without a valid alert address", () => {
    expect(parsePrefs(JSON.stringify({ recipient: "" }))).toBeNull();
    expect(parsePrefs(JSON.stringify({ recipient: "not-an-email" }))).toBeNull();
    expect(parsePrefs("{broken")).toBeNull();
  });

  it("only includes alert types the admin switched on (subscribers off by default)", () => {
    const prefs = parsePrefs(JSON.stringify({ recipient: "owner@example.com", new_order: false }))!;
    const picked = selectEvents([ev("new_application", 1), ev("new_order", 2), ev("new_subscriber", 3), ev("failed_email", 4)], prefs);
    expect(picked.map((e) => e.kind).sort()).toEqual(["failed_email", "new_application"]);
  });

  it("caps one summary email at the maximum number of events", () => {
    const prefs = parsePrefs(JSON.stringify({ recipient: "owner@example.com" }))!;
    const many = Array.from({ length: 40 }, (_, i) => ev("new_application", i));
    expect(selectEvents(many, prefs)).toHaveLength(MAX_EVENTS);
  });

  it("includes watchdog alerts by default and respects switching them off", () => {
    const enabled = parsePrefs(JSON.stringify({ recipient: "owner@example.com" }))!;
    expect(selectEvents([ev("deal_watchdog", 1)], enabled)).toHaveLength(1);
    const disabled = parsePrefs(JSON.stringify({ recipient: "owner@example.com", deal_watchdog: false }))!;
    expect(selectEvents([ev("deal_watchdog", 1)], disabled)).toHaveLength(0);
  });

  it("names the count in the subject when several things happened", () => {
    expect(buildDigest([ev("new_application", 1), ev("new_order", 2)]).subject).toBe("Curator District: 2 new updates");
  });
});
