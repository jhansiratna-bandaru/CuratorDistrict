const isIOS = () =>
  typeof navigator !== "undefined" &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

// Must be called synchronously inside the click handler (iOS blocks window.open after await).
// On iOS we navigate the current tab: universal links only hand off to the
// Amazon app on a top-level, user-initiated navigation — not a new tab.
export const openDealUrl = (url: string) => {
  if (isIOS()) {
    window.location.href = url;
    return;
  }
  const win = window.open(url, "_blank");
  if (win) {
    try { win.opener = null; } catch { /* ignore */ }
  } else {
    window.location.href = url;
  }
};
