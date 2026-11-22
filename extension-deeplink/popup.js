// Curator District Deeplink — minimal Amazon URL -> short CD link.

const SUPABASE_URL = "https://enynfmlvgwnnnoveovni.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVueW5mbWx2Z3dubm5vdmVvdm5pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA3ODM2MzEsImV4cCI6MjA4NjM1OTYzMX0.E71kfJSCxMDotWupUHEV8WZvv0hg-L9a_CTaWpO6jss";

const $ = (id) => document.getElementById(id);
const EMBEDDED = new URLSearchParams(location.search).get("embedded") === "1";
let HOST_URL = "";

const state = { session: null };

const store = {
  get: (k) => new Promise((r) => chrome.storage.local.get(k, (v) => r(v[k]))),
  set: (k, v) => new Promise((r) => chrome.storage.local.set({ [k]: v }, r)),
  del: (k) => new Promise((r) => chrome.storage.local.remove(k, r)),
};

if (EMBEDDED) {
  document.addEventListener("DOMContentLoaded", () => document.body.classList.add("embedded"));
  // The host page address comes from the browser itself, never from page messages.
  (async () => {
    try {
      const tab = await chrome.tabs.getCurrent();
      if (tab?.url) HOST_URL = tab.url;
    } catch {}
    const fill = () => { const input = $("url"); if (HOST_URL && input && !input.value) input.value = HOST_URL; };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fill); else fill();
  })();
  window.addEventListener("load", () => {
    try { parent.postMessage({ type: "cdl-ready" }, "*"); } catch {}
  });
}

async function currentPageUrl() {
  if (EMBEDDED) return HOST_URL;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab?.url || "";
  } catch { return ""; }
}

async function api(path, options = {}) {
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    "Content-Type": "application/json",
    Authorization: `Bearer ${state.session?.access_token || SUPABASE_ANON_KEY}`,
    ...(options.headers || {}),
  };
  const res = await fetch(`${SUPABASE_URL}${path}`, { ...options, headers });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) throw new Error(body?.error || body?.message || body?.msg || `HTTP ${res.status}`);
  return body;
}

async function login(email, password) {
  const data = await api("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  state.session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + data.expires_in * 1000,
  };
  await store.set("dlSession", state.session);
}

async function refreshIfNeeded() {
  if (!state.session) return false;
  if (state.session.expires_at && state.session.expires_at - Date.now() > 60000) return true;
  try {
    const data = await api("/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      body: JSON.stringify({ refresh_token: state.session.refresh_token }),
    });
    state.session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Date.now() + data.expires_in * 1000,
    };
    await store.set("dlSession", state.session);
    return true;
  } catch {
    state.session = null;
    await store.del("dlSession");
    return false;
  }
}

function setStatus(msg) { $("status").textContent = msg || ""; }

function render() {
  const signedIn = !!state.session;
  $("loginView").classList.toggle("hidden", signedIn);
  $("appView").classList.toggle("hidden", !signedIn);
  $("signOut").classList.toggle("hidden", !signedIn);
  $("collapse").classList.toggle("hidden", !EMBEDDED);
}

async function createLink() {
  const url = $("url").value.trim();
  if (!url) return setStatus("Paste a product link first.");
  $("makeBtn").disabled = true;
  setStatus("Creating your link…");
  try {
    await refreshIfNeeded();
    let title = "";
    try {
      if (!EMBEDDED) {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.url === url) title = (tab.title || "").replace(/\s*[:|-].*amazon.*$/i, "").trim();
      }
    } catch {}
    const data = await api("/functions/v1/deeplink", { method: "POST", body: JSON.stringify({ url, title }) });
    $("shortUrl").value = data.short_url;
    $("targetInfo").textContent = data.tag ? `Affiliate tag: ${data.tag}` : "No affiliate tag set on your shop yet.";
    $("result").classList.remove("hidden");
    setStatus("Ready ✅");
    await saveRecent({ short: data.short_url, source: url });

  } catch (e) {
    setStatus(e.message || "Could not create the link.");
  } finally {
    $("makeBtn").disabled = false;
  }
}

async function saveRecent(item) {
  const list = (await store.get("dlRecent")) || [];
  const next = [item, ...list.filter((x) => x.short !== item.short)].slice(0, 10);
  await store.set("dlRecent", next);
  renderRecent(next);
}

function renderRecent(list) {
  const box = $("recent");
  box.innerHTML = "";
  (list || []).forEach((item) => {
    const el = document.createElement("div");
    el.className = "item";
    el.innerHTML = `<b></b><span></span>`;
    el.querySelector("b").textContent = item.short;
    el.querySelector("span").textContent = item.source;
    el.onclick = () => { navigator.clipboard.writeText(item.short); setStatus("Copied ✅"); };
    box.appendChild(el);
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  state.session = (await store.get("dlSession")) || null;
  if (state.session) await refreshIfNeeded();
  render();
  renderRecent((await store.get("dlRecent")) || []);

  const pageUrl = await currentPageUrl();
  if (pageUrl && /amazon\./i.test(pageUrl)) $("url").value = pageUrl;

  $("loginBtn").onclick = async () => {
    $("loginError").textContent = "";
    $("loginBtn").disabled = true;
    try {
      await login($("email").value.trim(), $("password").value);
      render();
      const u = await currentPageUrl();
      if (u && /amazon\./i.test(u)) $("url").value = u;
    } catch (e) {
      $("loginError").textContent = e.message || "Sign-in failed.";
    } finally {
      $("loginBtn").disabled = false;
    }
  };

  $("signOut").onclick = async () => {
    state.session = null;
    await store.del("dlSession");
    render();
  };

  $("collapse").onclick = () => { try { parent.postMessage({ type: "cdl-collapse" }, "*"); } catch {} };

  $("useTab").onclick = async () => {
    const u = await currentPageUrl();
    if (u) $("url").value = u;
  };

  $("makeBtn").onclick = createLink;

  $("copyBtn").onclick = () => {
    navigator.clipboard.writeText($("shortUrl").value);
    setStatus("Copied ✅");
  };

  $("openBtn").onclick = () => window.open($("shortUrl").value, "_blank");
});
