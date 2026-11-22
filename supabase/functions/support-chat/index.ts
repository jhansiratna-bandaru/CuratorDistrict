import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { enforceMaintenance } from "../_shared/maintenance.ts";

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

const SYSTEM = `You are the support assistant for Curator District (curatordistrict.com), an affiliate
discovery storefront where curators open their own shop, share hand-picked products with affiliate
links, and use AI tools (posters, carousels, reels) to promote them.

What you help with:
- Shopping help: how to browse, search, wishlist, compare prices, use AI Try On / View in Room.
- Curators: how to apply at /curators/apply, what a shop includes, Amazon Associates tag, analytics,
  the founding-curator offer (free Pro for 12 months, limited seats).
- Accounts: signing up/in, Google sign-in, profile, orders.
- Feature requests, bugs and general questions: acknowledge them warmly and tell the user the team
  reads every message, and that they can also reach out via the Contact page (/contact).

When referencing a page or action, always include the full URL (e.g. https://curatordistrict.com/contact
or https://curatordistrict.com/curators/apply) so the user can open it directly from a button.

Style: warm, concise, editorial. 1-3 short paragraphs max, plain language, no bullet spam.
Never invent prices, policies or delivery promises. If you don't know, say so and point to /contact.`;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const restricted = await enforceMaintenance(req);
  if (restricted) return restricted;

  try {
    const { messages } = await req.json();
    if (!Array.isArray(messages) || messages.length === 0) {
      return json({ error: "No message provided." }, 400);
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) return json({ error: "Support chat is not configured." }, 500);

    const trimmed = messages.slice(-10).map((m: any) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").slice(0, 1500),
    }));

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": LOVABLE_API_KEY,
      },
      body: JSON.stringify({
        model: "openai/gpt-5.6-sol",
        instructions: SYSTEM,
        input: trimmed,
      }),
    });

    const text = await resp.text();
    if (!resp.ok) {
      console.error("support-chat gateway error", resp.status, text);
      if (resp.status === 429) {
        return json({ error: "We're getting a lot of questions right now — try again in a moment." }, 429);
      }
      if (resp.status === 402 || resp.status === 403) {
        return json({ error: "Support chat is temporarily unavailable. Please use the Contact page." }, resp.status);
      }
      return json({ error: "Support chat hit an error. Please try again." }, 500);
    }

    let reply = "";
    try {
      const data = JSON.parse(text);
      reply = data.output_text ||
        (data.output || [])
          .flatMap((o: any) => o?.content || [])
          .filter((c: any) => c?.type === "output_text")
          .map((c: any) => c.text)
          .join("\n")
          .trim();
    } catch {
      /* ignore */
    }

    if (!reply) reply = "Sorry, I couldn't come up with an answer. Please try rephrasing, or reach us via /contact.";

    return json({ reply });
  } catch (err) {
    console.error("support-chat error", err);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
