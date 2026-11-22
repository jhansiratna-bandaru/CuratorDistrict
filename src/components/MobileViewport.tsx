import { useEffect } from "react";
import "@/styles/mobile-ui.css";

/** Keep floating UI inside the visible area when a phone keyboard is open. */
export default function MobileViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const root = document.documentElement;
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      const focused = document.activeElement;
      const editing = focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement;
      root.dataset.mobileKeyboard = editing && inset > 120 ? "open" : "closed";
      root.style.setProperty("--mobile-visible-height", `${viewport.height}px`);
      root.style.setProperty("--mobile-keyboard-inset", `${inset}px`);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
    };
  }, []);
  return null;
}