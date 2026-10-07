/** Lightweight local record of what a shopper has looked at, used for "For You" suggestions. */
const KEY = "curator-district-recent-views";
const LIMIT = 40;

export interface RecentView {
  id: string;
  category?: string;
  brand?: string | null;
  at: number;
}

export const getRecentViews = (): RecentView[] => {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const recordProductView = (view: Omit<RecentView, "at">) => {
  if (!view?.id) return;
  try {
    const next = [{ ...view, at: Date.now() }, ...getRecentViews().filter((v) => v.id !== view.id)].slice(0, LIMIT);
    window.localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("cd:recent-views"));
  } catch {
    // Suggestions simply stay generic when storage is unavailable.
  }
};
