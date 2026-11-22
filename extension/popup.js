// Curator District — Chrome Extension Importer
// Uses raw REST/Auth against Supabase (safe: anon key only, admin acts with own session token).

const SUPABASE_URL = "https://enynfmlvgwnnnoveovni.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVueW5mbWx2Z3dubm5vdmVvdm5pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA3ODM2MzEsImV4cCI6MjA4NjM1OTYzMX0.E71kfJSCxMDotWupUHEV8WZvv0hg-L9a_CTaWpO6jss";

const $ = (id) => document.getElementById(id);

// ---------- embedded (in-page Amazon sidebar) mode ----------
const EMBEDDED = new URLSearchParams(location.search).get("embedded") === "1";
let HOST_URL = "";
if (EMBEDDED) {
  document.documentElement.classList.add("embedded");
  document.addEventListener("DOMContentLoaded", () => document.body.classList.add("embedded"));
  // The host page address comes from the browser itself, never from page
  // messages, so the Amazon page's scripts cannot change it.
  window.cdHostUrlReady = (async () => {
    try {
      const tab = await chrome.tabs.getCurrent();
      if (tab?.url) HOST_URL = tab.url;
    } catch {}
    if (!HOST_URL) {
      try {
        const r = await chrome.runtime.sendMessage({ type: "cd-get-host-url" });
        if (typeof r?.url === "string") HOST_URL = r.url;
      } catch {}
    }
    const fill = () => { const input = $("url"); if (HOST_URL && input && !input.value) input.value = HOST_URL; };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fill); else fill();
    return HOST_URL;
  })();
  const tellParent = (msg) => { try { parent.postMessage(msg, "*"); } catch {} };
  window.addEventListener("load", () => tellParent({ type: "cd-ready" }));
  window.cdTellParent = tellParent;
}

async function currentPageUrl() {
  if (EMBEDDED) return HOST_URL || (await window.cdHostUrlReady) || "";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab?.url || "";
  } catch { return ""; }
}
const state = {
  session: null,
  categories: [],
  platforms: [],
  associateTag: "",
  fetchedImages: [],
  productDraft: null,
  userId: null,
  role: null,          // 'admin' | 'subadmin' | null
  subadmin: null,      // subadmin_profiles row (if subadmin)
  mainShopOwnerId: null, // for admin: owner_id used when saving products (shopnyrahomeco)
  collections: [],     // collections of the signed-in shop
  brands: [],          // available brands
};

// Owner id of the shop the signed-in user publishes to.
function shopOwnerId() {
  return (state.role === "admin" ? (state.mainShopOwnerId || state.userId) : state.userId) || null;
}


function decodeJwtSub(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.sub || null;
  } catch { return null; }
}

// ---------- storage helpers ----------
const store = {
  get: (k) => new Promise((res) => chrome.storage.local.get(k, (v) => res(v[k]))),
  set: (k, v) => new Promise((res) => chrome.storage.local.set({ [k]: v }, res)),
  del: (k) => new Promise((res) => chrome.storage.local.remove(k, res)),
};

// ---------- api helpers ----------
async function api(path, options = {}) {
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (state.session?.access_token) headers.Authorization = `Bearer ${state.session.access_token}`;
  else headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  const res = await fetch(`${SUPABASE_URL}${path}`, { ...options, headers });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) throw new Error(body?.error?.message || body?.message || body?.msg || `HTTP ${res.status}`);
  return body;
}

async function invokeFn(name, body) {
  return api(`/functions/v1/${name}`, { method: "POST", body: JSON.stringify(body || {}) });
}

