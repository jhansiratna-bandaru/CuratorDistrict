// Curator District — in-page Amazon sidebar.
// Renders the importer inside a shadow-DOM docked panel so it feels like a
// native part of the Amazon page (SiteStripe-style), no popup window needed.

(() => {
  if (window.__cdPanelMounted) return;
  window.__cdPanelMounted = true;

  const MIN_W = 340;
  const MAX_W = 640;
  const DEFAULT_W = 400;

  const host = document.createElement("div");
  host.id = "cd-importer-host";
  host.style.cssText = "all: initial; position: fixed; inset: 0 0 auto auto; z-index: 2147483000;";
  const root = host.attachShadow({ mode: "open" });

  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      .rail {
        position: fixed; top: 40%; right: 0; z-index: 2147483000;
        display: flex; align-items: center; gap: 6px;
        writing-mode: vertical-rl; text-orientation: mixed;
        background: linear-gradient(180deg, #2a1b6b, #6d48f0 55%, #9b6ef7);
        color: #fff;
        border: 1px solid rgba(255,255,255,.25); border-right: none;
        border-radius: 14px 0 0 14px; cursor: pointer;
        padding: 16px 8px; font-size: 12px; font-weight: 700; letter-spacing: .06em;
        box-shadow: -6px 0 24px -8px rgba(60,30,160,.65);
        backdrop-filter: blur(8px);
        transition: filter .15s, box-shadow .15s, padding .15s;
      }
      .rail:hover { filter: brightness(1.08); padding-right: 11px; box-shadow: -8px 0 30px -8px rgba(60,30,160,.8); }
      .panel {
        position: fixed; top: 0; right: 0; height: 100vh; z-index: 2147483000;
        background: rgba(251,250,255,.96);
        border-left: 1px solid rgba(109,72,240,.22);
        box-shadow: -16px 0 46px -18px rgba(40,20,110,.55);
        backdrop-filter: blur(18px);
        display: flex; flex-direction: column;
        transform: translateX(100%); transition: transform .22s cubic-bezier(.22,.8,.3,1);
      }
      .panel.open { transform: translateX(0); }
      .grip {
        position: absolute; left: -3px; top: 0; width: 7px; height: 100%;
        cursor: col-resize; background: transparent;
      }
      .grip:hover { background: linear-gradient(90deg, transparent, rgba(109,72,240,.35)); }
      iframe { flex: 1; width: 100%; height: 100%; border: 0; display: block; background: transparent; }
      .hidden { display: none !important; }
    </style>
    <button class="rail" part="rail" title="Open Curator District Importer">Curator District</button>
    <div class="panel" part="panel">
      <div class="grip"></div>
      <iframe title="Curator District Importer" allow="clipboard-write"></iframe>
    </div>
  `;

  const rail = root.querySelector(".rail");
  const panel = root.querySelector(".panel");
  const grip = root.querySelector(".grip");
  const frame = root.querySelector("iframe");

  let width = DEFAULT_W;
  let open = false;
  let loaded = false;

  const frameUrl = (page) => chrome.runtime.getURL(`${page}?embedded=1`);

  function applyWidth() {
    panel.style.width = width + "px";
    if (open) document.documentElement.style.marginRight = width + "px";
  }

  function setOpen(next, persist = true) {
    open = next;
    if (open && !loaded) {
      frame.src = frameUrl("popup.html");
      loaded = true;
    }
    panel.classList.toggle("open", open);
    rail.classList.toggle("hidden", open);
    document.documentElement.style.transition = "margin-right .18s ease";
    document.documentElement.style.marginRight = open ? width + "px" : "";
    if (persist) chrome.storage.local.set({ cdPanelOpen: open });
    if (open) postHostUrl();
  }

  // The panel reads the page address through the browser itself.
  function postHostUrl() {}

  rail.onclick = () => setOpen(true);

  // Resize by dragging the left grip.
  grip.addEventListener("mousedown", (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    frame.style.pointerEvents = "none";
    const move = (ev) => {
      width = Math.min(MAX_W, Math.max(MIN_W, startW + (startX - ev.clientX)));
      applyWidth();
    };
    const up = () => {
      frame.style.pointerEvents = "";
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      chrome.storage.local.set({ cdPanelWidth: width });
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  });

  // Messages from the embedded importer iframe.
  const EXT_ORIGIN = new URL(chrome.runtime.getURL("")).origin;
  const PAGES = new Set(["popup.html", "social.html"]);
  window.addEventListener("message", (e) => {
    // Accept panel commands only from our own extension frame, never from the page.
    if (e.source !== frame.contentWindow || e.origin !== EXT_ORIGIN) return;
    const msg = e.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.page && !PAGES.has(String(msg.page))) return;
    if (msg.type === "cd-collapse") setOpen(false);
    if (msg.type === "cd-ready") postHostUrl();
    if (msg.type === "cd-navigate" && msg.page) frame.src = frameUrl(msg.page);
    if (msg.type === "cd-detach") {
      chrome.runtime.sendMessage({ type: "cd-open-window", page: msg.page || "popup.html", width: msg.width, height: msg.height });
      setOpen(false);
    }
  });

  frame.addEventListener("load", postHostUrl);

  // Toolbar icon toggle.
  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    if (msg?.type === "cd-toggle-panel") {
      setOpen(!open);
      sendResponse({ ok: true, open });
    }
    return true;
  });

  // SPA-ish navigations on Amazon: keep the panel URL in sync.
  let lastUrl = location.href;
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      if (open) postHostUrl();
    }
  }, 1200);

  document.documentElement.appendChild(host);

  chrome.storage.local.get(["cdPanelOpen", "cdPanelWidth"], (v) => {
    width = Math.min(MAX_W, Math.max(MIN_W, Number(v?.cdPanelWidth) || DEFAULT_W));
    applyWidth();
    if (v?.cdPanelOpen) setOpen(true, false);
  });
})();
