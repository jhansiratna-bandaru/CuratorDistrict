import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

const SESSION_KEY = "cd_session_id";

const getSessionId = () => {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return "anonymous";
  }
};

const TZ_COUNTRY: Record<string, string> = {
  "Asia/Kolkata": "IN", "Asia/Calcutta": "IN",
  "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US",
  "America/Los_Angeles": "US", "America/Phoenix": "US", "America/Anchorage": "US",
  "Pacific/Honolulu": "US", "Europe/London": "GB", "Europe/Dublin": "IE",
  "Europe/Berlin": "DE", "Europe/Paris": "FR", "Europe/Madrid": "ES",
  "Europe/Rome": "IT", "Europe/Amsterdam": "NL", "Europe/Moscow": "RU",
  "Asia/Tokyo": "JP", "Asia/Shanghai": "CN", "Asia/Dubai": "AE",
  "Asia/Singapore": "SG", "Asia/Seoul": "KR", "Asia/Karachi": "PK",
  "Australia/Sydney": "AU", "Australia/Melbourne": "AU",
  "America/Toronto": "CA", "America/Vancouver": "CA", "America/Sao_Paulo": "BR",
  "America/Mexico_City": "MX", "Africa/Lagos": "NG", "Africa/Johannesburg": "ZA",
};

const geo = () => {
  let region: string | null = null;
  let countryCode: string | null = null;
  try {
    region = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    countryCode = (region && TZ_COUNTRY[region]) || null;
    if (!countryCode) {
      const parts = (navigator.language || "").split("-");
      const candidate = parts.length > 1 ? parts[1].toUpperCase().replace(/[^A-Z]/g, "") : "";
      countryCode = /^[A-Z]{2}$/.test(candidate) ? candidate : null;
    }
  } catch {
    /* ignore */
  }
  return { region, countryCode };
};

const deviceType = () => {
  const w = window.innerWidth;
  if (w < 768) return "mobile";
  if (w < 1180) return "tablet";
  return "desktop";
};

/**
 * Records one page view per route change (and a heartbeat so "live visitors"
 * stays accurate while someone stays on a page).
 */
const PageViewTracker = () => {
  const location = useLocation();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    const path = location.pathname;
    // Don't track admin/internal screens
    if (path.startsWith("/admin") || path.startsWith("/subadmin") || path.startsWith("/.lovable") || path.startsWith("/ext")) {
      return;
    }
    if (lastPath.current === path) return;
    lastPath.current = path;

    const { region, countryCode } = geo();
    const shopSlug = path.startsWith("/shop/") ? path.split("/")[2] || null : null;

    const record = (isHeartbeat = false) => {
      supabase
        .from("page_views")
        .insert({
          path,
          page_title: document.title?.slice(0, 200) || null,
          session_id: getSessionId(),
          referrer: document.referrer ? document.referrer.slice(0, 300) : null,
          device: deviceType(),
          country_code: countryCode,
          region,
          shop_slug: shopSlug,
          is_heartbeat: isHeartbeat,
        })
        .then(({ error }) => {
          if (error && import.meta.env.DEV) console.warn("Page view not recorded:", error.message);
        });
    };

    record();
    // Heartbeat every 60s keeps the live counter honest for long sessions
    const t = window.setInterval(() => record(true), 60_000);
    return () => window.clearInterval(t);
  }, [location.pathname]);

  return null;
};

export default PageViewTracker;
