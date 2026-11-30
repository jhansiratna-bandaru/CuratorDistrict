import { describe, expect, it } from "vitest";
import {
  ANGLE_LIBRARY, buildBrief, cleanSuggestions, estimateVoiceCredits, parseJsonReply, photosProblem,
  screenText, scriptProblem, spokenText, NOT_PROVIDED, type Script, creditsThisMonth, startDecision,
  weekStartIso, weeklyUsage, weeklyLimitProblem, freeUntil, addMonths, DEFAULT_WEEKLY_VIDEO_CREDITS, DEFAULT_MAX_RUNS_PER_WEEK,
} from "../../supabase/functions/_shared/video-ads";

const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");
const script = (extra = 0): Script => ({
  hook: "This changed my mornings",
  lines: ["I used to rush every day", "Now it takes two minutes"],
  beats: [{ line: words(30 + extra), shot: "hands lift the product" }, { line: words(30), shot: "product on the table" }],
  cta: "Find it in my shop",
  caption: "c", accent_word: "mornings",
});

describe("video ads rules", () => {
  it("defaults to 8 videos and 4 runs a week", () => {
    expect(DEFAULT_WEEKLY_VIDEO_CREDITS).toBe(8);
    expect(DEFAULT_MAX_RUNS_PER_WEEK).toBe(4);
  });

  it("has exactly the 16 PRD angles", () => {
    expect(ANGLE_LIBRARY).toHaveLength(16);
  });

  it("marks missing brief fields as not provided", () => {
    const b = buildBrief({ title: "Linen Throw" });
    expect(b.name).toBe("Linen Throw");
    expect(b.appearance).toBe(NOT_PROVIDED);
    expect(b.price_band).toBe(NOT_PROVIDED);
    expect(b.benefits).toEqual([]);
  });

  it("requires 2–5 real photos", () => {
    expect(photosProblem(1)).toMatch(/at least 2/);
    expect(photosProblem(3)).toBeNull();
    expect(photosProblem(6)).toMatch(/5/);
  });

  it("strips colons, periods and dashes from on-screen text", () => {
    expect(screenText("Soft: warm — cozy. 100-day")).toBe("Soft warm cozy 100 day");
  });

  it("keeps only library angles, once each", () => {
    const out = cleanSuggestions([
      { angle_type: "gift", card_text: "A gift they'll use", why: "Holiday buyers" },
      { angle_type: "gift", card_text: "dup" },
      { angle_type: "made_up", card_text: "x" },
    ]);
    expect(out).toEqual([{ angle_type: "gift", card_text: "A gift they'll use", why: "Holiday buyers" }]);
  });

  it("checks the script structure and 30–45 s size", () => {
    expect(scriptProblem(script())).toBeNull();
    expect(scriptProblem(script(60))).toMatch(/words/);
    expect(scriptProblem({ ...script(), lines: ["one"] })).toMatch(/2–3/);
  });

  it("estimates voice credits from the spoken text", () => {
    const s = script();
    expect(estimateVoiceCredits([s, s])).toBe(spokenText(s).length * 2);
  });

  it("reads JSON from fenced model replies", () => {
    expect(parseJsonReply('```json\n[{"a":1}]\n```')).toEqual([{ a: 1 }]);
    expect(parseJsonReply("nope")).toBeNull();
  });

  it("first runs and over-cap runs wait for the admin; trusted sellers under cap start alone", () => {
    expect(startDecision({ trusted: false, cap: 5000, used: 0, estimate: 100 })).toBe("admin_first_run");
    expect(startDecision({ trusted: true, cap: 5000, used: 4000, estimate: 900 })).toBe("auto");
    expect(startDecision({ trusted: true, cap: 5000, used: 4500, estimate: 900 })).toBe("admin_over_cap");
  });

  it("counts only this month's started runs toward the cap", () => {
    const now = new Date("2026-11-30T12:00:00Z");
    const runs = [
      { status: "done", created_at: "2026-11-02T00:00:00Z", voice_credit_estimate: 2000, voice_credits_used: 2100 },
      { status: "queued", created_at: "2026-11-20T00:00:00Z", voice_credit_estimate: 1500, voice_credits_used: 0 },
      { status: "awaiting_approval", created_at: "2026-11-21T00:00:00Z", voice_credit_estimate: 9000 },
      { status: "cancelled", created_at: "2026-11-22T00:00:00Z", voice_credit_estimate: 9000 },
      { status: "done", created_at: "2026-10-30T00:00:00Z", voice_credit_estimate: 9000 },
    ];
    expect(creditsThisMonth(runs, now)).toBe(3600);
  });

  it("weeks start on Monday (UTC)", () => {
    expect(weekStartIso(new Date("2026-11-30T12:00:00Z"))).toBe("2026-11-30T00:00:00.000Z"); // Monday
    expect(weekStartIso(new Date("2026-12-06T23:00:00Z"))).toBe("2026-11-30T00:00:00.000Z"); // Sunday
  });

  it("limits runs and video credits per week, with grants and refunds", () => {
    const now = new Date("2026-12-02T12:00:00Z");
    const rows = [
      { credits: -4, reason: "video_run", created_at: "2026-11-30T10:00:00Z" },
      { credits: -6, reason: "video_run", created_at: "2026-12-01T10:00:00Z" },
      { credits: 2, reason: "refund", created_at: "2026-12-01T11:00:00Z" },
      { credits: 5, reason: "grant", created_at: "2026-12-01T12:00:00Z" },
      { credits: -4, reason: "video_run", created_at: "2026-11-25T10:00:00Z" }, // last week
    ];
    const u = weeklyUsage(rows, now);
    expect(u).toEqual({ runs: 2, credits: 8, granted: 5 });
    const base = { runsThisWeek: u.runs, maxRuns: 4, creditsUsed: u.credits, allowance: 16, granted: u.granted };
    expect(weeklyLimitProblem({ ...base, needed: 6 })).toBeNull(); // 13 left (16 allowance here)
    expect(weeklyLimitProblem({ ...base, needed: 14 })).toMatch(/13 left/);
    expect(weeklyLimitProblem({ ...base, runsThisWeek: 4, needed: 1 })).toMatch(/all 4 video runs/);
  });

  it("first 2 months after the shop opens are free", () => {
    expect(addMonths("2026-12-31T00:00:00Z", 2)).toBe("2027-02-28T00:00:00.000Z");
    expect(freeUntil(null, "2026-11-15T09:00:00Z")).toBe("2027-01-15T09:00:00.000Z");
    expect(freeUntil("2027-03-01T00:00:00Z", "2026-11-15T09:00:00Z")).toBe("2027-03-01T00:00:00.000Z");
  });
});
