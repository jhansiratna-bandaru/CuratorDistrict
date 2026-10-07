// Search royalty-free music from Pixabay. API key stored in admin_settings (key: pixabay_api_key).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action || "search";

    const { data: keyRow } = await admin
      .from("admin_settings")
      .select("value")
      .eq("key", "pixabay_api_key")
      .maybeSingle();
    const apiKey = (keyRow?.value || Deno.env.get("PIXABAY_API_KEY") || "").trim();

    if (action === "test") {
      if (!apiKey) return json({ ok: false, error: "No Pixabay API key saved" });
      const r = await fetch(`https://pixabay.com/api/?key=${apiKey}&per_page=3`);
      return json({ ok: r.ok, status: r.status });
    }

    if (!apiKey) {
      return json({ success: false, message: "Pixabay API key not configured. Open Admin → Integrations." }, 400);
    }

    const q = String(body.q || "").trim();
    const page = Number(body.page || 1);
    const per_page = Math.min(Number(body.per_page || 24), 50);

    // Pixabay music endpoint
    const url = new URL("https://pixabay.com/api/audio/");
    url.searchParams.set("key", apiKey);
    url.searchParams.set("audio_type", "music");
    url.searchParams.set("per_page", String(per_page));
    url.searchParams.set("page", String(page));
    url.searchParams.set("safesearch", "true");
    if (q) url.searchParams.set("q", q);

    const r = await fetch(url.toString());
    const txt = await r.text();
    if (!r.ok) {
      const msg =
        r.status === 403 || r.status === 401
          ? "Pixabay denied access to the music API. Their audio endpoint requires an approved key — check/replace your Pixabay API key in Admin → Integrations, or upload tracks to your own music library instead."
          : `Pixabay error (${r.status}): ${txt.slice(0, 200)}`;
      return json({ success: false, tracks: [], message: msg }, 200);
    }
    const data = JSON.parse(txt);
    const tracks = (data.hits || []).map((h: any) => ({
      external_id: String(h.id),
      title: h.title || h.tags || "Untitled",
      artist: h.user || "Pixabay",
      audio_url: h.audio || h.url,
      preview_url: h.preview || h.audio,
      duration_seconds: h.duration || null,
      tags: typeof h.tags === "string" ? h.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : [],
      source: "pixabay",
    }));

    return json({ success: true, tracks, total: data.totalHits || tracks.length });
  } catch (e: any) {
    console.error(e);
    return json({ success: false, message: e?.message || String(e) }, 500);
  }
});

function json(body: any, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
