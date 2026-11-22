export type RangeId = "today" | "7d" | "30d" | "90d" | "all" | "custom";

export const RANGE_PRESETS: { id: RangeId; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "all", label: "All time" },
  { id: "custom", label: "Custom" },
];

const DAY = 86_400_000;

/** Resolve a preset (or custom yyyy-mm-dd dates) into an ISO window. `from` null = all time. */
export function resolveRange(id: RangeId, now = new Date(), customFrom?: string, customTo?: string): { from: string | null; to: string } {
  const to = now.toISOString();
  if (id === "today") return { from: new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString(), to };
  if (id === "7d") return { from: new Date(now.getTime() - 7 * DAY).toISOString(), to };
  if (id === "30d") return { from: new Date(now.getTime() - 30 * DAY).toISOString(), to };
  if (id === "90d") return { from: new Date(now.getTime() - 90 * DAY).toISOString(), to };
  if (id === "custom") {
    const f = customFrom ? new Date(`${customFrom}T00:00:00`) : null;
    const t = customTo ? new Date(new Date(`${customTo}T00:00:00`).getTime() + DAY) : now;
    return { from: f ? f.toISOString() : null, to: t.toISOString() };
  }
  return { from: null, to };
}

/** Percent change from the previous period; null when there is nothing to compare with. */
export function percentChange(current: number, previous: number): number | null {
  if (!previous) return current ? null : 0;
  return Math.round(((current - previous) / previous) * 100);
}

/** Estimated commission from the total price of clicked deals and an admin-set percentage. */
export function estimatedCommission(clickedValue: number, percent: number): number {
  if (!Number.isFinite(clickedValue) || !Number.isFinite(percent) || percent <= 0) return 0;
  return Math.round(clickedValue * percent) / 100;
}