// ---------- auth ----------
async function login(email, password) {
  const data = await api(`/auth/v1/token?grant_type=password`, {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  state.session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: Date.now() + (data.expires_in * 1000) };
  await store.set("session", state.session);
  return state.session;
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

async function signOut() {
  state.session = null;
  await store.del("session");
  render();
}

// ---------- load lookups ----------
async function loadLookups() {
  try {
    state.userId = state.session?.access_token ? decodeJwtSub(state.session.access_token) : null;

    // Determine role + subadmin profile
    state.role = null;
    state.subadmin = null;
    if (state.userId) {
      try {
        const isAdmin = await api(`/rest/v1/rpc/has_role`, {
          method: "POST",
          body: JSON.stringify({ _user_id: state.userId, _role: "admin" }),
        });
        if (isAdmin === true) state.role = "admin";
      } catch {}
      if (state.role !== "admin") {
        try {
          const isSub = await api(`/rest/v1/rpc/has_role`, {
            method: "POST",
            body: JSON.stringify({ _user_id: state.userId, _role: "subadmin" }),
          });
          if (isSub === true) state.role = "subadmin";
        } catch {}
      }
      if (state.role === "subadmin") {
        try {
          const rows = await api(`/rest/v1/subadmin_profiles?select=*&user_id=eq.${state.userId}&limit=1`);
          state.subadmin = Array.isArray(rows) ? rows[0] : null;
        } catch {}
      }
      // For admin: find the "main" shop profile (shopnyrahomeco preferred, else any owned by this admin)
      if (state.role === "admin") {
        try {
          const mine = await api(`/rest/v1/subadmin_profiles?select=user_id,shop_slug&user_id=eq.${state.userId}&limit=1`);
          if (Array.isArray(mine) && mine[0]) {
            state.mainShopOwnerId = mine[0].user_id;
          } else {
            const main = await api(`/rest/v1/subadmin_profiles?select=user_id&shop_slug=eq.shopnyrahomeco&limit=1`);
            state.mainShopOwnerId = Array.isArray(main) && main[0] ? main[0].user_id : state.userId;
          }
        } catch { state.mainShopOwnerId = state.userId; }
      }
    }

    const [cats, plats, settings] = await Promise.all([
      api(`/rest/v1/categories?select=id,name&order=name.asc`),
      api(`/rest/v1/platforms?select=id,name,website_url&is_active=eq.true`),
      state.role === "admin"
        ? api(`/rest/v1/admin_settings?select=key,value&key=eq.amazon_associate_tag`).catch(() => [])
        : Promise.resolve([]),
    ]);
    state.categories = cats || [];
    state.platforms = plats || [];

    // Store ID: subadmin uses their profile.amazon_tag; admin uses global setting
    if (state.role === "subadmin") {
      state.associateTag = state.subadmin?.amazon_tag || "";
    } else {
      const tagRow = (settings || []).find((s) => s.key === "amazon_associate_tag");
      state.associateTag = tagRow?.value || "";
    }
    const storeInput = $("storeId");
    if (storeInput) storeInput.value = state.associateTag;

    // Show shop label
    const shopBadge = $("shopBadge");
    if (shopBadge) {
      if (state.role === "subadmin" && state.subadmin) {
        shopBadge.textContent = `Shop: ${state.subadmin.display_name} (/shop/${state.subadmin.shop_slug})`;
        shopBadge.classList.remove("hidden");
      } else if (state.role === "admin") {
        // Look up shop slug of main shop for display
        try {
          const rows = await api(`/rest/v1/subadmin_profiles?select=display_name,shop_slug&user_id=eq.${state.mainShopOwnerId || state.userId}&limit=1`);
          const s = Array.isArray(rows) && rows[0];
          shopBadge.textContent = s ? `Admin → Shop: ${s.display_name} (/shop/${s.shop_slug})` : "Signed in as Admin";
        } catch { shopBadge.textContent = "Signed in as Admin"; }
        shopBadge.classList.remove("hidden");
      } else {
        shopBadge.classList.add("hidden");
      }
    }

    const sel = $("f_category");
    sel.innerHTML = '<option value="">— none —</option>' + state.categories.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");

    // Collections of the signed-in shop
    try {
      const owner = shopOwnerId();
      if (owner) {
        const cols = await api(`/rest/v1/collections?select=id,name&owner_id=eq.${owner}&is_active=eq.true&order=display_order.asc`);
        state.collections = Array.isArray(cols) ? cols : [];
        const csel = $("f_collection");
        if (csel) {
          csel.innerHTML = '<option value="">— none —</option>' + state.collections.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
        }
      }
    } catch (e) { console.warn("collections failed", e); }

    // Brands (global list)
    try {
      const brands = await api(`/rest/v1/brands?select=id,name&order=name.asc`);
      state.brands = Array.isArray(brands) ? brands : [];
      const bsel = $("f_brand");
      if (bsel) {
        bsel.innerHTML = '<option value="">— none —</option>' + state.brands.map((b) => `<option value="${b.id}">${escapeHtml(b.name)}</option>`).join("");
      }
    } catch (e) { console.warn("brands failed", e); }
  } catch (e) {
    console.warn("lookups failed", e);
  }
}

async function saveStoreId(tag) {
  const clean = (tag || "").trim();
  if (state.role === "subadmin" && state.userId) {
    await api(`/rest/v1/subadmin_profiles?user_id=eq.${state.userId}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ amazon_tag: clean }),
    });
    if (state.subadmin) state.subadmin.amazon_tag = clean;
  } else {
    await api(`/rest/v1/admin_settings?on_conflict=key`, {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({ key: "amazon_associate_tag", value: clean }),
    });
  }
  state.associateTag = clean;
}

// ---------- affiliate tag rewrite ----------
function rewriteAffiliateTag(url, tag) {
  if (!tag || !url) return url;
  try {
    const u = new URL(url);
    if (!/amazon\./i.test(u.hostname)) return url;
    u.searchParams.set("tag", tag);
    return u.toString();
  } catch { return url; }
}

// ---------- fetch product ----------
async function fetchProduct(url) {
  const data = await invokeFn("fetch-product-details", { url });
  if (!data?.success || !data.product) throw new Error(data?.error || "Fetch failed");
  return data.product;
}

// ---------- ai rewrite ----------
async function aiRewrite(mode) {
  const title = $("f_title").value;
  const description = $("f_desc").value;
  const data = await invokeFn("ai-rewrite-product", { mode, title, description });
  if (data?.error) throw new Error(data.error);
  const result = (data?.result || "").trim();
  if (!result) throw new Error("Empty AI response");
  if (mode === "title") $("f_title").value = result;
  else $("f_desc").value = result;
}

// ---------- ai slug shortener ----------
async function aiShortenSlug() {
  const title = $("f_title").value.trim();
  if (!title) throw new Error("Enter/fetch a title first");
  const data = await invokeFn("ai-rewrite-product", {
    mode: "brief_field",
    field: "slug",
    title,
    description: $("f_desc").value.trim(),
    instruction: "Generate a very short, catchy URL slug — 2 to 4 lowercase words max, hyphen separated, no numbers or special chars. Return ONLY the slug text.",
  });
  const raw = (data?.result || "").trim().split(/\s+/).slice(0, 6).join(" ");
  const slug = slugify(raw) || slugify(title.split(/\s+/).slice(0, 3).join(" "));
  $("f_slug").value = slug;
  return slug;
}

// ---------- image enhance ----------
async function enhanceImage(image_url, prompt) {
  const data = await invokeFn("ai-enhance-image", {
    image_url,
    prompt,
    title: $("f_title").value.trim(),
    description: $("f_desc").value.trim(),
  });
  if (data?.error) throw new Error(data.error);
  if (!data?.url) throw new Error("No image returned");
  return { url: data.url, fallback: !!data.fallback, note: data.note || "" };
}

// ---------- save product ----------
function slugify(v) {
  return (v || "").trim().replace(/^\/+/, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
}

function autoDetectCategory(title, desc) {
  const text = `${title || ""} ${desc || ""}`.toLowerCase();
  const match = state.categories.find((c) => text.includes(c.name.toLowerCase()));
  return match?.id || null;
}

function autoDetectBrand(title, desc) {
  const text = `${title || ""} ${desc || ""}`.toLowerCase();
  const match = (state.brands || []).find((b) => b.name && text.includes(String(b.name).toLowerCase()));
  return match?.id || null;
}

async function saveProduct({ title, description, image_url, image_urls, price, original_price, category_id, collection_id, brand_id, slug, affiliate_url, is_hidden = false }) {
  let amazonPlatform = state.platforms.find((p) => /amazon/i.test(p.name));
  if (!amazonPlatform) {
    const created = await api(`/rest/v1/platforms`, {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ name: "Amazon", website_url: "https://www.amazon.com", is_active: true }),
    });
    amazonPlatform = Array.isArray(created) ? created[0] : created;
    state.platforms.push(amazonPlatform);
  }

  const productRow = {
    title,
    slug: slug ? slugify(slug) || null : null,
    short_description: description || null,
    image_url: image_url || null,
    image_urls: image_urls && image_urls.length ? image_urls : null,
    category_id: category_id || autoDetectCategory(title, description) || null,
    brand_id: brand_id || autoDetectBrand(title, description) || null,
    is_featured: false,
    is_hidden: !!is_hidden,
    owner_id: (state.role === "admin" ? (state.mainShopOwnerId || state.userId) : state.userId) || null,
  };
  const productArr = await api(`/rest/v1/products`, {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(productRow),
  });
  const product = Array.isArray(productArr) ? productArr[0] : productArr;

  const listing = {
    product_id: product.id,
    platform_id: amazonPlatform.id,
    price: Number(price) || 0,
    original_price: original_price ? Number(original_price) : null,
    affiliate_url: rewriteAffiliateTag(affiliate_url, state.associateTag),
  };
  await api(`/rest/v1/platform_listings`, {
    method: "POST",
    body: JSON.stringify(listing),
  });
  if (collection_id) {
    try {
      await api(`/rest/v1/product_collections`, {
        method: "POST",
        body: JSON.stringify({ product_id: product.id, collection_id }),
      });
    } catch (e) { console.warn("collection link failed", e); }
  }

  return product;
}


// ---------- AI Post & Publish ----------
const APP_URL = "https://www.curatordistrict.com";
state.lastSavedProductId = null;

function showPostBar(productId, title) {
  if (!productId) return;
  state.lastSavedProductId = productId;
  const bar = $("postBar");
  if (!bar) return;
  $("postBarTitle").textContent = title || "";
  bar.classList.remove("hidden");
}

function hidePostBar() {
  const bar = $("postBar");
  if (bar) bar.classList.add("hidden");
}

function openPostModal(productId) {
  const modal = $("postModal");
  const frame = $("postFrame");
  if (!modal || !frame || !productId) return;
  const params = new URLSearchParams({ product: productId });
  if (state.session?.access_token) params.set("access_token", state.session.access_token);
  if (state.session?.refresh_token) params.set("refresh_token", state.session.refresh_token);
  frame.src = `${APP_URL}/ext/post#${params.toString()}`;
  modal.classList.remove("hidden");
}

function closePostModal() {
  const modal = $("postModal");
  const frame = $("postFrame");
  if (frame) frame.src = "about:blank";
  if (modal) modal.classList.add("hidden");
}

window.addEventListener("message", (e) => {
  // Only the extension's own posting window may close itself.
  const frame = $("postFrame");
  if (e.origin !== new URL(APP_URL).origin || !frame || e.source !== frame.contentWindow) return;
  if (e.data?.type === "cd-post-close") closePostModal();
});

// ---------- UI ----------
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

function setStatus(msg, isErr = false) {
  const el = $("status");
  el.textContent = msg || "";
  el.style.color = isErr ? "#d33" : "#666";
}

function uniqueUrls(urls) {
  return Array.from(new Set((urls || []).map((u) => String(u || "").trim()).filter(Boolean)));
}

function setMainImage(url) {
  const input = $("f_image");
  input.value = url;
  // Force reflow + fire input so any listeners (and the DOM value) update.
  try { input.dispatchEvent(new Event("input", { bubbles: true })); } catch {}
  try { input.blur(); } catch {}
  renderGallery();
  refreshEnhanceSrc();
}

function renderGallery() {
  const gal = $("imageGallery");
  gal.innerHTML = "";
  const main = ($("f_image").value || "").trim();
  state.fetchedImages.forEach((url) => {
    const img = document.createElement("img");
    img.src = url;
    img.dataset.url = url;
    img.title = "Click to set as main image";
    if (url === main) img.classList.add("selected");
    gal.appendChild(img);
  });
  // Event delegation — avoids stale per-element handlers across renders.
  gal.onclick = (e) => {
    const t = e.target;
    if (t && t.tagName === "IMG" && t.dataset.url) {
      e.preventDefault();
      setMainImage(t.dataset.url);
    }
  };
  refreshEnhanceSrc();
}

function refreshEnhanceSrc() {
  const pick = $("enhancePicker");
  if (!pick) return;
  const main = ($("f_image").value || "").trim();
  const opts = uniqueUrls([main, ...state.fetchedImages]);
  const previous = pick.dataset.value || "";
  const selected = opts.includes(previous) ? previous : (opts.includes(main) ? main : (opts[0] || ""));
  pick.dataset.value = selected;
  pick.innerHTML = opts.map((u) => `
    <div class="thumb ${u === selected ? "selected" : ""}" data-url="${escapeHtml(u)}" title="${escapeHtml(u)}">
      <img src="${escapeHtml(u)}" alt="" onerror="this.style.opacity=.3" />
    </div>`).join("");
  pick.onclick = (e) => {
    const t = e.target.closest(".thumb");
    if (!t) return;
    pick.dataset.value = t.dataset.url;
    pick.querySelectorAll(".thumb").forEach((x) => x.classList.toggle("selected", x === t));
    updateEnhancePreview();
  };
  updateEnhancePreview();
}

function getEnhanceSelected() { return $("enhancePicker")?.dataset.value || ""; }

function updateEnhancePreview() {
  const img = $("enhancePreview");
  const src = getEnhanceSelected();
  if (!img) return;
  img.classList.toggle("hidden", !src);
  if (src) img.src = src;
}

function fillEditor(p, url) {
  $("editor").classList.remove("hidden");
  $("f_title").value = p.title || "";
  $("f_desc").value = p.description || "";
  $("f_price").value = p.price || "";
  $("f_original").value = p.original_price || "";
  $("f_image").value = p.image || "";
  $("f_category").value = autoDetectCategory(p.title, p.description) || "";
  $("f_slug").value = slugify(p.title || "");
  state.fetchedImages = uniqueUrls([p.image, ...(p.images || [])]);
  state.productDraft = { affiliate_url: url || p.url };
  renderGallery();
}

function collectForm() {
  return {
    title: $("f_title").value.trim(),
    description: $("f_desc").value.trim(),
    image_url: $("f_image").value.trim(),
    image_urls: uniqueUrls([$("f_image").value.trim(), ...state.fetchedImages]),
    price: $("f_price").value,
    original_price: $("f_original").value,
    category_id: $("f_category").value || null,
    collection_id: ($("f_collection") && $("f_collection").value) || null,
    brand_id: ($("f_brand") && $("f_brand").value) || null,
    slug: $("f_slug").value.trim(),
    affiliate_url: state.productDraft?.affiliate_url || "",
  };
}

// ---------- events ----------
function bindEvents() {
  $("loginBtn").onclick = async () => {
    $("loginError").textContent = "";
    const btn = $("loginBtn"); btn.disabled = true; btn.textContent = "Signing in…";
    try {
      await login($("email").value.trim(), $("password").value);
      await loadLookups();
      render();
    } catch (e) {
      $("loginError").textContent = e.message || "Login failed";
    }
    btn.disabled = false; btn.textContent = "Sign in";
  };

  $("signOut").onclick = signOut;

  const collapseBtn = $("collapsePanel");
  const detachBtn = $("detachPanel");
  if (EMBEDDED) {
    collapseBtn?.classList.remove("hidden");
    detachBtn?.classList.remove("hidden");
    if (collapseBtn) collapseBtn.onclick = () => window.cdTellParent({ type: "cd-collapse" });
    if (detachBtn) detachBtn.onclick = () => window.cdTellParent({ type: "cd-detach", page: "popup.html", width: 430, height: 760 });
  }

  $("openSocial").onclick = async () => {
    // Pass session to the child window via chrome.storage (already stored).
    const url = chrome.runtime.getURL("social.html");
    if (EMBEDDED) {
      window.cdTellParent({ type: "cd-navigate", page: "social.html" });
      return;
    }
    try {
      await chrome.windows.create({ url, type: "popup", width: 1180, height: 800 });
    } catch {
      window.open(url, "_blank");
    }
  };

  $("saveStoreId").onclick = async () => {
    const tag = $("storeId").value.trim();
    if (!tag) return setStatus("Enter a store/tracking ID", true);
    setStatus("Saving Store ID…");
    try {
      await saveStoreId(tag);
      setStatus(`✅ Store ID saved: ${tag}`);
    } catch (e) { setStatus(e.message, true); }
  };

  document.querySelectorAll(".tab").forEach((t) => {
    t.onclick = () => {
      document.querySelectorAll(".tab").forEach((x) => x.classList.remove("active"));
      t.classList.add("active");
      const id = t.dataset.tab;
      $("tab-single").classList.toggle("hidden", id !== "single");
      $("tab-bulk").classList.toggle("hidden", id !== "bulk");
    };
  });

  $("useCurrentTab").onclick = async () => {
    const url = await currentPageUrl();
    if (url) $("url").value = url;
  };

  $("fetchBtn").onclick = async () => {
    const url = $("url").value.trim();
    if (!url) return setStatus("Paste a URL first", true);
    setStatus("Fetching…");
    $("fetchBtn").disabled = true;
    try {
      const p = await fetchProduct(url);
      fillEditor(p, url);
      setStatus(`Fetched. ${state.fetchedImages.length} image(s).`);
    } catch (e) { setStatus(e.message, true); }
    $("fetchBtn").disabled = false;
  };

  document.querySelectorAll("[data-ai]").forEach((b) => {
    b.onclick = async () => {
      const mode = b.dataset.ai;
      setStatus(`AI ${mode}…`);
      b.disabled = true;
      try { await aiRewrite(mode); setStatus("✨ Done"); }
      catch (e) { setStatus(e.message, true); }
      b.disabled = false;
    };
  });

  $("f_image").oninput = renderGallery;

  const aiSlugBtn = $("aiSlugBtn");
  if (aiSlugBtn) {
    aiSlugBtn.onclick = async () => {
      aiSlugBtn.disabled = true;
      setStatus("✨ AI shortening slug…");
      try { await aiShortenSlug(); setStatus("✨ Slug ready"); }
      catch (e) { setStatus(e.message, true); }
      aiSlugBtn.disabled = false;
    };
  }

  renderPromptPresets();
}

const PROMPT_PRESETS = [
  { label: "Isolate product (remove BG & extras)", prompt: "Isolate ONLY the main hero product from this image. Completely remove the background and remove every extra accessory, prop, hand, person, packaging, cable or secondary item that is not part of the main product itself. Place the isolated product perfectly centered on a clean pure white seamless background with a soft natural contact shadow. Keep the product 100% identical — same exact shape, colors, materials, labels, textures and details. Sharp focus, high-resolution e-commerce product photography." },
  { label: "Clean white BG", prompt: "Place the exact same product on a clean seamless pure white studio background with soft even lighting. Keep the product identical — same shape, colors, labels, and details. Sharp focus, high resolution, professional e-commerce photography." },
  { label: "Studio lighting", prompt: "Professional studio product photography of the exact same product. Soft key light, subtle rim light, gentle reflections on a glossy surface. Premium commercial look. Do not alter the product itself." },
  { label: "Lifestyle scene", prompt: "Place the exact same product in a realistic lifestyle setting where it is being used (e.g. modern home, desk, kitchen counter as appropriate). Natural daylight, shallow depth of field. Keep the product 100% identical in shape, color, branding and details." },
  { label: "In-use / hands", prompt: "Show the exact same product being used by a person (hands only, realistic). Bright natural light, lifestyle commercial photography style. Product must remain identical — no changes to design, color, or branding." },
  { label: "Gradient BG", prompt: "Place the exact same product on a smooth vibrant gradient background (soft orange to amber). Studio lighting, subtle shadow. Product remains 100% unchanged." },
  { label: "Outdoor natural", prompt: "Place the exact same product outdoors in soft natural sunlight with a clean blurred nature background. Product remains 100% identical in every detail." },
  { label: "Luxury dark", prompt: "Place the exact same product on a dark moody premium surface with dramatic side lighting and soft reflections. Luxury commercial photography. Do not modify the product." },
  { label: "Top-down flat lay", prompt: "Top-down flat-lay photograph of the exact same product on a stylish surface with tasteful complementary props. Bright even lighting. Product stays identical in every detail." },
];

function renderPromptPresets() {
  const wrap = document.getElementById("promptPresets");
  if (!wrap) return;
  wrap.innerHTML = PROMPT_PRESETS.map((p, i) =>
    `<span class="preset" data-i="${i}">${escapeHtml(p.label)}</span>`
  ).join("");
  wrap.onclick = (e) => {
    const t = e.target.closest(".preset");
    if (!t) return;
    const p = PROMPT_PRESETS[Number(t.dataset.i)];
    if (p) $("enhancePrompt").value = p.prompt;
  };
  // enhance picker is a div — handled inside refreshEnhanceSrc via onclick

  $("enhanceBtn").onclick = async () => {
    const src = getEnhanceSelected();
    const prompt = $("enhancePrompt").value.trim();
    if (!src || !prompt) return setStatus("Pick image + write a prompt", true);
    setStatus("Enhancing image…");
    $("enhanceBtn").disabled = true;
    try {
      const result = await enhanceImage(src, prompt);
      const url = result.url;
      state.fetchedImages = uniqueUrls([url, ...state.fetchedImages]);
      $("f_image").value = url;
      renderGallery();
      setStatus(result.fallback ? "✅ Product preserved and set as main" : "✨ Image enhanced and set as main");
    } catch (e) { setStatus(e.message, true); }
    $("enhanceBtn").disabled = false;
  };

  $("postBtn").onclick = async () => {
    if (!state.lastSavedProductId) return setStatus("Save a product first", true);
    await refreshIfNeeded();
    openPostModal(state.lastSavedProductId);
  };
  $("postModalClose").onclick = () => closePostModal();

  $("saveBtn").onclick = async () => {
    const form = collectForm();
    if (!form.title) return setStatus("Title required", true);
    if (!form.affiliate_url) return setStatus("Affiliate URL missing (re-fetch)", true);
    setStatus("Saving…");
    $("saveBtn").disabled = true;
    try {
      const saved = await saveProduct(form);
      setStatus("✅ Product saved. You can edit later in admin.");
      $("editor").classList.add("hidden");
      $("url").value = "";
      state.fetchedImages = [];
      state.productDraft = null;
      showPostBar(saved?.id, form.title);
    } catch (e) { setStatus(e.message, true); }
    $("saveBtn").disabled = false;
  };

  $("bulkStart").onclick = async () => {
    const urls = $("bulkUrls").value.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!urls.length) return setStatus("Paste URLs (one per line)", true);
    const review = $("bulkReview").checked;
    if (review) {
      // review mode: switch to single tab, feed URLs one by one
      document.querySelector('.tab[data-tab="single"]').click();
      setStatus(`Review mode: ${urls.length} URLs queued. Fetch each below.`);
      $("bulkUrls").value = urls.slice(1).join("\n");
      $("url").value = urls[0];
      return;
    }
    const log = $("bulkLog");
    log.innerHTML = "";
    $("bulkStart").disabled = true;
    let ok = 0, fail = 0;
    for (const url of urls) {
      const line = document.createElement("div");
      line.textContent = `⏳ ${url.slice(0, 60)}…`;
      log.appendChild(line);
      log.scrollTop = log.scrollHeight;
      try {
        const p = await fetchProduct(url);
        await saveProduct({
          title: p.title || "Untitled",
          description: p.description || "",
          image_url: p.image || "",
          image_urls: uniqueUrls([p.image, ...(p.images || [])]),
          price: p.price || 0,
          original_price: p.original_price || null,
          category_id: autoDetectCategory(p.title, p.description),
          collection_id: ($("f_collection") && $("f_collection").value) || null,
          brand_id: ($("f_brand") && $("f_brand").value) || null,
          slug: "",
          affiliate_url: url,
          is_hidden: true, // save as draft
        });
        line.className = "ok";
        line.textContent = `✅ ${p.title?.slice(0, 60) || "saved"}`;
        ok++;
      } catch (e) {
        line.className = "err";
        line.textContent = `❌ ${url.slice(0, 40)}: ${e.message}`;
        fail++;
      }
    }
    setStatus(`Done. ${ok} saved as drafts, ${fail} failed. Edit in admin.`);
    $("bulkStart").disabled = false;
  };
}

// ---------- render ----------
function render() {
  const signedIn = !!state.session?.access_token;
  $("loginView").classList.toggle("hidden", signedIn);
  $("appView").classList.toggle("hidden", !signedIn);
  $("signOut").classList.toggle("hidden", !signedIn);
  const openSocial = $("openSocial");
  if (openSocial) openSocial.classList.toggle("hidden", !signedIn);
}

// ---------- init ----------
(async function init() {
  bindEvents();
  const saved = await store.get("session");
  if (saved) {
    state.session = saved;
    const ok = await refreshIfNeeded();
    if (ok) await loadLookups();
    else state.session = null;
  }
  render();
  // Pre-fill current tab URL when opened on a product page
  try {
    const url = await currentPageUrl();
    if (url && /^https?:/i.test(url) && !$("url").value) $("url").value = url;
  } catch {}
})();

// ---------- hover image preview ----------
(function initHoverPreview() {
  const box = document.getElementById("hoverPreview");
  if (!box) return;
  const img = box.querySelector("img");
  function place(e) {
    const pad = 12;
    const w = 300, h = 300;
    let x = e.clientX + pad;
    let y = e.clientY + pad;
    if (x + w > window.innerWidth) x = e.clientX - w - pad;
    if (y + h > window.innerHeight) y = e.clientY - h - pad;
    box.style.left = Math.max(4, x) + "px";
    box.style.top = Math.max(4, y) + "px";
  }
  document.addEventListener("mouseover", (e) => {
    const t = e.target.closest(".gallery img, .thumbPicker img, #enhancePreview, #f_image + *");
    if (!t) return;
    const src = t.tagName === "IMG" ? t.src : "";
    if (!src) return;
    img.src = src;
    box.style.display = "block";
    place(e);
  });
  document.addEventListener("mousemove", (e) => {
    if (box.style.display === "block") place(e);
  });
  document.addEventListener("mouseout", (e) => {
    if (!e.relatedTarget || !e.relatedTarget.closest?.(".gallery img, .thumbPicker img, #enhancePreview")) {
      box.style.display = "none";
    }
  });
})();
