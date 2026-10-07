import { createClient } from "@supabase/supabase-js";
import type { ToolContext } from "@lovable.dev/mcp-js";

type RuntimeGlobals = typeof globalThis & {
  Deno?: { env?: { get?: (name: string) => string | undefined } };
  process?: { env?: Record<string, string | undefined> };
};

function runtimeEnv(name: string): string | undefined {
  const runtime = globalThis as RuntimeGlobals;
  return runtime.Deno?.env?.get?.(name) ?? runtime.process?.env?.[name];
}

function configuredEnv(names: readonly string[]): string | undefined {
  for (const name of names) {
    const value = runtimeEnv(name)?.trim();
    if (value) return value;
  }
  return undefined;
}

export function supabaseProjectUrl(): string {
  const url = configuredEnv(["SUPABASE_URL", "VITE_SUPABASE_URL"]);
  if (!url) throw new Error("SUPABASE_URL (or VITE_SUPABASE_URL) is required");
  return url.replace(/\/+$/, "");
}

export function supabasePublishableKey(): string {
  const direct = configuredEnv(["SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY"]);
  if (direct) return direct;
  const keyset = runtimeEnv("SUPABASE_PUBLISHABLE_KEYS");
  if (keyset) {
    try {
      const parsed: unknown = JSON.parse(keyset);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const keys = parsed as Record<string, unknown>;
        const key = [keys.default, ...Object.values(keys)]
          .find((v): v is string => typeof v === "string" && v.trim().startsWith("sb_publishable_"))
          ?.trim();
        if (key) return key;
      }
    } catch {
      // fall through to legacy names
    }
  }
  const legacy = configuredEnv(["SUPABASE_ANON_KEY", "VITE_SUPABASE_ANON_KEY"]);
  if (legacy) return legacy;
  throw new Error("SUPABASE_PUBLISHABLE_KEY, SUPABASE_PUBLISHABLE_KEYS, or SUPABASE_ANON_KEY is required");
}

/** Client bound to the signed-in MCP caller — RLS runs as that user. */
export function supabaseForUser(ctx: ToolContext) {
  const token = ctx.getToken();
  if (!token) throw new Error("supabaseForUser requires a verified OAuth token");
  return createClient(supabaseProjectUrl(), supabasePublishableKey(), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Call one of the app's edge functions as the signed-in caller. */
export async function invokeFunction<T = any>(
  ctx: ToolContext,
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const token = ctx.getToken();
  const res = await fetch(`${supabaseProjectUrl()}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: supabasePublishableKey(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = { raw: text };
  }
  if (!res.ok) {
    throw new Error(parsed?.error || parsed?.message || `${name} failed (${res.status})`);
  }
  return parsed as T;
}

export type ShopContext = {
  userId: string;
  role: "admin" | "subadmin";
  ownerId: string | null;
  shopName: string | null;
  associateTag: string | null;
};

/**
 * Resolve who the caller is, which shop their products belong to and which
 * Amazon associate tag should be stamped on their affiliate links.
 */
export async function resolveShopContext(ctx: ToolContext, shopSlug?: string): Promise<ShopContext> {
  const userId = ctx.getUserId();
  if (!userId) throw new Error("Not authenticated");
  const supabase = supabaseForUser(ctx);

  const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  const roleList = (roles || []).map((r: any) => r.role as string);
  const isAdmin = roleList.includes("admin");
  const isSub = roleList.includes("subadmin");
  if (!isAdmin && !isSub) {
    throw new Error("This account is not a Curator District admin or curator. Ask an admin for access.");
  }

  let ownerId: string | null = null;
  let shopName: string | null = null;
  let tag: string | null = null;

  if (shopSlug && isAdmin) {
    const { data } = await supabase
      .from("subadmin_profiles")
      .select("user_id, display_name, amazon_tag")
      .ilike("shop_slug", shopSlug)
      .maybeSingle();
    if (!data) throw new Error(`No shop found with slug "${shopSlug}"`);
    ownerId = data.user_id as string;
    shopName = data.display_name as string;
    tag = (data.amazon_tag as string) || null;
  } else {
    const { data: own } = await supabase
      .from("subadmin_profiles")
      .select("user_id, display_name, amazon_tag")
      .eq("user_id", userId)
      .maybeSingle();
    if (own) {
      ownerId = own.user_id as string;
      shopName = own.display_name as string;
      tag = (own.amazon_tag as string) || null;
    } else if (isAdmin) {
      const { data: house } = await supabase
        .from("subadmin_profiles")
        .select("user_id, display_name, amazon_tag")
        .ilike("shop_slug", "%nyrahomeco%")
        .maybeSingle();
      if (house) {
        ownerId = house.user_id as string;
        shopName = house.display_name as string;
        tag = (house.amazon_tag as string) || null;
      }
    }
  }

  if (!tag) {
    const { data: setting } = await supabase
      .from("admin_settings")
      .select("value")
      .eq("key", "amazon_associate_tag")
      .maybeSingle();
    tag = (setting?.value as string) || null;
  }

  return {
    userId,
    role: isAdmin ? "admin" : "subadmin",
    ownerId,
    shopName,
    associateTag: tag,
  };
}

/** Rewrite an Amazon affiliate URL so it carries the shop's associate tag. */
export function rewriteAffiliateTag(url: string, tag: string | null): string {
  if (!url || !tag) return url;
  try {
    const u = new URL(url);
    if (!/amazon\.|amzn\./i.test(u.hostname)) return url;
    u.searchParams.set("tag", tag);
    return u.toString();
  } catch {
    return url;
  }
}

export const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
