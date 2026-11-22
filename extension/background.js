// Curator District — service worker.
// Toolbar click toggles the in-page panel on Amazon tabs; falls back to a
// standalone window everywhere else.

const AMAZON_RE = /^https:\/\/([a-z0-9-]+\.)*amazon\.(com|in|co\.uk|ca|de|ae|com\.au)\//i;

chrome.action.onClicked.addListener(async (tab) => {
  const url = tab?.url || "";
  if (tab?.id && AMAZON_RE.test(url)) {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "cd-toggle-panel" });
      return;
    } catch {
      // Content script not injected yet (e.g. extension just reloaded) — inject then retry.
      try {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
        await chrome.tabs.sendMessage(tab.id, { type: "cd-toggle-panel" });
        return;
      } catch {}
    }
  }
  openWindow();
});

function openWindow() {
  const url = chrome.runtime.getURL("popup.html");
  chrome.windows.create({ url, type: "popup", width: 430, height: 760 }).catch(() => {});
}

const EXT_PAGES = new Set(["popup.html", "social.html"]);

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (msg?.type === "cd-get-host-url") {
    sendResponse({ url: sender.tab?.url || "" });
    return false;
  }
  if (msg?.type === "cd-open-window") {
    if (msg.page && !EXT_PAGES.has(String(msg.page))) { sendResponse({ ok: false }); return false; }
    chrome.windows
      .create({ url: chrome.runtime.getURL(msg.page || "popup.html"), type: "popup", width: msg.width || 1180, height: msg.height || 800 })
      .catch(() => {});
    sendResponse({ ok: true });
  }
  return true;
});
