import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireStaff, serviceClient } from "../_shared/caller.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY missing");

    // Public homepage spotlight captions: product chosen by id, fixed prompt,
    // cached server-side so each product version is generated at most once.
    if (body?.mode === "spotlight") return await spotlightCaption(String(body?.product_id || ""), LOVABLE_API_KEY);

    const caller = await requireStaff(req);
    if (caller instanceof Response) return caller;

    const clip = (v: unknown, n = 6000) => (typeof v === "string" ? v.slice(0, n) : v == null ? "" : String(v).slice(0, n));
    const mode = clip(body?.mode, 40);
    const title = clip(body?.title, 500);
    const description = clip(body?.description, 8000);
    const tone = clip(body?.tone, 300);
    const instruction = clip(body?.instruction, 4000);
    const currentPrompt = clip(body?.currentPrompt, 6000);
    const category = clip(body?.category, 200);
    const field = clip(body?.field, 40);

    const styleHint = tone || "engaging, clear, benefit-focused, no marketplace branding (do NOT mention Amazon)";

    let sys = "";
    let userMsg = "";

    if (mode === "image_prompt") {
      sys = `You write professional image-generation prompts for AI product photography. Output ONLY the final prompt as one paragraph of plain text — no preamble, no quotes, no markdown, no numbering. Always include: clean studio lighting, true-to-life colors, sharp focus, centered composition, e-commerce hero shot. Avoid mentioning marketplaces (Amazon etc.).`;
      userMsg = `Write a polished image-enhancement prompt for this product.\nProduct title: ${title || ""}\nCategory: ${category || ""}\n${currentPrompt ? `Existing draft prompt: ${currentPrompt}\n` : ""}User instruction / desired changes: ${instruction || "Make it look premium and professional"}\n\nReturn the final prompt only.`;
    } else if (mode === "video_prompt") {
      sys = `You write cinematic AI video-generation prompts for product reels and stories. Output ONLY the final prompt as one paragraph of plain text — no preamble, no quotes, no markdown, no numbering. Focus on camera motion, lighting mood, product showcase, and emotional tone. Avoid mentioning marketplaces (Amazon etc). Keep it vivid and under 300 words.`;
      userMsg = `Write a cinematic video prompt for this product.\nProduct title: ${title || ""}\nCategory: ${category || ""}\nVideo style: ${tone || "cinematic product showcase"}\n${currentPrompt ? `Existing draft prompt: ${currentPrompt}\n` : ""}User instruction / desired changes: ${instruction || "Make it cinematic and engaging"}\n\nReturn the final prompt only.`;
    } else if (mode === "caption_rewrite") {
      sys = `You rewrite social-media post captions for an affiliate deals site. Keep it punchy, native to the platform, no link mentions (use "Comment for more info" style CTAs). Output ONLY the rewritten caption text, no preamble.`;
      userMsg = `Rewrite this caption.\nProduct: ${title || ""}\nCurrent caption: ${currentPrompt || description || ""}\nUser instruction: ${instruction || "Polish and make more engaging"}`;
    } else if (mode === "brief_all") {
      sys = `You are a social-media strategist for an affiliate deals site. Given a product, output a compact JSON campaign brief. Output ONLY minified JSON, no markdown, no code fences, keys: hook (one of: Question, Bold claim, Price drop, Curiosity gap, Trend hijack, Problem→solution), tone (one of: Friendly, Premium, Funny, Hype, Authoritative, Minimal), audience (short phrase), sellingPoints (3-5 punchy comma-separated benefits, no numbering), cta (short call-to-action), hashtags (5-8 space-separated #tags, no commas), urgency (one of: None, Limited stock, Today only, Lightning deal, Ends soon). No commentary.`;
      userMsg = `Product title: ${title || ""}\nCategory: ${category || ""}\nDescription: ${description || ""}\n${instruction ? `Extra instruction: ${instruction}` : ""}`;
    } else if (mode === "brief_field") {
      const f = (field || "").toString();
      const fieldGuides: Record<string, string> = {
        hook: "Return ONE hook type from: Question, Bold claim, Price drop, Curiosity gap, Trend hijack, Problem→solution. Output ONLY the label.",
        tone: "Return ONE tone from: Friendly, Premium, Funny, Hype, Authoritative, Minimal. Output ONLY the label.",
        audience: "Return a short target-audience phrase (max 10 words). No quotes, no preamble.",
        sellingPoints: "Return 3-5 punchy benefit phrases separated by commas. No numbering, no preamble.",
        cta: "Return a single short call-to-action sentence (max 12 words). No quotes.",
        hashtags: "Return 5-8 space-separated hashtags starting with #. No commas, no preamble.",
        urgency: "Return ONE from: None, Limited stock, Today only, Lightning deal, Ends soon. Output ONLY the label.",
      };
      sys = `You write concise social-media campaign brief fields. ${fieldGuides[f] || "Return one short line, plain text only."}`;
      userMsg = `Field: ${f}\nProduct title: ${title || ""}\nCategory: ${category || ""}\nDescription: ${description || ""}\n${instruction ? `Instruction: ${instruction}` : ""}`;
    } else {
      const target = mode === "title" ? "title" : "description";
      sys = `You rewrite product ${target}s for an affiliate deals site. Make it original (no copy from source), avoid trademark/marketplace mentions, keep it factual, no emojis spam. Return ONLY the rewritten ${target} as plain text, no quotes, no preamble. CRITICAL: If the user instruction specifies a length, word count, sentence count, or asks for shorter/longer/concise/brief output, you MUST strictly follow that length requirement — it overrides any default length guidance.`;
      const hasInstruction = instruction && instruction.trim().length > 0;
      const lengthHint = hasInstruction
        ? `Follow the user instruction below EXACTLY, especially regarding length/brevity.`
        : `Use 2-4 short sentences. Highlight key features/benefits.`;
      userMsg = mode === "title"
        ? `Rewrite this product title to be concise (max 90 chars), SEO-friendly, ${styleHint}.${hasInstruction ? `\nUser instruction (must follow): ${instruction}` : ""}\n\nOriginal title: ${title || ""}\n${description ? `Context: ${description}` : ""}`
        : `Rewrite this product description. ${lengthHint} Style: ${styleHint}.${hasInstruction ? `\nUser instruction (MUST follow exactly, including any length requirement): ${instruction}` : ""}\n\nTitle: ${title || ""}\nOriginal description: ${description || ""}`;
    }

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: sys },
          { role: "user", content: userMsg },
        ],
      }),
    });

    if (!resp.ok) {
      const t = await resp.text();
      console.error("AI gateway error:", resp.status, t);
      const status = resp.status === 429 || resp.status === 402 ? resp.status : 500;
      return new Response(JSON.stringify({ error: status === 429 ? "Rate limit" : status === 402 ? "Out of credits" : "AI error" }), {
        status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const data = await resp.json();
    let text = data?.choices?.[0]?.message?.content?.trim() || "";
    text = text.replace(/^["'`]+|["'`]+$/g, "").trim();
    return new Response(JSON.stringify({ result: text }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

const SPOTLIGHT_INSTRUCTION = "Write one short editorial spotlight caption of 6 to 10 words for this product. Express its actual purpose or style using only facts in its title and description. No pricing, invented benefits, superlatives, hashtags, calls to action, quotes or preamble. Return the caption only.";

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function spotlightCaption(productId: string, apiKey: string) {
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  if (!/^[0-9a-f-]{36}$/i.test(productId)) return reply({ error: "product_id required" }, 400);
  const db = serviceClient();
  const { data: product } = await db
    .from("products")
    .select("id, title, short_description, full_description, is_hidden")
    .eq("id", productId)
    .maybeSingle();
  if (!product || product.is_hidden) return reply({ result: "" });
  const desc = String(product.full_description || product.short_description || "").trim().slice(0, 4000);
  const hash = await sha256(`${product.title}\n${desc}`);
  const { data: cached } = await db
    .from("product_spotlight_captions")
    .select("caption, content_hash")
    .eq("product_id", productId)
    .maybeSingle();
  if (cached && cached.content_hash === hash) return reply({ result: cached.caption });

  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-3-flash-preview",
      messages: [
        { role: "system", content: "You write short, factual editorial captions for products. Return ONLY the caption as plain text." },
        { role: "user", content: `${SPOTLIGHT_INSTRUCTION}\n\nTitle: ${product.title}\nDescription: ${desc}` },
      ],
    }),
  });
  if (!resp.ok) {
    console.error("spotlight caption AI error", resp.status);
    return reply({ result: cached?.caption || "" });
  }
  const data = await resp.json();
  const caption = String(data?.choices?.[0]?.message?.content || "").trim().replace(/^["'`]+|["'`]+$/g, "").slice(0, 200);
  if (caption) {
    await db.from("product_spotlight_captions").upsert({ product_id: productId, content_hash: hash, caption, created_at: new Date().toISOString() });
  }
  return reply({ result: caption });
}
