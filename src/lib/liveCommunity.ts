// Shared helpers for Live Shopping and Curator Community

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "show";

export const uniqueSlug = (s: string) => `${slugify(s)}-${Math.random().toString(36).slice(2, 6)}`;

/** Turn a YouTube / Instagram / TikTok / Vimeo link into an embeddable URL. */
export function toEmbedUrl(raw: string | null | undefined): { type: "iframe" | "video" | "link" | "none"; url: string } {
  if (!raw) return { type: "none", url: "" };
  const url = raw.trim();
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return { type: "video", url };
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return { type: "iframe", url: `https://www.youtube.com/embed/${u.pathname.slice(1)}` };
    if (host.endsWith("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v) return { type: "iframe", url: `https://www.youtube.com/embed/${v}` };
      if (u.pathname.startsWith("/live/") || u.pathname.startsWith("/embed/") || u.pathname.startsWith("/shorts/")) {
        const id = u.pathname.split("/").filter(Boolean).pop();
        return { type: "iframe", url: `https://www.youtube.com/embed/${id}` };
      }
    }
    if (host.endsWith("vimeo.com")) {
      const id = u.pathname.split("/").filter(Boolean)[0];
      if (id) return { type: "iframe", url: `https://player.vimeo.com/video/${id}` };
    }
    if (host.endsWith("instagram.com")) {
      const clean = `${u.origin}${u.pathname.replace(/\/+$/, "")}`;
      if (/\/(p|reel|tv)\//.test(u.pathname)) return { type: "iframe", url: `${clean}/embed` };
      return { type: "link", url };
    }
    if (host.endsWith("tiktok.com")) return { type: "link", url };
    return { type: "link", url };
  } catch {
    return { type: "link", url };
  }
}

export type ShowStatus = "scheduled" | "live" | "ended";

export const showState = (row: { status: string; scheduled_at: string; ended_at: string | null }): ShowStatus => {
  if (row.status === "live") return "live";
  if (row.status === "ended" || row.ended_at) return "ended";
  return "scheduled";
};

export const formatShowTime = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

export const countdown = (iso: string) => {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "Starting soon";
  const mins = Math.floor(ms / 60000);
  const days = Math.floor(mins / 1440);
  if (days >= 1) return `In ${days} day${days > 1 ? "s" : ""}`;
  const hours = Math.floor(mins / 60);
  if (hours >= 1) return `In ${hours}h ${mins % 60}m`;
  return `In ${mins}m`;
};

/** Fetch display names/avatars for a set of user ids via the public profiles RPC. */
export async function loadProfiles(
  supabase: any,
  ids: string[],
): Promise<Record<string, { display_name: string | null; avatar_url: string | null }>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (!unique.length) return {};
  const { data } = await supabase.rpc("get_public_profiles", { _ids: unique });
  const map: Record<string, { display_name: string | null; avatar_url: string | null }> = {};
  (data ?? []).forEach((p: any) => {
    map[p.id] = { display_name: p.display_name, avatar_url: p.avatar_url };
  });
  return map;
}
