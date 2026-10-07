// Curator District Social Studio — Chrome extension window
const SUPABASE_URL = "https://enynfmlvgwnnnoveovni.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVueW5mbWx2Z3dubm5vdmVvdm5pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA3ODM2MzEsImV4cCI6MjA4NjM1OTYzMX0.E71kfJSCxMDotWupUHEV8WZvv0hg-L9a_CTaWpO6jss";

const SCENE_OPTIONS   = ["Studio backdrop","Lifestyle / in-use","Outdoor natural","Minimal white","Luxury dark room","Tech desk setup","Kitchen counter","Bedroom warm light"];
const MOTION_OPTIONS  = ["Slow dolly-in","360° orbit","Top-down reveal","Handheld follow","Push & rotate","Static hero zoom","Parallax pan"];
const MOOD_OPTIONS    = ["Premium & glossy","Warm & cozy","Energetic & bold","Calm & elegant","Futuristic neon","Playful & vibrant","Cinematic moody"];
const ACTION_OPTIONS  = ["Unbox / reveal","Showcase rotating","Hands using product","Pour / sprinkle","Light glints across surface","Product appears with sparkle"];
const STYLE_MAP = {
  "premium-studio":"Premium studio lighting, glossy DTC / Apple feel, clean product focus",
  "lifestyle-warm":"Warm golden-hour lifestyle, cozy real-world setting, soft natural light",
  "luxury-dark":"Moody luxury dark aesthetic, black and gold tones, dramatic rim lighting",
  "tech-futuristic":"Neon rim lighting, sleek futuristic tech vibe, holographic accents",
  "ugc-handheld":"Authentic UGC handheld camera feel, real creator review, natural motion",
  "vibrant-pop":"Bold vibrant pop colors, energetic snappy motion, high saturation",
  "minimal-clean":"Minimal clean white infinity background, editorial composition, soft shadows",
};

const VIDEO_PROMPT_PRESETS = [
  { label: "🎬 Cinematic hero (realistic)", prompt: "Ultra-realistic cinematic product hero shot of {PRODUCT}. Slow smooth dolly-in camera on a premium studio surface, soft key light with subtle rim light, gentle real-world reflections, shallow depth of field, true-to-life colors, physically accurate materials and textures, sharp macro detail, professional commercial advertisement, 9:16 vertical, 4K, 24fps film grain. Keep the product 100% identical — same exact shape, colors, labels and materials." },
  { label: "🏠 Real lifestyle (in-use)", prompt: "Hyper-realistic lifestyle scene showing {PRODUCT} being used naturally in a real modern home. Natural window daylight, authentic hand movements, real environmental sounds implied, photorealistic skin and fabric detail, handheld micro-motion, warm cozy palette, shallow depth of field, 9:16 vertical, 4K. The product stays 100% identical in shape, color, branding and details." },
  { label: "🌆 UGC creator review", prompt: "Ultra-realistic UGC-style handheld phone video of a real everyday creator holding {PRODUCT} up to the camera, talking casually. Authentic bedroom or living-room lighting, natural skin tones, slight handheld shake, iPhone-style depth of field, real ambient look, 9:16 vertical, no over-polish. Product stays visually 100% identical, brand and design unchanged." },
  { label: "🖤 Luxury dark reveal", prompt: "Realistic luxury product reveal of {PRODUCT} on a dark matte surface. Dramatic single-source rim light, subtle volumetric haze, slow rotating camera, ultra-crisp reflections on real materials (metal/glass/leather look accurate), moody cinematic color grade, 9:16 vertical, 4K commercial ad. Product identical — no design or color changes." },
  { label: "☀️ Outdoor natural light", prompt: "Photoreal outdoor scene of {PRODUCT} in soft golden-hour sunlight with a naturally blurred nature background. Realistic lens flare, true-to-life colors, real depth of field, gentle breeze on nearby foliage, 9:16 vertical, cinematic 4K. Product must remain visually identical in every detail." },
  { label: "⚡ Tech futuristic (realistic)", prompt: "Ultra-realistic modern tech advertisement of {PRODUCT}. Sleek dark studio with soft neon rim lighting (subtle blue/orange), slow orbital camera, photoreal reflections, real material accuracy, no cartoon effects, premium 4K commercial look, 9:16 vertical. Product remains 100% identical, no branding or design alterations." },
  { label: "🍳 Real hands demo", prompt: "Hyper-realistic close-up of real human hands using {PRODUCT} on a natural counter or desk. Photorealistic skin texture, correct anatomy, natural indoor lighting, realistic product interaction and physics, macro detail, 9:16 vertical, 4K. Product stays 100% unchanged in appearance." },
  { label: "🛍️ E-commerce turntable", prompt: "Realistic 360° turntable showcase of {PRODUCT} on a clean seamless white infinity backdrop. Soft even studio lighting, accurate material shading, subtle contact shadow, ultra-sharp focus on real details and labels, 9:16 vertical, 4K commercial style. Zero changes to the product itself." },
];

