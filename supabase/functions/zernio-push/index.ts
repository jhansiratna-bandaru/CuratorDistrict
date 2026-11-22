import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ZERNIO_BASE = "https://zernio.com/api/v1";

// Supported social platforms (Zernio platform identifiers)
const PLATFORMS = ["pinterest", "facebook", "instagram", "twitter", "whatsapp", "tiktok"] as const;
type Platform = typeof PLATFORMS[number];

const settingKey = (p: Platform, field: "account_id" | "target_id") =>
  `zernio_${p}_${field}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const globalKey = Deno.env.get("ZERNIO_API_KEY") || "";
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  // Auth: admin (full access) or sub-admin (own store only)
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Unauthorized" }, 401);
  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) return json({ error: "Unauthorized" }, 401);
  const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });

  const body = await req.json().catch(() => ({}));
  const { action } = body;

  // Actions a store owner (sub-admin) may run for their own store.
  const OWNER_ACTIONS = ["get_settings", "save_settings", "list_accounts", "list_boards", "test_connection", "connect_platform", "disconnect_account", "preview_caption", "push_product"];

  let ownerId: string | null = null;
  if (isAdmin) {
    ownerId = typeof body.owner_id === "string" && body.owner_id ? body.owner_id : null;
  } else {
    const { data: sub } = await supabase
      .from("subadmin_profiles")
      .select("user_id, is_active")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!sub || !sub.is_active) return json({ error: "Forbidden" }, 403);
    if (!OWNER_ACTIONS.includes(action)) return json({ error: "Forbidden" }, 403);
    ownerId = user.id;
  }

  // Per-store connection config (API key + saved account selections)
  let storeConfig: { api_key: string | null; settings: any } | null = null;
  if (ownerId) {
    const { data } = await supabase
      .from("store_social_configs")
      .select("api_key, settings")
      .eq("owner_id", ownerId)
      .maybeSingle();
    storeConfig = (data as any) ?? null;
  }

  // ---- Admin-only: manage per-store connection keys -------------------
  if (isAdmin && (action === "list_store_keys" || action === "save_store_key" || action === "delete_store_key")) {
    if (action === "list_store_keys") {
      const { data } = await supabase
        .from("store_social_configs")
        .select("owner_id, api_key, updated_at");
      const keys = (data || []).map((r: any) => ({
        owner_id: r.owner_id,
        has_key: !!r.api_key,
        masked: r.api_key ? `${String(r.api_key).slice(0, 4)}••••${String(r.api_key).slice(-4)}` : "",
        updated_at: r.updated_at,
      }));
      return json({ success: true, keys });
    }
    if (action === "save_store_key") {
      const oid = String(body.owner_id || "");
      const key = String(body.api_key || "").trim();
      if (!oid || !key) return json({ success: false, message: "owner_id and api_key required" });
      const { error } = await supabase
        .from("store_social_configs")
        .upsert({ owner_id: oid, api_key: key }, { onConflict: "owner_id" });
      if (error) return json({ success: false, message: error.message });
      return json({ success: true, message: "Store connection saved" });
    }
    const oid = String(body.owner_id || "");
    if (!oid) return json({ success: false, message: "owner_id required" });
    await supabase.from("store_social_configs").update({ api_key: null }).eq("owner_id", oid);
    return json({ success: true, message: "Store connection removed" });
  }

  const zernioKey = (ownerId ? (storeConfig?.api_key || "") : globalKey) || (isAdmin ? globalKey : "");

  if (!zernioKey) {
    return json({
      success: false,
      has_api_key: false,
      message: ownerId
        ? "Social publishing isn't enabled for this store yet."
        : "ZERNIO_API_KEY is not configured",
    }, 200);
  }

  const zfetch = (path: string, init: RequestInit = {}) =>
    fetch(`${ZERNIO_BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${zernioKey}`,
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });

  const loadAllSettings = async () => {
    const settings: Record<string, { account_id: string; target_id: string }> = {};
    if (ownerId) {
      const raw = (storeConfig?.settings || {}) as any;
      for (const p of PLATFORMS) {
        settings[p] = {
          account_id: raw?.[p]?.account_id || "",
          target_id: raw?.[p]?.target_id || "",
        };
      }
      return settings;
    }
    const keys: string[] = [];
    for (const p of PLATFORMS) {
      keys.push(settingKey(p, "account_id"), settingKey(p, "target_id"));
    }
    const { data } = await supabase
      .from("admin_settings")
      .select("key, value")
      .in("key", keys);
    const s: Record<string, string> = {};
    data?.forEach((d: any) => { s[d.key] = d.value; });
    // Build per-platform structure
    for (const p of PLATFORMS) {
      settings[p] = {
        account_id: s[settingKey(p, "account_id")] || "",
        target_id: s[settingKey(p, "target_id")] || "",
      };
    }
    return settings;
  };

  /** Zernio groups connected accounts under a "profile". Each store gets its own. */
  const ensureProfile = async (): Promise<string | null> => {
    const saved = ownerId
      ? ((storeConfig?.settings || {}) as any)?._profile_id
      : (await supabase.from("admin_settings").select("value").eq("key", "zernio_profile_id").maybeSingle()).data?.value;
    if (saved) return String(saved);

    let name = "Curator District";
    if (ownerId) {
      const { data: prof } = await supabase
        .from("subadmin_profiles").select("display_name").eq("user_id", ownerId).maybeSingle();
      if (prof?.display_name) name = prof.display_name;
    }

    // Reuse an existing profile with the same name if there is one.
    const listRes = await zfetch("/profiles");
    const listData = await listRes.json().catch(() => ({}));
    const existing = (Array.isArray(listData) ? listData : (listData?.profiles || listData?.data || []))
      .find((p: any) => (p?.name || "") === name || p?.isDefault);
    let id = existing?._id || existing?.id || null;

    if (!id) {
      const res = await zfetch("/profiles", { method: "POST", body: JSON.stringify({ name }) });
      const data = await res.json().catch(() => ({}));
      id = data?.profile?._id || data?.profile?.id || data?._id || data?.id || null;
    }
    if (!id) return null;

    if (ownerId) {
      const next = { ...((storeConfig?.settings || {}) as any), _profile_id: id };
      storeConfig = { api_key: storeConfig?.api_key ?? null, settings: next };
      await supabase.from("store_social_configs").upsert({ owner_id: ownerId, settings: next }, { onConflict: "owner_id" });
    } else {
      await supabase.from("admin_settings").upsert({ key: "zernio_profile_id", value: String(id) }, { onConflict: "key" });
    }
    return String(id);
  };

  try {
    if (action === "get_settings") {
      const settings = await loadAllSettings();
      return json({ success: true, settings, has_api_key: true });
    }

    if (action === "save_settings") {
      const { platform, account_id, target_id } = body;
      if (!PLATFORMS.includes(platform)) {
        return json({ success: false, message: "Invalid platform" });
      }
      if (ownerId) {
        const next = { ...((storeConfig?.settings || {}) as any) };
        next[platform] = { account_id: account_id || "", target_id: target_id || "" };
        const { error } = await supabase
          .from("store_social_configs")
          .upsert({ owner_id: ownerId, settings: next }, { onConflict: "owner_id" });
        if (error) return json({ success: false, message: error.message });
        return json({ success: true, message: `${platform} settings saved` });
      }
      const rows = [
        { key: settingKey(platform, "account_id"), value: account_id || "" },
        { key: settingKey(platform, "target_id"), value: target_id || "" },
      ];
      for (const r of rows) {
        await supabase.from("admin_settings").upsert(r, { onConflict: "key" });
      }
      return json({ success: true, message: `${platform} settings saved` });
    }


    if (action === "test_connection") {
      const res = await zfetch("/accounts");
      const data = await res.json().catch(() => ({}));
      const list = Array.isArray(data) ? data : (data?.accounts || data?.data || []);
      return json({
        success: res.ok,
        status: res.status,
        account_count: Array.isArray(list) ? list.length : 0,
        message: res.ok
          ? `Connection works — ${Array.isArray(list) ? list.length : 0} social account(s) authorised.`
          : (data?.message || data?.error || `Provider rejected the key (HTTP ${res.status})`),
      });
    }

    // Start the white-label OAuth flow so a store can authorise one of its own
    // social accounts. Returns the URL the browser must be sent to.
    if (action === "connect_platform") {
      const platform = String(body.platform || "").toLowerCase();
      const redirectUrl = typeof body.redirect_url === "string" ? body.redirect_url : "";
      if (!platform) return json({ success: false, message: "platform required" });

      const profileId = await ensureProfile();
      if (!profileId) return json({ success: false, message: "Could not create a publishing profile for this store." });

      const qs = new URLSearchParams({ profileId });
      if (redirectUrl) qs.set("redirect_url", redirectUrl);
      const res = await zfetch(`/connect/${platform}?${qs.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !(data?.authUrl || data?.url)) {
        return json({
          success: false,
          status: res.status,
          message: data?.message || data?.error || `Could not start authorisation for ${platform} (HTTP ${res.status}).`,
        });
      }
      return json({ success: true, auth_url: data.authUrl || data.url, profile_id: profileId });
    }

    if (action === "disconnect_account") {
      const accountId = String(body.account_id || "");
      if (!accountId) return json({ success: false, message: "account_id required" });
      const res = await zfetch(`/accounts/${accountId}`, { method: "DELETE" });
      return json({ success: res.ok, status: res.status });
    }


    if (action === "preview_caption") {
      const { product_id, platform = "instagram", current_caption, ai_instruction, ig_format = "static" } = body;
      if (!product_id) return json({ success: false, message: "product_id required" });
      const { data: product } = await supabase
        .from("products")
        .select("*, platform_listings(*)")
        .eq("id", product_id)
        .single();
      if (!product) return json({ success: false, message: "Product not found" });

      const listing = product.platform_listings?.[0];
      const price = Number(listing?.price || 0);
      const originalPrice = Number(listing?.original_price || 0);
      const discount = originalPrice > price && originalPrice > 0
        ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;
      const saveAmt = originalPrice > price ? originalPrice - price : 0;
      const title = (product.title || "").substring(0, 100);
      const shortDesc = (product.short_description || "").substring(0, 200);
      const siteLink = `https://www.curatordistrict.com/product/${product.id}`;
      const affiliateDisclaimer = "As an Amazon Associate, we earn from qualifying purchases.";
      const siteLine = `🛒 Shop it here: ${siteLink}`;

      const isReelLike = ig_format === "reel" || ig_format === "story";
      const ctaLine = `💬 Comment "INFO" or DM us for more details!`;
      // NOTE: captions intentionally never mention price, discount or savings.
      const reelBase = [
        `🔥 ${title}`,
        shortDesc,
        ctaLine,
        siteLine,
        `#deals #amazonfinds #shopping`,
        affiliateDisclaimer,
      ].filter(Boolean).join("\n\n");
      const staticBase = [
        `🔥 ${title}`,
        shortDesc,
        ctaLine,
        siteLine,
        `#deals #amazonfinds #shopping #curatordistrict`,
        affiliateDisclaimer,
      ].filter(Boolean).join("\n\n");
      const baseCaption = isReelLike ? reelBase : staticBase;

      // Optional AI rewrite
      if (ai_instruction || current_caption) {
        const lovableKey = Deno.env.get("LOVABLE_API_KEY") || "";
        if (lovableKey) {
          try {
            const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
              method: "POST",
              headers: { Authorization: `Bearer ${lovableKey}`, "Content-Type": "application/json" },
              body: JSON.stringify({
                model: "google/gemini-3.8-flash",
                messages: [
                  { role: "system", content: `You write social media captions for ${platform}. STRICT RULES: never mention any price, amount, currency, discount, percentage off or savings. Keep the affiliate disclaimer. Do not include any URL or website name other than the Curator District product link provided. Always end with a call-to-action like 'Comment for more info' or 'DM for more info'. Return ONLY the caption text, no preamble.` },
                  { role: "user", content: `Product: ${title}\n${shortDesc ? `Details: ${shortDesc}\n` : ""}Curator District link: ${siteLink}\n\nCurrent caption:\n${current_caption || baseCaption}\n\nInstruction: ${ai_instruction || "Polish and make it more engaging. No prices, no discounts."}\n\nMust include: ${affiliateDisclaimer}\nMust NOT mention prices or discounts.` },
                ],
              }),
            });
            const aiJson = await aiRes.json().catch(() => ({} as any));
            const out = aiJson?.choices?.[0]?.message?.content;
            if (typeof out === "string" && out.trim().length > 20) {
              return json({ success: true, caption: out.trim() });
            }
          } catch (e) { console.error("[preview_caption] ai error", e); }
        }
      }

      return json({ success: true, caption: baseCaption });
    }

    if (action === "list_accounts") {
      const res = await zfetch("/accounts");
      const data = await res.json().catch(() => ({}));
      // Normalize: Zernio may return { accounts: [...] } or [...] directly
      const raw = Array.isArray(data) ? data : (data?.accounts || data?.data || []);
      const accounts = (raw as any[]).map((a) => ({
        id: a._id || a.id,
        platform: (a.platform || a.type || "").toLowerCase(),
        name: a.name || a.username || a.displayName || a.handle || a.email || "(unnamed)",
        avatar: a.avatar || a.profileImage || a.image || null,
      })).filter((a) => a.id);
      return json({ success: res.ok, status: res.status, accounts });
    }

    if (action === "list_boards") {
      const accountId = body.account_id;
      if (!accountId) return json({ success: false, message: "account_id required" });
      const res = await zfetch(`/accounts/${accountId}/pinterest-boards`);
      const data = await res.json().catch(() => ({}));
      return json({ success: res.ok, status: res.status, data });
    }

    if (action === "push_product" || action === "push_all") {
      const requestedPlatforms: Platform[] = Array.isArray(body.platforms) && body.platforms.length
        ? body.platforms.filter((p: string) => PLATFORMS.includes(p as Platform))
        : ["pinterest"];

      // Per-push IG format: reel (video) | story (vertical video) | carousel (5 slides) | static (image)
      // force_static: never attach a video — always publish a plain image post.
      const forceStatic = body.force_static === true;
      const overrideMediaUrl = typeof body.media_url === "string" && body.media_url.startsWith("http")
        ? body.media_url
        : "";
      // Multi-image override (AI skill carousels / posters) — always published as images.
      const overrideMediaUrls: string[] = Array.isArray(body.media_urls)
        ? body.media_urls.filter((u: unknown) => typeof u === "string" && (u as string).startsWith("http"))
        : [];
      // force_static keeps the requested surface (feed / story) but never attaches a video.
      const requestedFormat: "reel" | "story" | "carousel" | "static" =
        ["reel", "story", "carousel", "static"].includes(body.ig_format) ? body.ig_format : "static";
      const igFormat: "reel" | "story" | "carousel" | "static" =
        forceStatic && requestedFormat === "reel" ? "static" : requestedFormat;

      const linkSticker =
        body.link_sticker && typeof body.link_sticker.url === "string" && body.link_sticker.url.startsWith("http")
          ? {
              text: String(body.link_sticker.text || "Shop this").substring(0, 30),
              url: String(body.link_sticker.url),
              position: ["top", "middle", "bottom"].includes(body.link_sticker.position)
                ? body.link_sticker.position
                : "bottom",
            }
          : null;

      const customCaption = typeof body.custom_caption === "string" && body.custom_caption.trim().length > 0
        ? body.custom_caption.trim()
        : "";


      const settings = await loadAllSettings();

      // Validate at least one requested platform is configured
      const usable = requestedPlatforms.filter((p) => settings[p].account_id);
      if (usable.length === 0) {
        return json({
          success: false,
          message: "None of the selected platforms have an Account ID configured.",
        });
      }

      const skipPushed = body.skip_already_pushed !== false; // default ON for push_all
      let products: any[] = [];
      if (action === "push_product") {
        const { data: p } = await supabase
          .from("products")
          .select("*, platform_listings(*)")
          .eq("id", body.product_id)
          .maybeSingle();
        if (p && !isAdmin && p.owner_id !== user.id) {
          return json({ success: false, message: "You can only publish your own products." });
        }
        if (p) products = [p];
      } else {
        const { data: list } = await supabase
          .from("products")
          .select("*, platform_listings(*)")
          .eq("is_hidden", false)
          .order("created_at", { ascending: false })
          .limit(100);
        products = list || [];
      }

      // Dedup: when push_all, skip products that already have a push record
      // for ALL of the requested platforms.
      let skippedAlreadyPushed = 0;
      // Per-product set of platforms already pushed (used for granular skipping)
      const alreadyPushedByProduct: Record<string, Set<string>> = {};
      if (action === "push_all" && skipPushed && products.length) {
        const ids = products.map((p) => p.id);
        const { data: existing } = await supabase
          .from("product_pushes")
          .select("product_id, platform")
          .in("product_id", ids)
          .in("platform", usable);
        (existing || []).forEach((r: any) => {
          (alreadyPushedByProduct[r.product_id] ||= new Set()).add(r.platform);
        });
        const pushedMap = alreadyPushedByProduct;
        const before = products.length;
        products = products.filter((p) => {
          const set = pushedMap[p.id];
          if (!set) return true;
          // keep if any selected platform is missing from the set
          return usable.some((pl) => !set.has(pl));
        });
        skippedAlreadyPushed = before - products.length;
      }

      // Load WhatsApp message template + WhatsApp group URL + Instagram ad style
      const { data: tplRows } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["zernio_whatsapp_template", "whatsapp_group_url", "instagram_ad_style"]);
      const tplMap: Record<string, string> = {};
      (tplRows || []).forEach((r: any) => { tplMap[r.key] = r.value; });
      const whatsappTemplate = tplMap["zernio_whatsapp_template"] ||
        "🔥 *NEW DEAL* 🔥\n\n*{title}*\n{short_description}\n\n💰 *${price}* ~${original_price}~\n🎯 Save {discount}%\n\n🛒 Grab it: {url}\n\n💬 Join our WhatsApp deals: {whatsapp_group}";
      const whatsappGroupUrl = tplMap["whatsapp_group_url"] || "";
      const instagramAdStyle = (tplMap["instagram_ad_style"] || "static").toLowerCase();

      // Pre-load any ready ad videos for the products being pushed.
      // We always prefer the cached video for Instagram if one exists,
      // regardless of the `instagram_ad_style` setting — admins generated
      // it explicitly so they want it used.
      const adVideoMap: Record<string, string> = {};
      if (products.length) {
        const { data: vids } = await supabase
          .from("product_ad_videos")
          .select("product_id, video_url, status, aspect_ratio")
          .in("product_id", products.map((p) => p.id))
          .eq("status", "ready");
        (vids || []).forEach((v: any) => {
          // Accept any ready MP4 — older rows may have null/unset aspect_ratio
          if (v.video_url && /\.mp4(\?|$)/i.test(v.video_url)) adVideoMap[v.product_id] = v.video_url;
        });
      }
      // (instagramAdStyle is kept for future use but no longer required to enable video)
      void instagramAdStyle;

      // Pre-load cached carousel slides if igFormat=carousel
      const carouselMap: Record<string, string[]> = {};
      if (igFormat === "carousel" && products.length) {
        const keys = products.map((p) => `ig_carousel_${p.id}`);
        const { data: rows } = await supabase
          .from("admin_settings")
          .select("key, value")
          .in("key", keys);
        (rows || []).forEach((r: any) => {
          try {
            const slides = JSON.parse(r.value);
            if (Array.isArray(slides) && slides.length >= 2) {
              const productId = String(r.key).replace("ig_carousel_", "");
              carouselMap[productId] = slides;
            }
          } catch {}
        });
      }

      const renderTemplate = (tpl: string, vars: Record<string, string | number>) =>
        tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

      let pushed = 0, failed = 0;
      const errors: string[] = [];

      // Public Curator District share URL — opens the product on our site, which
      // then forwards visitors to the affiliate link via our tracker.
      const siteBase = "https://www.curatordistrict.com/product";

      const aiInstruction = typeof body.ai_instruction === "string" ? body.ai_instruction.trim() : "";
      const lovableKey = Deno.env.get("LOVABLE_API_KEY") || "";

      // Guarantees every caption ends with the product link + disclaimer, even
      // if the model dropped them.
      const ensureCaptionParts = (caption: string, link: string, disclaimer: string) => {
        let out = (caption || "").trim();
        // Remove any stray price/discount mentions the model may have added.
        out = out.replace(/[^\n]*(\$|₹|€|£|\d+\s*%\s*off|discount|save\b)[^\n]*/gi, "").replace(/\n{3,}/g, "\n\n").trim();
        if (!out.includes(link)) out += `\n\n🛒 Shop it here: ${link}`;
        if (!out.includes(disclaimer)) out += `\n\n${disclaimer}`;
        return out.trim().substring(0, 1800);
      };

      // AI caption writer — honours the admin's saved AI instruction and never
      // mentions price / discount / savings.
      const writeAiCaption = async (
        platform: string,
        title: string,
        shortDesc: string,
        link: string,
        disclaimer: string,
        fallback: string,
      ): Promise<string> => {
        if (!lovableKey) return fallback;
        const instruction = aiInstruction || "Write a warm, engaging 2-4 line caption that makes people curious about the product. Add 3-6 relevant hashtags at the end.";
        try {
          const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
            method: "POST",
            headers: { Authorization: `Bearer ${lovableKey}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "google/gemini-3.8-flash",
              messages: [
                { role: "system", content: `You write social media captions for ${platform}. STRICT RULES: never mention any price, amount, currency, discount, percentage off or savings. Always include this exact link on its own line: ${link}. Always end with this exact sentence: ${disclaimer}. Include a call-to-action such as 'Comment INFO' or 'DM us'. Return ONLY the caption text, no markdown, no quotes.` },
                { role: "user", content: `Product: ${title}\n${shortDesc ? `Details: ${shortDesc}\n` : ""}Curator District link: ${link}\n\nInstruction: ${instruction}\n\nMust include the link and this disclaimer: ${disclaimer}\nMust NOT mention prices or discounts.` },
              ],
            }),
          });
          const aiJson = await aiRes.json().catch(() => ({} as any));
          const out = aiJson?.choices?.[0]?.message?.content;
          if (typeof out === "string" && out.trim().length > 20) {
            return ensureCaptionParts(out, link, disclaimer);
          }
          console.warn("[zernio-push] ai caption empty/short, using fallback", aiRes.status);
        } catch (e) { console.error("[zernio-push] ai caption error", e); }
        return fallback;
      };


      for (const product of products) {
        const listing = product.platform_listings?.[0];
        const affiliateLink = listing?.affiliate_url || "";
        const siteLink = `${siteBase}/${product.id}`;
        const price = Number(listing?.price || 0);
        const originalPrice = Number(listing?.original_price || 0);
        const discount = originalPrice > price && originalPrice > 0
          ? Math.round(((originalPrice - price) / originalPrice) * 100)
          : 0;
        const saveAmt = originalPrice > price ? originalPrice - price : 0;

        const title = (product.title || "").substring(0, 100);
        const shortDesc = (product.short_description || "").substring(0, 200);

        // Affiliate disclaimer required for FTC / Amazon Associates compliance.
        const affiliateDisclaimer = "As an Amazon Associate, we earn from qualifying purchases.";
        const siteLine = `🛒 Shop it here: ${siteLink}`;

        const engagementCTA = `💬 Comment "INFO" or DM us for more details!`;

        // Captions never mention price / discount / savings (admin requirement).
        const richSections = [
          `🔥 ${title}`,
          shortDesc,
          engagementCTA,
          siteLine,
          `#deals #amazonfinds #shopping #curatordistrict`,
          affiliateDisclaimer,
        ].filter(Boolean);
        const richCaption = richSections.join("\n\n").substring(0, 1800);

        // Pinterest description has a hard cap around 500 chars.
        const pinterestCore = [
          `🔥 ${title}`,
          shortDesc,
          siteLine,
        ].filter(Boolean).join("\n\n");
        const pinterestDescription = `${pinterestCore.substring(0, 380)}\n\n${affiliateDisclaimer}`.substring(0, 480);

        const tplVars = {
          title,
          short_description: shortDesc,
          price: price.toFixed(2),
          original_price: originalPrice ? originalPrice.toFixed(2) : price.toFixed(2),
          discount,
          url: siteLink,
          affiliate_url: affiliateLink,
          whatsapp_group: whatsappGroupUrl,
          save_amount: saveAmt.toFixed(2),
        };
        const whatsappContent = `${renderTemplate(whatsappTemplate, tplVars).substring(0, 1500)}\n\n${affiliateDisclaimer}`.substring(0, 1700);

        // Determine which platforms to actually push for THIS product
        const skipSet = (action === "push_all" && skipPushed)
          ? (alreadyPushedByProduct[product.id] || new Set<string>())
          : new Set<string>();
        const targetsForProduct = usable.filter((p) => !skipSet.has(p));
        if (targetsForProduct.length === 0) continue;

        const richTitle = title;

        const wantsVideoForIgEarly = targetsForProduct.includes("instagram") || targetsForProduct.includes("facebook") || targetsForProduct.includes("tiktok");
        const cachedVideoEarly = forceStatic ? "" : (wantsVideoForIgEarly ? (adVideoMap[product.id] || "") : "");
        const willPostReel = !forceStatic && (igFormat === "reel" || igFormat === "story") && /\.mp4(\?|$)/i.test(cachedVideoEarly);

        const reelSections = [
          `🔥 ${title}`,
          shortDesc,
          engagementCTA,
          siteLine,
          `#deals #amazonfinds #shopping`,
          affiliateDisclaimer,
        ].filter(Boolean);
        let reelCaption = reelSections.join("\n\n").substring(0, 1800);

        // Apply the admin's AI caption instruction (Post Settings → AI written).
        let aiCaption = "";
        if (!customCaption) {
          aiCaption = await writeAiCaption(
            "instagram",
            title,
            shortDesc,
            siteLink,
            affiliateDisclaimer,
            willPostReel ? reelCaption : richCaption,
          );
        }
        const baseBody = ensureCaptionParts(
          customCaption || aiCaption || (willPostReel ? reelCaption : richCaption),
          siteLink,
          affiliateDisclaimer,
        );


        // Instagram / Facebook media type sent to Zernio so a "story" is actually
        // published as a story and not a feed post.
        const igMediaType =
          igFormat === "story" ? "STORIES"
          : igFormat === "reel" ? "REELS"
          : igFormat === "carousel" ? "CAROUSEL"
          : "IMAGE";
        const isStory = igFormat === "story";
        const simpleType = isStory ? "story" : igFormat === "reel" ? "reel" : igFormat === "carousel" ? "carousel" : "post";

        // Build platform entries — each platform gets the right shape of metadata.
        const platformEntries = targetsForProduct.map((p) => {
          const cfg = settings[p];
          const psd: Record<string, any> = {
            title: richTitle.substring(0, 100),
            link: siteLink,
          };
          if (p === "pinterest") {
            if (cfg.target_id) psd.boardId = cfg.target_id;
            psd.description = pinterestDescription;
            psd.altText = title;
          }
          if (p === "facebook" || p === "instagram") {
            if (p === "facebook") {
              if (cfg.target_id) psd.pageId = cfg.target_id;
              psd.message = baseBody;
              psd.description = pinterestDescription;
            } else {
              psd.caption = baseBody;
              if (isStory) {
                // Zernio's documented switch for Instagram Stories. Without
                // contentType, a single image defaults to the Instagram feed.
                psd.contentType = "story";
                // NOTE: Instagram's Graph API does not support tappable Story
                // link stickers (Meta limitation, confirmed in Zernio's docs).
                // The sticker is baked into the image and the URL goes in the
                // caption instead.
                if (linkSticker) psd.link = linkSticker.url;

              } else if (igFormat === "reel") {
                psd.shareToFeed = false;
              }

            }
            // Zernio media metadata — keep to the documented keys only, extra
            // unknown fields make the Meta upload fail.
            psd.mediaType = igMediaType;
            psd.postType = simpleType;
          }

          if (p === "twitter") {
            // Twitter: keep within 280 chars, always include the product link.
            const tail = `\n${siteLink}`;
            const head = (customCaption || aiCaption || title)
              .replace(siteLink, "")
              .replace(affiliateDisclaimer, "")
              .trim()
              .substring(0, 270 - tail.length);
            psd.text = `${head}${tail}`.substring(0, 279);
          }

          if (p === "whatsapp") {
            if (cfg.target_id) psd.channelId = cfg.target_id;
            psd.content = customCaption || aiCaption || whatsappContent;
            psd.messageType = "channel";
          }
          if (p === "tiktok") {
            psd.caption = baseBody;
            psd.description = pinterestDescription;
          }
          return {
            platform: p,
            accountId: cfg.account_id,
            platformSpecificData: psd,
          };
        });

        // Decide media based on igFormat:
        //   carousel → 5 cached slide images (falls back to image if missing)
        //   reel/story → cached MP4 (story falls back to the product image, still a story)
        //   static → product image
        const wantsVideoForIg = targetsForProduct.includes("instagram") || targetsForProduct.includes("facebook") || targetsForProduct.includes("tiktok");
        const cachedMp4 = forceStatic ? "" : (wantsVideoForIg ? (adVideoMap[product.id] || "") : "");
        const adVideoUrl = /\.mp4(\?|$)/i.test(cachedMp4) ? cachedMp4 : "";
        const stillImage = overrideMediaUrl || product.image_url;

        const overrideVideoUrl =
          typeof body.media_video_url === "string" && /^https?:\/\/.+\.mp4(\?|$)/i.test(body.media_video_url)
            ? body.media_video_url
            : "";

        let mediaItems: { type: string; url: string }[] = [];
        if (overrideVideoUrl) {
          mediaItems = [{ type: "video", url: overrideVideoUrl }];
        } else if (overrideMediaUrls.length) {
          mediaItems = overrideMediaUrls.map((url) => ({ type: "image", url }));
        } else if (forceStatic) {
          if (stillImage) mediaItems = [{ type: "image", url: stillImage }];

        } else if (igFormat === "carousel") {
          const slides = carouselMap[product.id] || [];
          if (slides.length >= 2) {
            mediaItems = slides.map((url) => ({ type: "image", url }));
          } else if (product.image_url) {
            console.warn(`[zernio-push] carousel requested but no slides for ${product.id}. Falling back to single image.`);
            mediaItems = [{ type: "image", url: product.image_url }];
          }
        } else if ((igFormat === "reel" || igFormat === "story") && adVideoUrl) {
          mediaItems = [{ type: "video", url: adVideoUrl }];
        } else if (adVideoUrl && wantsVideoForIg && igFormat === "static" && instagramAdStyle !== "static") {
          // Backwards compat: legacy admin setting
          mediaItems = [{ type: "video", url: adVideoUrl }];
        } else if (product.image_url) {
          mediaItems = [{ type: "image", url: product.image_url }];
        }

        if ((igFormat === "reel" || igFormat === "story") && wantsVideoForIg && !adVideoUrl) {
          console.warn(`[zernio-push] ig_format="${igFormat}" requested but no MP4 for product ${product.id}. Using the product image (still published as ${igFormat}).`);
        }

        const payload: any = {
          title: richTitle,
          content: baseBody,
          mediaItems,
          platforms: platformEntries,
          publishNow: true,
          postType: simpleType,
          mediaType: igMediaType,
        };

        // Fallback payload: plain feed post without story/reel metadata. Used if
        // the provider rejects the story upload (e.g. image not story-ready).
        const buildFallback = () => {
          const plain = JSON.parse(JSON.stringify(payload));
          delete plain.postType;
          delete plain.mediaType;
          plain.platforms = plain.platforms.map((entry: any) => {
            const psd = { ...entry.platformSpecificData };
            delete psd.mediaType;
            delete psd.postType;
            delete psd.shareToFeed;
            return { ...entry, platformSpecificData: psd };
          });
          return plain;
        };

        try {
          let res = await zfetch("/posts", { method: "POST", body: JSON.stringify(payload) });
          let errText = "";
          if (!res.ok) {
            errText = await res.text();
            console.error(`[zernio-push] ${product.id} push failed ${res.status}: ${errText.slice(0, 400)}`);
            // Never silently turn a requested Story into a feed post. Feed and
            // reel pushes may retain the legacy fallback behavior.
            if (isStory) {
              errors.push(`${product.title}: Story publish rejected: ${errText.slice(0, 200)}`);
              failed++;
              continue;
            }
            res = await zfetch("/posts", { method: "POST", body: JSON.stringify(buildFallback()) });
            if (!res.ok) {
              const t2 = await res.text();
              console.error(`[zernio-push] ${product.id} fallback failed ${res.status}: ${t2.slice(0, 400)}`);
              errText = t2 || errText;
            } else {
              console.warn(`[zernio-push] ${product.id} published as a standard post after story/reel was rejected.`);
            }
          }
          if (res.ok) {
            pushed++;
            // Record successful push per platform for dedup
            const rows = targetsForProduct.map((pl) => ({
              product_id: product.id,
              platform: pl,
            }));
            await supabase.from("product_pushes").upsert(rows, {
              onConflict: "product_id,platform",
            });
          } else {
            failed++;
            errors.push(`${product.title}: ${res.status} ${errText.slice(0, 200)}`);
          }
        } catch (e: any) {
          failed++;
          console.error("[zernio-push] network error", e?.message);
          errors.push(`${product.title}: ${e.message}`);
        }

        await new Promise(r => setTimeout(r, 800));
      }

      return json({
        success: true,
        pushed,
        failed,
        skipped: skippedAlreadyPushed,
        platforms: usable,
        errors: errors.slice(0, 5),
        message: pushed > 0
          ? `Published ${pushed} post${pushed > 1 ? "s" : ""}${failed ? ` (${failed} failed)` : ""}`
          : (errors[0] || (skippedAlreadyPushed ? "Already published" : "Nothing published")),
      });

    }

    if (action === "reset_pushed") {
      // Clear push history (optionally for one product or all)
      const q = supabase.from("product_pushes").delete();
      if (body.product_id) {
        await q.eq("product_id", body.product_id);
      } else {
        await q.gte("pushed_at", "1970-01-01");
      }
      return json({ success: true });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (err: any) {
    return json({ error: err.message }, 500);
  }

  function json(obj: any, status = 200) {
    return new Response(JSON.stringify(obj), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
