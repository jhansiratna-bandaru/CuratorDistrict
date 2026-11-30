// Pure rules for seller UGC video ads (no Deno or network imports, so tests can load it).

/** The 16 angles from the PRD (FR-4). The key is stored; the label is shown. */
export const ANGLE_LIBRARY: { key: string; label: string }[] = [
  { key: "mine_not_shared", label: "Mine, not shared" },
  { key: "ready_when_i_am", label: "Ready when I am" },
  { key: "unwind", label: "Unwind / feel better" },
  { key: "share_it", label: "Share it with someone" },
  { key: "emotional", label: "Emotional" },
  { key: "benefits_led", label: "Benefits-led" },
  { key: "stress_relief", label: "Stress relief" },
  { key: "time_saver", label: "Time saver" },
  { key: "money_saver", label: "Money saver" },
  { key: "problem_solution", label: "Problem to solution" },
  { key: "before_after", label: "Before / after" },
  { key: "gift", label: "Gift" },
  { key: "beginner_friendly", label: "Beginner friendly" },
  { key: "upgrade_luxury", label: "Upgrade / luxury" },
  { key: "health_wellness", label: "Health & wellness" },
  { key: "vs_alternative", label: "Vs the alternative" },
];

export const ANGLE_KEYS = new Set(ANGLE_LIBRARY.map((a) => a.key));
export const angleLabel = (key: string) => ANGLE_LIBRARY.find((a) => a.key === key)?.label ?? "Your angle";

export const MAX_PICKED = 6;
export const MAX_CUSTOM = 2;
export const MAX_REMAKES = 1;
export const DEFAULT_PICKED = 4;

/** 30–45 s at natural speaking speed (~2.4 words/s) — sized before voice so audio is never sped up (FR-9). */
export const SCRIPT_WORDS = { min: 70, max: 105 };

export type Brief = {
  name: string;
  appearance: string;
  benefits: string[];
  buyer: string;
  price_band: string;
};

export const NOT_PROVIDED = "not provided";

/** Builds the product brief (FR-2): every field present or explicitly "not provided". */
export function buildBrief(p: {
  title?: string | null;
  short_description?: string | null;
  full_description?: string | null;
}, overrides: Partial<Brief> = {}): Brief {
  const clean = (s: unknown) => (typeof s === "string" ? s.trim().slice(0, 600) : "");
  const benefits = Array.isArray(overrides.benefits)
    ? overrides.benefits.map(clean).filter(Boolean).slice(0, 5)
    : [];
  return {
    name: clean(overrides.name) || clean(p.title) || NOT_PROVIDED,
    appearance: clean(overrides.appearance) || NOT_PROVIDED,
    benefits,
    buyer: clean(overrides.buyer) || NOT_PROVIDED,
    price_band: clean(overrides.price_band) || NOT_PROVIDED,
  };
}

/** Real photos are required: 2–5 of them (FR-1, FR-3). */
export function photosProblem(count: number): string | null {
  if (count < 2) return "Please add at least 2 real photos of your product. We never invent a product image.";
  if (count > 5) return "Please use 5 photos or fewer.";
  return null;
}

