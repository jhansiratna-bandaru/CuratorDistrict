import { useMemo } from "react";

const normalizeLocale = (raw: string) => {
  // Browsers can return legacy locales like "en-US@posix" or "en_US".
  // Intl requires a BCP-47 language tag, so strip modifiers and convert underscores.
  const sanitized = raw.replace(/@.*$/, "").replace(/_/g, "-").trim();
  try {
    // Validate with a simple Intl call; if it throws, fall back below.
    new Intl.NumberFormat(sanitized).format(1);
    return sanitized;
  } catch {
    return "en-US";
  }
};

const getLocaleInfo = () => {
  try {
    const locale = normalizeLocale(navigator.language || "en-US");
    let tz = "";
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
      tz = "";
    }

    // Map common locales/timezones to currency
    const currencyMap: Record<string, string> = {
      "en-IN": "INR", "hi-IN": "INR", "bn-IN": "INR", "ta-IN": "INR",
      "en-US": "USD", "es-US": "USD",
      "en-GB": "GBP", "en-AU": "AUD", "en-CA": "CAD",
      "de-DE": "EUR", "fr-FR": "EUR", "es-ES": "EUR", "it-IT": "EUR", "nl-NL": "EUR", "pt-PT": "EUR",
      "ja-JP": "JPY", "zh-CN": "CNY", "ko-KR": "KRW",
      "ar-AE": "AED", "ar-SA": "SAR",
      "pt-BR": "BRL", "en-SG": "SGD", "ms-MY": "MYR",
      "en-NZ": "NZD", "en-ZA": "ZAR", "en-PH": "PHP",
      "th-TH": "THB", "vi-VN": "VND", "id-ID": "IDR",
      "tr-TR": "TRY", "pl-PL": "PLN", "sv-SE": "SEK", "nb-NO": "NOK", "da-DK": "DKK",
      "ru-RU": "RUB", "uk-UA": "UAH",
    };

    // Timezone fallback mapping
    const tzCurrencyMap: Record<string, string> = {
      "Asia/Kolkata": "INR", "Asia/Calcutta": "INR",
      "America/New_York": "USD", "America/Chicago": "USD", "America/Denver": "USD", "America/Los_Angeles": "USD",
      "Europe/London": "GBP",
      "Europe/Berlin": "EUR", "Europe/Paris": "EUR", "Europe/Rome": "EUR", "Europe/Madrid": "EUR",
      "Asia/Tokyo": "JPY", "Asia/Shanghai": "CNY", "Asia/Seoul": "KRW",
      "Asia/Dubai": "AED", "Asia/Riyadh": "SAR",
      "America/Sao_Paulo": "BRL", "America/Toronto": "CAD",
      "Australia/Sydney": "AUD", "Pacific/Auckland": "NZD",
      "Asia/Singapore": "SGD", "Asia/Kuala_Lumpur": "MYR",
      "Asia/Bangkok": "THB", "Asia/Ho_Chi_Minh": "VND", "Asia/Jakarta": "IDR",
    };

    let currency = currencyMap[locale];
    if (!currency) {
      // Try language-only match
      const lang = locale.split("-")[0];
      const match = Object.entries(currencyMap).find(([k]) => k.startsWith(lang + "-"));
      if (match) currency = match[1];
    }
    if (!currency) currency = tzCurrencyMap[tz];
    if (!currency) currency = "USD"; // Default fallback

    return { locale, currency };
  } catch {
    return { locale: "en-US", currency: "USD" };
  }
};

export const useCurrency = () => {
  const { locale, currency } = useMemo(getLocaleInfo, []);

  const formatPrice = useMemo(() => {
    const formatter = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return (price: number) => formatter.format(price);
  }, [locale, currency]);

  return { formatPrice, currency, locale };
};

// Singleton for non-hook contexts
let _cached: { formatPrice: (p: number) => string; currency: string } | null = null;
export const getCurrencyFormatter = () => {
  if (_cached) return _cached;
  const { locale, currency } = getLocaleInfo();
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  _cached = { formatPrice: (p: number) => formatter.format(p), currency };
  return _cached;
};
