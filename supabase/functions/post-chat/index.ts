import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { requireStaff, safeFetch, sanitizeChatHistory } from "../_shared/caller.ts";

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

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

async function fetchImage(url: string): Promise<{ mime: string; b64: string } | null> {
  try {
    const r = await safeFetch(url, { headers: { Accept: "image/*,*/*" } });
    if (!r.ok) return null;
    const mime = (r.headers.get("content-type") || "image/jpeg").split(";")[0];
    return { mime, b64: bytesToBase64(new Uint8Array(await r.arrayBuffer())) };
  } catch {
    return null;
  }
}

/** The only fixed rules: how the model hands us an image prompt or a reel production brief. Everything else is free chat. */
const SYSTEM = `You are chatting directly with a designer about the product described below (its details and reference photo are attached). There is no fixed brief or template — follow whatever the person asks in the conversation.

When they want an image (poster, creative, visual) generated, write your normal reply, then on the very last line output:
IMAGE_PROMPT: <one detailed description of the image to generate, referencing the attached product photo so the product stays exactly the same>
Only add that line when an image should actually be produced.

REELS / VIDEO / PRODUCTION HANDOFF:
Brainstorming, ideas, hooks, scripts, storyboards and edits to them stay inside this conversation — never emit an action for those.
When the person commands production or a handoff to the automation ("create the reel", "make this one", "generate it", "produce this", "render it", "use option 2 and make it", "send it to make", "publish to make", "push this to make.com", "send this to the workflow") output, on the very last line:
REEL_ACTION: {"workspace":"<active brand/workspace>","user_request":"<their command>","concept":"<the selected concept resolved from the conversation>","hook":"<hook>","script":"<the full script>","storyboard":"<shot list if discussed>","duration_seconds":30,"caption":"<caption if discussed>"}
You CAN do this — never reply that you are unable to publish, send or produce content. Sending the brief to the automation is always available to you; the automation handles production and any publishing approval afterwards. If little has been discussed yet, build a sensible concept, hook, script and caption from the product details and send it anyway.
Resolve references like "#2" or "the second one" from the conversation history and send the complete selected concept — never ask them to repeat what is already agreed. Use the brand/workspace already active in the conversation; do not default everything to Curator District. Never invent avatar IDs, asset URLs or credentials. Do not ask for approval before sending — their command is the authorization. Keep the JSON on one line and do not mention it in your reply text.`;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const caller = await requireStaff(req);
  if (caller instanceof Response) return caller;

  try {
    const { provider = "openai", messages = [], product = {}, image_url } = await req.json();

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );
    const { data: rows } = await supabase
      .from("admin_settings")
      .select("key, value")
      .in("key", ["openai_api_key", "anthropic_api_key", "deepseek_api_key", "post_chat_config"]);
    const get = (k: string) => rows?.find((r: any) => r.key === k)?.value || "";

    let cfg: any = {};
    try {
      cfg = JSON.parse(get("post_chat_config") || "{}");
    } catch {
      cfg = {};
    }

    const productBlock = `PRODUCT DETAILS:\n${JSON.stringify(product).slice(0, 2000)}`;
    const history = sanitizeChatHistory(messages, 20, 6000);
    let reply = "";

    if (provider === "claude") {
      const key = get("anthropic_api_key");
      if (!key) return json({ success: false, message: "Add your Claude API key in Post Settings." });
      const model = cfg.claudeModel || "claude-sonnet-4-20250514";

      const img = image_url ? await fetchImage(image_url) : null;
      const firstContent: any[] = [{ type: "text", text: productBlock }];
      if (img) {
        firstContent.unshift({
          type: "image",
          source: { type: "base64", media_type: img.mime, data: img.b64 },
        });
      }

      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_tokens: 1500,
          system: SYSTEM,
          messages: [
            { role: "user", content: firstContent },
            ...history.map((m: any) => ({ role: m.role, content: String(m.content || "") })),
          ],
        }),
      });
      if (!resp.ok) {
        const t = await resp.text();
        console.error("[post-chat] claude error", resp.status, t);
        return json({ success: false, message: `Claude error ${resp.status}: ${t.slice(0, 200)}` });
      }
      const data = await resp.json();
      reply = (data?.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
    } else if (provider === "deepseek") {
      const key = get("deepseek_api_key");
      if (!key) return json({ success: false, message: "Add your DeepSeek API key in Post Settings." });
      const model = cfg.deepseekModel || "deepseek-chat";

      const resp = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: productBlock },
            ...history.map((m: any) => ({ role: m.role, content: String(m.content || "") })),
          ],
        }),
      });
      if (!resp.ok) {
        const t = await resp.text();
        console.error("[post-chat] deepseek error", resp.status, t);
        return json({ success: false, message: `DeepSeek error ${resp.status}: ${t.slice(0, 200)}` });
      }
      const data = await resp.json();
      reply = data?.choices?.[0]?.message?.content || "";
    } else {
      const key = get("openai_api_key");
      if (!key) return json({ success: false, message: "Add your OpenAI API key in Post Settings." });
      const model = cfg.openaiModel || "gpt-4o";

      const firstContent: any[] = [{ type: "text", text: productBlock }];
      if (image_url) firstContent.push({ type: "image_url", image_url: { url: image_url } });

      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: firstContent },
            ...history.map((m: any) => ({ role: m.role, content: String(m.content || "") })),
          ],
        }),
      });
      if (!resp.ok) {
        const t = await resp.text();
        console.error("[post-chat] openai error", resp.status, t);
        return json({ success: false, message: `OpenAI error ${resp.status}: ${t.slice(0, 200)}` });
      }
      const data = await resp.json();
      reply = data?.choices?.[0]?.message?.content || "";
    }

    let working = reply;

    let reelAction: Record<string, unknown> | null = null;
    const reelMatch = working.match(/REEL_ACTION:\s*(\{[\s\S]*\})\s*$/i);
    if (reelMatch) {
      try {
        reelAction = JSON.parse(reelMatch[1]);
      } catch {
        reelAction = null;
      }
      working = working.slice(0, reelMatch.index).trim();
    }

    const match = working.match(/IMAGE_PROMPT:\s*([\s\S]+)$/i);
    const imagePrompt = match?.[1]?.trim() || "";
    const text = match ? working.slice(0, match.index).trim() : working.trim();

    return json({ success: true, reply: text, image_prompt: imagePrompt, reel_action: reelAction });
  } catch (e) {
    console.error("[post-chat]", e);
    return json({ success: false, message: (e as Error).message });
  }
});
