// Shared caller identification for edge functions.
// Every function that spends paid AI/scraping credits or writes with the
// service role must call one of the require* helpers before doing work.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

export type Caller = {
  /** true when called server-to-server with the service role key */
  internal: boolean;
  userId: string | null;
  isAdmin: boolean;
  isSubadmin: boolean;
};

const jsonResp = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

let cachedAdmin: SupabaseClient | null = null;
export function serviceClient(): SupabaseClient {
  if (!cachedAdmin) {
    cachedAdmin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });
  }
  return cachedAdmin;
}

function bearer(req: Request): string {
  const h = req.headers.get("Authorization") || "";
  return h.replace(/^Bearer\s+/i, "").trim();
}

export async function identifyCaller(req: Request): Promise<Caller> {
  const token = bearer(req);
  const none: Caller = { internal: false, userId: null, isAdmin: false, isSubadmin: false };
  if (!token) return none;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (serviceKey && token === serviceKey) return { internal: true, userId: null, isAdmin: true, isSubadmin: false };
  const admin = serviceClient();
  const { data, error } = await admin.auth.getUser(token);
  const userId = data?.user?.id ?? null;
  if (error || !userId) return none;
  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", userId);
  const list = (roles ?? []).map((r: { role: string }) => r.role);
  return { internal: false, userId, isAdmin: list.includes("admin"), isSubadmin: list.includes("subadmin") };
}

/** Any signed-in user (or an internal server call). */
export async function requireUser(req: Request): Promise<Caller | Response> {
  const c = await identifyCaller(req);
  if (!c.internal && !c.userId) return jsonResp({ error: "Please sign in to use this feature." }, 401);
  return c;
}

/** Admins, shop admins (subadmins) or internal server calls. */
export async function requireStaff(req: Request): Promise<Caller | Response> {
  const c = await identifyCaller(req);
  if (!c.internal && !c.userId) return jsonResp({ error: "Please sign in to use this feature." }, 401);
  if (!c.internal && !c.isAdmin && !c.isSubadmin) return jsonResp({ error: "Admin or shop access required." }, 403);
  return c;
}

/** Admins or internal server calls only. */
export async function requireAdmin(req: Request): Promise<Caller | Response> {
  const c = await identifyCaller(req);
  if (!c.internal && !c.userId) return jsonResp({ error: "Please sign in to use this feature." }, 401);
  if (!c.isAdmin) return jsonResp({ error: "Admin access required." }, 403);
  return c;
}

const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i;

function isPrivateIp(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    const [a, b] = h.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (h.includes(":")) {
    const l = h.toLowerCase();
    return l === "::1" || l === "::" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80") || l.startsWith("::ffff:");
  }
  return false;
}

/**
 * Returns a normalised URL when it is a public http(s) address, otherwise null.
 * Blocks localhost, private/link-local networks and non-standard ports so
 * caller-supplied URLs cannot be used to reach internal services.
 */
export function safePublicUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (s.startsWith("data:image/")) return s.length < 15_000_000 ? s : null;
  let u: URL;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== "80" && u.port !== "443") return null;
  const host = u.hostname.toLowerCase();
  if (!host || PRIVATE_HOST.test(host) || isPrivateIp(host) || !host.includes(".")) return null;
  return u.toString();
}

/** Rejects host names that resolve to private or internal addresses. */
async function resolvesPublic(url: string): Promise<boolean> {
  const host = new URL(url).hostname.replace(/^\[|\]$/g, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) return !isPrivateIp(host);
  const resolve = (Deno as any).resolveDns as undefined | ((h: string, t: string) => Promise<string[]>);
  if (typeof resolve !== "function") return true;
  const addrs: string[] = [];
  for (const type of ["A", "AAAA"]) {
    try { addrs.push(...await resolve(host, type)); } catch { /* no record of this type */ }
  }
  return addrs.every((a) => !isPrivateIp(a));
}

/** fetch() that only follows redirects to public addresses. */
export async function safeFetch(rawUrl: string, init: RequestInit = {}, maxRedirects = 4): Promise<Response> {
  let url = safePublicUrl(rawUrl);
  if (!url) throw new Error("That address is not allowed.");
  if (url.startsWith("data:")) return await fetch(url);
  for (let i = 0; i <= maxRedirects; i++) {
    if (!(await resolvesPublic(url))) throw new Error("That address is not allowed.");
    const res = await fetch(url, { ...init, redirect: "manual" });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      const next = safePublicUrl(new URL(res.headers.get("location")!, url).toString());
      if (!next) throw new Error("Redirect to a disallowed address.");
      url = next;
      continue;
    }
    return res;
  }
  throw new Error("Too many redirects.");
}

/** Only keep plain user/assistant chat turns with bounded text. */
export function sanitizeChatHistory(raw: unknown, maxTurns = 20, maxChars = 4000): { role: "user" | "assistant"; content: string }[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-maxTurns)
    .map((m) => ({ role: m.role, content: String(m.content).slice(0, maxChars) }));
}
