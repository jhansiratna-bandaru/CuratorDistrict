import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type DiscoveryKind = "season" | "mood";

export type DiscoveryTile = {
  id: string;
  kind: DiscoveryKind;
  title: string;
  description: string | null;
  tagline: string | null;
  ai_hint: string | null;
  image_url: string | null;
  display_order: number;
  is_active: boolean;
  starts_on: string | null;
  ends_on: string | null;
};

/** YYYY-MM-DD for the shopper's local calendar day. */
export const localDateKey = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/** A tile shows when it is switched on and today falls inside its optional date window (inclusive). */
export const isTileVisible = (tile: Pick<DiscoveryTile, "is_active" | "starts_on" | "ends_on">, today = localDateKey()) => {
  if (!tile.is_active) return false;
  if (tile.starts_on && today < tile.starts_on) return false;
  if (tile.ends_on && today > tile.ends_on) return false;
  return true;
};

/**
 * The search request the AI uses to pick and group products for a tile.
 * Products are never linked by hand — the AI matches the live catalogue to this brief.
 */
export const buildDiscoveryQuery = (tile: Pick<DiscoveryTile, "kind" | "title" | "description" | "ai_hint">) => {
  const kindWord = tile.kind === "season" ? "seasonal" : "mood";
  const parts = [`Build a ${tile.title.trim()} ${kindWord} edit`];
  const hint = tile.ai_hint?.trim();
  const description = tile.description?.trim();
  if (hint) parts.push(`grouped into ${hint}`);
  else if (description) parts.push(`for ${description.replace(/\.$/, "")}`);
  return parts.join(" ");
};

export const discoverySearchUrl = (tile: Pick<DiscoveryTile, "kind" | "title" | "description" | "ai_hint">) =>
  `/search?q=${encodeURIComponent(buildDiscoveryQuery(tile))}&label=${encodeURIComponent(tile.title)}`;

export const useDiscoveryTiles = (kind: DiscoveryKind) =>
  useQuery({
    queryKey: ["home-discovery-tiles", kind],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("home_discovery_tiles")
        .select("id, kind, title, description, tagline, ai_hint, image_url, display_order, is_active, starts_on, ends_on")
        .eq("kind", kind)
        .eq("is_active", true)
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      const today = localDateKey();
      return ((data || []) as DiscoveryTile[]).filter((tile) => isTileVisible(tile, today));
    },
    staleTime: 5 * 60 * 1000,
  });
