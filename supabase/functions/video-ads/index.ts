// Seller "Make video ads" flow + admin approval. Every write happens here with the service role;
// sellers can only touch their own runs, and nothing renders until the admin approves voice credits.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { requireStaff, serviceClient, type Caller } from "../_shared/caller.ts";
import { enforceMaintenance } from "../_shared/maintenance.ts";
import { aiFetch } from "../_shared/ai-fetch.ts";
import {
  ANGLE_LIBRARY, DEFAULT_PICKED, FACE_CONSENT_TEXT, MAX_CUSTOM, MAX_PICKED, MAX_REMAKES, SCRIPT_WORDS,
  VOICE_CONSENT_TEXT, angleLabel, buildBrief, cleanSuggestions, estimateVoiceCredits, parseJsonReply,
  photosProblem, scriptProblem, type Brief, type Script,
} from "../_shared/video-ads.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const fail = (message: string, status = 400) => json({ success: false, message }, status);

const db = () => serviceClient();
const AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const AI_MODEL = "google/gemini-3-flash-preview";
const AI_AVATARS = new Set(["creator_1", "creator_2", "creator_3"]);

async function ai(system: string, user: string): Promise<unknown> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) throw new Error("AI is not configured.");
  const resp = await aiFetch(AI_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: AI_MODEL, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
  }, { label: "video-ads" });
  if (!resp.ok) throw new Error("The writing service is busy. Please try again in a minute.");
  const data = await resp.json();
  return parseJsonReply(String(data?.choices?.[0]?.message?.content || ""));
}

/** Loads a run the caller may act on (owner, or admin). */
async function loadRun(c: Caller, runId: string) {
  if (!runId) return null;
  const { data } = await db().from("video_ad_runs").select("*").eq("id", runId).maybeSingle();
  if (!data) return null;
  if (!c.isAdmin && data.seller_id !== c.userId) return null;
  return data;
}

async function loadItem(c: Caller, itemId: string) {
  if (!itemId) return null;
  const { data: item } = await db().from("video_ad_items").select("*").eq("id", itemId).maybeSingle();
  if (!item) return null;
  const run = await loadRun(c, item.run_id);
  return run ? { item, run } : null;
}

/** A seller-uploaded path must sit in that seller's own private folder. */
const ownPath = (sellerId: string, p: unknown) =>
  typeof p === "string" && p.startsWith(`${sellerId}/`) && !p.includes("..") && p.length < 400;

function briefText(b: Brief) {
  return `Name: ${b.name}\nLooks like: ${b.appearance}\nReal benefits: ${b.benefits.length ? b.benefits.join("; ") : "not provided"}\nMade for: ${b.buyer}\nPrice band: ${b.price_band}`;
}

const SUGGEST_SYSTEM = `You pick advertising angles (reasons to buy) for one product, for short UGC-style video ads.
Allowed angle keys (use ONLY these): ${ANGLE_LIBRARY.map((a) => `${a.key} (${a.label})`).join(", ")}.
Rules: suggest an angle ONLY if the product brief honestly supports it. Never use a benefit, result, price, discount or claim that is not in the brief. health_wellness only if the brief states a real health benefit. upgrade_luxury never for baby or kids products. Rank best first, 6 to 8 angles.
Each card_text is ONE short line in plain friendly words (max 8 words), specific to this product, no hype, no colons, periods or dashes.
If research on what is working for similar products is given, rank angles that perform there higher (still only if honest for THIS product) and say why in "why" (one short line, plain words). Without research, "why" explains the reason to buy.
Reply with JSON only: [{"angle_type":"time_saver","card_text":"Saves you the salon trip","why":"Busy buyers respond to time saved"}]`;

const SCRIPT_SYSTEM = `You write one 30–45 second UGC video ad script for ONE angle of ONE product.
Spoken total must be ${SCRIPT_WORDS.min}–${SCRIPT_WORDS.max} words (natural speaking speed; it will never be sped up).
Structure: hook (said in the first 2 seconds) → 2–3 short talking-head lines → 2–4 showcase beats (each: a spoken line + the shot showing the REAL product, hands or product close-ups only, real home settings, phone-shot look) → one soft call to action (no urgency, no discount, no price).
Write for the ear, like a friend talking: short sentences, no hype words, no emojis. Use ONLY benefits in the brief. Never invent prices, results, discounts or reviews.
If hook patterns that work for similar products are given, flip the best one into a brand-new hook for THIS product: keep the structure, change every word. Never copy any line.
caption: an Instagram caption under 60 words with 3 hashtags. accent_word: ONE word from the hook to show in yellow cursive.
Reply with JSON only: {"hook":"","lines":["",""],"beats":[{"line":"","shot":""}],"cta":"","caption":"","accent_word":""}`;

