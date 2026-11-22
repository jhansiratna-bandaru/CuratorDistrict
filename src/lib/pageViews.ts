export interface RawPageView {
  session_id: string;
  path: string;
  created_at: string;
  is_heartbeat?: boolean | null;
}

/** Gap under which a repeat of the same page in the same visit is treated as a "still here" ping. */
export const REPEAT_WINDOW_MS = 75_000;

/**
 * Turn raw tracking rows into real page views: drop "still on the page" pings
 * and merge older unmarked pings (same visit + same page within 75 seconds).
 */
export function collapsePageViews<T extends RawPageView>(rows: T[]): T[] {
  const sorted = rows
    .filter((r) => !r.is_heartbeat)
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const last = new Map<string, number>();
  const out: T[] = [];
  for (const r of sorted) {
    const key = `${r.session_id}\u0000${r.path}`;
    const t = new Date(r.created_at).getTime();
    const prev = last.get(key);
    last.set(key, t);
    if (prev !== undefined && t - prev <= REPEAT_WINDOW_MS) continue;
    out.push(r);
  }
  return out.reverse();
}
