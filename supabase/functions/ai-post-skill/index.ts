import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { aiFetch } from "../_shared/ai-fetch.ts";
import { requireStaff } from "../_shared/caller.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const caller = await requireStaff(req);
  if (caller instanceof Response) return caller;

  try {
    const { product_id, format, guidelines, slides: slideReq, extra_instruction, style_ref_count = 0 } =
      await req.json();
    const fmt = format === "carousel" ? "carousel" : "poster";
    const slideCount = fmt === "carousel" ? Math.min(10, Math.max(2, Number(slideReq) || 4)) : 1;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: product } = await supabase
      .from("products")
      .select("title, short_description, full_description, tags, categories(name), brands(name), platform_listings(price, original_price)")
      .eq("id", product_id)
      .maybeSingle();
    if (!product) return json({ success: false, message: "Product not found" }, 200);
    const p: any = product;
    const category = p.categories?.name || "";
    const brand = p.brands?.name || "";
    const description = [p.short_description, p.full_description].filter(Boolean).join("\n");

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    const sys = `You are a senior social creative director for Curator District, a curated shopping site.
You produce post creative plans as STRICT minified JSON only — no markdown, no code fences, no commentary.
Schema: {"caption": string, "slides": [{"type": "cover"|"text"|"cta"|"before_after"|"use_case", "headline": string, "body"?: string, "bullets"?: string[], "before"?: string, "after"?: string, "badge"?: string, "scene"?: string}]}
"scene" is a short photographic art direction for that slide's imagery (setting, mood, how the brand influencer interacts with the product).
Rules: never mention Amazon or any marketplace; never invent prices or discounts; on-image text must be extremely short (headlines under 8 words, body under 14 words); the caption is for Instagram and may be longer.
${
      fmt === "carousel"
        ? `Format: CAROUSEL. Return exactly ${slideCount} slides — first slide type "cover", middle slides type "text", last slide type "cta".`
        : 'Format: POSTER. Return exactly ONE slide. Choose the single best poster treatment for this product according to the master guidelines: "before_after" (fill "before" and "after"), "use_case" (fill "headline" + 3 short "bullets"), or "cover" for a hero statement.'
    }`;

    const userMsg = `MASTER SKILL GUIDELINES (the single source of truth — follow strictly):
${guidelines || "(none provided — use your best editorial judgement)"}

Requested format: ${fmt}
${style_ref_count ? `${style_ref_count} style reference image(s) will steer the visuals — write copy that suits that look.` : ""}
PRODUCT BRIEF (every slide must be specifically about THIS product — no generic lifestyle copy):
Product title: ${p.title || ""}
Brand: ${brand}
Category: ${category}
Tags: ${(p.tags || []).join(", ")}
Description: ${description.slice(0, 1500)}

Before writing, silently identify: who this product is for, the problem it solves, its 3 strongest concrete features from the description, and the setting it is used in. Use those in headlines, bullets and scenes, applying the master guidelines' structure and tone exactly.
${extra_instruction ? `Extra instruction: ${extra_instruction}` : ""}

Return the JSON now.`;

    const resp = await aiFetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "openai/gpt-6-astra",
          reasoning_effort: "low",
          messages: [
            { role: "system", content: sys },
            { role: "user", content: userMsg },
          ],
          response_format: { type: "json_object" },
        }),
      },
      { label: "ai-post-skill" },
    );

    if (!resp.ok) {
      const text = await resp.text();
      console.error("[ai-post-skill] gateway error", resp.status, text);
      return json({ success: false, message: `AI error ${resp.status}` }, 200);
    }

    const data = await resp.json();
    const raw = data?.choices?.[0]?.message?.content || "{}";
    let parsed: any = {};
    try {
      parsed = JSON.parse(raw.replace(/^```json\s*|\s*```$/g, ""));
    } catch {
      parsed = {};
    }

    const slides = Array.isArray(parsed.slides) ? parsed.slides.slice(0, 10) : [];
    return json({
      success: slides.length > 0,
      caption: typeof parsed.caption === "string" ? parsed.caption : "",
      slides,
    });
  } catch (e) {
    console.error("[ai-post-skill]", e);
    return json({ success: false, message: (e as Error).message }, 200);
  }
});