// ---------- Research agent: what is working now for the same / similar products ----------
type Research = { patterns: { angle_type: string; hook_pattern: string; why: string }[]; sources: { title: string; url: string }[] };

async function webSearch(query: string, limit = 6) {
  const key = Deno.env.get("FIRECRAWL_API_KEY");
  if (!key) return [];
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const resp = await fetch("https://api.firecrawl.dev/v1/search", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, limit }),
      signal: ctrl.signal,
    });
    if (!resp.ok) return [];
    const data = await resp.json();
    return (data.data || []).map((r: any) => ({
      title: String(r.title || "").slice(0, 160), url: String(r.url || ""), text: String(r.description || r.markdown || "").slice(0, 700),
    })).filter((r: any) => r.url);
  } catch { return []; } finally { clearTimeout(t); }
}

const RESEARCH_SYSTEM = `You study what short-form video ads are working right now for one product type, from search results.
Output the angles and HOOK PATTERNS (structures, not wording) that perform for the same or similar products.
A hook pattern is a reusable shape like "I stopped [old habit] after trying this" — never copy anyone's exact lines.
Use only these angle keys: ${ANGLE_LIBRARY.map((a) => a.key).join(", ")}.
Reply with JSON only: {"patterns":[{"angle_type":"","hook_pattern":"","why":"one short line on why it works"}]} (3–8 patterns).`;

/** Searches for viral ads of the same / similar products and boils them down to angle + hook patterns. Empty when not configured. */
async function research(brief: Brief): Promise<Research> {
  const topic = brief.name.split(/\s+/).slice(0, 6).join(" ");
  const results = [
    ...(await webSearch(`${topic} viral TikTok ad hook`)),
    ...(await webSearch(`${topic} UGC ad Instagram reels best performing`)),
  ].slice(0, 10);
  if (!results.length) return { patterns: [], sources: [] };
  const out = await ai(RESEARCH_SYSTEM, `${briefText(brief)}\n\nSearch results:\n${results.map((r, i) => `[${i + 1}] ${r.title}\n${r.text}`).join("\n\n")}`) as any;
  const patterns = (Array.isArray(out?.patterns) ? out.patterns : [])
    .filter((p: any) => ANGLE_LIBRARY.some((a) => a.key === p?.angle_type) && p?.hook_pattern)
    .slice(0, 8)
    .map((p: any) => ({ angle_type: String(p.angle_type), hook_pattern: String(p.hook_pattern).slice(0, 140), why: String(p.why || "").slice(0, 140) }));
  return { patterns, sources: results.map((r) => ({ title: r.title, url: r.url })) };
}

function researchText(r: Research | undefined, angleType?: string) {
  const list = (r?.patterns || []).filter((p) => !angleType || p.angle_type === angleType);
  if (!list.length) return "";
  return `\nWhat is working now for similar products (patterns only, flip them into new words, never copy):\n${list.map((p) => `- ${p.angle_type}: "${p.hook_pattern}" — ${p.why}`).join("\n")}`;
}