const $ = (id) => document.getElementById(id);
const state = {
  session: null,
  products: [],
  selected: null,
  format: "reel",
  platforms: new Set(["instagram"]),
  connected: { instagram: false, facebook: false, tiktok: false, pinterest: false },
  preview: null, // { status, videoUrl, slides, message }
  userId: null,
  role: null,
  subadmin: null,
};

function decodeJwtSub(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.sub || null;
  } catch { return null; }
}

const store = {
  get: (k) => new Promise((r) => chrome.storage.local.get(k, (v) => r(v[k]))),
  set: (k, v) => new Promise((r) => chrome.storage.local.set({ [k]: v }, r)),
};

async function api(path, opts = {}) {
  const headers = { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json", ...(opts.headers || {}) };
  if (state.session?.access_token) headers.Authorization = `Bearer ${state.session.access_token}`;
  else headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  const res = await fetch(`${SUPABASE_URL}${path}`, { ...opts, headers });
  const text = await res.text();
  let body = null; try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) throw new Error(body?.error?.message || body?.message || `HTTP ${res.status}`);
  return body;
}

async function invokeFn(name, body) {
  return api(`/functions/v1/${name}`, { method: "POST", body: JSON.stringify(body || {}) });
}

async function refreshIfNeeded() {
  if (!state.session) return false;
  if (state.session.expires_at && state.session.expires_at - Date.now() > 60000) return true;
  try {
    const data = await api(`/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      body: JSON.stringify({ refresh_token: state.session.refresh_token }),
    });
    state.session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: Date.now() + (data.expires_in * 1000) };
    await store.set("session", state.session);
    return true;
  } catch { return false; }
}

function escapeHtml(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

function fmtPrice(p) {
  if (!p) return "";
  const n = Number(p);
  if (!isFinite(n)) return "";
  return `$${n.toFixed(2)}`;
}

// ---------- data load ----------
async function loadProducts() {
  $("productGrid").innerHTML = '<div class="loading">Loading products…</div>';
  try {
    const ownerFilter = state.role === "subadmin" && state.userId ? `&owner_id=eq.${state.userId}` : "";
    const rows = await api(`/rest/v1/products?select=id,title,image_url,owner_id,platform_listings(price,original_price,affiliate_url),categories(name)&order=created_at.desc&limit=80${ownerFilter}`);
    state.products = rows || [];
    renderProducts();
  } catch (e) {
    $("productGrid").innerHTML = `<div class="loading">Failed to load: ${escapeHtml(e.message)}</div>`;
  }
}

function renderProducts() {
  const q = $("prodSearch").value.trim().toLowerCase();
  const list = state.products.filter((p) => !q || (p.title || "").toLowerCase().includes(q)).slice(0, 60);
  const grid = $("productGrid");
  if (!list.length) { grid.innerHTML = '<div class="loading">No products</div>'; return; }
  grid.innerHTML = list.map((p) => {
    const pl = p.platform_listings?.[0];
    const price = pl?.price ? fmtPrice(pl.price) : "";
    const sel = state.selected?.id === p.id ? "selected" : "";
    return `<div class="card ${sel}" data-id="${p.id}">
      <img src="${escapeHtml(p.image_url || "")}" alt="" onerror="this.style.opacity=.3" />
      <div class="t">${escapeHtml(p.title || "Untitled")}</div>
      <div class="p">${price}</div>
    </div>`;
  }).join("");
  grid.onclick = (e) => {
    const card = e.target.closest(".card");
    if (!card) return;
    selectProduct(card.dataset.id);
  };
}

function selectProduct(id) {
  const p = state.products.find((x) => x.id === id);
  if (!p) return;
  state.selected = p;
  state.preview = null;
  renderProducts();
  $("empty").classList.add("hidden");
  $("compose").classList.remove("hidden");
  $("selImg").src = p.image_url || "";
  $("selTitle").textContent = p.title || "";
  const pl = p.platform_listings?.[0];
  $("selPrice").textContent = pl?.price ? `${fmtPrice(pl.price)}${pl.original_price ? ` · was ${fmtPrice(pl.original_price)}` : ""}` : "";
  $("previewBox").classList.add("hidden");
  $("previewBox").innerHTML = "";
  $("genStatus").textContent = "";
  $("pushStatus").textContent = "";
  buildDefaultPrompt();
}

async function loadConnections() {
  try {
    const data = await invokeFn("zernio-push", { action: "get_settings" });
    if (data?.settings) {
      state.connected = {
        instagram: !!data.settings.instagram?.account_id,
        facebook: !!data.settings.facebook?.account_id,
        tiktok: !!data.settings.tiktok?.account_id,
        pinterest: !!(data.settings.pinterest?.account_id || data.settings.pinterest?.board_id || data.settings.pinterest?.access_token),
      };
      updateConnBadges();
    }
  } catch (e) { console.warn("connections", e); }
}

function updateConnBadges() {
  document.querySelectorAll("#connBadges .badge").forEach((b) => {
    const p = b.dataset.p;
    const on = !!state.connected[p];
    b.classList.toggle("on", on);
    b.querySelector("em").textContent = on ? "✓" : "—";
  });
}

// ---------- brief persistence ----------
const BRIEF_KEY = "ig_campaign_brief_ext";
async function loadBrief() {
  const saved = await store.get(BRIEF_KEY);
  if (!saved) return;
  const map = { b_hook: "hook", b_tone: "tone", b_audience: "audience", b_sellingPoints: "sellingPoints",
                b_cta: "cta", b_hashtags: "hashtags", b_urgency: "urgency" };
  Object.entries(map).forEach(([id, k]) => { if (saved[k] != null) $(id).value = saved[k]; });
  if (saved.mentionPrice != null) $("b_mentionPrice").checked = !!saved.mentionPrice;
  if (saved.mentionDiscount != null) $("b_mentionDiscount").checked = !!saved.mentionDiscount;
}
function readBrief() {
  return {
    hook: $("b_hook").value, tone: $("b_tone").value, audience: $("b_audience").value,
    sellingPoints: $("b_sellingPoints").value, cta: $("b_cta").value, hashtags: $("b_hashtags").value,
    urgency: $("b_urgency").value,
    mentionPrice: $("b_mentionPrice").checked, mentionDiscount: $("b_mentionDiscount").checked,
  };
}
async function saveBrief() { await store.set(BRIEF_KEY, readBrief()); }

function briefSummary(product) {
  const b = readBrief();
  const pl = product?.platform_listings?.[0];
  const parts = [`hook=${b.hook}`, `tone=${b.tone}`, `audience=${b.audience || "deal hunters"}`];
  if (b.sellingPoints) parts.push(`selling=${b.sellingPoints}`);
  if (b.cta) parts.push(`cta=${b.cta}`);
  if (b.hashtags) parts.push(`hashtags=${b.hashtags}`);
  if (b.mentionPrice && pl?.price) parts.push(`price=${pl.price}`);
  if (b.mentionDiscount && pl?.price && pl?.original_price && pl.original_price > pl.price) {
    parts.push(`discount=${Math.round(((pl.original_price - pl.price) / pl.original_price) * 100)}%`);
  }
  if (b.urgency && b.urgency !== "None") parts.push(`urgency=${b.urgency}`);
  return parts.join("; ");
}

// ---------- prompt ----------
function buildDefaultPrompt() {
  if (!state.selected) return;
  const p = state.selected;
  const style = STYLE_MAP[$("v_style").value] || STYLE_MAP["premium-studio"];
  const pl = p.platform_listings?.[0];
  const discount = pl?.price && pl?.original_price && pl.original_price > pl.price
    ? Math.round(((pl.original_price - pl.price) / pl.original_price) * 100) : null;
  const b = readBrief();
  const bits = [];
  if (b.sellingPoints) bits.push(`Showcase: ${b.sellingPoints}.`);
  if (b.mentionDiscount && discount) bits.push(`Emphasize ${discount}% off deal energy.`);
  if (b.mentionPrice && pl?.price) bits.push(`Hint price tag ${fmtPrice(pl.price)}.`);
  if (b.urgency && b.urgency !== "None") bits.push(`${b.urgency} urgency cue.`);
  bits.push(`Tone: ${b.tone}. Audience: ${b.audience || "deal hunters"}.`);
  $("v_prompt").value = `Cinematic product showcase of ${p.title || ""}. ${style}. ${bits.join(" ")} Smooth slow camera dolly-in, premium commercial advertisement, vivid true-to-life colors, sharp focus, 9:16 vertical reel.`;
}

async function aiBuildPrompt() {
  if (!state.selected) return;
  const answers = [
    `Scene: ${$("v_scene").value}.`,
    `Camera motion: ${$("v_motion").value}.`,
    `Mood: ${$("v_mood").value}.`,
    `Key action: ${$("v_action").value}.`,
    $("v_instruction").value ? `Extra direction: ${$("v_instruction").value}.` : "",
  ].filter(Boolean).join(" ");
  setStatus("genStatus", "✨ AI building prompt…");
  try {
    const data = await invokeFn("ai-rewrite-product", {
      mode: "video_prompt",
      title: state.selected.title,
      description: state.selected.description || "",
      category: state.selected.categories?.name || "",
      tone: $("v_style").value,
      instruction: `Build a fresh cinematic 9:16 product video prompt. Follow these requirements exactly: ${answers}. Campaign brief: ${briefSummary(state.selected)}`,
    });
    if (data?.result) { $("v_prompt").value = data.result; setStatus("genStatus", "✨ Prompt built", "ok"); }
    else setStatus("genStatus", data?.error || "AI build failed", "err");
  } catch (e) { setStatus("genStatus", e.message, "err"); }
}

async function aiRewritePrompt() {
  if (!state.selected) return;
  setStatus("genStatus", "✨ Rewriting prompt…");
  try {
    const data = await invokeFn("ai-rewrite-product", {
      mode: "video_prompt",
      title: state.selected.title,
      description: state.selected.description || "",
      category: state.selected.categories?.name || "",
      tone: $("v_style").value,
      currentPrompt: $("v_prompt").value,
      instruction: $("v_instruction").value || "Make it more cinematic and engaging",
    });
    if (data?.result) { $("v_prompt").value = data.result; setStatus("genStatus", "✨ Rewritten", "ok"); }
    else setStatus("genStatus", data?.error || "Rewrite failed", "err");
  } catch (e) { setStatus("genStatus", e.message, "err"); }
}

// ---------- generation ----------
async function generatePreview() {
  if (!state.selected) return;
  const p = state.selected;
  const fmt = state.format;
  $("previewBox").classList.add("hidden");
  $("previewBox").innerHTML = "";
  $("generateBtn").disabled = true;

  try {
    if (fmt === "static") {
      state.preview = { status: "ready", videoUrl: p.image_url };
      renderPreview();
      setStatus("genStatus", "✓ Using product image", "ok");
      return;
    }

    if (fmt === "carousel") {
      setStatus("genStatus", "🖼 Rendering 5 slides…");
      const data = await invokeFn("generate-ig-carousel", { action: "generate", product_id: p.id });
      if (data?.success && Array.isArray(data.slides) && data.slides.length >= 2) {
        state.preview = { status: "ready", slides: data.slides };
        renderPreview();
        setStatus("genStatus", "✅ Carousel ready", "ok");
      } else {
        setStatus("genStatus", data?.message || "Carousel failed", "err");
      }
      return;
    }

    // reel / story
    setStatus("genStatus", "🎬 Generating cinematic video… (up to a couple of minutes)");
    const data = await invokeFn("generate-kling-video", {
      product_id: p.id,
      prompt: $("v_prompt").value,
      duration: Number($("v_duration").value),
      aspect_ratio: "9:16",
      force: true,
    });
    if (!data?.success) { setStatus("genStatus", data?.message || "Video generation failed", "err"); return; }

    if (data.status === "ready" && data.video_url) {
      state.preview = { status: "ready", videoUrl: data.video_url };
      renderPreview();
      setStatus("genStatus", "✅ Reel ready", "ok");
      return;
    }

    // Poll
    setStatus("genStatus", data.message || "Generating… polling status");
    await pollKlingStatus(p.id);
  } catch (e) {
    setStatus("genStatus", e.message, "err");
  } finally {
    $("generateBtn").disabled = false;
  }
}

async function pollKlingStatus(productId) {
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 6000));
    try {
      const data = await invokeFn("generate-kling-video", { action: "status", product_id: productId });
      if (data?.status === "ready" && data.video_url) {
        state.preview = { status: "ready", videoUrl: data.video_url };
        renderPreview();
        setStatus("genStatus", "✅ Reel ready", "ok");
        return;
      }
      if (data?.status === "failed") { setStatus("genStatus", data.message || "Generation failed", "err"); return; }
      setStatus("genStatus", data?.message || `Generating… (${i + 1}/40)`);
    } catch (e) { /* keep polling */ }
  }
  setStatus("genStatus", "Timed out waiting for video — try again", "err");
}

function renderPreview() {
  const box = $("previewBox");
  if (!state.preview) { box.classList.add("hidden"); return; }
  box.classList.remove("hidden");
  if (state.preview.slides) {
    box.innerHTML = `<div class="slides">${state.preview.slides.map((s) => `<img src="${escapeHtml(s)}" />`).join("")}</div>`;
  } else if (state.preview.videoUrl) {
    const isImg = /\.(png|jpe?g|webp|gif)(\?|$)/i.test(state.preview.videoUrl) || state.format === "static";
    box.innerHTML = isImg
      ? `<img src="${escapeHtml(state.preview.videoUrl)}" alt="preview" />`
      : `<video src="${escapeHtml(state.preview.videoUrl)}" controls playsinline muted></video>`;
  }
}

// ---------- caption ----------
async function aiCaption() {
  if (!state.selected) return;
  const primary = Array.from(state.platforms)[0] || "instagram";
  setStatus("pushStatus", "✨ AI writing caption…");
  try {
    const data = await invokeFn("zernio-push", {
      action: "preview_caption",
      product_id: state.selected.id,
      platform: primary,
      ig_format: state.format,
      current_caption: $("caption").value || undefined,
      ai_instruction: `${$("captionInstr").value || "Polish and make more engaging"}. Campaign brief: ${briefSummary(state.selected)}`,
    });
    if (data?.success && data.caption) { $("caption").value = data.caption; setStatus("pushStatus", "✨ Caption ready", "ok"); }
    else setStatus("pushStatus", data?.message || "Caption failed", "err");
  } catch (e) { setStatus("pushStatus", e.message, "err"); }
}

// ---------- push ----------
async function pushNow() {
  if (!state.selected) return;
  if (!state.preview || state.preview.status !== "ready") {
    return setStatus("pushStatus", "Generate the preview first", "err");
  }
  const targets = Array.from(state.platforms).filter((p) => state.connected[p]);
  if (!targets.length) return setStatus("pushStatus", "No connected platform selected — connect in admin → Integrations", "err");

  $("pushBtn").disabled = true;
  setStatus("pushStatus", `🚀 Pushing to ${targets.join(", ")}…`);
  try {
    const data = await invokeFn("zernio-push", {
      action: "push_product",
      product_id: state.selected.id,
      platforms: targets,
      ig_format: state.format,
      custom_caption: $("caption").value || "",
    });
    if (data?.success !== false) setStatus("pushStatus", `✅ Push queued to ${targets.join(", ")}. Track in admin → Zernio → History.`, "ok");
    else setStatus("pushStatus", data?.message || "Push failed", "err");
  } catch (e) { setStatus("pushStatus", e.message, "err"); }
  $("pushBtn").disabled = false;
}

// ---------- UI ----------
function setStatus(id, msg, cls) {
  const el = $(id);
  el.textContent = msg || "";
  el.className = "status" + (cls ? " " + cls : "");
}

function fillSelect(id, opts) {
  $(id).innerHTML = opts.map((o) => `<option>${escapeHtml(o)}</option>`).join("");
}

function bindEvents() {
  $("closeBtn").onclick = () => {
    const embedded = new URLSearchParams(location.search).get("embedded") === "1";
    if (embedded) { try { parent.postMessage({ type: "cd-navigate", page: "popup.html" }, "*"); } catch {} return; }
    window.close();
  };
  $("reloadProducts").onclick = loadProducts;
  $("prodSearch").oninput = renderProducts;

  document.querySelectorAll("#formatChips .chip").forEach((c) => {
    c.onclick = () => {
      document.querySelectorAll("#formatChips .chip").forEach((x) => x.classList.remove("active"));
      c.classList.add("active");
      state.format = c.dataset.format;
      const isVideo = state.format === "reel" || state.format === "story";
      $("videoControls").classList.toggle("hidden", !isVideo);
      state.preview = null;
      renderPreview();
      $("genStatus").textContent = "";
    };
  });
  document.querySelectorAll("#platformChips .chip").forEach((c) => {
    c.onclick = () => {
      const p = c.dataset.platform;
      if (state.platforms.has(p)) state.platforms.delete(p); else state.platforms.add(p);
      if (state.platforms.size === 0) state.platforms.add(p); // never empty
      document.querySelectorAll("#platformChips .chip").forEach((x) => {
        x.classList.toggle("active", state.platforms.has(x.dataset.platform));
      });
    };
  });

  // brief autosave
  ["b_hook","b_tone","b_audience","b_sellingPoints","b_cta","b_hashtags","b_urgency","b_mentionPrice","b_mentionDiscount"]
    .forEach((id) => { $(id).addEventListener("change", saveBrief); $(id).addEventListener("input", saveBrief); });

  $("v_style").onchange = buildDefaultPrompt;
  $("buildPromptBtn").onclick = aiBuildPrompt;
  $("rewritePromptBtn").onclick = aiRewritePrompt;
  $("generateBtn").onclick = generatePreview;
  $("aiCaptionBtn").onclick = aiCaption;
  $("pushBtn").onclick = pushNow;

  // Per-field AI write
  document.querySelectorAll(".aiFieldBtn").forEach((b) => {
    b.onclick = () => aiWriteField(b.dataset.brief, b);
  });
  $("aiFillAllBtn").onclick = aiFillAll;
}

// ---------- AI brief writers ----------
const FIELD_TO_ID = { hook: "b_hook", tone: "b_tone", audience: "b_audience",
  urgency: "b_urgency", sellingPoints: "b_sellingPoints", cta: "b_cta", hashtags: "b_hashtags" };

async function aiWriteField(field, btn) {
  if (!state.selected) return setStatus("briefStatus", "Select a product first", "err");
  const id = FIELD_TO_ID[field]; if (!id) return;
  const el = $(id);
  if (btn) btn.disabled = true;
  setStatus("briefStatus", `✨ AI writing ${field}…`);
  try {
    const data = await invokeFn("ai-rewrite-product", {
      mode: "brief_field",
      field,
      title: state.selected.title,
      description: state.selected.description || state.selected.short_description || "",
      category: state.selected.categories?.name || "",
      instruction: `Audience context: ${$("b_audience").value || "deal hunters"}. Tone: ${$("b_tone").value}.`,
    });
    const v = (data?.result || "").trim();
    if (!v) throw new Error(data?.error || "Empty response");
    if (el.tagName === "SELECT") {
      const opt = Array.from(el.options).find((o) => o.value.toLowerCase() === v.toLowerCase() || o.text.toLowerCase() === v.toLowerCase());
      if (opt) el.value = opt.value; else el.value = v;
    } else {
      el.value = v;
    }
    saveBrief();
    setStatus("briefStatus", `✨ ${field} filled`, "ok");
  } catch (e) { setStatus("briefStatus", e.message, "err"); }
  if (btn) btn.disabled = false;
}

async function aiFillAll() {
  if (!state.selected) return setStatus("briefStatus", "Select a product first", "err");
  const btn = $("aiFillAllBtn"); btn.disabled = true;
  setStatus("briefStatus", "✨ AI writing full brief…");
  try {
    const data = await invokeFn("ai-rewrite-product", {
      mode: "brief_all",
      title: state.selected.title,
      description: state.selected.description || state.selected.short_description || "",
      category: state.selected.categories?.name || "",
    });
    let obj = null;
    try { obj = JSON.parse((data?.result || "").replace(/^```json\s*|\s*```$/g, "")); }
    catch { throw new Error("AI returned invalid JSON"); }
    const setSel = (id, v) => {
      const el = $(id); if (!el || v == null) return;
      if (el.tagName === "SELECT") {
        const opt = Array.from(el.options).find((o) => o.value.toLowerCase() === String(v).toLowerCase() || o.text.toLowerCase() === String(v).toLowerCase());
        if (opt) el.value = opt.value;
      } else { el.value = v; }
    };
    setSel("b_hook", obj.hook);
    setSel("b_tone", obj.tone);
    setSel("b_audience", obj.audience);
    setSel("b_urgency", obj.urgency);
    setSel("b_sellingPoints", obj.sellingPoints);
    setSel("b_cta", obj.cta);
    setSel("b_hashtags", obj.hashtags);
    saveBrief();
    setStatus("briefStatus", "✨ Full brief filled", "ok");
  } catch (e) { setStatus("briefStatus", e.message, "err"); }
  btn.disabled = false;
}

// ---------- Hover image preview ----------
function initHoverPreview() {
  const box = document.getElementById("hoverPreview");
  if (!box) return;
  const img = box.querySelector("img");
  function place(e) {
    const w = 320, h = 320, pad = 14;
    let x = e.clientX + pad, y = e.clientY + pad;
    if (x + w > window.innerWidth) x = e.clientX - w - pad;
    if (y + h > window.innerHeight) y = e.clientY - h - pad;
    box.style.left = Math.max(4, x) + "px";
    box.style.top = Math.max(4, y) + "px";
  }
  document.addEventListener("mouseover", (e) => {
    const t = e.target.closest(".productGrid .card img, .selectedProd img, .previewBox img, .previewBox .slides img");
    if (!t || !t.src) return;
    img.src = t.src;
    box.style.display = "block";
    place(e);
  });
  document.addEventListener("mousemove", (e) => { if (box.style.display === "block") place(e); });
  document.addEventListener("mouseout", (e) => {
    if (!e.relatedTarget || !e.relatedTarget.closest?.(".productGrid .card img, .selectedProd img, .previewBox img")) {
      box.style.display = "none";
    }
  });
}

// ---------- init ----------
(async function init() {
  fillSelect("v_scene", SCENE_OPTIONS);
  fillSelect("v_motion", MOTION_OPTIONS);
  fillSelect("v_mood", MOOD_OPTIONS);
  fillSelect("v_action", ACTION_OPTIONS);

  bindEvents();
  initHoverPreview();
  await loadBrief();

  const saved = await store.get("session");
  if (!saved) {
    document.body.innerHTML = '<div style="padding:40px;text-align:center;font-family:system-ui;">Please sign in from the extension popup first.</div>';
    return;
  }
  state.session = saved;
  const ok = await refreshIfNeeded();
  if (!ok) {
    document.body.innerHTML = '<div style="padding:40px;text-align:center;font-family:system-ui;">Session expired. Sign in again from the extension popup.</div>';
    return;
  }

  // Resolve role + subadmin profile
  state.userId = decodeJwtSub(state.session.access_token);
  if (state.userId) {
    try {
      const isAdmin = await api(`/rest/v1/rpc/has_role`, { method: "POST", body: JSON.stringify({ _user_id: state.userId, _role: "admin" }) });
      if (isAdmin === true) state.role = "admin";
    } catch {}
    if (state.role !== "admin") {
      try {
        const isSub = await api(`/rest/v1/rpc/has_role`, { method: "POST", body: JSON.stringify({ _user_id: state.userId, _role: "subadmin" }) });
        if (isSub === true) state.role = "subadmin";
      } catch {}
    }
    if (state.role === "subadmin") {
      try {
        const rows = await api(`/rest/v1/subadmin_profiles?select=*&user_id=eq.${state.userId}&limit=1`);
        state.subadmin = Array.isArray(rows) ? rows[0] : null;
      } catch {}
    }
  }
  const badge = document.querySelector(".brand span");
  if (badge && state.role === "subadmin" && state.subadmin) {
    badge.innerHTML = `Social <b>Studio</b> <span style="font-size:11px;opacity:.7;margin-left:6px">• ${escapeHtml(state.subadmin.display_name)}</span>`;
  }

  renderVideoPromptPresets();
  await Promise.all([loadProducts(), loadConnections()]);
})();

function renderVideoPromptPresets() {
  const holder = document.getElementById("videoPromptPresets");
  if (!holder) return;
  holder.innerHTML = VIDEO_PROMPT_PRESETS.map((p, i) =>
    `<span class="preset" data-i="${i}" title="${escapeHtml(p.prompt)}">${escapeHtml(p.label)}</span>`
  ).join("");
  holder.onclick = (e) => {
    const t = e.target.closest(".preset");
    if (!t) return;
    const preset = VIDEO_PROMPT_PRESETS[Number(t.dataset.i)];
    if (!preset) return;
    const productTitle = state.selected?.title || "the product";
    $("v_prompt").value = preset.prompt.replace(/\{PRODUCT\}/g, productTitle);
  };
}