/** On-screen text rule (FR-20): no colons, periods or dashes. */
export function screenText(s: string): string {
  return String(s || "")
    .replace(/[:.–—-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function wordCount(s: string): number {
  return String(s || "").trim().split(/\s+/).filter(Boolean).length;
}

export type Script = {
  hook: string;
  lines: string[];
  beats: { line: string; shot: string }[];
  cta: string;
  caption: string;
  accent_word: string;
};

/** Validates the fixed structure (FR-8) and size window (FR-9). Returns the problem, or null. */
export function scriptProblem(s: Script | null | undefined): string | null {
  if (!s || typeof s !== "object") return "missing script";
  if (!s.hook?.trim()) return "missing hook";
  if (!Array.isArray(s.lines) || s.lines.length < 2 || s.lines.length > 3) return "needs 2–3 talking-head lines";
  if (!Array.isArray(s.beats) || s.beats.length < 2) return "needs showcase beats";
  if (s.beats.some((b) => !b?.line?.trim() || !b?.shot?.trim())) return "every beat needs a line and a shot";
  if (!s.cta?.trim()) return "missing call to action";
  const words = wordCount(spokenText(s));
  if (words < SCRIPT_WORDS.min || words > SCRIPT_WORDS.max) return `script is ${words} words; needs ${SCRIPT_WORDS.min}–${SCRIPT_WORDS.max}`;
  return null;
}

/** Everything the voice will say, in order. */
export function spokenText(s: Script): string {
  return [s.hook, ...s.lines, ...s.beats.map((b) => b.line), s.cta].map((x) => String(x || "").trim()).filter(Boolean).join(" ");
}

/** ElevenLabs bills about 1 credit per character; shown to the admin before any voice runs (FR-16). */
export function estimateVoiceCredits(scripts: Script[]): number {
  return scripts.reduce((sum, s) => sum + spokenText(s).length, 0);
}

/** Keeps only library angles (or none) and de-duplicates, preserving rank order. */
export function cleanSuggestions(raw: unknown): { angle_type: string; card_text: string; why: string | null }[] {
  const list = Array.isArray(raw) ? raw : [];
  const seen = new Set<string>();
  const out: { angle_type: string; card_text: string; why: string | null }[] = [];
  for (const r of list) {
    const key = String((r as any)?.angle_type || (r as any)?.key || "").trim();
    const text = String((r as any)?.card_text || (r as any)?.line || "").trim().slice(0, 90);
    if (!ANGLE_KEYS.has(key) || !text || seen.has(key)) continue;
    seen.add(key);
    const why = String((r as any)?.why || "").trim().slice(0, 140) || null;
    out.push({ angle_type: key, card_text: text, why });
    if (out.length >= 8) break;
  }
  return out;
}

/** Extracts the first JSON value from a model reply (handles ```json fences). */
export function parseJsonReply(text: string): unknown {
  const t = String(text || "").replace(/```(?:json)?/gi, "").trim();
  const start = t.search(/[[{]/);
  if (start < 0) return null;
  const open = t[start];
  const close = open === "[" ? "]" : "}";
  const end = t.lastIndexOf(close);
  if (end <= start) return null;
  try { return JSON.parse(t.slice(start, end + 1)); } catch { return null; }
}

export const FACE_CONSENT_TEXT =
  "I agree my face may be animated for my own videos only. It is never used for anyone else, and I can delete it anytime.";
export const VOICE_CONSENT_TEXT =
  "I agree my voice may be cloned for my own videos only. It is never used for anyone else, and I can delete it anytime.";

// ---------- Per-seller trust and monthly spending cap ----------
export const DEFAULT_MONTHLY_CREDIT_CAP = 5000;
/** Runs in these states have spent or reserved credits. */
const SPENDING_STATUSES = new Set(["queued", "rendering", "review", "done"]);

export function monthStartIso(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

/** Credits a seller has used or reserved this month (the larger of estimate and actual per run). */
export function creditsThisMonth(
  runs: { status: string; created_at: string; voice_credit_estimate?: number | null; voice_credits_used?: number | null }[],
  now = new Date(),
): number {
  const start = monthStartIso(now);
  return runs
    .filter((r) => SPENDING_STATUSES.has(r.status) && r.created_at >= start)
    .reduce((sum, r) => sum + Math.max(r.voice_credit_estimate || 0, r.voice_credits_used || 0), 0);
}

export type StartDecision = "auto" | "admin_first_run" | "admin_over_cap";

/** Trusted sellers under their cap start by themselves; everything else waits for the admin. */
export function startDecision(s: { trusted: boolean; cap: number; used: number; estimate: number }): StartDecision {
  if (!s.trusted) return "admin_first_run";
  if (s.used + s.estimate > s.cap) return "admin_over_cap";
  return "auto";
}

// ---------- CD credits: 1 video = 1 credit, weekly allowance + max runs per week ----------
export const DEFAULT_WEEKLY_VIDEO_CREDITS = 16;
export const DEFAULT_MAX_RUNS_PER_WEEK = 4;

/** Monday 00:00 UTC of the current week. */
export function weekStartIso(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString();
}

type LedgerRow = { credits: number; reason: string; created_at: string };

/** Runs started and credits used this week, net of refunds. */
export function weeklyUsage(rows: LedgerRow[], now = new Date()) {
  const start = weekStartIso(now);
  const week = rows.filter((r) => r.created_at >= start);
  const runs = week.filter((r) => r.reason === "video_run").length;
  const credits = Math.max(0, -week.reduce((sum, r) => sum + (r.reason === "grant" ? 0 : r.credits), 0));
  const granted = week.filter((r) => r.reason === "grant").reduce((sum, r) => sum + r.credits, 0);
  return { runs, credits, granted };
}

/** Why this run can't start this week, or null. */
export function weeklyLimitProblem(s: {
  runsThisWeek: number; maxRuns: number; creditsUsed: number; allowance: number; granted: number; needed: number;
}): string | null {
  if (s.runsThisWeek >= s.maxRuns) return `You've used all ${s.maxRuns} video runs for this week. New runs open on Monday.`;
  const left = s.allowance + s.granted - s.creditsUsed;
  if (s.needed > left) return `This needs ${s.needed} video credits and you have ${Math.max(0, left)} left this week. Pick fewer angles or wait until Monday.`;
  return null;
}

// ---------- Free period: the first 2 months after a shop opens ----------
export const FREE_MONTHS = 2;

export function addMonths(iso: string, months: number): string {
  const d = new Date(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString();
}

/** Admin override first, else shop open date + 2 months, else 2 months from now. */
export function freeUntil(override: string | null | undefined, shopOpenedAt: string | null | undefined, now = new Date()): string {
  if (override) return new Date(override).toISOString();
  return addMonths(shopOpenedAt || now.toISOString(), FREE_MONTHS);
}
