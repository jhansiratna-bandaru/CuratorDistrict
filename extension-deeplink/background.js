// Curator District Deeplink — service worker.
const AMAZON_RE = /^https:\/\/([a-z0-9-]+\.)*amazon\.(com|in|co\.uk|ca|de|ae|com\.au)\//i;

chrome.action.onClicked.addListener(async (tab) => {
  const url = tab?.url || "";
  if (tab?.id && AMAZON_RE.test(url)) {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "cdl-toggle-panel" });
      return;
    } catch {
      try {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
        await chrome.tabs.sendMessage(tab.id, { type: "cdl-toggle-panel" });
        return;
      } catch {}
    }
  }
  chrome.windows
    .create({ url: chrome.runtime.getURL("popup.html"), type: "popup", width: 400, height: 560 })
    .catch(() => {});
});
