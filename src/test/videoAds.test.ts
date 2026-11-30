import { describe, expect, it } from "vitest";
import {
  ANGLE_LIBRARY, buildBrief, cleanSuggestions, estimateVoiceCredits, parseJsonReply, photosProblem,
  screenText, scriptProblem, spokenText, NOT_PROVIDED, type Script,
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
});