async function writeScript(brief: Brief, angle: { angle_type: string; card_text: string }, found?: Research): Promise<Script> {
  let last = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const out = await ai(
      SCRIPT_SYSTEM,
      `${briefText(brief)}\nAngle: ${angleLabel(angle.angle_type)} — "${angle.card_text}"${researchText(found, angle.angle_type)}${last ? `\nYour last try failed this check: ${last}. Fix it.` : ""}`,
    ) as Script | null;
    const problem = scriptProblem(out);
    if (!problem) return out as Script;
    last = problem;
  }
  throw new Error(`Could not write a script that fits 30–45 seconds for "${angle.card_text}". Please try again.`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const restricted = await enforceMaintenance(req);
  if (restricted) return restricted;
  const caller = await requireStaff(req);
  if (caller instanceof Response) return caller;
  const c = caller;
  if (!c.userId && !c.isAdmin) return fail("Please sign in.", 401);

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    // ---------- 1. Product ----------
    if (action === "create_run") {
      const productId = String(body.product_id || "");
      const { data: product } = await db().from("products")
        .select("id, owner_id, title, short_description, full_description, image_url, image_urls")
        .eq("id", productId).maybeSingle();
      if (!product || (!c.isAdmin && product.owner_id !== c.userId)) return fail("Pick one of your own products.", 404);
      const listingPhotos = [product.image_url, ...(product.image_urls || [])].filter((u: unknown) => typeof u === "string" && u);
      const uploads = (Array.isArray(body.photo_paths) ? body.photo_paths : []).filter((p: unknown) => ownPath(c.userId!, p));
      const photos = Array.from(new Set([...listingPhotos, ...uploads])).slice(0, 5) as string[];
      const brief = buildBrief(product, body.brief || {});
      const { data: run, error } = await db().from("video_ad_runs").insert({
        seller_id: c.userId ?? product.owner_id, product_id: product.id, brief, photo_paths: photos, status: "draft",
      }).select("*").single();
      if (error) throw error;
      return json({ success: true, run, photo_problem: photosProblem(photos.length) });
    }

    if (action === "update_brief") {
      const run = await loadRun(c, String(body.run_id || ""));
      if (!run || !["draft", "angles"].includes(run.status)) return fail("This run can no longer be edited.", 404);
      const brief = buildBrief({ title: run.brief?.name }, { ...run.brief, ...(body.brief || {}) });
      const extra = (Array.isArray(body.photo_paths) ? body.photo_paths : []).filter((p: unknown) => ownPath(run.seller_id, p));
      const photos = Array.from(new Set([...(run.photo_paths || []), ...extra])).slice(0, 5);
      await db().from("video_ad_runs").update({ brief, photo_paths: photos }).eq("id", run.id);
      return json({ success: true, brief, photo_paths: photos, photo_problem: photosProblem(photos.length) });
    }

    // ---------- 2. Angles ----------
    if (action === "suggest_angles") {
      const run = await loadRun(c, String(body.run_id || ""));
      if (!run || !["draft", "angles"].includes(run.status)) return fail("Run not found.", 404);
      const problem = photosProblem((run.photo_paths || []).length);
      if (problem) return fail(problem);
      if (!(run.brief?.benefits || []).length) return fail("Add at least one real benefit so we only say true things.");
      // Research agent runs only when the seller ticks the box.
      const found: Research = body.use_research === true
        ? await research(run.brief).catch(() => ({ patterns: [], sources: [] }))
        : { patterns: [], sources: [] };
      await db().from("video_ad_runs").update({ research: found }).eq("id", run.id);
      const suggestions = cleanSuggestions(await ai(SUGGEST_SYSTEM, briefText(run.brief) + researchText(found)));
      if (!suggestions.length) return fail("We couldn't find honest angles yet. Add more detail about what your product does.");
      await db().from("video_ad_items").delete().eq("run_id", run.id).eq("status", "suggested");
      const rows = suggestions.map((s, i) => ({ run_id: run.id, ...s, rank: i + 1, picked: i < DEFAULT_PICKED }));
      const { data: items, error } = await db().from("video_ad_items").insert(rows).select("*");
      if (error) throw error;
      await db().from("video_ad_runs").update({ status: "angles" }).eq("id", run.id);
      return json({ success: true, items, researched: found.patterns.length > 0 });
    }

    if (action === "set_angles") {
      const run = await loadRun(c, String(body.run_id || ""));
      if (!run || run.status !== "angles") return fail("Run not found.", 404);
      const picks: Record<string, boolean> = body.picks || {};
      const custom = (Array.isArray(body.custom) ? body.custom : [])
        .map((t: unknown) => String(t || "").trim().slice(0, 90)).filter(Boolean);
      if (custom.length > MAX_CUSTOM) return fail(`Add up to ${MAX_CUSTOM} of your own angles.`);
      const { data: items } = await db().from("video_ad_items").select("id, custom").eq("run_id", run.id);
      const pickedCount = (items || []).filter((i: any) => !i.custom && picks[i.id]).length + custom.length;
      if (pickedCount < 1 || pickedCount > MAX_PICKED) return fail(`Pick between 1 and ${MAX_PICKED} angles.`);
      for (const it of items || []) {
        if (it.custom) continue;
        await db().from("video_ad_items").update({ picked: Boolean(picks[it.id]) }).eq("id", it.id);
      }
      await db().from("video_ad_items").delete().eq("run_id", run.id).eq("custom", true);
      if (custom.length) {
        await db().from("video_ad_items").insert(custom.map((t: string, i: number) => ({
          run_id: run.id, angle_type: "custom", card_text: t, rank: 100 + i, picked: true, custom: true,
        })));
      }
      await db().from("video_ad_runs").update({ status: "setup" }).eq("id", run.id);
      return json({ success: true, picked: pickedCount });
    }

    // ---------- 3. Face & voice, then submit ----------
    if (action === "submit") {
      const run = await loadRun(c, String(body.run_id || ""));
      if (!run || run.status !== "setup") return fail("Run not found.", 404);
      const face = String(body.face_choice || "");
      const voice = String(body.voice_choice || "stock");
      if (!["own", "ai_creator", "none"].includes(face)) return fail("Choose who is on camera.");
      if (!["stock", "own_recording", "clone"].includes(voice)) return fail("Choose a voice.");
      if (face === "ai_creator" && !AI_AVATARS.has(String(body.avatar_id || ""))) return fail("Pick an AI creator.");
      if (face === "own" && !ownPath(run.seller_id, body.face_asset_path)) return fail("Upload a photo or short selfie clip of yourself.");
      if (face === "own" && body.face_consent !== true) return fail("Please tick the face consent box.");
      if (voice === "clone" && body.voice_consent !== true) return fail("Please tick the voice consent box.");
      if (voice === "own_recording") return fail("Recording your own voice is coming soon. Please pick the natural AI voice for now.");

      if (face === "own" || voice === "clone") {
        const consent = [face === "own" ? FACE_CONSENT_TEXT : "", voice === "clone" ? VOICE_CONSENT_TEXT : ""].filter(Boolean).join(" ");
        const { error } = await db().from("video_ad_consents").insert({
          seller_id: run.seller_id, run_id: run.id, face_consent: face === "own", voice_consent: voice === "clone", consent_text: consent,
        });
        if (error) throw error;
      }

      const { data: picked } = await db().from("video_ad_items").select("*").eq("run_id", run.id).eq("picked", true).order("rank");
      if (!picked?.length) return fail("Pick at least one angle first.");
      const scripts: Script[] = [];
      for (const it of picked) {
        const s = await writeScript(run.brief, it, run.research || undefined);
        scripts.push(s);
        await db().from("video_ad_items").update({ script: s, caption: s.caption, status: "scripted" }).eq("id", it.id);
      }
      await db().from("video_ad_items").delete().eq("run_id", run.id).eq("picked", false);
      await db().from("video_ad_runs").update({
        face_choice: face, avatar_id: face === "ai_creator" ? String(body.avatar_id) : null,
        face_asset_path: face === "own" ? String(body.face_asset_path) : null,
        voice_choice: voice, music: body.music === "soft" ? "soft" : "none",
        voice_credit_estimate: estimateVoiceCredits(scripts), status: "awaiting_approval",
      }).eq("id", run.id);
      return json({ success: true, status: "awaiting_approval", videos: picked.length });
    }

    // ---------- 4. Review & post (seller) ----------
    if (action === "approve" || action === "edit_caption" || action === "remake" || action === "mark_posted") {
      const found = await loadItem(c, String(body.item_id || ""));
      if (!found) return fail("Video not found.", 404);
      const { item } = found;
      if (action === "edit_caption") {
        if (!["ready", "approved"].includes(item.status)) return fail("This video can't be edited now.");
        await db().from("video_ad_items").update({ caption: String(body.caption || "").slice(0, 2200) }).eq("id", item.id);
        return json({ success: true });
      }
      if (action === "approve") {
        if (item.status !== "ready") return fail("Only a finished, checked video can be approved.");
        await db().from("video_ad_items").update({ status: "approved" }).eq("id", item.id);
        return json({ success: true });
      }
      if (action === "remake") {
        if (item.status !== "ready") return fail("Only a finished video can be re-made.");
        if (item.remake_count >= MAX_REMAKES) return fail("You've used your re-make for this video. Start a new run for more.");
        await db().from("video_ad_items").update({
          status: "queued", remake_count: item.remake_count + 1, qa: null, qa_notes: String(body.note || "").slice(0, 500) || null,
        }).eq("id", item.id);
        return json({ success: true });
      }
      // mark_posted: only after the seller's own tap, only an approved video (FR-28).
      if (item.status !== "approved") return fail("Approve the video before posting it.");
      await db().from("video_ad_items").update({
        status: "posted", posted_at: new Date().toISOString(), posted_url: String(body.posted_url || "").slice(0, 500) || null,
      }).eq("id", item.id);
      return json({ success: true });
    }

    // ---------- Admin ----------
    if (action.startsWith("admin_")) {
      if (!c.isAdmin) return fail("Admin access required.", 403);

      if (action === "admin_list") {
        const { data: runs, error } = await db().from("video_ad_runs")
          .select("id, seller_id, product_id, status, brief, research, face_choice, voice_choice, voice_credit_estimate, voice_credits_used, created_at, video_ad_items(id, angle_type, card_text, status, video_url, cover_url, duration_seconds, qa, qa_notes, script, remake_count, posted_at, error)")
          .order("created_at", { ascending: false }).limit(100);
        if (error) throw error;
        const sellerIds = Array.from(new Set((runs || []).map((r: any) => r.seller_id)));
        const { data: shops } = sellerIds.length
          ? await db().from("subadmin_profiles").select("user_id, display_name, shop_slug").in("user_id", sellerIds)
          : { data: [] as any[] };
        return json({ success: true, runs, shops });
      }

      if (action === "admin_approve_credits") {
        const run = await loadRun(c, String(body.run_id || ""));
        if (!run || run.status !== "awaiting_approval") return fail("Nothing waiting for approval on this run.");
        await db().from("video_ad_items").update({ status: "queued" }).eq("run_id", run.id).eq("status", "scripted");
        await db().from("video_ad_runs").update({
          status: "queued", admin_approved_at: new Date().toISOString(), admin_approved_by: c.userId,
        }).eq("id", run.id);
        return json({ success: true });
      }

      if (action === "admin_cancel") {
        const run = await loadRun(c, String(body.run_id || ""));
        if (!run) return fail("Run not found.", 404);
        await db().from("video_ad_runs").update({ status: "cancelled" }).eq("id", run.id);
        await db().from("video_ad_items").update({ status: "pulled" }).eq("run_id", run.id)
          .in("status", ["suggested", "scripted", "queued"]);
        return json({ success: true });
      }

      // Human QA is mandatory (FR-25): the worker's checks only flag; a person passes it.
      if (action === "admin_qa") {
        const found = await loadItem(c, String(body.item_id || ""));
        if (!found || found.item.status !== "qa") return fail("This video is not waiting for QA.");
        const pass = body.pass === true;
        await db().from("video_ad_items").update({
          status: pass ? "ready" : "queued", qa_notes: String(body.notes || "").slice(0, 1000) || null,
          qa: { ...(found.item.qa || {}), human: { pass, at: new Date().toISOString(), by: c.userId } },
        }).eq("id", found.item.id);
        if (pass) {
          const { data: rest } = await db().from("video_ad_items").select("status").eq("run_id", found.run.id);
          if ((rest || []).every((r: any) => ["ready", "approved", "posted", "pulled"].includes(r.status))) {
            await db().from("video_ad_runs").update({ status: "review" }).eq("id", found.run.id);
          }
        }
        return json({ success: true });
      }

      if (action === "admin_retry") {
        const found = await loadItem(c, String(body.item_id || ""));
        if (!found || found.item.status !== "failed") return fail("Only a failed render can be retried.");
        await db().from("video_ad_items").update({ status: "queued", error: null }).eq("id", found.item.id);
        return json({ success: true });
      }

      // Pull any video with a problem or a false claim (A-3).
      if (action === "admin_pull") {
        const found = await loadItem(c, String(body.item_id || ""));
        if (!found) return fail("Video not found.", 404);
        await db().from("video_ad_items").update({ status: "pulled", qa_notes: String(body.notes || "").slice(0, 1000) || null }).eq("id", found.item.id);
        return json({ success: true });
      }
    }

    return fail("Unknown action.");
  } catch (e) {
    console.error("[video-ads]", e);
    return fail((e as Error).message || "Something went wrong.", 500);
  }
});
