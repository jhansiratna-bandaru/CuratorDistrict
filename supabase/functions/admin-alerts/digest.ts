// Pure helpers for the automatic admin alert email (unit-tested in src/test/adminAlerts.test.ts).
export type AlertKind = "new_application" | "new_order" | "new_subscriber" | "failed_email" | "deal_watchdog";
export type AlertPrefs = { recipient: string } & Record<AlertKind, boolean>;
export const DEFAULT_PREFS: AlertPrefs = { recipient: "", new_application: true, new_order: true, new_subscriber: false, failed_email: true, deal_watchdog: true };

export interface AlertEvent { key: string; kind: AlertKind; at: string; line: string }

export function parsePrefs(raw: string | null | undefined): AlertPrefs | null {
  if (!raw) return null;
  try {
    const p = { ...DEFAULT_PREFS, ...JSON.parse(raw) } as AlertPrefs;
    const recipient = String(p.recipient || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient)) return null;
    return { ...p, recipient };
  } catch { return null; }
}

export const MAX_EVENTS = 25;

const LABELS: Record<AlertKind, string> = {
  new_application: "New curator applications",
  new_order: "New paid orders",
  new_subscriber: "New deal-alert subscribers",
  failed_email: "Emails that could not be sent",
  deal_watchdog: "Amazon deal watchdog",
};

/** Keeps only switched-on alert types, newest first, capped so one email stays readable. */
export function selectEvents(events: AlertEvent[], prefs: AlertPrefs): AlertEvent[] {
  return events.filter((e) => prefs[e.kind]).sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_EVENTS);
}

export function buildDigest(events: AlertEvent[]) {
  const n = events.length;
  const subject = n === 1 ? `Curator District: ${events[0].line}`.slice(0, 200) : `Curator District: ${n} new updates`;
  const sections = (Object.keys(LABELS) as AlertKind[])
    .map((k) => ({ k, items: events.filter((e) => e.kind === k) }))
    .filter((s) => s.items.length)
    .map((s) => `${LABELS[s.k]} (${s.items.length})\n${s.items.map((e) => `• ${e.line}`).join("\n")}`);
  return { subject, heading: n === 1 ? "New activity" : `${n} new updates`, body: sections.join("\n\n") };
}
