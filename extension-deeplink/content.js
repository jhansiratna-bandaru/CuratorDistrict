// Curator District Deeplink — wide banner panel injected at the top of Amazon pages.
// Free plan: 10 deeplinks, then the banner switches to an upgrade prompt.
(() => {
  if (window.__cdlInlineMounted) return;
  window.__cdlInlineMounted = true;

  const SUPABASE_URL = "https://enynfmlvgwnnnoveovni.supabase.co";
  const SUPABASE_ANON_KEY =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVueW5mbWx2Z3dubm5vdmVvdm5pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA3ODM2MzEsImV4cCI6MjA4NjM1OTYzMX0.E71kfJSCxMDotWupUHEV8WZvv0hg-L9a_CTaWpO6jss";
  const SITE = "https://www.curatordistrict.com";
  const PRICING_URL = `${SITE}/pricing`;
  const FREE_LIMIT = 10;
  const BANNER_HEIGHT = 84;

  const PLANS = [
    { name: "Starter", price: "Free", per: "", perks: ["10 deeplinks", "Your affiliate tag", "Click tracking"], cta: "Current plan", highlight: false },
    { name: "Pro", price: "$99", per: "/ month", perks: ["Unlimited deeplinks", "Custom slugs", "Click & country analytics", "Priority support"], cta: "Upgrade to Pro", highlight: true },
  ];

  const state = { session: null, used: 0, user: null };

  const store = {
    get: (k) => new Promise((r) => chrome.storage.local.get(k, (v) => r(v[k]))),
    set: (k, v) => new Promise((r) => chrome.storage.local.set({ [k]: v }, r)),
    del: (k) => new Promise((r) => chrome.storage.local.remove(k, r)),
  };

  async function api(path, options = {}) {
    const res = await fetch(`${SUPABASE_URL}${path}`, {
      ...options,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.session?.access_token || SUPABASE_ANON_KEY}`,
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    if (!res.ok) throw new Error(body?.error || body?.message || body?.msg || `HTTP ${res.status}`);
    return body;
  }

  async function loadSession() {
    state.session = (await store.get("dlSession")) || null;
    state.user = (await store.get("dlUser")) || null;
    return state.session;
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
      await signOut(false);
      return false;
    }
  }

  async function fetchUser() {
    try {
      const u = await api("/auth/v1/user");
      const name = u?.user_metadata?.full_name || u?.user_metadata?.name || u?.user_metadata?.display_name || "";
      state.user = { email: u?.email || "", name };
      await store.set("dlUser", state.user);
    } catch {}
    paintBanner();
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
    await fetchUser();
  }

  async function signOut(paint = true) {
    state.session = null; state.user = null;
    await store.del("dlSession"); await store.del("dlUser");
    if (paint) paintBanner();
  }

  async function saveRecent(item) {
    const list = (await store.get("dlRecent")) || [];
    const next = [item, ...list.filter((x) => x.short !== item.short)].slice(0, 200);
    await store.set("dlRecent", next);
  }

  /* ---------------- quota ---------------- */

  async function loadQuota() {
    state.used = Number(await store.get("dlUsedCount")) || 0;
    return state.used;
  }
  async function bumpQuota() {
    state.used = (state.used || 0) + 1;
    await store.set("dlUsedCount", state.used);
    paintBanner();
  }
  const remaining = () => Math.max(0, FREE_LIMIT - (state.used || 0));
  const outOfQuota = () => remaining() <= 0;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------------- overlay (toast + modals) ---------------- */

  const overlayHost = document.createElement("div");
  overlayHost.id = "cd-deeplink-overlay";
  overlayHost.style.cssText = "all: initial; position: fixed; z-index: 2147483000;";
  const ov = overlayHost.attachShadow({ mode: "open" });
  ov.innerHTML = `
    <style>
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      .toast {
        position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%) translateY(20px);
        background: #10203f; color: #fff; padding: 10px 14px; border-radius: 10px;
        font-size: 13px; box-shadow: 0 12px 30px -12px rgba(10,20,50,.7);
        opacity: 0; pointer-events: none; transition: all .18s ease; max-width: 90vw;
      }
      .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); pointer-events: auto; }
      .backdrop { position: fixed; inset: 0; background: rgba(10,20,50,.5); display: none; align-items: center; justify-content: center; }
      .backdrop.show { display: flex; }
      .card { position: relative; background: #fff; border-radius: 16px; padding: 22px; width: 380px; max-width: 94vw; box-shadow: 0 24px 60px -20px rgba(10,20,50,.6); }
      .card.wide { width: 560px; }
      .card h3 { margin: 0 0 4px; font-size: 16px; color: #10203f; }
      .card p { margin: 0 0 12px; font-size: 12.5px; color: #6b7280; }
      .card input { width: 100%; padding: 9px 10px; margin-bottom: 8px; font-size: 13px; border: 1px solid #d8dbe2; border-radius: 8px; }
      .btn { width: 100%; padding: 10px; border-radius: 9px; border: 0; cursor: pointer; background: #10203f; color: #fff; font-size: 13px; font-weight: 700; }
      .btn.gold { background: linear-gradient(90deg,#c9a227,#f0cf6a); color: #10203f; }
      .btn.ghost { background: transparent; color: #6b7280; margin-top: 6px; font-weight: 500; }
      .btn[disabled] { opacity: .6; cursor: default; }
      .x { position: absolute; top: 10px; right: 12px; background: none; border: 0; font-size: 18px; color: #9ca3af; cursor: pointer; }
      .err { color: #b91c1c; font-size: 12px; min-height: 14px; margin: 4px 0 0; }
      .linkbox { display: flex; gap: 8px; align-items: center; border: 1px solid #d8dbe2; border-radius: 10px; padding: 8px 10px; background: #f8f7f3; margin: 10px 0 12px; }
      .linkbox a { flex: 1; min-width: 0; font-size: 13px; font-weight: 600; color: #10203f; word-break: break-all; text-decoration: none; }
      .linkbox button { flex: none; padding: 7px 12px; border-radius: 8px; border: 0; cursor: pointer; background: #10203f; color: #fff; font-size: 12px; font-weight: 700; }
      .src { font-size: 11px; color: #9ca3af; word-break: break-all; }
      .list { max-height: 360px; overflow: auto; margin: 6px -6px 0; padding: 0 6px; }
      .row { display: flex; gap: 10px; align-items: center; padding: 9px 0; border-bottom: 1px solid #eee; }
      .row .t { flex: 1; min-width: 0; }
      .row .title { font-size: 12.5px; font-weight: 600; color: #10203f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .row .short { font-size: 11.5px; color: #1c3a6e; word-break: break-all; }
      .row .when { font-size: 10.5px; color: #9ca3af; }
      .row button { flex: none; padding: 5px 10px; border-radius: 7px; border: 1px solid #d8dbe2; background: #fff; color: #10203f; font-size: 11px; font-weight: 700; cursor: pointer; }
      .empty { text-align: center; color: #9ca3af; font-size: 12.5px; padding: 24px 0; }
      .plans { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 8px; }
      .plan { border: 1px solid #e2e4ea; border-radius: 12px; padding: 16px; }
      .plan.hi { border: 2px solid #c9a227; background: #fffbea; }
      .plan .n { font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: #6b7280; }
      .plan .pr { font-size: 26px; font-weight: 800; color: #10203f; margin: 4px 0 8px; }
      .plan .pr small { font-size: 12px; font-weight: 500; color: #6b7280; }
      .plan ul { margin: 0 0 12px; padding: 0 0 0 16px; font-size: 12.5px; color: #374151; line-height: 1.7; }
      .foot { text-align: center; font-size: 11.5px; color: #6b7280; margin-top: 12px; }
    </style>
    <div class="toast"></div>

    <div class="backdrop" id="loginBd">
      <div class="card">
        <button class="x" data-close="loginBd">✕</button>
        <h3>Sign in to Curator District</h3>
        <p>Sign in once to create deeplinks with your affiliate tag.</p>
        <input id="em" type="email" placeholder="you@example.com" />
        <input id="pw" type="password" placeholder="Password" />
        <button class="btn" id="go">Sign in</button>
        <button class="btn ghost" id="cancel">Cancel</button>
        <p class="err"></p>
      </div>
    </div>

    <div class="backdrop" id="resultBd">
      <div class="card">
        <button class="x" data-close="resultBd">✕</button>
        <h3>Your deeplink is ready</h3>
        <p id="resultSub">Share it anywhere — it routes to Amazon with your affiliate tag.</p>
        <div class="linkbox"><a id="resultLink" target="_blank" rel="noopener"></a><button id="resultCopy">Copy</button></div>
        <div class="src" id="resultSrc"></div>
        <button class="btn ghost" data-close="resultBd">Close</button>
      </div>
    </div>

    <div class="backdrop" id="historyBd">
      <div class="card wide">
        <button class="x" data-close="historyBd">✕</button>
        <h3>Deeplink history</h3>
        <p id="historySub">Every link you've created with this extension.</p>
        <div class="list" id="historyList"></div>
      </div>
    </div>

    <div class="backdrop" id="plansBd">
      <div class="card wide">
        <button class="x" data-close="plansBd">✕</button>
        <h3>Pricing plans</h3>
        <p>Start free. Go unlimited when you're ready.</p>
        <div class="plans" id="plansGrid"></div>
        <div class="foot">Plans are managed at <a href="${PRICING_URL}" target="_blank" rel="noopener" style="color:#10203f;font-weight:600">curatordistrict.com/pricing</a></div>
      </div>
    </div>
  `;
  document.documentElement.appendChild(overlayHost);

  const toastEl = ov.querySelector(".toast");
  const errEl = ov.querySelector(".err");
  let toastTimer;
  const openBd = (id) => ov.getElementById(id).classList.add("show");
  const closeBd = (id) => ov.getElementById(id).classList.remove("show");
  ov.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => closeBd(b.getAttribute("data-close"))));
  ov.querySelectorAll(".backdrop").forEach((bd) => bd.addEventListener("click", (e) => { if (e.target === bd && bd.id !== "loginBd") bd.classList.remove("show"); }));

  function toast(html, ms = 3500) {
    toastEl.innerHTML = html;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
  }

  function askLogin() {
    return new Promise((resolve) => {
      errEl.textContent = "";
      openBd("loginBd");
      ov.getElementById("em").focus();
      const go = ov.getElementById("go");
      const cancel = ov.getElementById("cancel");
      const xBtn = ov.querySelector('#loginBd .x');
      const finish = (ok) => { closeBd("loginBd"); go.onclick = null; cancel.onclick = null; resolve(ok); };
      go.onclick = async () => {
        go.disabled = true; errEl.textContent = "";
        try { await login(ov.getElementById("em").value.trim(), ov.getElementById("pw").value); finish(true); }
        catch (e) { errEl.textContent = e.message || "Sign in failed."; }
        finally { go.disabled = false; }
      };
      cancel.onclick = () => finish(false);
      xBtn.onclick = () => finish(false);
    });
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch {}
      ta.remove(); return ok;
    }
  }

  function showResult(short, source) {
    const a = ov.getElementById("resultLink");
    a.href = short; a.textContent = short;
    ov.getElementById("resultSrc").textContent = source;
    ov.getElementById("resultSub").textContent = outOfQuota()
      ? "That was your last free link — upgrade to Pro for unlimited deeplinks."
      : `Share it anywhere — it routes to Amazon with your affiliate tag. ${remaining()} of ${FREE_LIMIT} free links left.`;
    const btn = ov.getElementById("resultCopy");
    btn.textContent = "Copy";
    btn.onclick = async () => { btn.textContent = (await copy(short)) ? "Copied ✓" : "Copy failed"; setTimeout(() => (btn.textContent = "Copy"), 1800); };
    openBd("resultBd");
  }

  async function showHistory() {
    const list = (await store.get("dlRecent")) || [];
    const el = ov.getElementById("historyList");
    ov.getElementById("historySub").textContent = list.length ? `${list.length} link${list.length > 1 ? "s" : ""} created with this extension.` : "Every link you create will appear here.";
    el.innerHTML = list.length
      ? list.map((it, i) => `
        <div class="row">
          <div class="t">
            <div class="title">${esc(it.title || it.source)}</div>
            <a class="short" href="${esc(it.short)}" target="_blank" rel="noopener">${esc(it.short)}</a>
            <div class="when">${it.at ? new Date(it.at).toLocaleString() : ""}</div>
          </div>
          <button data-i="${i}">Copy</button>
        </div>`).join("")
      : `<div class="empty">No deeplinks yet. Click “Create deeplink” on any Amazon product.</div>`;
    el.querySelectorAll("button[data-i]").forEach((b) => {
      b.onclick = async () => { const it = list[Number(b.dataset.i)]; b.textContent = (await copy(it.short)) ? "Copied ✓" : "Failed"; setTimeout(() => (b.textContent = "Copy"), 1500); };
    });
    openBd("historyBd");
  }

  function showPlans() {
    const g = ov.getElementById("plansGrid");
    g.innerHTML = PLANS.map((p) => `
      <div class="plan ${p.highlight ? "hi" : ""}">
        <div class="n">${p.name}</div>
        <div class="pr">${p.price} <small>${p.per}</small></div>
        <ul>${p.perks.map((x) => `<li>${x}</li>`).join("")}</ul>
        ${p.highlight
          ? `<a href="${PRICING_URL}" target="_blank" rel="noopener" style="text-decoration:none"><button class="btn gold">${p.cta}</button></a>`
          : `<button class="btn" disabled>${outOfQuota() ? "Limit reached" : `${remaining()} / ${FREE_LIMIT} left`}</button>`}
      </div>`).join("");
    openBd("plansBd");
  }

  /* ---------------- link creation ---------------- */

  async function makeLink(url, title, btn) {
    if (outOfQuota()) { showPlans(); return; }
    const label = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Creating…"; }
    try {
      await loadSession();
      const valid = await refreshIfNeeded();
      if (!valid) {
        const ok = await askLogin();
        if (!ok) return;
      }
      const data = await api("/functions/v1/deeplink", {
        method: "POST",
        body: JSON.stringify({ url, title: title || "" }),
      });
      await saveRecent({ short: data.short_url, source: url, title: title || "", at: Date.now() });
      await bumpQuota();
      await copy(data.short_url);
      showResult(data.short_url, url);
    } catch (e) {
      toast(`Could not create the link: ${esc(e.message || "unknown error")}`);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
  }

  /* ---------------- banner panel ---------------- */

  const LOGO = "data:image/svg+xml;utf8," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#10203f"/><text x="32" y="42" font-family="Georgia,serif" font-size="30" font-weight="700" fill="#c9a227" text-anchor="middle">CD</text></svg>`
  );

  const bannerHost = document.createElement("div");
  bannerHost.id = "cd-deeplink-banner";
  bannerHost.style.cssText = "all: initial; position: fixed; top: 0; left: 0; right: 0; z-index: 2147482999;";
  const bs = bannerHost.attachShadow({ mode: "open" });
  bs.innerHTML = `
    <style>
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      .bar {
        display: flex; align-items: center; gap: 18px; padding: 12px 22px; min-height: ${BANNER_HEIGHT}px;
        background: linear-gradient(90deg, #0b1730 0%, #10203f 45%, #1c3a6e 100%);
        border-bottom: 3px solid #c9a227; color: #fff;
        box-shadow: 0 8px 24px -12px rgba(0,0,0,.8);
      }
      img.logo { width: 46px; height: 46px; border-radius: 12px; flex: none; }
      .copy { min-width: 0; flex: 1; }
      .title { font-size: 16px; font-weight: 800; letter-spacing: .01em; }
      .title span { color: #f0cf6a; }
      .sub { font-size: 12.5px; color: rgba(255,255,255,.75); margin-top: 3px; }
      .pill {
        font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 999px; white-space: nowrap;
        background: rgba(240,207,106,.15); color: #f0cf6a; border: 1px solid rgba(240,207,106,.35);
      }
      .pill.out { background: rgba(220,80,80,.18); color: #ffb4b4; border-color: rgba(220,80,80,.4); }
      .actions { display: flex; align-items: center; gap: 8px; flex: none; }
      button.cta {
        all: unset; cursor: pointer; white-space: nowrap; padding: 10px 18px; border-radius: 999px;
        background: linear-gradient(90deg,#c9a227,#f0cf6a); color: #10203f; font-weight: 800; font-size: 13px;
      }
      button.cta:hover { filter: brightness(1.07); }
      button.cta[disabled] { opacity: .6; cursor: default; }
      button.sec {
        all: unset; cursor: pointer; white-space: nowrap; padding: 9px 14px; border-radius: 999px;
        border: 1px solid rgba(255,255,255,.28); color: #fff; font-weight: 600; font-size: 12.5px;
      }
      button.sec:hover { background: rgba(255,255,255,.08); }
      .account { display: flex; align-items: center; gap: 10px; padding-left: 16px; border-left: 1px solid rgba(255,255,255,.18); flex: none; }
      .avatar { width: 34px; height: 34px; border-radius: 50%; background: #c9a227; color: #10203f; font-weight: 800; font-size: 14px; display: flex; align-items: center; justify-content: center; flex: none; }
      .who { min-width: 0; max-width: 170px; }
      .who .n { font-size: 12.5px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .who .e { font-size: 11px; color: rgba(255,255,255,.65); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      button.link { all: unset; cursor: pointer; font-size: 11.5px; color: #f0cf6a; text-decoration: underline; white-space: nowrap; }
      button.x { all: unset; cursor: pointer; color: rgba(255,255,255,.5); font-size: 18px; padding: 0 4px; }
      @media (max-width: 980px) { .sub { display: none; } .who { display: none; } }
      @media (max-width: 760px) { .bar { gap: 10px; padding: 10px 12px; } button.sec { display: none; } }
    </style>
    <div class="bar">
      <img class="logo" src="${LOGO}" alt="Curator District" />
      <div class="copy">
        <div class="title">Curator District <span>Deeplink</span> <span class="pill" id="quota"></span></div>
        <div class="sub" id="sub"></div>
      </div>
      <div class="actions">
        <button class="cta" id="cta">Create deeplink</button>
        <button class="sec" id="history">History</button>
        <button class="sec" id="plans">Plans</button>
      </div>
      <div class="account" id="account"></div>
      <button class="x" id="close" title="Hide for this page">✕</button>
    </div>
  `;

  const quotaEl = bs.getElementById("quota");
  const ctaEl = bs.getElementById("cta");
  const subEl = bs.getElementById("sub");
  const accountEl = bs.getElementById("account");

  function paintBanner() {
    if (outOfQuota()) {
      quotaEl.textContent = "Free limit reached";
      quotaEl.classList.add("out");
      ctaEl.textContent = "Upgrade to Pro — $99/mo";
      subEl.textContent = "You've used all 10 free deeplinks. Pro gives unlimited links, custom slugs and analytics.";
    } else {
      quotaEl.textContent = `${remaining()} / ${FREE_LIMIT} free links left`;
      quotaEl.classList.remove("out");
      ctaEl.textContent = "Create deeplink";
      subEl.textContent = "Turn any Amazon product into a branded, tracked short link with your affiliate tag. Pro: unlimited links for $99/month.";
    }
    if (state.session) {
      const name = state.user?.name || (state.user?.email || "").split("@")[0] || "Curator";
      const initial = (name[0] || "C").toUpperCase();
      accountEl.innerHTML = `
        <div class="avatar">${esc(initial)}</div>
        <div class="who"><div class="n">${esc(name)}</div><div class="e">${esc(state.user?.email || "Signed in")}</div></div>
        <button class="link" id="signout">Sign out</button>`;
      bs.getElementById("signout").onclick = () => signOut();
    } else {
      accountEl.innerHTML = `<button class="link" id="signin">Sign in</button>`;
      bs.getElementById("signin").onclick = async () => { if (await askLogin()) paintBanner(); };
    }
  }

  function currentTitle() {
    return (
      document.getElementById("productTitle")?.textContent?.trim() ||
      (document.title || "").replace(/\s*[:|-].*amazon.*$/i, "").trim()
    );
  }

  function mountBanner() {
    if (!document.documentElement.contains(bannerHost)) {
      document.documentElement.appendChild(bannerHost);
      document.documentElement.style.setProperty("padding-top", `${BANNER_HEIGHT}px`, "important");
    }
    paintBanner();
  }

  ctaEl.onclick = () => {
    if (outOfQuota()) { showPlans(); return; }
    makeLink(location.href, currentTitle(), ctaEl);
  };
  bs.getElementById("history").onclick = showHistory;
  bs.getElementById("plans").onclick = showPlans;
  bs.getElementById("close").onclick = () => {
    bannerHost.remove();
    document.documentElement.style.paddingTop = "";
  };

  /* ---------------- listing tiles ---------------- */

  const CD_ICON = "data:image/svg+xml;utf8," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#c9a227" stroke-width="2.2" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>`
  );

  function makeTileButton() {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `<img src="${CD_ICON}" width="12" height="12" alt="" /><span>CD Link</span>`;
    b.style.cssText = `
      all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px;
      cursor: pointer; background: #10203f; color: #fff; border: 1px solid #1c3a6e;
      border-radius: 999px; font-weight: 700; padding: 3px 9px; font-size: 11px; line-height: 1.2;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 4px 6px 4px 0;
    `;
    return b;
  }

  const TILE_SELECTORS = [
    'div[data-component-type="s-search-result"][data-asin]',
    "li.a-carousel-card[data-asin]",
    "div[data-asin].a-carousel-card",
  ];

  const absolute = (href) => { try { return new URL(href, location.origin).href; } catch { return href; } };

  function injectTileButtons() {
    document.querySelectorAll(TILE_SELECTORS.join(",")).forEach((tile) => {
      if (tile.hasAttribute("data-cd-tile")) return;
      const link = tile.querySelector('a[href*="/dp/"], a.a-link-normal[href]');
      if (!link) return;
      tile.setAttribute("data-cd-tile", "1");
      const btn = makeTileButton();
      btn.onclick = (e) => {
        e.preventDefault(); e.stopPropagation();
        const title = tile.querySelector("h2 span")?.textContent?.trim() || link.getAttribute("title") || "";
        makeLink(absolute(link.getAttribute("href")), title, btn);
      };
      const holder = document.createElement("div");
      holder.style.cssText = "margin-top:6px;";
      holder.appendChild(btn);
      (tile.querySelector(".s-product-image-container")?.parentElement || tile).appendChild(holder);
    });
  }

  function run() {
    try { mountBanner(); } catch {}
    try { injectTileButtons(); } catch {}
  }

  (async () => {
    await loadQuota();
    await loadSession();
    run();
    if (state.session && (await refreshIfNeeded())) fetchUser();
  })();

  const mo = new MutationObserver(() => {
    clearTimeout(window.__cdlDebounce);
    window.__cdlDebounce = setTimeout(run, 400);
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });

  let lastUrl = location.href;
  setInterval(() => {
    if (location.href !== lastUrl) { lastUrl = location.href; run(); }
  }, 1200);

  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    if (msg?.type === "cdl-toggle-panel") {
      mountBanner();
      ctaEl.click();
      sendResponse({ ok: true });
    }
    return true;
  });

  document.documentElement.style.marginRight = "";
  chrome.storage.local.remove("cdlPanelOpen");
})();
